import {
  PAYMENT_CALL_STATUSES,
  PAYMENT_FOLLOWUP_CALL_TYPES,
  PAYMENT_STATUSES,
  DISPATCH_STATUSES,
} from "@/lib/gemPaymentFollowups";
import { normalizeBidSubmitStatus } from "@/lib/gemBidSubmitStatus";
import { ensureGemPaymentFollowupHistoryColumns } from "@/lib/gemPaymentFollowupFollowupSnapshot";
import { pickGemCrmOrderId } from "@/lib/gemCrmOrderId";

export { PAYMENT_CALL_STATUSES, PAYMENT_FOLLOWUP_CALL_TYPES, PAYMENT_STATUSES, DISPATCH_STATUSES };

export const BIDS_PAYMENT_FOLLOWUP_SUBMIT_STATUS = "order_confirmed";

export function isBidPaymentFollowupEligible(bidSubmitStatus) {
  return normalizeBidSubmitStatus(bidSubmitStatus) === BIDS_PAYMENT_FOLLOWUP_SUBMIT_STATUS;
}

export async function ensureBidsPaymentFollowupTables(conn) {
  await conn.execute(`
    CREATE TABLE IF NOT EXISTS bids_payment_followup_meta (
      id INT NOT NULL AUTO_INCREMENT,
      bid_id INT NOT NULL,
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
      UNIQUE KEY uq_bids_payment_followup_bid (bid_id),
      KEY idx_bids_payment_followup_payment (payment_status),
      KEY idx_bids_payment_followup_dispatch (dispatch_status)
    )
  `);

  try {
    await conn.execute(
      `ALTER TABLE bids_payment_followup_meta MODIFY COLUMN payment_status VARCHAR(64) NOT NULL DEFAULT 'pending'`,
    );
    await conn.execute(
      `ALTER TABLE bids_payment_followup_meta ADD COLUMN IF NOT EXISTS payment_partial_amount DECIMAL(15, 2) NULL`,
    );
    await conn.execute(
      `ALTER TABLE bids_payment_followup_meta ADD COLUMN IF NOT EXISTS payment_expected_date DATE NULL`,
    );
    await conn.execute(
      `ALTER TABLE bids_payment_followup_meta ADD COLUMN IF NOT EXISTS next_followup_date DATE NULL`,
    );
    await conn.execute(
      `ALTER TABLE bids_payment_followup_meta ADD COLUMN IF NOT EXISTS order_id VARCHAR(128) NULL`,
    );
  } catch {
    /* non-MySQL 8+ */
  }

  await conn.execute(`
    CREATE TABLE IF NOT EXISTS bids_payment_followup (
      followup_id INT NOT NULL AUTO_INCREMENT,
      bid_id INT NOT NULL,
      note TEXT NULL,
      call_status ENUM('call', 'message', 'mail', 'google_meet') NULL,
      call_type VARCHAR(32) NULL,
      next_followup_date DATE NULL,
      created_by VARCHAR(255) NULL,
      created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (followup_id),
      KEY idx_bids_payment_followup_bid (bid_id)
    )
  `);

  try {
    await conn.execute(
      `ALTER TABLE bids_payment_followup ADD COLUMN IF NOT EXISTS call_type VARCHAR(32) NULL`,
    );
    await conn.execute(
      `ALTER TABLE bids_payment_followup ADD COLUMN IF NOT EXISTS next_followup_date DATE NULL`,
    );
  } catch {
    /* non-MySQL 8+ */
  }

  await ensureGemPaymentFollowupHistoryColumns(conn);

  await conn.execute(`
    CREATE TABLE IF NOT EXISTS bids_payment_followup_documents (
      document_id INT NOT NULL AUTO_INCREMENT,
      bid_id INT NOT NULL,
      document_name VARCHAR(255) NULL,
      file_url TEXT NULL,
      uploaded_by VARCHAR(255) NULL,
      created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (document_id),
      KEY idx_bids_payment_followup_doc_bid (bid_id)
    )
  `);
}

export function bidsPaymentFollowupOrderId(bidRow, meta) {
  return pickGemCrmOrderId(bidRow, meta);
}

/** Keep payment meta `order_id` in sync with bids.order_id (set on Order confirmed follow-up). */
export async function syncBidsPaymentMetaOrderIdFromBid(conn, metaId, bidRow, meta) {
  const fromBid = pickGemCrmOrderId(bidRow);
  if (!fromBid) return meta;
  const onMeta = pickGemCrmOrderId(meta);
  if (fromBid === onMeta) return meta;
  await conn.execute(`UPDATE bids_payment_followup_meta SET order_id = ? WHERE id = ?`, [
    fromBid,
    metaId,
  ]);
  return { ...meta, order_id: fromBid };
}

export async function getOrCreateBidsPaymentFollowupMetaId(conn, bidId, bidRow) {
  const [existing] = await conn.execute(
    `SELECT id FROM bids_payment_followup_meta WHERE bid_id = ? LIMIT 1`,
    [bidId],
  );
  if (existing.length) return existing[0].id;

  const [result] = await conn.execute(
    `INSERT INTO bids_payment_followup_meta (bid_id) VALUES (?)`,
    [bidId],
  );
  return result.insertId;
}