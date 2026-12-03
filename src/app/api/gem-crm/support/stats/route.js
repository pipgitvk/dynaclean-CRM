import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { assertGemSupportApiAccess } from "@/lib/gemCrmAuth";

const STATS_TTL_MS = 20_000;
let statsCache = { at: 0, data: null };

const amountExpr = "COALESCE(bid_value, estimated_bid_value)";

async function loadSupportStats(conn) {
  const [[bidAgg]] = await conn.execute(`
    SELECT
      COUNT(*) AS all_count,
      COALESCE(SUM(${amountExpr}), 0) AS all_amount,
      SUM(CASE WHEN LOWER(TRIM(bid_status)) = 'won' THEN 1 ELSE 0 END) AS won_count,
      COALESCE(SUM(CASE WHEN LOWER(TRIM(bid_status)) = 'won' THEN ${amountExpr} ELSE 0 END), 0) AS won_amount,
      SUM(CASE WHEN LOWER(TRIM(bid_status)) = 'lost' THEN 1 ELSE 0 END) AS lost_count,
      COALESCE(SUM(CASE WHEN LOWER(TRIM(bid_status)) = 'lost' THEN ${amountExpr} ELSE 0 END), 0) AS lost_amount,
      SUM(CASE WHEN LOWER(TRIM(COALESCE(bid_status, ''))) = 'cancelled' THEN 1 ELSE 0 END) AS cancelled_count,
      COALESCE(SUM(CASE WHEN LOWER(TRIM(COALESCE(bid_status, ''))) = 'cancelled' THEN ${amountExpr} ELSE 0 END), 0) AS cancelled_amount
    FROM bids
  `);

  const l1Promise = conn
    .execute(
      `SELECT COUNT(*) AS c, COALESCE(SUM(l1_order_value), 0) AS v FROM gem_sales_l1_links`,
    )
    .then(([rows]) => rows?.[0] || { c: 0, v: 0 })
    .catch(() => ({ c: 0, v: 0 }));

  const directPromise = conn
    .execute(
      `SELECT COUNT(*) AS c, COALESCE(SUM(order_value), 0) AS v FROM gem_direct_l1_links`,
    )
    .then(([rows]) => rows?.[0] || { c: 0, v: 0 })
    .catch(() => ({ c: 0, v: 0 }));

  const paymentPromise = Promise.all([
    conn
      .execute(`
        SELECT COUNT(*) AS c, COALESCE(SUM(l1_order_value), 0) AS v
        FROM gem_sales_l1_links WHERE LOWER(TRIM(status)) IN ('won', 'converted')
      `)
      .then(([rows]) => rows?.[0] || { c: 0, v: 0 })
      .catch(() => ({ c: 0, v: 0 })),
    conn
      .execute(`
        SELECT COUNT(*) AS c, COALESCE(SUM(order_value), 0) AS v
        FROM gem_direct_l1_links WHERE LOWER(TRIM(status)) = 'won'
      `)
      .then(([rows]) => rows?.[0] || { c: 0, v: 0 })
      .catch(() => ({ c: 0, v: 0 })),
  ]).then(([salesWon, directWon]) => ({
    count: (Number(salesWon.c) || 0) + (Number(directWon.c) || 0),
    value: (parseFloat(salesWon.v) || 0) + (parseFloat(directWon.v) || 0),
  }));

  const [l1Row, directRow, payment] = await Promise.all([
    l1Promise,
    directPromise,
    paymentPromise,
  ]);

  return {
    allBidsCount: Number(bidAgg?.all_count) || 0,
    allBidsAmount: parseFloat(bidAgg?.all_amount) || 0,
    totalBidsSubmission: Number(bidAgg?.all_count) || 0,
    totalBidsSubmissionAmount: parseFloat(bidAgg?.all_amount) || 0,
    orderWonCount: Number(bidAgg?.won_count) || 0,
    orderWonAmount: parseFloat(bidAgg?.won_amount) || 0,
    lostBidCount: Number(bidAgg?.lost_count) || 0,
    lostBidAmount: parseFloat(bidAgg?.lost_amount) || 0,
    cancelledBidCount: Number(bidAgg?.cancelled_count) || 0,
    cancelledBidAmount: parseFloat(bidAgg?.cancelled_amount) || 0,
    l1LinksCount: Number(l1Row.c) || 0,
    l1LinksValue: parseFloat(l1Row.v) || 0,
    directL1LinksCount: Number(directRow.c) || 0,
    directL1LinksValue: parseFloat(directRow.v) || 0,
    paymentFollowupCount: payment.count,
    paymentFollowupValue: payment.value,
  };
}

/** GEM Support hub KPIs — cached briefly; no DDL on read path. */
export async function GET() {
  try {
    const auth = await assertGemSupportApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const now = Date.now();
    if (statsCache.data && now - statsCache.at < STATS_TTL_MS) {
      return NextResponse.json({ success: true, data: statsCache.data, cached: true });
    }

    const conn = await getDbConnection();
    const data = await loadSupportStats(conn);
    statsCache = { at: now, data };

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("[gem-crm/support/stats]", error);
    return NextResponse.json(
      { error: error.message || "Failed to load stats", success: false },
      { status: 500 },
    );
  }
}