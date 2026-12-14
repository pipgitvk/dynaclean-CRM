import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { assertGemSupportApiAccess } from "@/lib/gemCrmAuth";
import {
  fetchNeworderOrderLinkPreview,
  fetchNeworderPaymentRow,
  neworderPaymentDisplayPayload,
} from "@/lib/gemPaymentFollowupNeworder";

/** Read-only payment amount + status from CRM neworder (GEM payment / L1 follow-ups). */
export async function GET(req) {
  try {
    const auth = await assertGemSupportApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const orderId = (new URL(req.url).searchParams.get("order_id") || "").trim();
    if (!orderId) {
      return NextResponse.json({ error: "order_id is required" }, { status: 400 });
    }

    const conn = await getDbConnection();
    const row = await fetchNeworderPaymentRow(conn, orderId);
    const pay = neworderPaymentDisplayPayload(row);
    const link = await fetchNeworderOrderLinkPreview(conn, orderId);
    const data = pay || link ? { ...(pay || {}), ...(link || {}) } : null;

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("[gem-crm/support/neworder-payment GET]", error);
    return NextResponse.json(
      { error: error.message || "Failed", success: false },
      { status: 500 },
    );
  }
}