import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { assertGemSupportApiAccess } from "@/lib/gemCrmAuth";
import {
  ensureBidsPaymentFollowupTables,
  getOrCreateBidsPaymentFollowupMetaId,
  PAYMENT_FOLLOWUP_CALL_TYPES,
  syncBidsPaymentMetaOrderIdFromBid,
} from "@/lib/gemBidsPaymentFollowup";
import { normalizePaymentFollowupCallType } from "@/lib/gemPaymentFollowups";
import { loadEligibleBidForPaymentFollowup } from "@/lib/gemBidsPaymentFollowupApi";
import {
  fetchNeworderPaymentRow,
  gemPaymentKeyFromNeworderStatus,
  neworderPaymentDisplayPayload,
} from "@/lib/gemPaymentFollowupNeworder";
import { pickGemCrmOrderId } from "@/lib/gemCrmOrderId";
import { paymentFollowupSnapshotFromMeta } from "@/lib/gemPaymentFollowupFollowupSnapshot";

export async function POST(req, { params }) {
  try {
    const auth = await assertGemSupportApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const payload = auth.payload;

    const resolved = await params;
    const bidId = parseInt(resolved.bid_id, 10);
    if (!bidId) {
      return NextResponse.json({ error: "Invalid bid id" }, { status: 400 });
    }

    const body = await req.json();
    const note = String(body.note || "").trim();

    const call_type = normalizePaymentFollowupCallType(body.call_type || body.call_status);
    if (!call_type || !PAYMENT_FOLLOWUP_CALL_TYPES.includes(call_type)) {
      return NextResponse.json({ error: "Call type is required (call, WhatsApp, or email)" }, { status: 400 });
    }
    const next_followup_date = body.next_followup_date
      ? String(body.next_followup_date).trim().slice(0, 10)
      : null;
    if (!next_followup_date) {
      return NextResponse.json({ error: "Next follow-up date is required" }, { status: 400 });
    }

    const conn = await getDbConnection();
    await ensureBidsPaymentFollowupTables(conn);

    const bidRow = await loadEligibleBidForPaymentFollowup(conn, bidId, payload);
    if (!bidRow) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const metaId = await getOrCreateBidsPaymentFollowupMetaId(conn, bidId, bidRow);
    const [metaRows] = await conn.execute(
      `SELECT * FROM bids_payment_followup_meta WHERE id = ? LIMIT 1`,
      [metaId],
    );
    let meta = metaRows[0] || {};
    meta = await syncBidsPaymentMetaOrderIdFromBid(conn, metaId, bidRow, meta);

    const l1OrderId = pickGemCrmOrderId(bidRow, meta);
    const neworderRow = l1OrderId ? await fetchNeworderPaymentRow(conn, l1OrderId) : null;
    const orderPay = neworderPaymentDisplayPayload(neworderRow);
    let snap;
    if (orderPay) {
      snap = {
        payment_status: gemPaymentKeyFromNeworderStatus(orderPay.order_payment_status),
        partial_paid_received: orderPay.order_payment_amount,
        payment_remaining: orderPay.order_payment_remaining,
        gem_order_id: l1OrderId,
      };
    } else {
      snap = paymentFollowupSnapshotFromMeta(meta, null, l1OrderId);
    }

    await conn.execute(
      `INSERT INTO bids_payment_followup (
         bid_id, note, call_type, next_followup_date, created_by,
         payment_status, partial_paid_received, payment_remaining, gem_order_id
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        bidId,
        note,
        call_type,
        next_followup_date,
        payload.username || null,
        snap.payment_status,
        snap.partial_paid_received,
        snap.payment_remaining,
        snap.gem_order_id,
      ],
    );

    await conn.execute(
      `UPDATE bids_payment_followup_meta SET next_followup_date = ? WHERE bid_id = ?`,
      [next_followup_date, bidId],
    );

    const [followups] = await conn.execute(
      `SELECT * FROM bids_payment_followup WHERE bid_id = ? ORDER BY created_at DESC`,
      [bidId],
    );

    return NextResponse.json({ success: true, data: followups });
  } catch (error) {
    console.error("[gem-crm/support/bids-payment-followups followups POST]", error);
    return NextResponse.json({ error: error.message || "Failed" }, { status: 500 });
  }
}