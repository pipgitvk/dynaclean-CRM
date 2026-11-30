import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { isSalesRole } from "@/lib/isSalesRole";
import {
  ensureGemSalesL1LinksTables,
  L1_LINK_STATUSES,
  parseProductLines,
} from "@/lib/gemSalesL1Links";

function withProductModels(row) {
  if (!row) return row;
  const product_lines = parseProductLines(row.product_model);
  return {
    ...row,
    product_lines,
    product_models: product_lines.map((l) => l.productCode),
  };
}

/** L1 links assigned to the logged-in sales executive (read-only list). */
export async function GET(req) {
  try {
    const payload = await getSessionPayload();
    if (!payload) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isSalesRole(payload.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const username = String(payload.username || "").trim();
    if (!username) {
      return NextResponse.json({ error: "User not found" }, { status: 400 });
    }

    const { searchParams } = new URL(req.url);
    const page = Math.max(1, parseInt(searchParams.get("page"), 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit"), 10) || 25));
    const search = (searchParams.get("search") || "").trim();
    const status = (searchParams.get("status") || "").trim().toLowerCase();
    const offset = (page - 1) * limit;

    const conn = await getDbConnection();
    await ensureGemSalesL1LinksTables(conn);

    const conditions = ["LOWER(TRIM(l.sales_executive)) = LOWER(?)"];
    const params = [username];

    if (status && L1_LINK_STATUSES.includes(status)) {
      conditions.push("l.status = ?");
      params.push(status);
    }
    if (search) {
      conditions.push(
        `(l.l1_link_id LIKE ? OR l.company_name LIKE ? OR l.product_model LIKE ? OR CAST(l.customer_id AS CHAR) LIKE ?)`,
      );
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern, pattern);
    }

    const whereClause = `WHERE ${conditions.join(" AND ")}`;

    const [countRows] = await conn.execute(
      `SELECT COUNT(*) AS total FROM gem_sales_l1_links l ${whereClause}`,
      params,
    );
    const total = Number(countRows[0]?.total) || 0;

    const [rows] = await conn.execute(
      `SELECT l.*,
        c.company AS customer_company,
        c.phone AS customer_phone,
        TRIM(CONCAT(COALESCE(c.first_name,''), ' ', COALESCE(c.last_name,''))) AS customer_contact_name
       FROM gem_sales_l1_links l
       LEFT JOIN customers c ON c.customer_id = l.customer_id
       ${whereClause}
       ORDER BY l.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    );

    const [summaryRows] = await conn.execute(
      `SELECT
        COUNT(*) AS link_count,
        COALESCE(SUM(l1_order_value), 0) AS total_value
       FROM gem_sales_l1_links l
       ${whereClause}`,
      params,
    );

    return NextResponse.json({
      success: true,
      data: rows.map(withProductModels),
      summary: {
        count: Number(summaryRows[0]?.link_count) || 0,
        totalValue: parseFloat(summaryRows[0]?.total_value) || 0,
      },
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 0,
      },
    });
  } catch (error) {
    console.error("[sales/l1-links GET]", error);
    return NextResponse.json(
      { error: error.message || "Failed to load L1 links", success: false },
      { status: 500 },
    );
  }
}