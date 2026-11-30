import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { isSuperAdminRole } from "@/lib/roleKeyUtils";
import { ensureGemSalesL1LinksTables } from "@/lib/gemSalesL1Links";
import { ensureGemDirectL1LinksTables } from "@/lib/gemDirectL1Links";

/** SUPERADMIN overview for GEM Support. */
export async function GET() {
  try {
    const payload = await getSessionPayload();
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!isSuperAdminRole(payload.role)) {
      return NextResponse.json({ error: "Forbidden — SUPERADMIN only" }, { status: 403 });
    }

    const conn = await getDbConnection();

    const amountExpr = "COALESCE(bid_value, estimated_bid_value)";

    const [allRows] = await conn.execute(`
      SELECT
        COUNT(*) AS total_count,
        COALESCE(SUM(${amountExpr}), 0) AS total_amount
      FROM bids
    `);

    const [submissionRows] = await conn.execute(`
      SELECT
        COUNT(*) AS submission_count,
        COALESCE(SUM(${amountExpr}), 0) AS submission_amount
      FROM bids
    `);

    const [wonRows] = await conn.execute(`
      SELECT COUNT(*) AS won_count
      FROM bids
      WHERE LOWER(TRIM(bid_status)) = 'won'
    `);

    let orderWonCount = 0;
    let orderWonAmount = 0;
  try {
      const [wonBidsOrders] = await conn.execute(`
        SELECT order_id
        FROM bids
        WHERE LOWER(TRIM(bid_status)) = 'won'
          AND order_id IS NOT NULL
          AND TRIM(order_id) != ''
      `);

      if (wonBidsOrders.length > 0) {
        const orderIds = wonBidsOrders.map((b) => b.order_id);
        const placeholders = orderIds.map(() => "?").join(",");
        const [orderResult] = await conn.execute(
          `SELECT COUNT(*) AS order_count, COALESCE(SUM(totalamt), 0) AS order_amount
           FROM neworder
           WHERE order_id IN (${placeholders})`,
          orderIds,
        );
        orderWonCount = Number(orderResult[0]?.order_count) || 0;
        orderWonAmount = parseFloat(orderResult[0]?.order_amount) || 0;
      }

      if (orderWonAmount === 0) {
        const [wonValue] = await conn.execute(`
          SELECT COALESCE(SUM(estimated_bid_value), 0) AS total
          FROM bids
          WHERE LOWER(TRIM(bid_status)) = 'won'
        `);
        orderWonAmount = parseFloat(wonValue[0]?.total) || 0;
      }
    } catch (e) {
      console.warn("[gem-crm/support/stats] order won:", e?.message);
    }

    const wonCount = Number(wonRows[0]?.won_count) || 0;
    if (orderWonCount === 0 && wonCount > 0) {
      orderWonCount = wonCount;
    }

    const [lostRows] = await conn.execute(`
      SELECT
        COUNT(*) AS lost_count,
        COALESCE(SUM(${amountExpr}), 0) AS lost_amount
      FROM bids
      WHERE LOWER(TRIM(bid_status)) = 'lost'
    `);

    const [cancelledRows] = await conn.execute(`
      SELECT
        COUNT(*) AS cancelled_count,
        COALESCE(SUM(${amountExpr}), 0) AS cancelled_amount
      FROM bids
      WHERE LOWER(TRIM(COALESCE(bid_status, ''))) = 'cancelled'
    `);

    let l1LinksCount = 0;
    let l1LinksValue = 0;
    let directL1LinksCount = 0;
    let directL1LinksValue = 0;
    try {
      await ensureGemSalesL1LinksTables(conn);
      const [l1Rows] = await conn.execute(`
        SELECT COUNT(*) AS c, COALESCE(SUM(l1_order_value), 0) AS v FROM gem_sales_l1_links
      `);
      l1LinksCount = Number(l1Rows[0]?.c) || 0;
      l1LinksValue = parseFloat(l1Rows[0]?.v) || 0;
    } catch (e) {
      console.warn("[gem-crm/support/stats] L1 links:", e?.message);
    }

    try {
      await ensureGemDirectL1LinksTables(conn);
      const [directRows] = await conn.execute(`
        SELECT COUNT(*) AS c, COALESCE(SUM(order_value), 0) AS v FROM gem_direct_l1_links
      `);
      directL1LinksCount = Number(directRows[0]?.c) || 0;
      directL1LinksValue = parseFloat(directRows[0]?.v) || 0;
    } catch (e) {
      console.warn("[gem-crm/support/stats] direct L1 links:", e?.message);
    }

    let paymentFollowupCount = 0;
    let paymentFollowupValue = 0;
    try {
      const [salesWon] = await conn.execute(`
        SELECT COUNT(*) AS c, COALESCE(SUM(l1_order_value), 0) AS v
        FROM gem_sales_l1_links WHERE LOWER(TRIM(status)) IN ('won', 'converted')
      `);
      const [directWon] = await conn.execute(`
        SELECT COUNT(*) AS c, COALESCE(SUM(order_value), 0) AS v
        FROM gem_direct_l1_links WHERE LOWER(TRIM(status)) = 'won'
      `);
      paymentFollowupCount =
        (Number(salesWon[0]?.c) || 0) + (Number(directWon[0]?.c) || 0);
      paymentFollowupValue =
        (parseFloat(salesWon[0]?.v) || 0) + (parseFloat(directWon[0]?.v) || 0);
    } catch (e) {
      console.warn("[gem-crm/support/stats] payment follow-ups:", e?.message);
    }

    return NextResponse.json({
      success: true,
      data: {
        allBidsCount: Number(allRows[0]?.total_count) || 0,
        allBidsAmount: parseFloat(allRows[0]?.total_amount) || 0,
        totalBidsSubmission: Number(submissionRows[0]?.submission_count) || 0,
        totalBidsSubmissionAmount: parseFloat(submissionRows[0]?.submission_amount) || 0,
        orderWonCount,
        orderWonAmount,
        lostBidCount: Number(lostRows[0]?.lost_count) || 0,
        lostBidAmount: parseFloat(lostRows[0]?.lost_amount) || 0,
        cancelledBidCount: Number(cancelledRows[0]?.cancelled_count) || 0,
        cancelledBidAmount: parseFloat(cancelledRows[0]?.cancelled_amount) || 0,
        l1LinksCount,
        l1LinksValue,
        directL1LinksCount,
        directL1LinksValue,
        paymentFollowupCount,
        paymentFollowupValue,
      },
    });
  } catch (error) {
    console.error("[gem-crm/support/stats]", error);
    return NextResponse.json(
      { error: error.message || "Failed to load stats", success: false },
      { status: 500 },
    );
  }
}