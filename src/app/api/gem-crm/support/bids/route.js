import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import {
  appendGemSupportBidEmployeeFilter,
  gemSupportBidScopeForPayload,
  isGemSupportSeeAllRole,
  resolveGemSupportOwnerIds,
} from "@/lib/gemCrmAuth";
import {
  assertGemSupportSubmissionsViewerOrReportingManager,
  ensureGemSupportSubmissionRejectColumns,
  enrichSupportBidRowsWithManageFlags,
} from "@/lib/gemSupportSubmissionManage";
import { getReportees } from "@/lib/reportingManager";
import {
  ensureBidNextFollowupDateColumn,
  ensureBidSubmitStatusColumns,
  ensureGemBidFollowupsTables,
} from "@/lib/gemBidFollowups";
import {
  GEM_BID_CRM_SALES_PERSON_EXPR,
  GEM_BID_CUSTOMER_KEY_SQL,
  GEM_BID_COMPANY_EXPR,
  GEM_BID_CONTACT_DIGITS_EXPR,
} from "@/lib/gemBidCustomerGroup";
import {
  ensureBidGemCustomerIdColumn,
  ensureBidSupportCrmCustomerIdColumn,
  ensureGemCustomersTable,
  GEM_CUSTOMER_JOIN_ON_SUPPORT_CRM_SQL,
} from "@/lib/gemCustomers";
import {
  GEM_SUPPORT_BID_CREATOR_JOINS,
  GEM_SUPPORT_BID_CREATOR_SELECT,
} from "@/lib/gemSupportBidSelect";
import { normalizeBidSubmitStatus } from "@/lib/gemBidSubmitStatus";
import {
  BIDS_PAYMENT_FOLLOWUP_SUBMIT_STATUS,
  ensureBidsPaymentFollowupTables,
} from "@/lib/gemBidsPaymentFollowup";
import {
  normalizePaymentStatus,
  paymentReceivedFromOrderAndRemaining,
} from "@/lib/gemPaymentFollowups";

function parseCreatedDateParam(raw) {
  const s = String(raw || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  return s;
}

const TYPE_WHERE = {
  all: "1=1",
  submitted: "1=1",
  won: "LOWER(TRIM(b.bid_status)) = 'won'",
  lost: "LOWER(TRIM(b.bid_status)) = 'lost'",
  cancelled: "LOWER(TRIM(COALESCE(b.bid_status, ''))) = 'cancelled'",
};

const DEPT_MANUAL_COLUMNS = [
  { name: "dept_company", type: "VARCHAR(255) NULL" },
  { name: "dept_client_name", type: "VARCHAR(255) NULL" },
  { name: "dept_contact", type: "VARCHAR(128) NULL" },
  { name: "dept_email", type: "VARCHAR(255) NULL" },
  { name: "dept_designation", type: "VARCHAR(128) NULL" },
];

async function ensureDeptManualColumns(conn) {
  try {
    const [tableInfo] = await conn.execute("DESCRIBE bids");
    const existing = new Set(tableInfo.map((row) => row.Field));
    for (const { name, type } of DEPT_MANUAL_COLUMNS) {
      if (!existing.has(name)) {
        await conn.execute(`ALTER TABLE bids ADD COLUMN ${name} ${type}`);
      }
    }
    return true;
  } catch (e) {
    console.warn("[gem-crm/support/bids] dept manual columns:", e.message);
    return false;
  }
}

async function bidHasCallStatusColumn(conn) {
  try {
    const [tableInfo] = await conn.execute("DESCRIBE bids");
    const existing = new Set(tableInfo.map((row) => row.Field));
    if (existing.has("call_status")) return true;
    await conn.execute(
      "ALTER TABLE bids ADD COLUMN call_status ENUM('call', 'message', 'mail', 'google_meet') NULL",
    );
    return true;
  } catch (e) {
    console.warn("[gem-crm/support/bids] call_status column:", e.message);
    return false;
  }
}

/** Paginated bid rows for GEM Support detail views (SUPERADMIN). */
async function reportingManagerBidScope(conn, managerUsername) {
  const reportees = await getReportees(managerUsername);
  const ownerIds = new Set();
  for (const username of reportees) {
    for (const id of await resolveGemSupportOwnerIds({ username })) {
      ownerIds.add(id);
    }
  }
  const ids = [...ownerIds];
  return { restrict: true, empId: null, noAccess: ids.length === 0, ownerIds: ids };
}

export async function GET(req) {
  try {
    const payload = await getSessionPayload();
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized", success: false }, { status: 401 });
    }
    const conn = await getDbConnection();
    const auth = await assertGemSupportSubmissionsViewerOrReportingManager(conn, payload);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error, success: false }, { status: auth.status });
    }
    const bidScope =
      auth.mode === "reporting_manager"
        ? await reportingManagerBidScope(conn, payload.username)
        : await gemSupportBidScopeForPayload(payload);

    const { searchParams } = new URL(req.url);
    const type = (searchParams.get("type") || "").toLowerCase();
    const page = Math.max(1, parseInt(searchParams.get("page"), 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit"), 10) || 25));
    const search = (searchParams.get("search") || "").trim();
    const dateFrom = parseCreatedDateParam(searchParams.get("dateFrom"));
    const dateTo = parseCreatedDateParam(searchParams.get("dateTo"));
    const createdByRaw = searchParams.get("createdBy") || "";
    const crmSalesPersonRaw = String(searchParams.get("crmSalesPerson") || "")
      .trim()
      .slice(0, 128);
    const bidSubmitStatus = normalizeBidSubmitStatus(searchParams.get("bidSubmitStatus"));
    const role = payload?.role ?? payload?.userRole;
    const offset = (page - 1) * limit;

    const typeWhere = TYPE_WHERE[type];
    if (!typeWhere) {
      return NextResponse.json(
        {
          error: "Invalid type. Use all, submitted, won, lost, or cancelled.",
          success: false,
        },
        { status: 400 },
      );
    }

    const conditions = [typeWhere];
    const params = [];
    appendGemSupportBidEmployeeFilter(conditions, params, bidScope);

    if (dateFrom) {
      conditions.push("DATE(b.created_at) >= ?");
      params.push(dateFrom);
    }
    if (dateTo) {
      conditions.push("DATE(b.created_at) <= ?");
      params.push(dateTo);
    }

    if (createdByRaw && isGemSupportSeeAllRole(role)) {
      const creatorEmpId = parseInt(createdByRaw, 10);
      if (Number.isFinite(creatorEmpId) && creatorEmpId > 0) {
        conditions.push("b.created_by = ?");
        params.push(creatorEmpId);
      }
    }

    if (crmSalesPersonRaw) {
      const salesExpr = GEM_BID_CRM_SALES_PERSON_EXPR;
      conditions.push(`BINARY TRIM(${salesExpr}) = BINARY TRIM(?)`);
      params.push(crmSalesPersonRaw);
    }

    const isBidsPaymentFollowupList =
      bidSubmitStatus === BIDS_PAYMENT_FOLLOWUP_SUBMIT_STATUS;

    if (bidSubmitStatus) {
      conditions.push("LOWER(TRIM(COALESCE(b.bid_submit_status, ''))) = ?");
      params.push(bidSubmitStatus);
    }

    if (search) {
      // Prod DB connection collation (utf8mb4_unicode_ci) alag ho sakti hai, jisse
      // `CAST(...) AS CHAR LIKE ?` par "Illegal mix of collations" error aata hai.
      // Isliye har LIKE operand par explicit collation force kar rahe hain.
      const likeExpr = (expr) =>
        `CONVERT(${expr} USING utf8mb4) COLLATE utf8mb4_unicode_ci LIKE ?`;

      // Free-text search across every column shown in the support table.
      const searchColumns = [
        "b.bid_number",
        "b.gem_bid_no",
        "b.bid_title",
        "b.item_category",
        "b.model_id",
        "b.bidding_platform",
        "b.remarks",
        "b.bid_status",
        "b.bid_submit_status",
        "CAST(b.customer_id AS CHAR)",
        "CAST(b.support_crm_customer_id AS CHAR)",
        "b.dept_company",
        "b.dept_client_name",
        "b.dept_contact",
        "b.dept_email",
        "b.dept_designation",
        "c.company",
        "c.email",
        "c.phone",
        "c.state",
        "CONCAT(COALESCE(c.first_name,''), ' ', COALESCE(c.last_name,''))",
      ];
      const searchParts = searchColumns.map(likeExpr);
      const followupSearchTable = isBidsPaymentFollowupList
        ? "bids_payment_followup"
        : "gem_bid_followups";
      searchParts.push(`EXISTS (
        SELECT 1 FROM ${followupSearchTable} f2
        WHERE f2.bid_id = b.bid_id AND ${likeExpr("f2.note")}
      )`);

      const clause = `(${searchParts.join(" OR ")})`;
      conditions.push(clause);
      const pattern = `%${search}%`;
      const placeholderCount = (clause.match(/\?/g) || []).length;
      for (let i = 0; i < placeholderCount; i++) params.push(pattern);
    }

    const whereClause = `WHERE ${conditions.join(" AND ")}`;
    await ensureGemSupportSubmissionRejectColumns(conn);
    await ensureDeptManualColumns(conn);
    await ensureGemBidFollowupsTables(conn);
    if (isBidsPaymentFollowupList) {
      await ensureBidsPaymentFollowupTables(conn);
    }
    await ensureBidSubmitStatusColumns(conn);
    await ensureGemCustomersTable(conn);
    await ensureBidSupportCrmCustomerIdColumn(conn);
    await ensureBidGemCustomerIdColumn(conn);
    const hasCallStatus = await bidHasCallStatusColumn(conn);
    const hasNextFollowup = await ensureBidNextFollowupDateColumn(conn);
    const callStatusSelect = hasCallStatus ? "b.call_status" : "NULL AS call_status";
    const nextFollowupSelect = hasNextFollowup
      ? "b.next_followup_date"
      : "NULL AS next_followup_date";

    const joinCustomers = `LEFT JOIN customers c ON c.customer_id = b.customer_id
      ${GEM_CUSTOMER_JOIN_ON_SUPPORT_CRM_SQL}
      LEFT JOIN gem_customers gc_dept
        ON gc_dept.company_name = ${GEM_BID_COMPANY_EXPR}
       AND gc_dept.contact = ${GEM_BID_CONTACT_DIGITS_EXPR}
       AND TRIM(${GEM_BID_COMPANY_EXPR}) <> ''
       AND ${GEM_BID_CONTACT_DIGITS_EXPR} <> ''`;

    // Bids are grouped per customer so one customer occupies a single row.
    const [countRows] = await conn.execute(
      `SELECT COUNT(*) AS total FROM (
        SELECT ${GEM_BID_CUSTOMER_KEY_SQL} AS customer_key
        FROM bids b
        ${joinCustomers}
        ${GEM_SUPPORT_BID_CREATOR_JOINS}
        ${whereClause}
        GROUP BY customer_key
      ) g`,
      params,
    );
    const total = Number(countRows[0]?.total) || 0;

    const selectExtra =
      type === "won"
        ? `, (
            SELECT o.totalamt
            FROM neworder o
            WHERE
              (
                b.order_id IS NOT NULL
                AND TRIM(b.order_id) != ''
                AND CAST(o.order_id AS CHAR) COLLATE utf8mb4_unicode_ci
                  = TRIM(CAST(b.order_id AS CHAR)) COLLATE utf8mb4_unicode_ci
              )
              OR o.bid_id = b.bid_id
            ORDER BY o.order_id DESC
            LIMIT 1
          ) AS order_totalamt`
        : "";

    const [rows] = await conn.execute(
      `SELECT * FROM (
        SELECT
          grouped.*,
          COUNT(*) OVER (PARTITION BY grouped.customer_key) AS customer_bid_count,
          SUM(COALESCE(grouped.bid_value, grouped.estimated_bid_value, 0))
            OVER (PARTITION BY grouped.customer_key) AS customer_bid_amount_total,
          ROW_NUMBER() OVER (
            PARTITION BY grouped.customer_key
            ORDER BY grouped.created_at DESC, grouped.bid_id DESC
          ) AS rn
        FROM (
          SELECT
            b.bid_id,
            b.bid_number,
            b.gem_bid_no,
            b.bid_title,
            b.bid_status,
            b.bid_submit_status,
            b.estimated_bid_value,
            b.bid_value,
            b.ra_last_price,
            b.total_quantity,
            b.item_category,
            b.customer_id,
            b.dept_company,
            b.dept_client_name,
            b.dept_contact,
            b.dept_email,
            b.dept_designation,
            b.model_id,
            b.bid_open_date,
            b.bidding_platform,
            b.bid_end_date,
            b.order_id,
            b.remarks,
            b.bid_document,
            b.product_upload_document,
            b.document_prepared_document,
            ${callStatusSelect},
            ${nextFollowupSelect},
            ${GEM_SUPPORT_BID_CREATOR_SELECT}
            b.created_at,
            DATE(b.created_at) AS created_date,
            DATE(COALESCE(b.bid_open_date, b.created_at)) AS submission_date,
            COALESCE(b.bid_value, b.estimated_bid_value) AS total_bid_amount,
            c.company AS customer_company,
            c.email AS customer_email,
            c.phone AS customer_phone,
            c.state AS customer_state,
            TRIM(CONCAT(COALESCE(c.first_name,''), ' ', COALESCE(c.last_name,''))) AS customer_contact_name,
            b.gem_customer_id,
            b.support_crm_customer_id,
            sc.sales_representative AS support_crm_sales_representative,
            sc.assigned_to AS support_crm_assigned_to,
            sc.lead_source AS support_crm_lead_source,
            c.sales_representative AS bid_customer_sales_representative,
            c.assigned_to AS bid_customer_assigned_to,
            c.lead_source AS bid_customer_lead_source,
            TRIM(CONCAT(COALESCE(sc.first_name,''), ' ', COALESCE(sc.last_name,''))) AS support_crm_contact_name,
            sc.phone AS support_crm_phone,
            gc_sc.gem_customer_id AS support_crm_gem_customer_id,
            gc_sc.person_name AS support_crm_gem_person_name,
            gc_sc.contact AS support_crm_gem_contact,
            gc_dept.gem_customer_id AS dept_gem_customer_id,
            ${GEM_BID_CUSTOMER_KEY_SQL} AS customer_key
            ${selectExtra}
          FROM bids b
          ${joinCustomers}
          ${GEM_SUPPORT_BID_CREATOR_JOINS}
          ${whereClause}
        ) grouped
      ) t
      WHERE t.rn = 1
      ORDER BY t.created_at DESC, t.bid_id DESC
      LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    );

    const followupSql = isBidsPaymentFollowupList
      ? `SELECT * FROM bids_payment_followup ORDER BY created_at DESC`
      : `SELECT f.*, f.bid_id FROM gem_bid_followups f ORDER BY f.created_at DESC`;
    const [followupRows] = await conn.execute(followupSql);
    const followupsByBid = new Map();
    for (const f of followupRows) {
      const bidKey = f.bid_id;
      if (!followupsByBid.has(bidKey)) followupsByBid.set(bidKey, []);
      followupsByBid.get(bidKey).push(f);
    }

    let metaByBid = new Map();
    const documentsByBid = new Map();
    if (isBidsPaymentFollowupList && rows.length) {
      const ids = rows.map((r) => r.bid_id);
      const placeholders = ids.map(() => "?").join(",");
      const [metaRows] = await conn.execute(
        `SELECT * FROM bids_payment_followup_meta WHERE bid_id IN (${placeholders})`,
        ids,
      );
      metaByBid = new Map(metaRows.map((m) => [m.bid_id, m]));

      const [docRows] = await conn.execute(
        `SELECT * FROM bids_payment_followup_documents WHERE bid_id IN (${placeholders}) ORDER BY created_at DESC`,
        ids,
      );
      for (const doc of docRows) {
        if (!documentsByBid.has(doc.bid_id)) documentsByBid.set(doc.bid_id, []);
        documentsByBid.get(doc.bid_id).push(doc);
      }
    }

    const mapped = rows.map((row) => {
      const list = followupsByBid.get(row.bid_id) || [];
      const latest = list[0] || null;
      const meta = metaByBid.get(row.bid_id);
      const orderValue =
        parseFloat(row.bid_value) || parseFloat(row.estimated_bid_value) || 0;
      const payment_remaining_amount =
        meta?.payment_partial_amount != null && meta.payment_partial_amount !== ""
          ? Number(meta.payment_partial_amount)
          : null;
      const payment_status = normalizePaymentStatus(meta?.payment_status);
      return {
        ...row,
        followup_count: list.length,
        last_followup: latest,
        followups: list,
        documents: isBidsPaymentFollowupList ? documentsByBid.get(row.bid_id) || [] : [],
        payment_status,
        payment_remaining_amount,
        payment_received_amount:
          payment_status === "partial_paid"
            ? paymentReceivedFromOrderAndRemaining(orderValue, payment_remaining_amount)
            : null,
        dispatch_status: meta?.dispatch_status || "pending",
        payment_call_status: meta?.call_status || null,
        po_number: meta?.po_number || null,
        next_followup_date: meta?.next_followup_date || null,
      };
    });

    const data = await enrichSupportBidRowsWithManageFlags(payload, mapped);

    return NextResponse.json({
      success: true,
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 0,
      },
    });
  } catch (error) {
    console.error("[gem-crm/support/bids]", error);
    return NextResponse.json(
      { error: error.message || "Failed to load bids", success: false },
      { status: 500 },
    );
  }
}