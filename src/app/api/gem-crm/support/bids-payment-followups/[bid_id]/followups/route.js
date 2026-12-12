import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { assertGemSupportApiAccess } from "@/lib/gemCrmAuth";
import {
  ensureBidsPaymentFollowupTables,
  getOrCreateBidsPaymentFollowupMetaId,
  PAYMENT_CALL_STATUSES,
} from "@/lib/gemBidsPaymentFollowup";
import { loadEligibleBidForPaymentFollowup } from "@/lib/gemBidsPaymentFollowupApi";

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
    if (!note) return NextResponse.json({ error: "Follow-up note is required" }, { status: 400 });

    let call_status = body.call_status ? String(body.call_status).toLowerCase() : null;
    if (call_status && !PAYMENT_CALL_STATUSES.includes(call_status)) {
      return NextResponse.json({ error: "Invalid call status" }, { status: 400 });
    }

    const conn = await getDbConnection();
    await ensureBidsPaymentFollowupTables(conn);

    const bidRow = await loadEligibleBidForPaymentFollowup(conn, bidId, payload);
    if (!bidRow) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    await getOrCreateBidsPaymentFollowupMetaId(conn, bidId);

    await conn.execute(
      `INSERT INTO bids_payment_followup (bid_id, note, call_status, created_by)
       VALUES (?, ?, ?, ?)`,
      [bidId, note, call_status, payload.username || null],
    );

    if (call_status) {
      await conn.execute(`UPDATE bids_payment_followup_meta SET call_status = ? WHERE bid_id = ?`, [
        call_status,
        bidId,
      ]);
    }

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