import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { isSuperAdminRole } from "@/lib/roleKeyUtils";
import { ensureGemCustomersTable } from "@/lib/gemCustomers";
import {
  GEM_BID_COMPANY_EXPR,
  GEM_BID_CONTACT_DIGITS_EXPR,
} from "@/lib/gemBidCustomerGroup";

/** Bid lookup for GEM Order ID search on L1 (order_id, bid number, GEM BID-no). */
export async function GET(req) {
  try {
    const payload = await getSessionPayload();
    if (!payload) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isSuperAdminRole(payload.role)) {
      return NextResponse.json({ error: "Forbidden — SUPERADMIN only" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim();
    const limit = Math.min(20, Math.max(1, parseInt(searchParams.get("limit"), 10) || 12));

    if (!q) {
      return NextResponse.json({ success: true, data: [] });
    }

    const conn = await getDbConnection();
    await ensureGemCustomersTable(conn);
    const pattern = `%${q}%`;
    const idNum = /^\d+$/.test(q) ? parseInt(q, 10) : null;

    const conditions = [
      `b.bid_number LIKE ?`,
      `b.gem_bid_no LIKE ?`,
      `b.bid_title LIKE ?`,
      `CAST(COALESCE(b.order_id, '') AS CHAR) LIKE ?`,
    ];
    const params = [pattern, pattern, pattern, pattern];

    if (idNum) {
      conditions.push(`b.bid_id = ?`);
      params.push(idNum);
    }

    const [rows] = await conn.execute(
      `SELECT
        b.bid_id,
        b.bid_number,
        b.gem_bid_no,
        b.bid_title,
        b.bid_status,
        b.order_id,
        b.model_id,
        b.item_category,
        b.specification,
        b.total_quantity,
        b.estimated_bid_value,
        b.bid_value,
        b.ra_last_price,
        COALESCE(b.bid_value, b.estimated_bid_value) AS bid_amount,
        gc.gem_customer_id,
        gc.company_name AS gem_company_name,
        gc.person_name AS gem_person_name,
        gc.designation AS gem_designation,
        gc.contact AS gem_contact,
        gc.email AS gem_email,
        CASE WHEN gc.gem_customer_id IS NOT NULL THEN CONCAT('GEM-', LPAD(gc.gem_customer_id, 3, '0')) END AS gem_customer_code
       FROM bids b
       LEFT JOIN customers c ON c.customer_id = b.customer_id
       LEFT JOIN gem_customers gc
         ON gc.company_name = ${GEM_BID_COMPANY_EXPR}
        AND gc.contact = ${GEM_BID_CONTACT_DIGITS_EXPR}
       WHERE (${conditions.join(" OR ")})
       ORDER BY b.created_at DESC
       LIMIT ?`,
      [...params, limit],
    );

    return NextResponse.json({ success: true, data: rows });
  } catch (error) {
    console.error("[gem-crm/support/bids/search]", error);
    return NextResponse.json(
      { error: error.message || "Search failed", success: false },
      { status: 500 },
    );
  }
}