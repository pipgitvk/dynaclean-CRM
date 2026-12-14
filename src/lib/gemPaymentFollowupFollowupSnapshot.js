import { normalizePaymentStatus, paymentRemainingFromMeta } from "@/lib/gemPaymentFollowups";
import { pickGemCrmOrderId } from "@/lib/gemCrmOrderId";

export const PAYMENT_FOLLOWUP_HISTORY_COLUMNS = `
  payment_status VARCHAR(64) NULL,
  partial_paid_received DECIMAL(15, 2) NULL,
  payment_remaining DECIMAL(15, 2) NULL,
  gem_order_id VARCHAR(128) NULL
`;

export async function ensureGemPaymentFollowupHistoryColumns(conn) {
  for (const table of ["gem_payment_followup_followups", "bids_payment_followup"]) {
    try {
      await conn.execute(
        `ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS payment_status VARCHAR(64) NULL`,
      );
      await conn.execute(
        `ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS partial_paid_received DECIMAL(15, 2) NULL`,
      );
      await conn.execute(
        `ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS payment_remaining DECIMAL(15, 2) NULL`,
      );
      await conn.execute(
        `ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS gem_order_id VARCHAR(128) NULL`,
      );
    } catch {
      /* non-MySQL 8+ */
    }
  }
}

export function parsePartialPaidReceivedFromBody(body) {
  const raw = body?.partial_paid_received;
  if (raw === undefined || raw === null || raw === "") return null;
  const n = Number.parseFloat(raw);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100) / 100;
}

/** Snapshot payment fields on follow-up row from meta + optional received this visit. */
export function paymentFollowupSnapshotFromMeta(meta, partialPaidReceived, gemOrderId) {
  const payment_status = normalizePaymentStatus(meta?.payment_status);
  const payment_remaining = paymentRemainingFromMeta(meta);
  const received =
    partialPaidReceived != null && partialPaidReceived > 0 ? partialPaidReceived : null;
  const orderId =
    String(gemOrderId ?? pickGemCrmOrderId(meta) ?? "").trim() || null;
  return {
    payment_status,
    partial_paid_received: received,
    payment_remaining,
    gem_order_id: orderId,
  };
}