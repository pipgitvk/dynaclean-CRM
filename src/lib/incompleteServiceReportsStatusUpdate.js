import { getDbConnection } from "@/lib/db";
import {
  ensureIncompleteServiceReportsTable,
  INCOMPLETE_SERVICE_REPORTS_TABLE,
} from "@/lib/ensureIncompleteServiceReportsTable";
import { INCOMPLETE_SERVICE_REPORT_SNAPSHOT_COPY_COLUMNS } from "@/lib/incompleteServiceReportsReschedule";

const TABLE = INCOMPLETE_SERVICE_REPORTS_TABLE;

const ALLOWED_STATUS_KEYS = new Set(["completed", "pending_for_spares"]);

function statusKeyToFields(statusKey) {
  if (statusKey === "completed") {
    return {
      serviceRecordStatus: "COMPLETED",
      pendingStatus: "COMPLETED",
      engineerStatus: "COMPLETED",
      serviceRecordField: "COMPLETED",
    };
  }
  if (statusKey === "pending_for_spares") {
    return {
      serviceRecordStatus: "PENDING FOR SPARES",
      pendingStatus: "PENDING FOR SPARES",
      engineerStatus: "PENDING FOR SPARES",
      serviceRecordField: "PENDING FOR SPARES",
    };
  }
  return null;
}

async function findLatestIncompleteReport(db, serviceId) {
  const [rows] = await db.query(
    `
    SELECT *
    FROM \`${TABLE}\`
    WHERE service_id = ?
    ORDER BY created_at DESC, id DESC
    LIMIT 1
    `,
    [serviceId],
  );
  return rows?.[0] || null;
}

async function insertSnapshotFromExisting(db, srcId, fields, statusNote) {
  const copyCols = INCOMPLETE_SERVICE_REPORT_SNAPSHOT_COPY_COLUMNS.filter(
    (c) => c !== "service_record_status",
  );
  const colList = [
    ...copyCols,
    "pending_status",
    "engineer_status",
    "status_note",
    "service_engineer_status",
    "service_record_status",
  ];
  const selectParts = copyCols.map((c) => `src.\`${c}\``);
  selectParts.push("?", "?", "?", "0", "?");

  await db.query(
    `
    INSERT INTO \`${TABLE}\` (${colList.map((c) => `\`${c}\``).join(", ")})
    SELECT ${selectParts.join(", ")}
    FROM \`${TABLE}\` src
    WHERE src.id = ?
    `,
    [
      fields.pendingStatus,
      fields.engineerStatus,
      statusNote,
      fields.serviceRecordStatus,
      srcId,
    ],
  );
}

async function insertSnapshotFromServiceRecord(db, serviceId, fields, statusNote) {
  await db.query(
    `
    INSERT INTO \`${TABLE}\` (
      service_id,
      service_type,
      service_record_status,
      pending_status,
      engineer_status,
      status_note,
      service_engineer_status,
      service_date
    )
    SELECT
      sr.service_id,
      sr.service_type,
      ?,
      ?,
      ?,
      ?,
      0,
      COALESCE(sr.planned_date, sr.complaint_date, DATE(sr.reg_date))
    FROM service_records sr
    WHERE sr.service_id = ?
    LIMIT 1
    `,
    [
      fields.serviceRecordStatus,
      fields.pendingStatus,
      fields.engineerStatus,
      statusNote,
      serviceId,
    ],
  );
}

/**
 * Admin status — only Completed or Pending for spares (new ISR snapshot + service_records.status).
 */
export async function applyIncompleteServiceReportStatusUpdate(
  serviceIdRaw,
  statusKeyRaw,
  { decidedBy = "" } = {},
  conn,
) {
  const db = conn || (await getDbConnection());
  await ensureIncompleteServiceReportsTable(db);

  const serviceId = Number(serviceIdRaw);
  if (!Number.isFinite(serviceId) || serviceId <= 0) {
    throw new Error("Invalid service id");
  }

  const statusKey = String(statusKeyRaw ?? "")
    .trim()
    .toLowerCase()
    .replace(/-/g, "_")
    .replace(/\s+/g, "_");
  if (!ALLOWED_STATUS_KEYS.has(statusKey)) {
    throw new Error("Status must be completed or pending_for_spares");
  }

  const fields = statusKeyToFields(statusKey);
  if (!fields) throw new Error("Invalid status");

  const [[srRow]] = await db.query(
    `SELECT service_id FROM service_records WHERE service_id = ? LIMIT 1`,
    [serviceId],
  );
  if (!srRow) throw new Error("Service record not found");

  const actor = String(decidedBy || "").trim() || "Admin";
  const label = statusKey === "completed" ? "Completed" : "Pending for spares";
  const statusNote = `Status set to ${label} by ${actor}.`;

  const latest = await findLatestIncompleteReport(db, serviceId);
  if (latest?.id) {
    await insertSnapshotFromExisting(db, latest.id, fields, statusNote);
  } else {
    await insertSnapshotFromServiceRecord(db, serviceId, fields, statusNote);
  }

  await db.query(`UPDATE service_records SET status = ? WHERE service_id = ?`, [
    fields.serviceRecordField,
    serviceId,
  ]);

  return {
    serviceId,
    statusKey,
    serviceRecordStatus: fields.serviceRecordStatus,
  };
}