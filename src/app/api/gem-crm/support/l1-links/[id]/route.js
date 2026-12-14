import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import {
  assertGemSupportApiAccess,
  gemSupportBidScopeForPayload,
  gemSupportL1RowAllowed,
} from "@/lib/gemCrmAuth";
import { ensureGemPaymentFollowupsTables } from "@/lib/gemPaymentFollowups";
import { ensureGemCustomersTable } from "@/lib/gemCustomers";
import {
  ensureGemSalesL1LinksTables,
  L1_CALL_STATUSES,
  L1_LINK_STATUSES,
  parseProductLines,
  serializeProductLines,
} from "@/lib/gemSalesL1Links";
import { ensureGemAssignableCrmCustomer } from "@/lib/scheduleVisitScope";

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

/** Single L1 link with follow-up history and documents (SUPERADMIN). */
export async function GET(_req, { params }) {
  try {
    const auth = await assertGemSupportApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const payload = auth.payload;

    const resolved = await params;
    const id = parseInt(resolved.id, 10);
    if (!id) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

    const conn = await getDbConnection();
    await ensureGemSalesL1LinksTables(conn);
    await ensureGemCustomersTable(conn);

    const row = await loadRow(conn, id);
    const l1Scope = await gemSupportBidScopeForPayload(payload);
    if (!row || !gemSupportL1RowAllowed(row, l1Scope)) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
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
    console.error("[gem-crm/support/l1-links/[id] GET]", error);
    return NextResponse.json(
      { error: error.message || "Failed to load L1 link", success: false },
      { status: 500 },
    );
  }
}

export async function PATCH(req, { params }) {
  try {
    const auth = await assertGemSupportApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const payload = auth.payload;

    const resolved = await params;
    const id = parseInt(resolved.id, 10);
    if (!id) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

    const body = await req.json();
    const conn = await getDbConnection();
    await ensureGemSalesL1LinksTables(conn);
    await ensureGemCustomersTable(conn);

    const existing = await loadRow(conn, id);
    const l1Scope = await gemSupportBidScopeForPayload(payload);
    if (!existing || !gemSupportL1RowAllowed(existing, l1Scope)) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const fields = [];
    const values = [];

    const assign = (col, val) => {
      fields.push(`${col} = ?`);
      values.push(val);
    };

    if (body.created_date != null) assign("created_date", body.created_date);
    if (body.sales_executive != null) assign("sales_executive", String(body.sales_executive).trim());
    if (
      body.product_lines != null ||
      body.product_models != null ||
      body.product_model != null
    ) {
      const productModel = serializeProductLines(
        body.product_lines ?? body.product_models ?? body.product_model,
      );
      const belowLastNegotiation = parseProductLines(productModel).find((line) => {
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
      assign("product_model", productModel);
    }
    if (body.l1_order_value != null) assign("l1_order_value", parseFloat(body.l1_order_value) || 0);
    if (body.l1_link_url != null) assign("l1_link_url", String(body.l1_link_url).trim());
    if (body.gem_customer_id != null) {
      const gem_customer_id = parseInt(String(body.gem_customer_id).trim(), 10);
      if (!gem_customer_id || Number.isNaN(gem_customer_id)) {
        return NextResponse.json({ error: "Invalid gem_customer_id" }, { status: 400 });
      }
      const [custRows] = await conn.execute(
        `SELECT gem_customer_id, company_name FROM gem_customers WHERE gem_customer_id = ? LIMIT 1`,
        [gem_customer_id],
      );
      if (!custRows.length) {
        return NextResponse.json({ error: "GEM customer not found" }, { status: 404 });
      }
      assign("gem_customer_id", gem_customer_id);
      assign("customer_id", null);
      assign("company_name", String(custRows[0].company_name || "").trim());
    }
    if (body.customer_id !== undefined && body.gem_customer_id == null) {
      const rawCustomerId = body.customer_id;
      if (rawCustomerId == null || rawCustomerId === "") {
        return NextResponse.json({ error: "CRM customer is required" }, { status: 400 });
      }
      const customer_id = parseInt(String(rawCustomerId).trim(), 10);
      if (!customer_id || Number.isNaN(customer_id)) {
        return NextResponse.json({ error: "Invalid customer_id" }, { status: 400 });
      }
      const [custRows] = await conn.execute(
        `SELECT customer_id, first_name, last_name, company
         FROM customers WHERE customer_id = ? LIMIT 1`,
        [customer_id],
      );
      if (!custRows.length) {
        return NextResponse.json({ error: "CRM customer not found" }, { status: 404 });
      }
      const assignCheck = await ensureGemAssignableCrmCustomer(conn, customer_id, payload);
      if (!assignCheck.ok) {
        return NextResponse.json(
          { error: assignCheck.error },
          { status: assignCheck.status },
        );
      }
      const customer = custRows[0];
      const name = `${customer.first_name || ""} ${customer.last_name || ""}`.trim();
      assign("customer_id", customer_id);
      assign("gem_customer_id", null);
      assign("company_name", String(customer.company || "").trim() || name);
    }

    if (body.status != null) {
      const status = String(body.status).toLowerCase();
      if (L1_LINK_STATUSES.includes(status)) assign("status", status);
    }
    if (body.call_status !== undefined) {
      const call_status = body.call_status ? String(body.call_status).toLowerCase() : null;
      if (!call_status || L1_CALL_STATUSES.includes(call_status)) assign("call_status", call_status);
    }
    if (body.last_followup_note != null) {
      assign("last_followup_note", String(body.last_followup_note).trim() || null);
    }

    if (body.bid_id !== undefined) {
      const raw = body.bid_id;
      if (raw === null || raw === "" || raw === false) {
        assign("bid_id", null);
        assign("gem_bid_no", null);
        if (body.gem_order_id === undefined) assign("gem_order_id", null);
        if (body.gem_order_id !== undefined) {
          assign("gem_order_id", String(body.gem_order_id).trim() || null);
        }
      } else {
        const bid_id = parseInt(String(raw).trim(), 10);
        if (!bid_id || Number.isNaN(bid_id)) {
          return NextResponse.json({ error: "Invalid bid_id" }, { status: 400 });
        }
        const [bidRows] = await conn.execute(
          `SELECT bid_id, gem_bid_no, bid_number, order_id FROM bids WHERE bid_id = ? LIMIT 1`,
          [bid_id],
        );
        if (!bidRows.length) {
          return NextResponse.json({ error: "Bid not found" }, { status: 404 });
        }
        const bid = bidRows[0];
        const gem_bid_no =
          String(body.gem_bid_no || "").trim() ||
          String(bid.gem_bid_no || "").trim() ||
          String(bid.bid_number || "").trim() ||
          null;
        assign("bid_id", bid_id);
        assign("gem_bid_no", gem_bid_no);
        if (body.gem_order_id !== undefined) {
          const fromBody = String(body.gem_order_id || "").trim();
          assign(
            "gem_order_id",
            fromBody ||
              String(bid.order_id || "").trim() ||
              gem_bid_no ||
              null,
          );
        } else {
          const fromBid =
            String(bid.order_id || "").trim() || gem_bid_no || null;
          if (fromBid) assign("gem_order_id", fromBid);
        }
      }
    }

    const bidIdRaw = body.bid_id;
    const linkingBid =
      bidIdRaw !== undefined &&
      bidIdRaw !== null &&
      bidIdRaw !== "" &&
      bidIdRaw !== false;

    if (body.gem_order_id !== undefined && !linkingBid) {
      assign("gem_order_id", String(body.gem_order_id).trim() || null);
    }

    if (fields.length === 0) {
      return NextResponse.json({ error: "No fields to update" }, { status: 400 });
    }

    await conn.execute(
      `UPDATE gem_sales_l1_links SET ${fields.join(", ")} WHERE id = ?`,
      [...values, id],
    );

    const row = await loadRow(conn, id);
    return NextResponse.json({ success: true, data: withProductModels(row) });
  } catch (error) {
    console.error("[gem-crm/support/l1-links/[id] PATCH]", error);
    return NextResponse.json(
      { error: error.message || "Failed to update L1 link", success: false },
      { status: 500 },
    );
  }
}

/** Delete Sales L1 link and related rows (SUPERADMIN). */
export async function DELETE(_req, { params }) {
  try {
    const auth = await assertGemSupportApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const payload = auth.payload;

    const resolved = await params;
    const id = parseInt(resolved.id, 10);
    if (!id) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

    const conn = await getDbConnection();
    await ensureGemSalesL1LinksTables(conn);
    await ensureGemCustomersTable(conn);
    await ensureGemPaymentFollowupsTables(conn);

    const existing = await loadRow(conn, id);
    const l1Scope = await gemSupportBidScopeForPayload(payload);
    if (!existing || !gemSupportL1RowAllowed(existing, l1Scope)) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const [metas] = await conn.execute(
      `SELECT id FROM gem_payment_followup_meta WHERE source_type = 'sales' AND l1_row_id = ?`,
      [id],
    );
    for (const m of metas) {
      await conn.execute(`DELETE FROM gem_payment_followup_followups WHERE meta_id = ?`, [m.id]);
      await conn.execute(`DELETE FROM gem_payment_followup_documents WHERE meta_id = ?`, [m.id]);
    }
    await conn.execute(
      `DELETE FROM gem_payment_followup_meta WHERE source_type = 'sales' AND l1_row_id = ?`,
      [id],
    );

    await conn.execute(`DELETE FROM gem_sales_l1_link_followups WHERE l1_link_row_id = ?`, [id]);
    await conn.execute(`DELETE FROM gem_sales_l1_link_documents WHERE l1_link_row_id = ?`, [id]);
    await conn.execute(`DELETE FROM gem_sales_l1_links WHERE id = ?`, [id]);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[gem-crm/support/l1-links/[id] DELETE]", error);
    return NextResponse.json(
      { error: error.message || "Failed to delete L1 link", success: false },
      { status: 500 },
    );
  }
}
