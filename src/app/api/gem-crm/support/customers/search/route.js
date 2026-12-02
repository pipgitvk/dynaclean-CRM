import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { ensureGemCustomersTable } from "@/lib/gemCustomers";

/**
 * GET — lightweight GEM customer lookup for the Department Information search.
 * Query: q (min 1 char), limit
 */
export async function GET(req) {
  try {
    const payload = await getSessionPayload();
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim();
    const limit = Math.min(25, Math.max(1, parseInt(searchParams.get("limit"), 10) || 12));

    const conn = await getDbConnection();
    await ensureGemCustomersTable(conn);

    let whereClause = "";
    const params = [];
    if (q) {
      const pattern = `%${q}%`;
      whereClause = `WHERE (
        CONCAT('GEM-', LPAD(gem_customer_id, 3, '0')) LIKE ?
        OR company_name LIKE ?
        OR person_name LIKE ?
        OR designation LIKE ?
        OR contact LIKE ?
        OR email LIKE ?
      )`;
      params.push(pattern, pattern, pattern, pattern, pattern, pattern);
    }

    const [rows] = await conn.execute(
      `SELECT
        gem_customer_id,
        CONCAT('GEM-', LPAD(gem_customer_id, 3, '0')) AS customer_code,
        company_name,
        person_name,
        designation,
        contact,
        email
      FROM gem_customers
      ${whereClause}
      ORDER BY gem_customer_id ASC
      LIMIT ?`,
      [...params, limit],
    );

    return NextResponse.json({ success: true, data: rows });
  } catch (error) {
    console.error("[gem-crm/support/customers/search] GET error:", error);
    return NextResponse.json({ error: "Failed to search customers" }, { status: 500 });
  }
}
