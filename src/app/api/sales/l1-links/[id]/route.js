import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { isSalesRole } from "@/lib/isSalesRole";
import {
  ensureGemSalesL1LinksTables,
  parseProductLines,
  salesExecutiveMatches,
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

async function loadRow(conn, id) {
  const [rows] = await conn.execute(
    `SELECT l.*,
      c.company AS customer_company,
      c.phone AS customer_phone,
      TRIM(CONCAT(COALESCE(c.first_name,''), ' ', COALESCE(c.last_name,''))) AS customer_contact_name
     FROM gem_sales_l1_links l
     LEFT JOIN customers c ON c.customer_id = l.customer_id
     WHERE l.id = ? LIMIT 1`,
    [id],
  );
  return rows[0] || null;
}

/** Single L1 link for assigned sales executive (read-only). */
export async function GET(_req, { params }) {
  try {
    const payload = await getSessionPayload();
    if (!payload) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isSalesRole(payload.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const resolved = await params;
    const id = parseInt(resolved.id, 10);
    if (!id) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

    const conn = await getDbConnection();
    await ensureGemSalesL1LinksTables(conn);

    const row = await loadRow(conn, id);
    if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });

    if (!salesExecutiveMatches(payload.username, row.sales_executive)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const [followups] = await conn.execute(
      `SELECT * FROM gem_sales_l1_link_followups
       WHERE l1_link_row_id = ? ORDER BY created_at DESC`,
      [id],
    );
    const [documents] = await conn.execute(
      `SELECT * FROM gem_sales_l1_link_documents
       WHERE l1_link_row_id = ? ORDER BY created_at DESC`,
      [id],
    );

    return NextResponse.json({
      success: true,
      data: { ...withProductModels(row), followups, documents },
    });
  } catch (error) {
    console.error("[sales/l1-links/[id] GET]", error);
    return NextResponse.json(
      { error: error.message || "Failed to load L1 link", success: false },
      { status: 500 },
    );
  }
}