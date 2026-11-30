import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { isSuperAdminRole } from "@/lib/roleKeyUtils";
import {
  ensureGemSalesL1LinksTables,
  formatL1LinkCode,
  L1_CALL_STATUSES,
  L1_LINK_STATUSES,
  parseProductLines,
  serializeProductLines,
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

/** List / create GEM Sales L1 links (SUPERADMIN). */
export async function GET(req) {
  try {
    const payload = await getSessionPayload();
    if (!payload) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isSuperAdminRole(payload.role)) {
      return NextResponse.json({ error: "Forbidden — SUPERADMIN only" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const page = Math.max(1, parseInt(searchParams.get("page"), 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit"), 10) || 25));
    const search = (searchParams.get("search") || "").trim();
    const status = (searchParams.get("status") || "").trim().toLowerCase();
    const offset = (page - 1) * limit;

    const conn = await getDbConnection();
    await ensureGemSalesL1LinksTables(conn);

    const conditions = [];
    const params = [];
    if (status && L1_LINK_STATUSES.includes(status)) {
      conditions.push("l.status = ?");
      params.push(status);
    }
    const customerId = searchParams.get("customer_id");
    if (customerId && /^\d+$/.test(String(customerId).trim())) {
      conditions.push("l.customer_id = ?");
      params.push(parseInt(customerId, 10));
    }
    if (search) {
      conditions.push(
        `(l.l1_link_id LIKE ? OR l.company_name LIKE ? OR l.sales_executive LIKE ? OR l.product_model LIKE ? OR CAST(l.customer_id AS CHAR) LIKE ?)`,
      );
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern, pattern, pattern);
    }
    const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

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

    const [summaryRows] = await conn.execute(`
      SELECT
        COUNT(*) AS link_count,
        COALESCE(SUM(l1_order_value), 0) AS total_value
      FROM gem_sales_l1_links
    `);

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
    console.error("[gem-crm/support/l1-links GET]", error);
    return NextResponse.json(
      { error: error.message || "Failed to load L1 links", success: false },
      { status: 500 },
    );
  }
}

export async function POST(req) {
  try {
    const payload = await getSessionPayload();
    if (!payload) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isSuperAdminRole(payload.role)) {
      return NextResponse.json({ error: "Forbidden — SUPERADMIN only" }, { status: 403 });
    }

    const body = await req.json();
    const customer_id_raw = body.customer_id;
    const customer_id =
      customer_id_raw != null && String(customer_id_raw).trim() !== ""
        ? parseInt(String(customer_id_raw).trim(), 10)
        : null;

    if (!customer_id || Number.isNaN(customer_id)) {
      return NextResponse.json({ error: "Customer ID is required" }, { status: 400 });
    }

    let sales_executive = String(body.sales_executive || "").trim();
    const product_model = serializeProductLines(
      body.product_lines ??
        body.product_models ??
        body.product_model,
    );
    const l1_link_url = String(body.l1_link_url || "").trim();
    const l1_order_value = parseFloat(body.l1_order_value) || 0;
    const created_date = body.created_date || new Date().toISOString().slice(0, 10);
    let status = String(body.status || "pending").toLowerCase();
    if (!L1_LINK_STATUSES.includes(status)) status = "pending";
    let call_status = body.call_status ? String(body.call_status).toLowerCase() : null;
    if (call_status && !L1_CALL_STATUSES.includes(call_status)) call_status = null;
    const last_followup_note = String(body.last_followup_note || "").trim() || null;
    const gem_executive = String(payload.username || body.gem_executive || "").trim();

    let bid_id = null;
    let gem_bid_no = null;
    let gem_order_id = String(body.gem_order_id || "").trim() || null;
    if (body.bid_id != null && String(body.bid_id).trim() !== "") {
      bid_id = parseInt(String(body.bid_id).trim(), 10);
      if (!bid_id || Number.isNaN(bid_id)) {
        return NextResponse.json({ error: "Invalid bid_id" }, { status: 400 });
      }
    }

    const conn = await getDbConnection();
    await ensureGemSalesL1LinksTables(conn);

    if (bid_id) {
      const [bidRows] = await conn.execute(
        `SELECT bid_id, gem_bid_no, bid_number, order_id FROM bids WHERE bid_id = ? LIMIT 1`,
        [bid_id],
      );
      if (!bidRows.length) {
        return NextResponse.json({ error: "Bid not found" }, { status: 404 });
      }
      const bid = bidRows[0];
      gem_bid_no =
        String(body.gem_bid_no || "").trim() ||
        String(bid.gem_bid_no || "").trim() ||
        String(bid.bid_number || "").trim() ||
        null;
      if (!gem_order_id) {
        gem_order_id =
          String(bid.order_id || "").trim() || gem_bid_no || null;
      }
    }

    const [custRows] = await conn.execute(
      `SELECT customer_id, company, lead_source, TRIM(COALESCE(assigned_to, '')) AS assigned_to
       FROM customers WHERE customer_id = ? LIMIT 1`,
      [customer_id],
    );
    if (!custRows.length) {
      return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    }
    const customer = custRows[0];
    const company_name = String(customer.company || "").trim();
    if (!company_name) {
      return NextResponse.json(
        { error: "Selected customer has no company name in the customer master" },
        { status: 400 },
      );
    }
    const tempCode = `L1-TMP-${Date.now()}-${Math.floor(Math.random() * 10000)}`;

    const [insertResult] = await conn.execute(
      `INSERT INTO gem_sales_l1_links (
        l1_link_id, created_date, company_name, sales_executive, product_model,
        l1_order_value, l1_link_url, status, call_status, last_followup_note,
        gem_executive, customer_id, bid_id, gem_bid_no, gem_order_id, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        tempCode,
        created_date,
        company_name,
        sales_executive || null,
        product_model,
        l1_order_value,
        l1_link_url || null,
        status,
        call_status,
        last_followup_note,
        gem_executive || null,
        customer_id,
        bid_id,
        gem_bid_no,
        gem_order_id,
        payload.empId || payload.id || null,
      ],
    );

    const rowId = insertResult.insertId;
    const l1_link_id = formatL1LinkCode(rowId);
    await conn.execute(`UPDATE gem_sales_l1_links SET l1_link_id = ? WHERE id = ?`, [
      l1_link_id,
      rowId,
    ]);

    if (last_followup_note) {
      await conn.execute(
        `INSERT INTO gem_sales_l1_link_followups (l1_link_row_id, note, call_status, created_by)
         VALUES (?, ?, ?, ?)`,
        [rowId, last_followup_note, call_status, payload.username || null],
      );
    }

    const [created] = await conn.execute(`SELECT * FROM gem_sales_l1_links WHERE id = ?`, [rowId]);

    return NextResponse.json({ success: true, data: withProductModels(created[0]) });
  } catch (error) {
    console.error("[gem-crm/support/l1-links POST]", error);
    return NextResponse.json(
      { error: error.message || "Failed to create L1 link", success: false },
      { status: 500 },
    );
  }
}