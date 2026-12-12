import { getDbConnection } from "@/lib/db";
import { incompleteServiceReportsLatestBucketExpr } from "@/lib/incompleteServiceReportsQueries";
import {
  ensureIncompleteServiceReportsTable,
  INCOMPLETE_SERVICE_REPORTS_TABLE,
  ISR_RESCHEDULE_APPROVAL_STATUS_COLUMN,
} from "@/lib/ensureIncompleteServiceReportsTable";

const TABLE = INCOMPLETE_SERVICE_REPORTS_TABLE;

export const INCOMPLETE_SERVICE_REPORT_SNAPSHOT_COPY_COLUMNS = [
  "service_id",
  "service_type",
  "service_record_status",
  "service_date",
  "checklist",
  "nature_of_complaint",
  "observation",
  "action_taken",
  "engineer_notes",
  "spare_replaced",
  "spare_to_be_replaced",
  "trainees_json",
  "defects_on_inspection",
  "engineer_remarks",
  "service_rating",
  "customer_feedback",
  "authorized_person_name",
  "authorized_person_sign",
  "authorized_person_designation",
  "authorized_person_mobile",
  "customer_name",
  "customer_sign",
  "customer_designation",
  "customer_mobile",
  "attachments",
  "latitude",
  "longitude",
  "location_address",
  "reschedule_date",
  "reschedule_note",
];

/**
 * Approve or reject an engineer reschedule request (latest snapshot per service).
 */
export async function applyIncompleteServiceReportRescheduleDecision(
  reportId,
  action,
  { decidedBy = "" } = {},
  conn,
) {
  const db = conn || (await getDbConnection());
  await ensureIncompleteServiceReportsTable(db);
  const id = Number(reportId);
  if (!Number.isFinite(id) || id <= 0) {
    throw new Error("Invalid report id");
  }
  const decision = String(action || "").trim().toLowerCase();
  if (decision !== "approve" && decision !== "reject") {
    throw new Error("Invalid action");
  }

  const [srcRows] = await db.query(`SELECT * FROM \`${TABLE}\` WHERE id = ? LIMIT 1`, [id]);
  const src = srcRows?.[0];
  if (!src) throw new Error("Report not found");

  const serviceId = Number(src.service_id);
  if (!Number.isFinite(serviceId) || serviceId <= 0) {
    throw new Error("Invalid service id");
  }

  const bucketExpr = incompleteServiceReportsLatestBucketExpr("isr");
  const [latestRows] = await db.query(
    `
    SELECT isr.id, (${bucketExpr}) AS latest_bucket
    FROM \`${TABLE}\` isr
    WHERE isr.service_id = ?
    ORDER BY isr.created_at DESC, isr.id DESC
    LIMIT 1
    `,
    [serviceId],
  );
  const latest = latestRows?.[0];
  if (!latest || Number(latest.id) !== id) {
    throw new Error("Only the latest reschedule request can be approved or rejected");
  }
  if (String(latest.latest_bucket) !== "reschedule_requests") {
    throw new Error("This case is not pending reschedule approval");
  }

  const actor = String(decidedBy || "").trim() || "Admin";
  let pendingStatus;
  let engineerStatus;
  let statusNote;
  let plannedDate = null;

  if (decision === "approve") {
    const newDate = src.reschedule_date;
    if (!newDate) throw new Error("Reschedule date is missing");
    pendingStatus = "ACCEPTED REQUEST";
    engineerStatus = "ACCEPTED REQUEST";
    statusNote = `Reschedule approved by ${actor}. Planned date updated.`;
    await db.query(`UPDATE service_records SET planned_date = ? WHERE service_id = ?`, [
      newDate,
      serviceId,
    ]);
    plannedDate = newDate;
  } else {
    pendingStatus = "RESCHEDULE REJECTED";
    engineerStatus = "RESCHEDULE REJECTED";
    statusNote = `Reschedule rejected by ${actor}. Planned date unchanged.`;
    const [[sr]] = await db.query(
      `SELECT planned_date FROM service_records WHERE service_id = ? LIMIT 1`,
      [serviceId],
    );
    plannedDate = sr?.planned_date ?? null;
  }

  const rescheduleApprovalStatus = decision === "approve" ? "approved" : "rejected";
  const colList = [
    ...INCOMPLETE_SERVICE_REPORT_SNAPSHOT_COPY_COLUMNS,
    "pending_status",
    "engineer_status",
    "status_note",
    "service_engineer_status",
    ISR_RESCHEDULE_APPROVAL_STATUS_COLUMN,
  ];
  const selectParts = INCOMPLETE_SERVICE_REPORT_SNAPSHOT_COPY_COLUMNS.map((c) => `src.\`${c}\``);
  selectParts.push("?", "?", "?", "0", "?");

  await db.query(
    `
    INSERT INTO \`${TABLE}\` (${colList.map((c) => `\`${c}\``).join(", ")})
    SELECT ${selectParts.join(", ")}
    FROM \`${TABLE}\` src
    WHERE src.id = ?
    `,
    [pendingStatus, engineerStatus, statusNote, rescheduleApprovalStatus, id],
  );

  return {
    serviceId,
    decision,
    plannedDate,
    pendingStatus,
    reschedule_approval_status: rescheduleApprovalStatus,
  };
}