import { getReportingManagerForEmployee } from "@/lib/reportingManager";
import { isGemCrmAdmin, isGemSupportApiRole } from "@/lib/gemCrmAuth";
import { isSuperAdminRole } from "@/lib/roleKeyUtils";
import { ensureGemBidFollowupsTables } from "@/lib/gemBidFollowups";

export const GEM_SUPPORT_RM_REJECT_COLUMNS = [
  { name: "support_rm_rejected_at", type: "DATETIME NULL" },
  { name: "support_rm_rejected_by", type: "VARCHAR(255) NULL" },
  { name: "support_rm_reject_remark", type: "TEXT NULL" },
];

export async function ensureGemSupportSubmissionRejectColumns(conn) {
  try {
    const [info] = await conn.execute("DESCRIBE bids");
    const fields = new Set(info.map((r) => r.Field));
    for (const { name, type } of GEM_SUPPORT_RM_REJECT_COLUMNS) {
      if (!fields.has(name)) {
        await conn.execute(`ALTER TABLE bids ADD COLUMN ${name} ${type}`);
      }
    }
    return true;
  } catch (e) {
    console.warn("[gemSupportSubmissionManage] columns:", e?.message || e);
    return false;
  }
}

export function bidRowCreatorUsername(row) {
  const u = String(row?.created_by_username ?? "").trim();
  if (u && !u.startsWith("Employee #")) return u;
  return "";
}

export function isSupportSubmissionRejected(row) {
  return Boolean(row?.support_rm_rejected_at);
}

/** Non–RM-rejected rows still “own” this bid number (rejected may be re-used). */
export async function countActiveBidsWithBidNumber(
  conn,
  bidNumber,
  { excludeBidId } = {},
) {
  const trimmed = String(bidNumber || "").trim();
  if (!trimmed) return 0;
  await ensureGemSupportSubmissionRejectColumns(conn);
  let sql = `SELECT COUNT(*) AS count FROM bids
    WHERE TRIM(bid_number) = ? AND support_rm_rejected_at IS NULL`;
  const params = [trimmed];
  if (excludeBidId != null && String(excludeBidId).trim() !== "") {
    sql += " AND bid_id != ?";
    params.push(excludeBidId);
  }
  const [rows] = await conn.execute(sql, params);
  return Number(rows[0]?.count || 0);
}

/** SUPERADMIN/Director, or reporting manager of the bid creator. */
export async function canManageGemSupportSubmission(payload, row) {
  if (!payload || !row) return false;
  const role = payload.role ?? payload.userRole;
  if (isGemCrmAdmin(role) || isSuperAdminRole(role)) return true;

  const managerUsername = String(payload.username || "").trim();
  const creatorUsername = bidRowCreatorUsername(row);
  if (!managerUsername || !creatorUsername) return false;

  const rm = await getReportingManagerForEmployee(creatorUsername);
  if (!rm) return false;
  return rm.toLowerCase() === managerUsername.toLowerCase();
}

/** Reporting manager of at least one bid creator (for support submissions API access). */
export async function isGemSupportSubmissionsReportingManager(conn, managerUsername) {
  const manager = String(managerUsername || "").trim();
  if (!manager) return false;
  try {
    const [rows] = await conn.execute(
      `SELECT 1
       FROM bids b
       INNER JOIN rep_list creator ON creator.empId = b.created_by
       WHERE b.created_by IS NOT NULL
         AND LOWER(TRIM(COALESCE(creator.reporting_manager, ''))) = LOWER(?)
       LIMIT 1`,
      [manager],
    );
    if (rows.length) return true;
    const [rows2] = await conn.execute(
      `SELECT 1
       FROM bids b
       INNER JOIN emplist creator ON (
         creator.empId = b.created_by OR creator.client_index = b.created_by
       )
       INNER JOIN rep_list r ON LOWER(r.username) = LOWER(creator.username)
       WHERE b.created_by IS NOT NULL
         AND LOWER(TRIM(COALESCE(r.reporting_manager, ''))) = LOWER(?)
       LIMIT 1`,
      [manager],
    );
    return rows2.length > 0;
  } catch {
    return false;
  }
}

export async function assertGemSupportSubmissionsViewer(payload) {
  if (!payload) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }
  const role = payload.role ?? payload.userRole;
  if (isGemSupportApiRole(role)) {
    return { ok: true, payload, role, mode: "gem_support" };
  }
  return { ok: false, status: 403, error: "Forbidden" };
}

export async function assertGemSupportSubmissionsViewerOrReportingManager(
  conn,
  payload,
) {
  const base = await assertGemSupportSubmissionsViewer(payload);
  if (base.ok) return base;
  const isRm = await isGemSupportSubmissionsReportingManager(
    conn,
    payload?.username,
  );
  if (isRm) {
    return { ok: true, payload, role: payload?.role, mode: "reporting_manager" };
  }
  return base;
}

export async function enrichSupportBidRowsWithManageFlags(payload, rows) {
  if (!Array.isArray(rows) || !rows.length) return rows;
  const role = payload?.role ?? payload?.userRole;
  const isLeadership = isGemCrmAdmin(role) || isSuperAdminRole(role);
  const managerUsername = String(payload?.username || "").trim().toLowerCase();
  const out = [];
  for (const row of rows) {
    let canManage = false;
    if (isLeadership) {
      canManage = true;
    } else if (managerUsername) {
      const creator = bidRowCreatorUsername(row).toLowerCase();
      if (creator) {
        const rm = await getReportingManagerForEmployee(creator);
        if (rm && rm.toLowerCase() === managerUsername) {
          canManage = true;
        }
      }
    }
    const rejected = isSupportSubmissionRejected(row);
    out.push({
      ...row,
      bid_submit_status: rejected ? "rejected" : row.bid_submit_status,
      can_manage_submission: canManage && !rejected,
      support_rm_rejected: rejected,
    });
  }
  return out;
}

export async function rejectGemSupportSubmission(conn, {
  bidId,
  payload,
  remark,
}) {
  await ensureGemSupportSubmissionRejectColumns(conn);
  const [bids] = await conn.execute(
    `SELECT b.*,
      COALESCE(
        NULLIF(TRIM(gem_bid_cb_emp.username), ''),
        NULLIF(TRIM(gem_bid_cb_rep.username), '')
      ) AS created_by_username
     FROM bids b
     LEFT JOIN emplist gem_bid_cb_emp ON (
       gem_bid_cb_emp.empId = b.created_by
       OR gem_bid_cb_emp.client_index = b.created_by
     )
     LEFT JOIN rep_list gem_bid_cb_rep ON gem_bid_cb_rep.empId = b.created_by
     WHERE b.bid_id = ?
     LIMIT 1`,
    [bidId],
  );
  if (!bids.length) return { notFound: true };
  const row = bids[0];
  if (isSupportSubmissionRejected(row)) {
    return { alreadyRejected: true };
  }
  const allowed = await canManageGemSupportSubmission(payload, row);
  if (!allowed) return { forbidden: true };

  const rejectedBy =
    String(payload?.username || payload?.name || "").trim() || "manager";
  const note = String(remark || "").trim();

  await ensureGemBidFollowupsTables(conn);

  const followupNote =
    note || `Submission rejected by ${rejectedBy}`;

  await conn.execute(
    `UPDATE bids
     SET support_rm_rejected_at = NOW(),
         support_rm_rejected_by = ?,
         support_rm_reject_remark = ?,
         bid_status = 'cancelled',
         bid_submit_status = 'rejected',
         next_followup_date = NULL
     WHERE bid_id = ?`,
    [rejectedBy, note || null, bidId],
  );

  await conn.execute(
    `INSERT INTO gem_bid_followups (
       bid_id, note, bid_submit_status, next_followup_date, followed_date, created_by
     ) VALUES (?, ?, 'rejected', NULL, NOW(), ?)`,
    [bidId, followupNote, rejectedBy],
  );

  return { ok: true, row: { ...row, gem_bid_no: row.gem_bid_no, bid_id: bidId } };
}