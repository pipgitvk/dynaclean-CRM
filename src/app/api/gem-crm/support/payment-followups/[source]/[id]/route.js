import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import {
  assertGemSupportApiAccess,
  gemSupportBidScopeForPayload,
  gemSupportL1RowAllowed,
} from "@/lib/gemCrmAuth";
import {
  DISPATCH_STATUSES,
  ensureGemPaymentFollowupsTables,
  getOrCreateMetaId,
  isWonL1Source,
  PAYMENT_CALL_STATUSES,
  PAYMENT_FOLLOWUP_SOURCES,
  DEFAULT_PAYMENT_FOLLOWUP_STATUS,
  normalizePaymentStatus,
  paymentAmountPaidFromMeta,
  paymentRemainingFromMeta,
  PAYMENT_STATUSES,
  summarizePaymentFollowupProduct,
} from "@/lib/gemPaymentFollowups";
import { metaRemainingFields, parsePartialPaidPatchBody } from "@/lib/gemPaymentFollowupPartialSave";
import {
  fetchNeworderPaymentRow,
  mergeNeworderPaymentIntoFollowupRow,
} from "@/lib/gemPaymentFollowupNeworder";
import { pickGemCrmOrderId } from "@/lib/gemCrmOrderId";
import { ensureGemDirectL1LinksTables } from "@/lib/gemDirectL1Links";
import { ensureGemSalesL1LinksTables, parseProductLines } from "@/lib/gemSalesL1Links";

function gemOrderIdFromL1(row, meta) {
  return pickGemCrmOrderId(row, meta);
}

/** Keep payment meta order id in sync with the won L1 row (manual entry on L1 follow-up). */
async function syncMetaGemOrderIdFromL1(conn, metaId, meta, l1Row) {
  const fromL1 = pickGemCrmOrderId(l1Row);
  if (!fromL1) return meta;
  const onMeta = pickGemCrmOrderId(meta);
  if (fromL1 === onMeta) return meta;
  await conn.execute(`UPDATE gem_payment_followup_meta SET order_id = ? WHERE id = ?`, [
    fromL1,
    metaId,
  ]);
  return { ...meta, order_id: fromL1 };
}

async function loadSourceRow(conn, sourceType, id) {
  if (sourceType === "sales") {
    const [rows] = await conn.execute(
      `SELECT l.*,
        c.company AS customer_company,
        c.first_name,
        c.last_name,
        c.phone AS customer_phone,
        c.email AS customer_email,
        TRIM(CONCAT(COALESCE(c.first_name,''), ' ', COALESCE(c.last_name,''))) AS customer_contact_name
       FROM gem_sales_l1_links l
       LEFT JOIN customers c ON c.customer_id = l.customer_id
       WHERE l.id = ? LIMIT 1`,
      [id],
    );
    return rows[0] || null;
  }
  const [rows] = await conn.execute(`SELECT * FROM gem_direct_l1_links WHERE id = ? LIMIT 1`, [id]);
  return rows[0] || null;
}

function metaPaymentPayload(meta, orderValue = 0) {
  const payment_status = normalizePaymentStatus(meta?.payment_status);
  return {
    payment_status,
    ...metaRemainingFields(meta),
    payment_received_amount: paymentAmountPaidFromMeta(orderValue, meta),
    payment_expected_date: meta?.payment_expected_date || null,
    po_number: meta?.po_number,
    dispatch_status: meta?.dispatch_status,
    call_status: meta?.call_status,
    next_followup_date: meta?.next_followup_date || null,
    meta_id: meta?.id,
  };
}

function buildPayload(sourceType, row, meta, neworderRow = null) {
    const product_lines = parseProductLines(row.product_model);
    const salesOrderValue = parseFloat(row.l1_order_value) || 0;
    const directOrderValue = parseFloat(row.order_value) || 0;
    if (sourceType === "sales") {
    const company = row.company_name?.trim() || row.customer_company?.trim() || null;
    const client =
      row.customer_contact_name?.trim() ||
      `${row.first_name || ""} ${row.last_name || ""}`.trim() ||
      null;
    const base = {
      source_type: "sales",
      l1_row_id: row.id,
      link_code: row.l1_link_id,
      status: row.status,
      customer_id: row.customer_id,
      department: {
        company,
        client_name: client,
        contact: row.customer_phone?.trim() || null,
        email: row.customer_email?.trim() || null,
      },
      product_lines,
      product_model: row.product_model,
      order_date: row.created_date,
      order_value: salesOrderValue,
      source_label: "L1 (Sales)",
      order_id: gemOrderIdFromL1(row, meta),
      gem_order_id: gemOrderIdFromL1(row, meta),
      ...summarizePaymentFollowupProduct(product_lines, gemOrderIdFromL1(row, meta), row.l1_link_id),
      ...metaPaymentPayload(meta, salesOrderValue),
    };
    return mergeNeworderPaymentIntoFollowupRow(base, neworderRow);
  }

  const base = {
    source_type: "direct",
    l1_row_id: row.id,
    link_code: row.direct_l1_id,
    status: row.status,
    customer_id: row.customer_id,
    department: {
      company: row.dept_company?.trim() || null,
      client_name: row.dept_client_name?.trim() || null,
      contact: row.dept_contact?.trim() || null,
      email: row.dept_email?.trim() || null,
    },
    product_lines,
    product_model: row.product_model,
    order_date: row.l1_creation_date,
    order_value: directOrderValue,
    source_label: "Direct (own)",
    order_id: gemOrderIdFromL1(row, meta),
    gem_order_id: gemOrderIdFromL1(row, meta),
    ...summarizePaymentFollowupProduct(product_lines, gemOrderIdFromL1(row, meta), row.direct_l1_id),
    ...metaPaymentPayload(meta, directOrderValue),
  };
  return mergeNeworderPaymentIntoFollowupRow(base, neworderRow);
}

export async function GET(_req, { params }) {
  try {
    const auth = await assertGemSupportApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const payload = auth.payload;

    const resolved = await params;
    const sourceType = String(resolved.source || "").toLowerCase();
    const id = parseInt(resolved.id, 10);
    if (!PAYMENT_FOLLOWUP_SOURCES.includes(sourceType) || !id) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const conn = await getDbConnection();
    await ensureGemPaymentFollowupsTables(conn);
    await ensureGemSalesL1LinksTables(conn);
    await ensureGemDirectL1LinksTables(conn);

    const row = await loadSourceRow(conn, sourceType, id);
    const l1Scope = await gemSupportBidScopeForPayload(payload);
    if (!row || !isWonL1Source(sourceType, row.status) || !gemSupportL1RowAllowed(row, l1Scope)) {
      return NextResponse.json({ error: "Not found — won L1 order only" }, { status: 404 });
    }

    const metaId = await getOrCreateMetaId(conn, sourceType, id);
    const [metaRows] = await conn.execute(`SELECT * FROM gem_payment_followup_meta WHERE id = ?`, [
      metaId,
    ]);
    let meta = metaRows[0];
    meta = await syncMetaGemOrderIdFromL1(conn, metaId, meta, row);

    const gemOrderId = gemOrderIdFromL1(row, meta);
    const neworderRow = gemOrderId ? await fetchNeworderPaymentRow(conn, gemOrderId) : null;

    const [followups] = await conn.execute(
      `SELECT * FROM gem_payment_followup_followups WHERE meta_id = ? ORDER BY created_at DESC`,
      [metaId],
    );
    const [documents] = await conn.execute(
      `SELECT * FROM gem_payment_followup_documents WHERE meta_id = ? ORDER BY created_at DESC`,
      [metaId],
    );

    return NextResponse.json({
      success: true,
      data: { ...buildPayload(sourceType, row, meta, neworderRow), followups, documents },
    });
  } catch (error) {
    console.error("[gem-crm/support/payment-followups/[source]/[id] GET]", error);
    return NextResponse.json({ error: error.message || "Failed" }, { status: 500 });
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
    const sourceType = String(resolved.source || "").toLowerCase();
    const id = parseInt(resolved.id, 10);
    if (!PAYMENT_FOLLOWUP_SOURCES.includes(sourceType) || !id) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    const body = await req.json();
    const conn = await getDbConnection();
    await ensureGemPaymentFollowupsTables(conn);
    await ensureGemSalesL1LinksTables(conn);
    await ensureGemDirectL1LinksTables(conn);

    const row = await loadSourceRow(conn, sourceType, id);
    const l1Scope = await gemSupportBidScopeForPayload(payload);
    if (!row || !isWonL1Source(sourceType, row.status) || !gemSupportL1RowAllowed(row, l1Scope)) {
      return NextResponse.json({ error: "Not found — won L1 order only" }, { status: 404 });
    }

    const metaId = await getOrCreateMetaId(conn, sourceType, id);
    const [existingMetaRows] = await conn.execute(
      `SELECT * FROM gem_payment_followup_meta WHERE id = ? LIMIT 1`,
      [metaId],
    );
    const existingMeta = existingMetaRows[0] || null;
    const orderValue =
      sourceType === "sales"
        ? parseFloat(row.l1_order_value) || 0
        : parseFloat(row.order_value) || 0;

    let metaForOrder = existingMeta;
    metaForOrder = await syncMetaGemOrderIdFromL1(conn, metaId, metaForOrder, row);
    const gemOrderIdForLock = gemOrderIdFromL1(row, metaForOrder);
    const neworderRowPatch = gemOrderIdForLock
      ? await fetchNeworderPaymentRow(conn, gemOrderIdForLock)
      : null;
    const triesPaymentEdit =
      body.payment_status != null ||
      body.partial_paid_amount !== undefined ||
      body.payment_partial_amount !== undefined ||
      body.payment_expected_date !== undefined;
    if (triesPaymentEdit) {
      return NextResponse.json(
        {
          error:
            "Payment status and amount come from New Order for L1 payment follow-ups — update the CRM order instead.",
        },
        { status: 400 },
      );
    }

    if (body.order_id !== undefined || body.gem_order_id !== undefined) {
      return NextResponse.json(
        {
          error:
            "Order ID is set on the won Sales / Direct L1 follow-up only, not on payment follow-up.",
        },
        { status: 400 },
      );
    }

    const updates = [];
    const values = [];

    if (body.po_number != null) {
      updates.push("po_number = ?");
      values.push(String(body.po_number).trim() || null);
    }
    let nextPaymentStatus = existingMeta
      ? normalizePaymentStatus(existingMeta.payment_status)
      : DEFAULT_PAYMENT_FOLLOWUP_STATUS;
    if (body.payment_status != null) {
      const ps = normalizePaymentStatus(body.payment_status);
      if (!PAYMENT_STATUSES.includes(ps)) {
        return NextResponse.json({ error: "Invalid payment status" }, { status: 400 });
      }
      nextPaymentStatus = ps;
      updates.push("payment_status = ?");
      values.push(ps);
      if (ps !== "partial_paid") {
        updates.push("payment_partial_amount = ?");
        values.push(null);
      }
    }
    const hasPartialEntry =
      body.partial_paid_amount !== undefined || body.payment_partial_amount !== undefined;
    if (hasPartialEntry) {
      const partial = parsePartialPaidPatchBody(body, {
        orderValue,
        meta: existingMeta,
        paymentStatusAfter: nextPaymentStatus,
      });
      if (partial.error) {
        return NextResponse.json({ error: partial.error }, { status: 400 });
      }
      if (nextPaymentStatus !== "partial_paid") {
        return NextResponse.json(
          { error: "Set payment status to Partial paid to record a payment" },
          { status: 400 },
        );
      }
      updates.push("payment_partial_amount = ?");
      values.push(partial.remainingToStore);
    } else if (
      body.payment_status != null &&
      normalizePaymentStatus(body.payment_status) === "partial_paid" &&
      paymentRemainingFromMeta(existingMeta) == null
    ) {
      return NextResponse.json({ error: "Enter partial paid amount" }, { status: 400 });
    }
    if (body.payment_expected_date !== undefined) {
      const d = body.payment_expected_date
        ? String(body.payment_expected_date).trim().slice(0, 10)
        : null;
      updates.push("payment_expected_date = ?");
      values.push(d || null);
    }
    if (body.dispatch_status != null) {
      const ds = String(body.dispatch_status).toLowerCase();
      if (!DISPATCH_STATUSES.includes(ds)) {
        return NextResponse.json({ error: "Invalid dispatch status" }, { status: 400 });
      }
      updates.push("dispatch_status = ?");
      values.push(ds);
    }
    if (body.call_status !== undefined) {
      const cs = body.call_status ? String(body.call_status).toLowerCase() : null;
      if (cs && !PAYMENT_CALL_STATUSES.includes(cs)) {
        return NextResponse.json({ error: "Invalid call status" }, { status: 400 });
      }
      updates.push("call_status = ?");
      values.push(cs);
    }

    if (updates.length) {
      values.push(metaId);
      await conn.execute(
        `UPDATE gem_payment_followup_meta SET ${updates.join(", ")} WHERE id = ?`,
        values,
      );
    }

    const [metaRows] = await conn.execute(`SELECT * FROM gem_payment_followup_meta WHERE id = ?`, [
      metaId,
    ]);
    const metaRow = metaRows[0] || existingMeta;
    const linkedOrderId = pickGemCrmOrderId(row, metaRow);
    const rowForPayload = linkedOrderId ? { ...row, order_id: linkedOrderId } : row;
    const neworderForPayload = linkedOrderId
      ? await fetchNeworderPaymentRow(conn, linkedOrderId)
      : neworderRowPatch;

    return NextResponse.json({
      success: true,
      data: buildPayload(sourceType, rowForPayload, metaRow, neworderForPayload),
    });
  } catch (error) {
    console.error("[gem-crm/support/payment-followups PATCH]", error);
    return NextResponse.json({ error: error.message || "Failed to save" }, { status: 500 });
  }
}