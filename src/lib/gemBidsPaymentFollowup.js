import { PAYMENT_CALL_STATUSES, PAYMENT_STATUSES, DISPATCH_STATUSES } from "@/lib/gemPaymentFollowups";
import { normalizeBidSubmitStatus } from "@/lib/gemBidSubmitStatus";

export { PAYMENT_CALL_STATUSES, PAYMENT_STATUSES, DISPATCH_STATUSES };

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
      payment_status ENUM('received', 'pending', 'overdue') NOT NULL DEFAULT 'pending',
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

  await conn.execute(`
    CREATE TABLE IF NOT EXISTS bids_payment_followup (
      followup_id INT NOT NULL AUTO_INCREMENT,
      bid_id INT NOT NULL,
      note TEXT NULL,
      call_status ENUM('call', 'message', 'mail', 'google_meet') NULL,
      created_by VARCHAR(255) NULL,
      created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (followup_id),
      KEY idx_bids_payment_followup_bid (bid_id)
    )
  `);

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

export async function getOrCreateBidsPaymentFollowupMetaId(conn, bidId) {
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