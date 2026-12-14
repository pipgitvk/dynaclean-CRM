import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { assertGemSupportApiAccess } from "@/lib/gemCrmAuth";
import { searchNeworderOrders } from "@/lib/gemPaymentFollowupNeworder";

/** Search CRM neworder rows for manual order_id on L1 / payment follow-up. */
export async function GET(req) {
  try {
    const auth = await assertGemSupportApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim();
    const limit = parseInt(searchParams.get("limit"), 10) || 12;
    if (!q) {
      return NextResponse.json({ success: true, data: [] });
    }

    const conn = await getDbConnection();
    const data = await searchNeworderOrders(conn, q, limit);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("[gem-crm/support/neworder-orders/search GET]", error);
    return NextResponse.json(
      { error: error.message || "Search failed", success: false },
      { status: 500 },
    );
  }
}