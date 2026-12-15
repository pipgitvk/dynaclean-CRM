import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { countActiveBidsWithBidNumber } from "@/lib/gemSupportSubmissionManage";

// GET - Check if bid number already exists (RM-rejected bids do not block re-use)
export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const bidNumber = searchParams.get("bid_number");
    const excludeBidId = searchParams.get("exclude_bid_id");

    if (!bidNumber || bidNumber.trim() === "") {
      return NextResponse.json(
        { error: "Bid number is required" },
        { status: 400 },
      );
    }

    const conn = await getDbConnection();
    const activeCount = await countActiveBidsWithBidNumber(conn, bidNumber, {
      excludeBidId,
    });
    const exists = activeCount > 0;

    console.log(
      `[Bid Duplicate Check] bid_number: "${bidNumber}", exists: ${exists}, activeCount: ${activeCount}`,
    );

    return NextResponse.json({
      exists,
      message: exists
        ? `Bid number "${bidNumber}" already exists in the system`
        : `Bid number "${bidNumber}" is available`,
    });
  } catch (error) {
    console.error("Error checking bid number:", error);
    return NextResponse.json(
      { error: "Failed to check bid number", detail: error.message },
      { status: 500 },
    );
  }
}