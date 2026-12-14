import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import {
  assertGemSupportApiAccess,
  appendGemSupportL1CreatedByFilter,
  gemSupportBidScopeForPayload,
  isGemSupportSeeAllRole,
} from "@/lib/gemCrmAuth";

function whereAnd(parts) {
  return parts.length ? `WHERE ${parts.join(" AND ")}` : "";
}

const STATS_TTL_MS = 20_000;
const statsCacheByKey = new Map();

const amountExpr = "COALESCE(bid_value, estimated_bid_value)";

async function loadSupportStats(conn, bidScope, l1Scope) {
  const bidWhereParts = [];
  const bidParams = [];
  if (bidScope?.restrict) {
    if (bidScope.noAccess) {
      bidWhereParts.push("1=0");
    } else {
      const ownerIds =
        bidScope.ownerIds?.length > 0
          ? bidScope.ownerIds
          : [bidScope.empId].filter((id) => id != null);
      if (!ownerIds.length) {
        bidWhereParts.push("1=0");
      } else {
        const ph = ownerIds.map(() => "?").join(", ");
        bidWhereParts.push(
          `(assigned_employee_id IN (${ph}) OR created_by IN (${ph}))`,
        );
        bidParams.push(...ownerIds, ...ownerIds);
      }
    }
  }
  const bidWhereSql = bidWhereParts.length ? `WHERE ${bidWhereParts.join(" AND ")}` : "";

  const [[bidAgg]] = await conn.execute(
    `
    SELECT
      COUNT(*) AS all_count,
      COALESCE(SUM(${amountExpr}), 0) AS all_amount,
      SUM(CASE WHEN LOWER(TRIM(bid_status)) = 'won' THEN 1 ELSE 0 END) AS won_count,
      COALESCE(SUM(CASE WHEN LOWER(TRIM(bid_status)) = 'won' THEN ${amountExpr} ELSE 0 END), 0) AS won_amount,
      SUM(CASE WHEN LOWER(TRIM(bid_status)) = 'lost' THEN 1 ELSE 0 END) AS lost_count,
      COALESCE(SUM(CASE WHEN LOWER(TRIM(bid_status)) = 'lost' THEN ${amountExpr} ELSE 0 END), 0) AS lost_amount,
      SUM(CASE WHEN LOWER(TRIM(COALESCE(bid_status, ''))) = 'cancelled' THEN 1 ELSE 0 END) AS cancelled_count,
      COALESCE(SUM(CASE WHEN LOWER(TRIM(COALESCE(bid_status, ''))) = 'cancelled' THEN ${amountExpr} ELSE 0 END), 0) AS cancelled_amount,
      SUM(
        CASE
          WHEN LOWER(TRIM(COALESCE(bid_submit_status, ''))) = 'order_confirmed' THEN 1
          ELSE 0
        END
      ) AS order_confirmed_count,
      COALESCE(
        SUM(
          CASE
            WHEN LOWER(TRIM(COALESCE(bid_submit_status, ''))) = 'order_confirmed' THEN ${amountExpr}
            ELSE 0
          END
        ),
        0
      ) AS order_confirmed_amount
    FROM bids
    ${bidWhereSql}
  `,
    bidParams,
  );

  const salesL1Parts = [];
  const salesL1Params = [];
  appendGemSupportL1CreatedByFilter(salesL1Parts, salesL1Params, l1Scope, "");
  const salesL1Where = whereAnd(salesL1Parts);

  const directL1Parts = [];
  const directL1Params = [];
  appendGemSupportL1CreatedByFilter(directL1Parts, directL1Params, l1Scope, "");
  const directL1Where = whereAnd(directL1Parts);

  const l1Promise = conn
    .execute(
      `SELECT COUNT(*) AS c, COALESCE(SUM(l1_order_value), 0) AS v FROM gem_sales_l1_links ${salesL1Where}`,
      salesL1Params,
    )
    .then(([rows]) => rows?.[0] || { c: 0, v: 0 })
    .catch(() => ({ c: 0, v: 0 }));

  const directPromise = conn
    .execute(
      `SELECT COUNT(*) AS c, COALESCE(SUM(order_value), 0) AS v FROM gem_direct_l1_links ${directL1Where}`,
      directL1Params,
    )
    .then(([rows]) => rows?.[0] || { c: 0, v: 0 })
    .catch(() => ({ c: 0, v: 0 }));

  const salesWonParts = ["LOWER(TRIM(status)) IN ('won', 'converted')"];
  const salesWonParams = [];
  appendGemSupportL1CreatedByFilter(salesWonParts, salesWonParams, l1Scope, "");

  const directWonParts = ["LOWER(TRIM(status)) = 'won'"];
  const directWonParams = [];
  appendGemSupportL1CreatedByFilter(directWonParts, directWonParams, l1Scope, "");

  const paymentPromise = Promise.all([
    conn
      .execute(
        `SELECT COUNT(*) AS c, COALESCE(SUM(l1_order_value), 0) AS v
        FROM gem_sales_l1_links ${whereAnd(salesWonParts)}`,
        salesWonParams,
      )
      .then(([rows]) => rows?.[0] || { c: 0, v: 0 })
      .catch(() => ({ c: 0, v: 0 })),
    conn
      .execute(
        `SELECT COUNT(*) AS c, COALESCE(SUM(order_value), 0) AS v
        FROM gem_direct_l1_links ${whereAnd(directWonParts)}`,
        directWonParams,
      )
      .then(([rows]) => rows?.[0] || { c: 0, v: 0 })
      .catch(() => ({ c: 0, v: 0 })),
  ]).then(([salesWon, directWon]) => ({
    count: (Number(salesWon.c) || 0) + (Number(directWon.c) || 0),
    value: (parseFloat(salesWon.v) || 0) + (parseFloat(directWon.v) || 0),
  }));

  const [l1Row, directRow, paymentL1] = await Promise.all([
    l1Promise,
    directPromise,
    paymentPromise,
  ]);

  const bidsPaymentCount = Number(bidAgg?.order_confirmed_count) || 0;
  const bidsPaymentAmount = parseFloat(bidAgg?.order_confirmed_amount) || 0;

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
    paymentFollowupCount: paymentL1.count + bidsPaymentCount,
    paymentFollowupValue: paymentL1.value + bidsPaymentAmount,
    bidsOrderConfirmedCount: Number(bidAgg?.order_confirmed_count) || 0,
    bidsOrderConfirmedAmount: parseFloat(bidAgg?.order_confirmed_amount) || 0,
  };
}

/** GEM Support hub KPIs — cached briefly; no DDL on read path. */
export async function GET() {
  try {
    const auth = await assertGemSupportApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const role = auth.payload?.role ?? auth.payload?.userRole;
    const bidScope = await gemSupportBidScopeForPayload(auth.payload);
    const cacheKey = isGemSupportSeeAllRole(role)
      ? "all"
      : bidScope.noAccess
        ? "none"
        : `emp:${(bidScope.ownerIds || [bidScope.empId]).filter(Boolean).sort().join(",")}`;

    const now = Date.now();
    const cached = statsCacheByKey.get(cacheKey);
    if (cached?.data && now - cached.at < STATS_TTL_MS) {
      return NextResponse.json({ success: true, data: cached.data, cached: true });
    }

    const conn = await getDbConnection();
    const data = await loadSupportStats(conn, bidScope, bidScope);
    statsCacheByKey.set(cacheKey, { at: now, data });

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("[gem-crm/support/stats]", error);
    return NextResponse.json(
      { error: error.message || "Failed to load stats", success: false },
      { status: 500 },
    );
  }
}