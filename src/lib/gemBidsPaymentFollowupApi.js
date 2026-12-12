import {
  appendGemSupportBidEmployeeFilter,
  gemSupportBidScopeForPayload,
} from "@/lib/gemCrmAuth";
import {
  BIDS_PAYMENT_FOLLOWUP_SUBMIT_STATUS,
  ensureBidsPaymentFollowupTables,
  isBidPaymentFollowupEligible,
} from "@/lib/gemBidsPaymentFollowup";

/** Load bid row if eligible for payment follow-up and visible to scope. */
export async function loadEligibleBidForPaymentFollowup(conn, bidId, payload) {
  const id = parseInt(bidId, 10);
  if (!Number.isFinite(id) || id <= 0) return null;

  const bidScope = await gemSupportBidScopeForPayload(payload);
  const conditions = ["b.bid_id = ?"];
  const params = [id];
  appendGemSupportBidEmployeeFilter(conditions, params, bidScope);

  const [rows] = await conn.execute(
    `SELECT b.bid_id, b.bid_number, b.gem_bid_no, b.bid_title, b.bid_submit_status,
            b.order_id, b.model_id, b.estimated_bid_value, b.bid_value,
            b.customer_id, b.dept_company, b.dept_client_name, b.dept_contact, b.dept_email,
            b.created_at,
            c.company AS customer_company,
            c.phone AS customer_phone,
            c.email AS customer_email,
            TRIM(CONCAT(COALESCE(c.first_name,''), ' ', COALESCE(c.last_name,''))) AS customer_contact_name
     FROM bids b
     LEFT JOIN customers c ON c.customer_id = b.customer_id
     WHERE ${conditions.join(" AND ")}
     LIMIT 1`,
    params,
  );

  const row = rows[0] || null;
  if (!row || !isBidPaymentFollowupEligible(row.bid_submit_status)) return null;
  return row;
}

export async function assertBidPaymentFollowupTables(conn) {
  await ensureBidsPaymentFollowupTables(conn);
}

export { BIDS_PAYMENT_FOLLOWUP_SUBMIT_STATUS };