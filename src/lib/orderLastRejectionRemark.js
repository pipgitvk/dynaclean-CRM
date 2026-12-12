/** Persists admin rejection text after sales resubmits (approval_remark is cleared). */

const LAST_REJECTION_ALTERS = [
  "ALTER TABLE neworder ADD COLUMN last_rejection_remark TEXT NULL DEFAULT NULL",
  "ALTER TABLE neworder ADD COLUMN last_rejection_date DATETIME NULL DEFAULT NULL",
];

export async function ensureOrderLastRejectionRemarkColumns(conn) {
  for (const sql of LAST_REJECTION_ALTERS) {
    try {
      await conn.execute(sql);
    } catch (_) {}
  }
}

export function getActiveApprovalRemark(order) {
  const raw = order?.approval_remark;
  if (raw == null) return "";
  return String(raw).trim();
}

export function getLastRejectionRemark(order) {
  const raw = order?.last_rejection_remark;
  if (raw == null) return "";
  return String(raw).trim();
}

/**
 * @returns {{ text: string, kind: "current" | "last_rejection" | "none" }}
 */
export function getAdminOrderRemarkDisplay(order, { showLastRejection = false } = {}) {
  const current = getActiveApprovalRemark(order);
  if (current) return { text: current, kind: "current" };
  if (!showLastRejection) return { text: "", kind: "none" };
  const last = getLastRejectionRemark(order);
  if (last) return { text: last, kind: "last_rejection" };
  return { text: "", kind: "none" };
}

/** Value to keep on resubmit when clearing approval_remark. */
export function lastRejectionRemarkToPersist(existing) {
  const fromCurrent = getActiveApprovalRemark(existing);
  if (fromCurrent) return fromCurrent;
  const prior = getLastRejectionRemark(existing);
  return prior || null;
}