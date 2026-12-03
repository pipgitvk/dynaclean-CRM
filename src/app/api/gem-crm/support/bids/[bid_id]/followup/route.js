import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { assertGemSupportApiAccess } from "@/lib/gemCrmAuth";
import { ensureGemBidFollowupsTables } from "@/lib/gemBidFollowups";

/** Bid summary + follow-up history for GEM Support follow page (SUPERADMIN). */
export async function GET(_req, { params }) {
  try {
    const auth = await assertGemSupportApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const payload = auth.payload;

    const resolved = await params;
    const bidId = parseInt(resolved.bid_id, 10);
    if (!bidId) return NextResponse.json({ error: "Invalid bid id" }, { status: 400 });

    const conn = await getDbConnection();
    await ensureGemBidFollowupsTables(conn);

    const [bidRows] = await conn.execute(
      `SELECT
        b.bid_id,
        b.bid_number,
        b.gem_bid_no,
        b.bid_title,
        b.bid_status,
        b.bid_submit_status,
        b.call_status,
        b.next_followup_date,
        b.bid_value,
        b.estimated_bid_value,
        b.bid_open_date,
        b.customer_id,
        b.dept_company,
        b.dept_client_name,
        b.dept_contact,
        b.dept_email,
        b.model_id,
        b.financial_our_position,
        b.financial_our_price,
        b.financial_l1_name,
        b.financial_l1_price,
        b.financial_l2_name,
        b.financial_l2_price,
        b.financial_l3_name,
        b.financial_l3_price,
        b.created_at,
        c.company AS customer_company,
        c.phone AS customer_phone,
        c.email AS customer_email,
        TRIM(CONCAT(COALESCE(c.first_name,''), ' ', COALESCE(c.last_name,''))) AS customer_contact_name
       FROM bids b
       LEFT JOIN customers c ON c.customer_id = b.customer_id
       WHERE b.bid_id = ?
       LIMIT 1`,
      [bidId],
    );

    if (!bidRows.length) {
      return NextResponse.json({ error: "Bid not found" }, { status: 404 });
    }

    const [followups] = await conn.execute(
      `SELECT * FROM gem_bid_followups WHERE bid_id = ? ORDER BY created_at DESC`,
      [bidId],
    );

    const bid = bidRows[0];
    const company =
      bid.dept_company?.trim() || bid.customer_company?.trim() || null;
    const client = bid.dept_client_name?.trim() || bid.customer_contact_name?.trim() || null;

    return NextResponse.json({
      success: true,
      data: {
        ...bid,
        display_bid_no: bid.bid_number?.trim() || bid.gem_bid_no?.trim() || `#${bidId}`,
        department: {
          company,
          client_name: client,
          contact: bid.dept_contact?.trim() || bid.customer_phone?.trim() || null,
          email: bid.dept_email?.trim() || bid.customer_email?.trim() || null,
          customer_id: bid.customer_id,
        },
        followups,
      },
    });
  } catch (error) {
    console.error("[gem-crm/support/bids followup GET]", error);
    return NextResponse.json(
      { error: error.message || "Failed to load follow-up", success: false },
      { status: 500 },
    );
  }
}