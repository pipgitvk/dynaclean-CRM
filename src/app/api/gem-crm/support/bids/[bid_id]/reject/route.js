import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { rejectGemSupportSubmission } from "@/lib/gemSupportSubmissionManage";

export async function POST(req, { params }) {
  try {
    const payload = await getSessionPayload();
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized", success: false }, { status: 401 });
    }

    const resolved = await params;
    const bidId = Number(resolved?.bid_id);
    if (!Number.isFinite(bidId) || bidId <= 0) {
      return NextResponse.json({ error: "Invalid bid id", success: false }, { status: 400 });
    }

    let body = {};
    try {
      body = await req.json();
    } catch {
      body = {};
    }
    const remark = body?.remark ?? body?.note ?? "";

    const conn = await getDbConnection();
    const result = await rejectGemSupportSubmission(conn, {
      bidId,
      payload,
      remark,
    });

    if (result.notFound) {
      return NextResponse.json({ error: "Bid not found", success: false }, { status: 404 });
    }
    if (result.forbidden) {
      return NextResponse.json(
        { error: "You cannot reject this submission.", success: false },
        { status: 403 },
      );
    }
    if (result.alreadyRejected) {
      return NextResponse.json(
        { error: "This bid was already rejected.", success: false },
        { status: 409 },
      );
    }

    return NextResponse.json({ success: true, bid_id: bidId });
  } catch (err) {
    console.error("[gem-crm/support/bids/reject]", err);
    return NextResponse.json(
      { error: err.message || "Server error", success: false },
      { status: 500 },
    );
  }
}