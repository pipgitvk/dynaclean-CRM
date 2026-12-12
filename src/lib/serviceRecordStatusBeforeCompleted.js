/**
 * Remember pre-COMPLETED status so removing a report can restore PLANNED / PENDING.
 */

const COLUMN = "status_before_completed";

const ALLOWED_REVERT = new Set([
  "PENDING",
  "PLANNED",
  "IN PROGRESS",
  "PENDING BY CUSTOMER",
  "PENDING FOR SPARES",
  "PENDING BY US",
  "WORKED",
]);

export async function ensureServiceRecordsStatusBeforeCompletedColumn(conn) {
  try {
    await conn.execute(
      `ALTER TABLE service_records
       ADD COLUMN ${COLUMN} VARCHAR(64) NULL DEFAULT NULL
       COMMENT 'Status before first COMPLETED; used when admin removes completed report'`,
    );
  } catch (e) {
    if (e?.code !== "ER_DUP_FIELDNAME") {
      /* column exists */
    }
  }
}

export function normalizeServiceRecordStatusKey(raw) {
  return String(raw ?? "")
    .trim()
    .toUpperCase()
    .replace(/_/g, " ");
}

/** Status to apply after report removal (no report left on a completed row). */
export function resolveStatusAfterCompletedReportRemoved(rec = {}) {
  const saved = normalizeServiceRecordStatusKey(rec[COLUMN]);
  if (saved && saved !== "COMPLETED" && ALLOWED_REVERT.has(saved)) {
    return saved;
  }

  const type = normalizeServiceRecordStatusKey(rec.service_type);
  const hasPlannedDate =
    rec.planned_date != null &&
    String(rec.planned_date).trim() !== "" &&
    !String(rec.planned_date).startsWith("0000-00-00");

  if (type === "INSTALLATION") {
    return hasPlannedDate ? "PLANNED" : "PENDING";
  }

  if (hasPlannedDate) return "PLANNED";
  return "PENDING";
}

/** SQL fragment: stash current status when moving to COMPLETED (idempotent). */
export const SQL_PRESERVE_STATUS_BEFORE_COMPLETED = `
  ${COLUMN} = CASE
    WHEN UPPER(TRIM(COALESCE(status, ''))) <> 'COMPLETED'
      AND TRIM(COALESCE(status, '')) <> ''
    THEN UPPER(TRIM(status))
    ELSE ${COLUMN}
  END
`;