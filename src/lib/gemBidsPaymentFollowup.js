import {
  PAYMENT_CALL_STATUSES,
  PAYMENT_FOLLOWUP_CALL_TYPES,
  PAYMENT_STATUSES,
  DISPATCH_STATUSES,
} from "@/lib/gemPaymentFollowups";
import { normalizeBidSubmitStatus } from "@/lib/gemBidSubmitStatus";
import { ensureGemPaymentFollowupHistoryColumns } from "@/lib/gemPaymentFollowupFollowupSnapshot";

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

/** Default GEM order id from `bids.bid_number` (then gem_bid_no, then bid_id). */
export function bidsPaymentFollowupDefaultGemOrderId(bidRow) {
  const bidNumber = String(bidRow?.bid_number ?? "").trim();
  if (bidNumber) return bidNumber;
  const gemBidNo = String(bidRow?.gem_bid_no ?? "").trim();
  if (gemBidNo) return gemBidNo;
  return String(bidRow?.bid_id ?? "").trim();
}

export function bidsPaymentFollowupGemOrderId(bidRow, meta) {
  const fromMeta = String(meta?.gem_order_id ?? "").trim();
  if (fromMeta) return fromMeta;
  return bidsPaymentFollowupDefaultGemOrderId(bidRow);
}

export async function ensureBidsPaymentFollowupGemOrderId(conn, bidRow, metaId) {
  const desired = bidsPaymentFollowupDefaultGemOrderId(bidRow);
  const [rows] = await conn.execute(
    `SELECT gem_order_id FROM bids_payment_followup_meta WHERE id = ? LIMIT 1`,
    [metaId],
  );
  const current = String(rows[0]?.gem_order_id ?? "").trim();
  const legacyBidIdOnly =
    current && bidRow?.bid_id != null && current === String(bidRow.bid_id);
  if (current && !legacyBidIdOnly && current !== desired) return current;
  if (!current || legacyBidIdOnly || current !== desired) {
    await conn.execute(`UPDATE bids_payment_followup_meta SET gem_order_id = ? WHERE id = ?`, [
      desired,
      metaId,
    ]);
    return desired;
  }
  return current || desired;
}

export async function getOrCreateBidsPaymentFollowupMetaId(conn, bidId, bidRow) {
  const [existing] = await conn.execute(
    `SELECT id FROM bids_payment_followup_meta WHERE bid_id = ? LIMIT 1`,
    [bidId],
  );
  if (existing.length) return existing[0].id;

  let row = bidRow;
  if (!row) {
    const [bidRows] = await conn.execute(
      `SELECT bid_id, bid_number, gem_bid_no FROM bids WHERE bid_id = ? LIMIT 1`,
      [bidId],
    );
    row = bidRows[0] || { bid_id: bidId };
  }
  const gemOrderId = bidsPaymentFollowupDefaultGemOrderId(row);
  const [result] = await conn.execute(
    `INSERT INTO bids_payment_followup_meta (bid_id, gem_order_id) VALUES (?, ?)`,
    [bidId, gemOrderId],
  );
  return result.insertId;
}