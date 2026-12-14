import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import {
  assertGemSupportApiAccess,
  appendGemSupportL1CreatedByFilter,
  gemSupportBidScopeForPayload,
} from "@/lib/gemCrmAuth";
import {
  ensureGemPaymentFollowupsTables,
  formatProductModelsDisplay,
  normalizePaymentStatus,
  paymentAmountPaidFromMeta,
  paymentRemainingFromMeta,
} from "@/lib/gemPaymentFollowups";
import { ensureGemDirectL1LinksTables } from "@/lib/gemDirectL1Links";
import {
  loadNeworderPaymentMap,
  mergeNeworderPaymentIntoFollowupRow,
} from "@/lib/gemPaymentFollowupNeworder";
import { pickGemCrmOrderId } from "@/lib/gemCrmOrderId";
import { ensureGemSalesL1LinksTables, parseProductLines } from "@/lib/gemSalesL1Links";
import {
  GEM_SUPPORT_L1_CREATOR_JOINS,
  GEM_SUPPORT_L1_CREATOR_SELECT,
} from "@/lib/gemSupportL1CreatorSelect";

function gemOrderIdFromL1(row, meta) {
  return pickGemCrmOrderId(row, meta);
}

function mapSalesRow(row, meta) {
  const company = row.company_name?.trim() || row.customer_company?.trim() || null;
  const client =
    row.customer_contact_name?.trim() ||
    `${row.first_name || ""} ${row.last_name || ""}`.trim() ||
    null;
  const order_value = parseFloat(row.l1_order_value) || 0;
  const payment_remaining_amount = paymentRemainingFromMeta(meta);
  const payment_status = normalizePaymentStatus(meta?.payment_status);
  return {
    source_type: "sales",
    l1_row_id: row.id,
    link_code: row.l1_link_id,
    order_id: gemOrderIdFromL1(row, meta),
    gem_order_id: gemOrderIdFromL1(row, meta),
    po_number: meta?.po_number || null,
    payment_status,
    payment_remaining_amount,
    payment_received_amount: paymentAmountPaidFromMeta(order_value, meta),
    next_followup_date: meta?.next_followup_date || null,
    dispatch_status: meta?.dispatch_status || "pending",
    call_status: meta?.call_status || row.call_status || null,
    meta_id: meta?.id || null,
    customer_id: row.customer_id,
    department: {
      company,
      client_name: client || null,
      contact: row.customer_phone?.trim() || null,
      email: row.customer_email?.trim() || null,
    },
    product_display: formatProductModelsDisplay(row.product_model),
    product_model: row.product_model,
    order_date: row.created_date,
    order_value,
    source_label: "L1 (Sales)",
    sales_person_name:
      String(row.sales_executive || "").trim() ||
      String(row.created_by_name || "").trim() ||
      null,
    created_by: row.created_by ?? null,
  };
}

function mapDirectRow(row, meta) {
  const order_value = parseFloat(row.order_value) || 0;
  const payment_remaining_amount = paymentRemainingFromMeta(meta);
  const payment_status = normalizePaymentStatus(meta?.payment_status);
  return {
    source_type: "direct",
    l1_row_id: row.id,
    link_code: row.direct_l1_id,
    order_id: gemOrderIdFromL1(row, meta),
    gem_order_id: gemOrderIdFromL1(row, meta),
    po_number: meta?.po_number || null,
    payment_status,
    payment_remaining_amount,
    payment_received_amount: paymentAmountPaidFromMeta(order_value, meta),
    next_followup_date: meta?.next_followup_date || null,
    dispatch_status: meta?.dispatch_status || "pending",
    call_status: meta?.call_status || row.call_status || null,
    meta_id: meta?.id || null,
    customer_id: row.customer_id,
    department: {
      company: row.dept_company?.trim() || null,
      client_name: row.dept_client_name?.trim() || null,
      contact: row.dept_contact?.trim() || null,
      email: row.dept_email?.trim() || null,
    },
    product_display: formatProductModelsDisplay(row.product_model),
    product_model: row.product_model,
    order_date: row.l1_creation_date,
    order_value,
    source_label: "Direct (own)",
    sales_person_name:
      String(row.gem_executive || "").trim() ||
      String(row.created_by_name || "").trim() ||
      null,
    created_by: row.created_by ?? null,
  };
}

function rowMatchesSearch(mapped, search) {
  const hay = [
    mapped.link_code,
    mapped.gem_order_id,
    mapped.po_number,
    mapped.department?.company,
    mapped.department?.client_name,
    mapped.department?.contact,
    mapped.department?.email,
    mapped.product_display,
    mapped.source_label,
    mapped.sales_person_name,
    String(mapped.customer_id || ""),
  ]
    .filter(Boolean)
  .join(" ")
    .toLowerCase();
  return hay.includes(search.toLowerCase());
}

/** Won L1 orders (sales + direct) with payment follow-up fields. */
export async function GET(req) {
  try {
    const auth = await assertGemSupportApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const payload = auth.payload;
    const l1Scope = await gemSupportBidScopeForPayload(payload);

    const { searchParams } = new URL(req.url);
    const page = Math.max(1, parseInt(searchParams.get("page"), 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit"), 10) || 25));
    const search = (searchParams.get("search") || "").trim();
    const paymentStatus = (searchParams.get("payment_status") || "").trim().toLowerCase();
    const dispatchStatus = (searchParams.get("dispatch_status") || "").trim().toLowerCase();
    const sourceFilter = (searchParams.get("source") || "").trim().toLowerCase();

    const conn = await getDbConnection();
    await ensureGemPaymentFollowupsTables(conn);
    await ensureGemSalesL1LinksTables(conn);
    await ensureGemDirectL1LinksTables(conn);

    const salesConds = ["LOWER(TRIM(l.status)) IN ('won', 'converted')"];
    const salesParams = [];
    appendGemSupportL1CreatedByFilter(salesConds, salesParams, l1Scope, "l");

    const directConds = ["LOWER(TRIM(l.status)) = 'won'"];
    const directParams = [];
    appendGemSupportL1CreatedByFilter(directConds, directParams, l1Scope, "l");

    const [salesRows] = await conn.execute(
      `
      SELECT l.*,
        c.company AS customer_company,
        c.first_name,
        c.last_name,
        c.phone AS customer_phone,
        c.email AS customer_email,
        TRIM(CONCAT(COALESCE(c.first_name,''), ' ', COALESCE(c.last_name,''))) AS customer_contact_name,
        ${GEM_SUPPORT_L1_CREATOR_SELECT}
      FROM gem_sales_l1_links l
      LEFT JOIN customers c ON c.customer_id = l.customer_id
      ${GEM_SUPPORT_L1_CREATOR_JOINS}
      WHERE ${salesConds.join(" AND ")}
    `,
      salesParams,
    );

    const [directRows] = await conn.execute(
      `
      SELECT l.*, ${GEM_SUPPORT_L1_CREATOR_SELECT}
      FROM gem_direct_l1_links l
      ${GEM_SUPPORT_L1_CREATOR_JOINS}
      WHERE ${directConds.join(" AND ")}
    `,
      directParams,
    );

    const [metaRows] = await conn.execute(`SELECT * FROM gem_payment_followup_meta`);
    const metaByKey = new Map(
      metaRows.map((m) => [`${m.source_type}:${m.l1_row_id}`, m]),
    );

    const [followupRows] = await conn.execute(`
      SELECT f.*, m.source_type, m.l1_row_id
      FROM gem_payment_followup_followups f
      INNER JOIN gem_payment_followup_meta m ON m.id = f.meta_id
      ORDER BY f.created_at DESC
    `);
    const followupsByKey = new Map();
    for (const f of followupRows) {
      const key = `${f.source_type}:${f.l1_row_id}`;
      if (!followupsByKey.has(key)) followupsByKey.set(key, []);
      followupsByKey.get(key).push(f);
    }

    const [paymentDocRows] = await conn.execute(`
      SELECT d.document_id, d.meta_id, d.document_name, d.file_url, d.uploaded_by, d.created_at,
             m.source_type, m.l1_row_id
      FROM gem_payment_followup_documents d
      INNER JOIN gem_payment_followup_meta m ON m.id = d.meta_id
      ORDER BY d.created_at DESC
    `);
    const documentsByKey = new Map();
    for (const doc of paymentDocRows) {
      const key = `${doc.source_type}:${doc.l1_row_id}`;
      if (!documentsByKey.has(key)) documentsByKey.set(key, []);
      documentsByKey.get(key).push(doc);
    }

    function attachFollowupSummary(mapped) {
      const key = `${mapped.source_type}:${mapped.l1_row_id}`;
      const list = followupsByKey.get(key) || [];
      const latest = list[0] || null;
      return {
        ...mapped,
        followup_count: list.length,
        last_followup: latest,
        followups: list,
        documents: documentsByKey.get(key) || [],
      };
    }

    const neworderIdSet = new Set();
    for (const row of salesRows) {
      const meta = metaByKey.get(`sales:${row.id}`) || null;
      const oid = gemOrderIdFromL1(row, meta);
      if (oid) neworderIdSet.add(oid);
    }
    for (const row of directRows) {
      const meta = metaByKey.get(`direct:${row.id}`) || null;
      const oid = gemOrderIdFromL1(row, meta);
      if (oid) neworderIdSet.add(oid);
    }
    const neworderMap = await loadNeworderPaymentMap(conn, [...neworderIdSet]);

    let merged = [];
    for (const row of salesRows) {
      const meta = metaByKey.get(`sales:${row.id}`) || null;
      const mapped = mapSalesRow(row, meta);
      const oid = String(mapped.gem_order_id || "").trim();
      merged.push(
        attachFollowupSummary(
          mergeNeworderPaymentIntoFollowupRow(mapped, oid ? neworderMap.get(oid) : null),
        ),
      );
    }
    for (const row of directRows) {
      const meta = metaByKey.get(`direct:${row.id}`) || null;
      const mapped = mapDirectRow(row, meta);
      const oid = String(mapped.gem_order_id || "").trim();
      merged.push(
        attachFollowupSummary(
          mergeNeworderPaymentIntoFollowupRow(mapped, oid ? neworderMap.get(oid) : null),
        ),
      );
    }

    if (sourceFilter === "sales" || sourceFilter === "direct") {
      merged = merged.filter((r) => r.source_type === sourceFilter);
    }
    if (paymentStatus) {
      const want = normalizePaymentStatus(paymentStatus);
      merged = merged.filter((r) => normalizePaymentStatus(r.payment_status) === want);
    }
    if (dispatchStatus) {
      merged = merged.filter((r) => String(r.dispatch_status).toLowerCase() === dispatchStatus);
    }
    if (search) {
      merged = merged.filter((r) => rowMatchesSearch(r, search));
    }

    merged.sort((a, b) => {
      const da = a.order_date ? new Date(a.order_date).getTime() : 0;
      const db = b.order_date ? new Date(b.order_date).getTime() : 0;
      return db - da;
    });

    const total = merged.length;
    const offset = (page - 1) * limit;
    const data = merged.slice(offset, offset + limit);

    const summary = {
      count: merged.length,
      totalValue: merged.reduce((s, r) => s + (r.order_value || 0), 0),
    };

    return NextResponse.json({
      success: true,
      data: data.map((r) => ({
        ...r,
        product_lines: parseProductLines(r.product_model),
      })),
      summary,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 0,
      },
    });
  } catch (error) {
    console.error("[gem-crm/support/payment-followups GET]", error);
    return NextResponse.json(
      { error: error.message || "Failed to load payment follow-ups", success: false },
      { status: 500 },
    );
  }
}