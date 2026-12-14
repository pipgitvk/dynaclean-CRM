import { ensureGemDirectL1LinksTables, labelDirectCallStatus } from "@/lib/gemDirectL1Links";
import { ensureGemPaymentFollowupHistoryColumns } from "@/lib/gemPaymentFollowupFollowupSnapshot";
import {
  ensureGemSalesL1LinksTables,
  formatProductModelsDisplay,
  labelCallStatus,
} from "@/lib/gemSalesL1Links";

export const PAYMENT_FOLLOWUP_SOURCES = ["sales", "direct"];

export const DEFAULT_PAYMENT_FOLLOWUP_STATUS = "pending";

export const PAYMENT_STATUSES = [
  "pending",
  "paid",
  "partial_paid",
  "payment_under_process",
  "bill_submitted",
  "payment_on_hold",
  "documents_required",
  "client_not_responding",
  "postponing",
  "denying_payment",
  "incident_raised",
];

/** @deprecated legacy ENUM values — mapped in normalizePaymentStatus */
export const LEGACY_PAYMENT_STATUSES = ["received", "pending", "overdue"];

export const DISPATCH_STATUSES = ["dispatch_done", "pending"];

export const PAYMENT_CALL_STATUSES = ["call", "message", "mail", "google_meet"];

/** Follow-up mode — call type when logging a follow-up. */
export const PAYMENT_FOLLOWUP_CALL_TYPES = ["call", "whatsapp", "email"];

const PAYMENT_FOLLOWUP_CALL_TYPE_LABELS = {
  call: "Call",
  whatsapp: "WhatsApp",
  email: "Email",
  message: "WhatsApp",
  mail: "Email",
};

export function normalizePaymentFollowupCallType(raw) {
  const k = String(raw || "")
    .trim()
    .toLowerCase();
  if (k === "message") return "whatsapp";
  if (k === "mail") return "email";
  if (PAYMENT_FOLLOWUP_CALL_TYPES.includes(k)) return k;
  return "";
}

export function labelPaymentFollowupCallType(raw) {
  const k = String(raw || "")
    .trim()
    .toLowerCase();
  if (PAYMENT_FOLLOWUP_CALL_TYPE_LABELS[k]) return PAYMENT_FOLLOWUP_CALL_TYPE_LABELS[k];
  return labelPaymentCallStatus(raw) || "—";
}

export function followupRowCallType(row = {}) {
  const direct = normalizePaymentFollowupCallType(row.call_type);
  if (direct) return direct;
  return normalizePaymentFollowupCallType(row.call_status);
}

const PAYMENT_STATUS_LABELS = {
  pending: "Pending",
  paid: "Paid",
  partial_paid: "Partial paid",
  payment_under_process: "Payment under process",
  bill_submitted: "Bill submitted",
  payment_on_hold: "Payment on hold",
  documents_required: "Documents required",
  client_not_responding: "Client not responding",
  postponing: "Postponing",
  denying_payment: "Denying to do the payment",
  incident_raised: "Incident raised",
  received: "Paid",
  overdue: "Pending",
};

export function normalizePaymentStatus(status) {
  const key = String(status ?? "")
    .trim()
    .toLowerCase();
  if (!key) return DEFAULT_PAYMENT_FOLLOWUP_STATUS;
  if (PAYMENT_STATUSES.includes(key)) return key;
  if (key === "received") return "paid";
  if (key === "overdue") return DEFAULT_PAYMENT_FOLLOWUP_STATUS;
  return DEFAULT_PAYMENT_FOLLOWUP_STATUS;
}

export function labelPaymentStatus(status) {
  const key = normalizePaymentStatus(status);
  return PAYMENT_STATUS_LABELS[key] || PAYMENT_STATUS_LABELS[status] || status || "—";
}

export function paymentStatusNeedsPartialAmount(status) {
  return normalizePaymentStatus(status) === "partial_paid";
}

/** `payment_partial_amount` column stores remaining balance after partial payment(s). */
export function paymentRemainingFromMeta(meta) {
  if (meta?.payment_partial_amount == null || meta.payment_partial_amount === "") return null;
  const n = Number(meta.payment_partial_amount);
  return Number.isFinite(n) ? n : null;
}

/** Total received so far when DB stores remaining balance (partial paid). */
export function paymentReceivedFromOrderAndRemaining(orderValue, remaining) {
  const order = Number(orderValue) || 0;
  if (remaining == null || !Number.isFinite(Number(remaining)) || order <= 0) return null;
  const rem = Math.max(0, Number(remaining));
  const received = Math.round((order - rem) * 100) / 100;
  return received > 0 ? received : null;
}

/** Total amount paid so far (full order when Paid, else order − remaining for Partial paid). */
export function paymentAmountPaidFromMeta(orderValue, meta) {
  const order = Number(orderValue) || 0;
  if (order <= 0) return null;
  const ps = normalizePaymentStatus(meta?.payment_status);
  if (ps === "paid") return Math.round(order * 100) / 100;
  if (ps === "partial_paid") {
    return paymentReceivedFromOrderAndRemaining(order, paymentRemainingFromMeta(meta));
  }
  return null;
}

export function computeRemainingAfterPartialPayment(orderValue, currentRemaining, paidNow) {
  const paid = Number(paidNow);
  if (!Number.isFinite(paid) || paid <= 0) {
    return { ok: false, error: "Enter partial paid amount" };
  }
  const order = Math.max(0, Number(orderValue) || 0);
  const basis =
    currentRemaining != null && Number.isFinite(Number(currentRemaining))
      ? Math.max(0, Number(currentRemaining))
      : order;
  if (basis <= 0) {
    return { ok: false, error: "No balance left on this order" };
  }
  if (paid > basis + 0.009) {
    return { ok: false, error: `Amount cannot exceed remaining balance (₹${basis.toLocaleString("en-IN")})` };
  }
  const remaining = Math.max(0, Math.round((basis - paid) * 100) / 100);
  return { ok: true, remaining };
}

export function resolvePartialPaidRemainingForSave({
  orderValue,
  currentRemaining,
  partialPaidAmount,
  paymentStatus,
}) {
  const ps = normalizePaymentStatus(paymentStatus);
  if (ps !== "partial_paid") {
    return { remaining: null };
  }
  const result = computeRemainingAfterPartialPayment(orderValue, currentRemaining, partialPaidAmount);
  if (!result.ok) return result;
  return { remaining: result.remaining };
}

export function paymentStatusNeedsExpectedDate(status) {
  return normalizePaymentStatus(status) === "payment_under_process";
}

/** Model name, total quantity, order name for payment follow-up detail. */
export function summarizePaymentFollowupProduct(productLines = [], gemOrderId, linkCode) {
  const lines = Array.isArray(productLines) ? productLines : [];
  const modelName =
    lines
      .map((l) => String(l?.name || l?.productCode || "").trim())
      .filter(Boolean)
      .join(", ") || "—";
  const quantity = lines.length
    ? lines.reduce((sum, l) => sum + (Number(l?.quantity) || 0), 0)
    : null;
  const orderName = String(gemOrderId || "").trim() || String(linkCode || "").trim() || "—";
  return {
    model_name: modelName,
    quantity: quantity != null && quantity > 0 ? quantity : "—",
    order_name: orderName,
  };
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
      order_id VARCHAR(128) NULL,
      po_number VARCHAR(128) NULL,
      payment_status VARCHAR(64) NOT NULL DEFAULT 'pending',
      payment_partial_amount DECIMAL(15, 2) NULL,
      payment_expected_date DATE NULL,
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

  try {
    await conn.execute(
      `ALTER TABLE gem_payment_followup_meta MODIFY COLUMN payment_status VARCHAR(64) NOT NULL DEFAULT 'pending'`,
    );
    await conn.execute(
      `ALTER TABLE gem_payment_followup_meta ADD COLUMN IF NOT EXISTS payment_partial_amount DECIMAL(15, 2) NULL`,
    );
    await conn.execute(
      `ALTER TABLE gem_payment_followup_meta ADD COLUMN IF NOT EXISTS payment_expected_date DATE NULL`,
    );
    await conn.execute(
      `ALTER TABLE gem_payment_followup_meta ADD COLUMN IF NOT EXISTS next_followup_date DATE NULL`,
    );
    await conn.execute(
      `ALTER TABLE gem_payment_followup_meta ADD COLUMN IF NOT EXISTS order_id VARCHAR(128) NULL`,
    );
  } catch {
    /* non-MySQL 8+ */
  }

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
      call_type VARCHAR(32) NULL,
      next_followup_date DATE NULL,
      created_by VARCHAR(255) NULL,
      created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (followup_id),
      KEY idx_payment_followup_meta (meta_id)
    )
  `);

  try {
    await conn.execute(
      `ALTER TABLE gem_payment_followup_followups ADD COLUMN IF NOT EXISTS call_type VARCHAR(32) NULL`,
    );
    await conn.execute(
      `ALTER TABLE gem_payment_followup_followups ADD COLUMN IF NOT EXISTS next_followup_date DATE NULL`,
    );
  } catch {
    /* non-MySQL 8+ */
  }

  await ensureGemPaymentFollowupHistoryColumns(conn);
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