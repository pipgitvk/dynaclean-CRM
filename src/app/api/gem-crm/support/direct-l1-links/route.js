import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { isSuperAdminRole } from "@/lib/roleKeyUtils";
import {
  DIRECT_L1_CALL_STATUSES,
  DIRECT_L1_STATUSES,
  ensureGemDirectL1LinksTables,
  formatDirectL1Code,
} from "@/lib/gemDirectL1Links";
import { parseProductLines, serializeProductLines } from "@/lib/gemSalesL1Links";

function withProductLines(row) {
  if (!row) return row;
  const product_lines = parseProductLines(row.product_model);
  return { ...row, product_lines, product_models: product_lines.map((l) => l.productCode) };
}

/** List / create Direct L1 links — own orders (SUPERADMIN). */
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
    await ensureGemDirectL1LinksTables(conn);

    const conditions = [];
    const params = [];
    if (status && DIRECT_L1_STATUSES.includes(status)) {
      conditions.push("l.status = ?");
      params.push(status);
    }
    if (search) {
      conditions.push(
        `(l.direct_l1_id LIKE ? OR l.dept_company LIKE ? OR l.dept_client_name LIKE ? OR l.product_model LIKE ? OR l.dept_contact LIKE ? OR l.dept_email LIKE ? OR CAST(l.customer_id AS CHAR) LIKE ?)`,
      );
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern, pattern, pattern, pattern, pattern);
    }
    const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

    const [countRows] = await conn.execute(
      `SELECT COUNT(*) AS total FROM gem_direct_l1_links l ${whereClause}`,
      params,
    );
    const total = Number(countRows[0]?.total) || 0;

    const [rows] = await conn.execute(
      `SELECT l.* FROM gem_direct_l1_links l
       ${whereClause}
       ORDER BY l.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    );

    const [summaryRows] = await conn.execute(`
      SELECT
        COUNT(*) AS link_count,
        COALESCE(SUM(order_value), 0) AS total_value,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_count,
        SUM(CASE WHEN status = 'won' THEN 1 ELSE 0 END) AS won_count,
        SUM(CASE WHEN status = 'lost' THEN 1 ELSE 0 END) AS lost_count
      FROM gem_direct_l1_links
    `);

    const summaryRow = summaryRows[0] || {};
    return NextResponse.json({
      success: true,
      data: rows.map(withProductLines),
      summary: {
        count: Number(summaryRow.link_count) || 0,
        totalValue: parseFloat(summaryRow.total_value) || 0,
        pendingCount: Number(summaryRow.pending_count) || 0,
        wonCount: Number(summaryRow.won_count) || 0,
        lostCount: Number(summaryRow.lost_count) || 0,
      },
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 0,
      },
    });
  } catch (error) {
    console.error("[gem-crm/support/direct-l1-links GET]", error);
    return NextResponse.json(
      { error: error.message || "Failed to load direct L1 links", success: false },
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
    const l1_creation_date = body.l1_creation_date || new Date().toISOString().slice(0, 10);
    const dept_company = String(body.dept_company || "").trim() || null;
    const dept_client_name = String(body.dept_client_name || "").trim() || null;
    const dept_contact = String(body.dept_contact || "").trim() || null;
    const dept_email = String(body.dept_email || "").trim() || null;
    const product_model = serializeProductLines(
      body.product_lines ?? body.product_models ?? body.product_model,
    );
    const order_value = parseFloat(body.order_value) || 0;
    const l1_link_url = String(body.l1_link_url || "").trim() || null;
    let status = String(body.status || "pending").toLowerCase();
    if (!DIRECT_L1_STATUSES.includes(status)) status = "pending";
    let call_status = body.call_status ? String(body.call_status).toLowerCase() : null;
    if (call_status && !DIRECT_L1_CALL_STATUSES.includes(call_status)) call_status = null;
    const last_followup_note = String(body.last_followup_note || "").trim() || null;
    const gem_executive = String(payload.username || body.gem_executive || "").trim() || null;
    const customer_id_raw = body.customer_id;
    let customer_id =
      customer_id_raw != null && String(customer_id_raw).trim() !== ""
        ? parseInt(String(customer_id_raw).trim(), 10)
        : null;
    if (customer_id !== null && Number.isNaN(customer_id)) customer_id = null;

    if (!dept_company && !product_model) {
      return NextResponse.json(
        { error: "Company name or at least one product line is required" },
        { status: 400 },
      );
    }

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
    await ensureGemDirectL1LinksTables(conn);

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

    const tempCode = `ODL1-TMP-${Date.now()}-${Math.floor(Math.random() * 10000)}`;

    const [insertResult] = await conn.execute(
      `INSERT INTO gem_direct_l1_links (
        direct_l1_id, l1_creation_date, dept_company, dept_client_name, dept_contact, dept_email,
        customer_id, product_model, order_value, l1_link_url, status, call_status, last_followup_note,
        gem_executive, bid_id, gem_bid_no, gem_order_id, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        tempCode,
        l1_creation_date,
        dept_company,
        dept_client_name,
        dept_contact,
        dept_email,
        customer_id,
        product_model,
        order_value,
        l1_link_url,
        status,
        call_status,
        last_followup_note,
        gem_executive,
        bid_id,
        gem_bid_no,
        gem_order_id,
        payload.empId || payload.id || null,
      ],
    );

    const rowId = insertResult.insertId;
    const direct_l1_id = formatDirectL1Code(rowId);
    await conn.execute(`UPDATE gem_direct_l1_links SET direct_l1_id = ? WHERE id = ?`, [
      direct_l1_id,
      rowId,
    ]);

    if (status === "won" && last_followup_note) {
      await conn.execute(
        `INSERT INTO gem_direct_l1_followups (direct_l1_row_id, note, call_status, created_by)
         VALUES (?, ?, ?, ?)`,
        [rowId, last_followup_note, call_status, payload.username || null],
      );
    }

    const [created] = await conn.execute(`SELECT * FROM gem_direct_l1_links WHERE id = ?`, [rowId]);

    return NextResponse.json({ success: true, data: withProductLines(created[0]) });
  } catch (error) {
    console.error("[gem-crm/support/direct-l1-links POST]", error);
    return NextResponse.json(
      { error: error.message || "Failed to create direct L1 link", success: false },
      { status: 500 },
    );
  }
}
