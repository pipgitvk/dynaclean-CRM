import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import {
  assertGemSupportApiAccess,
  appendGemSupportL1CreatedByFilter,
  gemSupportBidScopeForPayload,
  isGemSupportSeeAllRole,
} from "@/lib/gemCrmAuth";
import {
  GEM_SUPPORT_L1_CREATOR_JOINS,
  GEM_SUPPORT_L1_CREATOR_SELECT,
  parseL1ListCreatedDateParam,
} from "@/lib/gemSupportL1CreatorSelect";
import { ensureGemCustomersTable } from "@/lib/gemCustomers";
import {
  ensureGemSalesL1LinksTables,
  formatL1LinkCode,
  L1_CALL_STATUSES,
  L1_LINK_STATUSES,
  parseProductLines,
  serializeProductLines,
} from "@/lib/gemSalesL1Links";
import { mustScopeGemL1CustomersToAssignee } from "@/lib/roleKeyUtils";
import { userOwnsCustomer } from "@/lib/scheduleVisitScope";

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

/** List / create GEM Sales L1 links (SUPERADMIN). */
export async function GET(req) {
  try {
    const auth = await assertGemSupportApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const payload = auth.payload;

    const { searchParams } = new URL(req.url);
    const page = Math.max(1, parseInt(searchParams.get("page"), 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit"), 10) || 25));
    const search = (searchParams.get("search") || "").trim();
    const status = (searchParams.get("status") || "").trim().toLowerCase();
    const dateFrom = parseL1ListCreatedDateParam(searchParams.get("dateFrom"));
    const dateTo = parseL1ListCreatedDateParam(searchParams.get("dateTo"));
    const createdByRaw = searchParams.get("createdBy") || "";
    const role = payload?.role ?? payload?.userRole;
    const l1Scope = await gemSupportBidScopeForPayload(payload);
    const offset = (page - 1) * limit;

    const conn = await getDbConnection();
    await ensureGemSalesL1LinksTables(conn);
    await ensureGemCustomersTable(conn);

    const conditions = [];
    const params = [];
    appendGemSupportL1CreatedByFilter(conditions, params, l1Scope);
    if (status && L1_LINK_STATUSES.includes(status)) {
      conditions.push("l.status = ?");
      params.push(status);
    }
    const customerId = searchParams.get("customer_id");
    if (customerId && /^\d+$/.test(String(customerId).trim())) {
      conditions.push("(l.customer_id = ? OR l.gem_customer_id = ?)");
      params.push(parseInt(customerId, 10), parseInt(customerId, 10));
    }
    if (dateFrom) {
      conditions.push("DATE(l.created_at) >= ?");
      params.push(dateFrom);
    }
    if (dateTo) {
      conditions.push("DATE(l.created_at) <= ?");
      params.push(dateTo);
    }
    if (createdByRaw && isGemSupportSeeAllRole(role)) {
      const creatorEmpId = parseInt(createdByRaw, 10);
      if (Number.isFinite(creatorEmpId) && creatorEmpId > 0) {
        conditions.push("l.created_by = ?");
        params.push(creatorEmpId);
      }
    }
    if (search) {
      conditions.push(
        `(l.l1_link_id LIKE ? OR l.company_name LIKE ? OR l.sales_executive LIKE ? OR l.product_model LIKE ?
          OR CAST(l.customer_id AS CHAR) LIKE ?
          OR gc.company_name LIKE ? OR gc.person_name LIKE ? OR gc.contact LIKE ?
          OR CONCAT('GEM-', LPAD(gc.gem_customer_id, 3, '0')) LIKE ?)`,
      );
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern, pattern, pattern, pattern, pattern, pattern, pattern);
    }
    const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

    const [countRows] = await conn.execute(
      `SELECT COUNT(*) AS total FROM gem_sales_l1_links l ${CUSTOMER_JOINS} ${GEM_SUPPORT_L1_CREATOR_JOINS} ${whereClause}`,
      params,
    );
    const total = Number(countRows[0]?.total) || 0;

    const [rows] = await conn.execute(
      `SELECT l.*, ${CUSTOMER_SELECT}, ${GEM_SUPPORT_L1_CREATOR_SELECT}
       FROM gem_sales_l1_links l
       ${CUSTOMER_JOINS}
       ${GEM_SUPPORT_L1_CREATOR_JOINS}
       ${whereClause}
       ORDER BY l.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    );

    const [summaryRows] = await conn.execute(
      `SELECT
        COUNT(*) AS link_count,
        COALESCE(SUM(l.l1_order_value), 0) AS total_value,
        SUM(CASE WHEN l.status = 'pending' THEN 1 ELSE 0 END) AS pending_count,
        SUM(CASE WHEN l.status = 'won' THEN 1 ELSE 0 END) AS won_count,
        SUM(CASE WHEN l.status = 'lost' THEN 1 ELSE 0 END) AS lost_count
      FROM gem_sales_l1_links l
      ${CUSTOMER_JOINS}
      ${GEM_SUPPORT_L1_CREATOR_JOINS}
      ${whereClause}`,
      params,
    );

    const summaryRow = summaryRows[0] || {};
    return NextResponse.json({
      success: true,
      data: rows.map(withProductModels),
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
    console.error("[gem-crm/support/l1-links GET]", error);
    return NextResponse.json(
      { error: error.message || "Failed to load L1 links", success: false },
      { status: 500 },
    );
  }
}

export async function POST(req) {
  try {
    const auth = await assertGemSupportApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const payload = auth.payload;

    const body = await req.json();
    const gemCustomerIdRaw = body.gem_customer_id;
    const gem_customer_id =
      gemCustomerIdRaw != null && String(gemCustomerIdRaw).trim() !== ""
        ? parseInt(String(gemCustomerIdRaw).trim(), 10)
        : null;
    const customerIdRaw = body.customer_id;
    const customer_id =
      customerIdRaw != null && String(customerIdRaw).trim() !== ""
        ? parseInt(String(customerIdRaw).trim(), 10)
        : null;

    if (
      (gemCustomerIdRaw != null &&
        String(gemCustomerIdRaw).trim() !== "" &&
        (!gem_customer_id || Number.isNaN(gem_customer_id))) ||
      (customerIdRaw != null &&
        String(customerIdRaw).trim() !== "" &&
        (!customer_id || Number.isNaN(customer_id)))
    ) {
      return NextResponse.json({ error: "Invalid customer ID" }, { status: 400 });
    }
    if ((!gem_customer_id && !customer_id) || (gem_customer_id && customer_id)) {
      return NextResponse.json(
        { error: "Select one CRM or GEM customer" },
        { status: 400 },
      );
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
    if (!sales_executive) {
      return NextResponse.json({ error: "Sales executive is required" }, { status: 400 });
    }
    if (!product_model) {
      return NextResponse.json({ error: "At least one product is required" }, { status: 400 });
    }
    const belowLastNegotiation = parseProductLines(product_model).find((line) => {
      const minimum = parseFloat(line.gem_last_negotiation_price) || 0;
      const price = parseFloat(line.price);
      return minimum > 0 && (!Number.isFinite(price) || price + 0.000001 < minimum);
    });
    if (belowLastNegotiation) {
      const minimum = Number(belowLastNegotiation.gem_last_negotiation_price) || 0;
      return NextResponse.json(
        {
          error: `${belowLastNegotiation.name || belowLastNegotiation.productCode}: Last negotiation price is ₹${minimum.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}. You cannot enter a lower price.`,
        },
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
    await ensureGemSalesL1LinksTables(conn);
    await ensureGemCustomersTable(conn);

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
    if (!gem_order_id) {
      return NextResponse.json({ error: "GEM Order ID is required" }, { status: 400 });
    }

    let company_name = "";
    if (gem_customer_id) {
      const [custRows] = await conn.execute(
        `SELECT gem_customer_id, company_name
         FROM gem_customers WHERE gem_customer_id = ? LIMIT 1`,
        [gem_customer_id],
      );
      if (!custRows.length) {
        return NextResponse.json({ error: "GEM customer not found" }, { status: 404 });
      }
      company_name = String(custRows[0].company_name || "").trim();
    } else {
      const [custRows] = await conn.execute(
        `SELECT customer_id, first_name, last_name, company
         FROM customers WHERE customer_id = ? LIMIT 1`,
        [customer_id],
      );
      if (!custRows.length) {
        return NextResponse.json({ error: "CRM customer not found" }, { status: 404 });
      }
      const customer = custRows[0];
      const name = `${customer.first_name || ""} ${customer.last_name || ""}`.trim();
      company_name = String(customer.company || "").trim() || name;

      const role = payload?.role ?? payload?.userRole;
      if (mustScopeGemL1CustomersToAssignee(role)) {
        const owns = await userOwnsCustomer(conn, customer_id, payload);
        if (!owns) {
          return NextResponse.json(
            { error: "This customer is not assigned to your GEM account." },
            { status: 403 },
          );
        }
      }
    }
    if (!company_name) {
      return NextResponse.json(
        { error: "Selected customer has no company name" },
        { status: 400 },
      );
    }
    const tempCode = `L1-TMP-${Date.now()}-${Math.floor(Math.random() * 10000)}`;

    const [insertResult] = await conn.execute(
      `INSERT INTO gem_sales_l1_links (
        l1_link_id, created_date, company_name, sales_executive, product_model,
        l1_order_value, l1_link_url, status, call_status, last_followup_note,
        gem_executive, customer_id, gem_customer_id, bid_id, gem_bid_no, gem_order_id, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
        gem_customer_id,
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
