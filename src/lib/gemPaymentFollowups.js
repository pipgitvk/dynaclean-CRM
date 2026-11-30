import { ensureGemDirectL1LinksTables, labelDirectCallStatus } from "@/lib/gemDirectL1Links";
import {
  ensureGemSalesL1LinksTables,
  formatProductModelsDisplay,
  labelCallStatus,
} from "@/lib/gemSalesL1Links";

export const PAYMENT_FOLLOWUP_SOURCES = ["sales", "direct"];

export const PAYMENT_STATUSES = ["received", "pending", "overdue"];

export const DISPATCH_STATUSES = ["dispatch_done", "pending"];

export const PAYMENT_CALL_STATUSES = ["call", "message", "mail", "google_meet"];

export function labelPaymentStatus(status) {
  const key = String(status || "").toLowerCase();
  const map = {
    received: "Received",
    pending: "Pending",
    overdue: "Overdue",
  };
  return map[key] || status || "—";
}

export function labelDispatchStatus(status) {
  const key = String(status || "").toLowerCase();
  const map = {
    dispatch_done: "Dispatch done",
    pending: "Pending",
  };
  return map[key] || status || "—";
}

export function labelPaymentCallStatus(status) {
  return labelCallStatus(status) || labelDirectCallStatus(status);
}

export function labelPaymentSource(source) {
  const key = String(source || "").toLowerCase();
  if (key === "sales") return "L1 (Sales)";
  if (key === "direct") return "Direct (own)";
  return source || "—";
}

/** Sales L1 and Direct L1 both use status won (legacy sales: converted). */
export function isWonL1Source(sourceType, status) {
  const s = String(status || "").toLowerCase();
  if (sourceType === "sales") return s === "won" || s === "converted";
  if (sourceType === "direct") return s === "won";
  return false;
}

export async function ensureGemPaymentFollowupsTables(conn) {
  await ensureGemSalesL1LinksTables(conn);
  await ensureGemDirectL1LinksTables(conn);

  await conn.execute(`
    CREATE TABLE IF NOT EXISTS gem_payment_followup_meta (
      id INT NOT NULL AUTO_INCREMENT,
      source_type ENUM('sales', 'direct') NOT NULL,
      l1_row_id INT NOT NULL,
      gem_order_id VARCHAR(128) NULL,
      po_number VARCHAR(128) NULL,
      payment_status ENUM('received', 'pending', 'overdue') NOT NULL DEFAULT 'pending',
      dispatch_status ENUM('dispatch_done', 'pending') NOT NULL DEFAULT 'pending',
      call_status ENUM('call', 'message', 'mail', 'google_meet') NULL,
      created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_payment_followup_source (source_type, l1_row_id),
      KEY idx_payment_followup_payment (payment_status),
      KEY idx_payment_followup_dispatch (dispatch_status)
    )
  `);

  await conn.execute(`
    CREATE TABLE IF NOT EXISTS gem_payment_followup_documents (
      document_id INT NOT NULL AUTO_INCREMENT,
      meta_id INT NOT NULL,
      document_name VARCHAR(255) NULL,
      file_url TEXT NULL,
      uploaded_by VARCHAR(255) NULL,
      created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (document_id),
      KEY idx_payment_doc_meta (meta_id)
    )
  `);

  await conn.execute(`
    CREATE TABLE IF NOT EXISTS gem_payment_followup_followups (
      followup_id INT NOT NULL AUTO_INCREMENT,
      meta_id INT NOT NULL,
      note TEXT NULL,
      call_status ENUM('call', 'message', 'mail', 'google_meet') NULL,
      created_by VARCHAR(255) NULL,
      created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (followup_id),
      KEY idx_payment_followup_meta (meta_id)
    )
  `);
}

export async function getOrCreateMetaId(conn, sourceType, l1RowId) {
  if (!PAYMENT_FOLLOWUP_SOURCES.includes(sourceType)) {
    throw new Error("Invalid source type");
  }
  const [existing] = await conn.execute(
    `SELECT id FROM gem_payment_followup_meta WHERE source_type = ? AND l1_row_id = ? LIMIT 1`,
    [sourceType, l1RowId],
  );
  if (existing.length) return existing[0].id;

  const [result] = await conn.execute(
    `INSERT INTO gem_payment_followup_meta (source_type, l1_row_id) VALUES (?, ?)`,
    [sourceType, l1RowId],
  );
  return result.insertId;
}

export { formatProductModelsDisplay };