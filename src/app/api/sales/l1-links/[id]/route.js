import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { isSalesRole } from "@/lib/isSalesRole";
import { ensureGemCustomersTable } from "@/lib/gemCustomers";
import {
  ensureGemSalesL1LinksTables,
  parseProductLines,
  salesExecutiveMatches,
} from "@/lib/gemSalesL1Links";

/** GEM customers first, legacy `customers` as fallback. */
const CUSTOMER_JOINS = `
  LEFT JOIN gem_customers gc ON gc.gem_customer_id = l.gem_customer_id
  LEFT JOIN customers c ON c.customer_id = l.customer_id`;

const CUSTOMER_SELECT = `
  COALESCE(gc.company_name, c.company) AS customer_company,
  COALESCE(gc.contact, c.phone) AS customer_phone,
  COALESCE(gc.person_name, TRIM(CONCAT(COALESCE(c.first_name,''), ' ', COALESCE(c.last_name,'')))) AS customer_contact_name,
  COALESCE(gc.email, c.email) AS customer_email,
  c.address AS customer_address,
  c.state AS customer_state,
  c.lead_source AS customer_lead_source,
  CASE WHEN gc.gem_customer_id IS NOT NULL THEN CONCAT('GEM-', LPAD(gc.gem_customer_id, 3, '0')) END AS gem_customer_code`;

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
    `SELECT l.*, ${CUSTOMER_SELECT}
     FROM gem_sales_l1_links l
     ${CUSTOMER_JOINS}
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
    await ensureGemCustomersTable(conn);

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
