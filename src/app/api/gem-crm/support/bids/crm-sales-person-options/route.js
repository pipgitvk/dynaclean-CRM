import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import {
  assertGemSupportApiAccess,
  appendGemSupportBidEmployeeFilter,
  gemSupportBidScopeForPayload,
} from "@/lib/gemCrmAuth";
import { ensureGemCustomersTable, GEM_CUSTOMER_JOIN_ON_SUPPORT_CRM_SQL } from "@/lib/gemCustomers";
import {
  GEM_BID_CRM_SALES_PERSON_EXPR,
  GEM_BID_HAS_CRM_CUSTOMER_SQL,
} from "@/lib/gemBidCustomerGroup";
import { GEM_SUPPORT_BID_CREATOR_JOINS } from "@/lib/gemSupportBidSelect";

const TYPE_WHERE = {
  all: "1=1",
  submitted: "1=1",
  won: "LOWER(TRIM(b.bid_status)) = 'won'",
  lost: "LOWER(TRIM(b.bid_status)) = 'lost'",
  cancelled: "LOWER(TRIM(COALESCE(b.bid_status, ''))) = 'cancelled'",
};

/** Distinct CRM sales persons on bids in scope (names shown in Customer ID column). */
export async function GET(req) {
  try {
    const auth = await assertGemSupportApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { searchParams } = new URL(req.url);
    const type = (searchParams.get("type") || "submitted").toLowerCase();
    const typeWhere = TYPE_WHERE[type] || TYPE_WHERE.submitted;

    const payload = auth.payload;
    const bidScope = await gemSupportBidScopeForPayload(payload);
    const conn = await getDbConnection();
    await ensureGemCustomersTable(conn);

    const conditions = [typeWhere, GEM_BID_HAS_CRM_CUSTOMER_SQL];
    const params = [];
    appendGemSupportBidEmployeeFilter(conditions, params, bidScope);

    const salesExpr = GEM_BID_CRM_SALES_PERSON_EXPR;
    conditions.push(`${salesExpr} IS NOT NULL`);
    conditions.push(`LOWER(TRIM(${salesExpr})) NOT IN ('automatic', 'auto', '')`);

    const joinCustomers = `LEFT JOIN customers c ON c.customer_id = b.customer_id
      ${GEM_CUSTOMER_JOIN_ON_SUPPORT_CRM_SQL}`;

    const whereClause = `WHERE ${conditions.join(" AND ")}`;

    const [rows] = await conn.execute(
      `SELECT DISTINCT ${salesExpr} AS label
       FROM bids b
       ${joinCustomers}
       ${GEM_SUPPORT_BID_CREATOR_JOINS}
       ${whereClause}
       ORDER BY label ASC`,
      params,
    );

    const data = (rows || [])
      .map((row) => String(row.label ?? "").trim())
      .filter(Boolean);

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("[gem-crm/support/bids/crm-sales-person-options]", error);
    return NextResponse.json(
      { error: error.message || "Failed to load sales persons", success: false },
      { status: 500 },
    );
  }
}