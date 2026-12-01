import { getDbConnection } from "@/lib/db";
import { NextResponse } from "next/server";
import { getSessionPayload } from "@/lib/auth";
import {
  OWN_INVOICE_CREATOR_SQL,
  canSeeAllPerformaInvoices,
  isAccountantRole,
} from "@/lib/performaInvoiceAccess";
import { ensureInvoiceItemsInsertReady } from "@/lib/ensureInvoiceItemsAutoIncrement";
import { findActiveInvoiceForOrder } from "@/lib/activeInvoiceForOrder";
import { syncInvoiceAndOrderPaymentLink } from "@/lib/syncInvoiceOrderPaymentLink";
import { settleStatementsForInvoicePayment } from "@/lib/settleStatementsForInvoicePayment";
import { linkCreatedInvoiceToNeworder } from "@/lib/linkCreatedInvoiceToNeworder";
import { ensureDocumentFromCompanyColumns } from "@/lib/ensureDocumentFromCompanyColumns";
import {
  ensureQuotationHideGstColumn,
  hideGstBreakdownFromBody,
} from "@/lib/ensureQuotationHideGstColumn";
import { letterheadPayloadForRole } from "@/lib/documentFromCompany";

/** Comma/semicolon-separated search terms → SQL AND (term1 OR term2 OR …) on invoice/buyer/company */
function appendInvoiceTableSearchWhere(search, where, values) {
  const tokens = String(search)
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (tokens.length === 0) return where;

  const clauseForToken = `(
    invoice_number LIKE ?
    OR customer_name LIKE ?
    OR EXISTS (
      SELECT 1 FROM customers c
      WHERE c.customer_id = invoices.customer_id
        AND c.company LIKE ?
    )
  )`;

  for (const token of tokens) {
    const term = `%${token}%`;
    values.push(term, term, term);
  }

  if (tokens.length === 1) {
    return `${where} AND ${clauseForToken}`;
  }

  const parts = tokens.map(() => clauseForToken);
  return `${where} AND (${parts.join(" OR ")})`;
}

/** Parse linked_trans_ids JSON or plain string → array of strings */
function parseTransIds(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.filter(Boolean).map(String);
  if (typeof raw === "string") {
    try {
      const p = JSON.parse(raw);
      return Array.isArray(p) ? p.filter(Boolean).map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

/** Parse linked_purchase_ids (JSON, comma-separated, or single token) → array of strings */
function parseLinkedPurchaseIds(raw) {
  if (!raw) return [];
  let arr = null;
  if (Array.isArray(raw)) {
    arr = raw;
  } else if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      arr = Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      arr = raw.split(',').map(s => s.trim()).filter(Boolean);
    }
  }
  if (!arr) return [];
  const keys = [];
  for (const v of arr) {
    if (v == null) continue;
    const s = String(v).trim().toUpperCase();
    if (!s) continue;
    if (/^(IP|PP|PS|SP)\d+$/.test(s)) {
      keys.push(s);
    } else if (/^\d+$/.test(s)) {
      keys.push(`IP${s}`);
    }
  }
  return keys;
}

const LATEST_ORDER_JOIN = `
  LEFT JOIN quotations_records qr
    ON qr.quote_number COLLATE utf8mb4_unicode_ci = no.quote_number COLLATE utf8mb4_unicode_ci
`;

const LATEST_ORDER_MATCH = `
  (
    no.invoice_number COLLATE utf8mb4_unicode_ci = invoices.invoice_number COLLATE utf8mb4_unicode_ci
    OR no.quote_number COLLATE utf8mb4_unicode_ci = CAST(invoices.quotation_id AS CHAR) COLLATE utf8mb4_unicode_ci
    OR CAST(qr.\`S.No.\` AS CHAR) = CAST(invoices.quotation_id AS CHAR)
    OR (
      invoices.buyers_order_no IS NOT NULL
      AND TRIM(invoices.buyers_order_no) <> ''
      AND CAST(no.order_id AS CHAR) COLLATE utf8mb4_unicode_ci = TRIM(invoices.buyers_order_no) COLLATE utf8mb4_unicode_ci
    )
  )
`;

const LATEST_ORDER_ORDER = `
  COALESCE(no.invoice_date, DATE(no.created_at)) DESC,
  no.created_at DESC,
  no.id DESC
`;

function buildLatestOrderStatusSql() {
  return `
    (
      SELECT
        CASE
          WHEN no.is_cancelled = 1
               OR LOWER(COALESCE(no.approval_status, '')) = 'rejected'
          THEN 'CANCELLED'
          WHEN LOWER(COALESCE(no.payment_status, '')) IN ('paid')
          THEN 'PAID'
          WHEN LOWER(COALESCE(no.payment_status, '')) IN ('partial', 'partial paid', 'partially paid')
          THEN 'PARTIAL PAID'
          ELSE NULL
        END
      FROM neworder no
      ${LATEST_ORDER_JOIN}
      WHERE ${LATEST_ORDER_MATCH}
      ORDER BY ${LATEST_ORDER_ORDER}
      LIMIT 1
    )
  `;
}

function buildLatestOrderIdSql() {
  return `
    (
      SELECT no.order_id
      FROM neworder no
      ${LATEST_ORDER_JOIN}
      WHERE ${LATEST_ORDER_MATCH}
      ORDER BY ${LATEST_ORDER_ORDER}
      LIMIT 1
    )
  `;
}

function buildDerivedStatusSql(latestOrderStatusSql) {
  return `
    COALESCE(
      ${latestOrderStatusSql},
      CASE
        WHEN COALESCE(status, '') <> '' THEN status
        WHEN COALESCE(balance_amount, grand_total - COALESCE(amount_paid, 0)) = 0 AND grand_total > 0 THEN 'PAID'
        WHEN COALESCE(balance_amount, grand_total - COALESCE(amount_paid, 0)) > 0
             AND COALESCE(balance_amount, grand_total - COALESCE(amount_paid, 0)) < grand_total THEN 'PARTIAL PAID'
        ELSE NULL
      END
    )
  `;
}

const INVOICE_CUSTOMER_COMPANY_SQL = `
  (
    SELECT TRIM(c.company)
    FROM customers c
    WHERE c.customer_id = invoices.customer_id
    LIMIT 1
  )
`;

function buildInvoiceSelectSql(derivedStatusSql, latestOrderIdSql) {
  return `
    id,
    invoice_number,
    quotation_id,
    buyers_order_no,
    customer_name AS buyer_name,
    ${INVOICE_CUSTOMER_COMPANY_SQL} AS company_name,
    customer_id,
    gst_number,
    gst_consignee,
    employee_name,
    created_by,
    parent_id,
    invoice_date,
    invoice_date AS order_date,
    (cgst + sgst + igst) AS tax_amount,
    grand_total,
    amount_paid,
    COALESCE(balance_amount, grand_total - COALESCE(amount_paid, 0)) AS balance_amount,
    created_at,
    type,
    (${derivedStatusSql}) AS status,
    (${latestOrderIdSql}) AS order_id
  `;
}

function buildSimpleInvoiceSelectSql() {
  return `
    id,
    invoice_number,
    quotation_id,
    buyers_order_no,
    customer_name AS buyer_name,
    customer_email,
    ${INVOICE_CUSTOMER_COMPANY_SQL} AS company_name,
    customer_id,
    gst_number,
    gst_consignee,
    employee_name,
    created_by,
    parent_id,
    invoice_date,
    invoice_date AS order_date,
    (cgst + sgst + igst) AS tax_amount,
    grand_total,
    amount_paid,
    COALESCE(balance_amount, grand_total - COALESCE(amount_paid, 0)) AS balance_amount,
    created_at,
    type,
    status,
    payment_status
  `;
}

/** Payment status for list UI — based on linked statements / amount_paid, not order booking status. */
function derivePaymentDisplayStatus({
  grandTotal,
  balanceAmount,
  totalLinkedAmount = 0,
  amountPaid = 0,
  storedStatus = "",
}) {
  const stored = String(storedStatus || "").trim().toUpperCase();
  if (stored === "CANCELLED") return "CANCELLED";

  const gt = Number(grandTotal) || 0;
  if (gt <= 0) return stored || "UNPAID";

  const bal = Math.max(0, Number(balanceAmount) || 0);
  const linked = Number(totalLinkedAmount) || 0;
  const paidOnInvoice = Number(amountPaid) || 0;
  const hasPaymentEvidence = linked > 0.009 || paidOnInvoice > 0.009;

  if (!hasPaymentEvidence) {
    return "UNPAID";
  }

  if (bal <= 0.01) return "PAID";
  if (bal < gt - 0.01) return "PARTIAL PAID";
  return "UNPAID";
}

function deriveInvoiceStatus(invoice, order) {
  if (
    order &&
    (order.is_cancelled === 1 ||
      String(order.approval_status || "").toLowerCase() === "rejected")
  ) {
    return "CANCELLED";
  }

  const invoiceStatus = String(invoice.status || "").trim().toUpperCase();
  if (invoiceStatus === "CANCELLED") {
    return "CANCELLED";
  }

  const grandTotal = Number(invoice.grand_total) || 0;
  const rawBalance = Number(invoice.balance_amount);
  const balance = Number.isFinite(rawBalance)
    ? rawBalance
    : grandTotal - Number(invoice.amount_paid || 0);

  return derivePaymentDisplayStatus({
    grandTotal,
    balanceAmount: balance,
    totalLinkedAmount: 0,
    amountPaid: invoice.amount_paid,
    storedStatus: invoice.status,
  });
}

function orderMatchesInvoice(invoice, order) {
  if (
    invoice.invoice_number &&
    order.invoice_number &&
    invoice.invoice_number === order.invoice_number
  ) {
    return true;
  }

  const buyersOrder = String(invoice.buyers_order_no || "").trim();
  if (
    buyersOrder &&
    order.order_id != null &&
    String(order.order_id).trim() === buyersOrder
  ) {
    return true;
  }

  if (invoice.quotation_id == null || invoice.quotation_id === "") {
    return false;
  }

  const quotationId = String(invoice.quotation_id);
  if (order.quote_number != null && String(order.quote_number) === quotationId) {
    return true;
  }
  if (order.qr_sno != null && String(order.qr_sno) === quotationId) {
    return true;
  }
  return false;
}

function compareOrdersLatest(a, b) {
  const dateA = a.invoice_date || String(a.created_at || "").slice(0, 10);
  const dateB = b.invoice_date || String(b.created_at || "").slice(0, 10);
  if (dateA !== dateB) return dateB.localeCompare(dateA);

  const createdA = String(a.created_at || "");
  const createdB = String(b.created_at || "");
  if (createdA !== createdB) return createdB.localeCompare(createdA);

  return Number(b.id || 0) - Number(a.id || 0);
}

async function bulkFetchLatestOrdersForInvoices(conn, invoices) {
  if (!invoices.length) return new Map();

  const invoiceNumbers = [
    ...new Set(invoices.map((inv) => inv.invoice_number).filter(Boolean)),
  ];
  const quotationIds = [
    ...new Set(
      invoices
        .map((inv) => inv.quotation_id)
        .filter((value) => value != null && value !== ""),
    ),
  ];
  const buyersOrderNos = [
    ...new Set(
      invoices
        .map((inv) => String(inv.buyers_order_no || "").trim())
        .filter(Boolean),
    ),
  ];

  if (!invoiceNumbers.length && !quotationIds.length && !buyersOrderNos.length) {
    return new Map();
  }

  const conditions = [];
  const values = [];

  if (invoiceNumbers.length) {
    conditions.push(
      `no.invoice_number COLLATE utf8mb4_unicode_ci IN (${invoiceNumbers.map(() => "?").join(",")})`,
    );
    values.push(...invoiceNumbers);
  }

  if (quotationIds.length) {
    const placeholders = quotationIds.map(() => "?").join(",");
    conditions.push(
      `no.quote_number COLLATE utf8mb4_unicode_ci IN (${placeholders})`,
    );
    values.push(...quotationIds.map(String));
    conditions.push(`CAST(qr.\`S.No.\` AS CHAR) IN (${placeholders})`);
    values.push(...quotationIds.map(String));
  }

  if (buyersOrderNos.length) {
    conditions.push(
      `CAST(no.order_id AS CHAR) COLLATE utf8mb4_unicode_ci IN (${buyersOrderNos.map(() => "?").join(",")})`,
    );
    values.push(...buyersOrderNos);
  }

  const [orders] = await conn.execute(
    `SELECT
      no.id,
      no.order_id,
      no.invoice_number,
      no.quote_number,
      no.invoice_date,
      no.created_at,
      no.is_cancelled,
      no.approval_status,
      no.payment_status,
      CAST(qr.\`S.No.\` AS CHAR) AS qr_sno
    FROM neworder no
    ${LATEST_ORDER_JOIN}
    WHERE ${conditions.join(" OR ")}`,
    values,
  );

  const result = new Map();
  for (const invoice of invoices) {
    const matches = orders.filter((order) => orderMatchesInvoice(invoice, order));
    if (!matches.length) continue;
    matches.sort(compareOrdersLatest);
    result.set(invoice.id, matches[0]);
  }
  return result;
}

function applyOrderMetaToRows(rows, orderMap) {
  return rows.map((invoice) => {
    const order = orderMap.get(invoice.id);
    const derived = deriveInvoiceStatus(invoice, order);
    const status =
      derived ||
      String(invoice.status || "").trim() ||
      invoice.payment_status ||
      null;
    return {
      ...invoice,
      status,
      order_id: order?.order_id ?? null,
    };
  });
}

async function fetchInvoicesFast(
  conn,
  { where, values, sortBy, sortOrder, limit, offset },
) {
  const [rows] = await conn.execute(
    `
    SELECT ${buildSimpleInvoiceSelectSql()}
    FROM invoices
    ${where}
    ORDER BY ${sortBy} ${sortOrder}
    LIMIT ? OFFSET ?
    `,
    [...values, limit, offset],
  );

  console.time("[invoice-table] bulk-orders");
  const orderMap = await bulkFetchLatestOrdersForInvoices(conn, rows);
  console.timeEnd("[invoice-table] bulk-orders");

  return applyOrderMetaToRows(rows, orderMap);
}

async function fetchInvoicesFastWithStatusFilter(
  conn,
  { where, values, sortBy, sortOrder, limit, offset, statusFilter },
) {
  const [[countRow]] = await conn.execute(
    `SELECT COUNT(*) AS total FROM invoices ${where}`,
    values,
  );
  const candidateTotal = Number(countRow.total || 0);

  if (candidateTotal === 0) return [];

  // Small date/filter windows: one query + one bulk order lookup beats correlated SQL.
  if (candidateTotal <= 3000) {
    const [candidates] = await conn.execute(
      `
      SELECT ${buildSimpleInvoiceSelectSql()}
      FROM invoices
      ${where}
      ORDER BY ${sortBy} ${sortOrder}
      `,
      values,
    );

    console.time("[invoice-table] bulk-orders-filtered");
    const orderMap = await bulkFetchLatestOrdersForInvoices(conn, candidates);
    console.timeEnd("[invoice-table] bulk-orders-filtered");

    return applyOrderMetaToRows(candidates, orderMap)
      .filter((row) => row.status === statusFilter)
      .slice(offset, offset + limit);
  }

  const batchSize = Math.max(limit * 5, 300);
  let dbOffset = 0;
  let skipped = 0;
  const matched = [];

  while (matched.length < limit) {
    const [batch] = await conn.execute(
      `
      SELECT ${buildSimpleInvoiceSelectSql()}
      FROM invoices
      ${where}
      ORDER BY ${sortBy} ${sortOrder}
      LIMIT ? OFFSET ?
      `,
      [...values, batchSize, dbOffset],
    );

    if (!batch.length) break;

    const orderMap = await bulkFetchLatestOrdersForInvoices(conn, batch);
    const enriched = applyOrderMetaToRows(batch, orderMap);

    for (const row of enriched) {
      if (row.status !== statusFilter) continue;
      if (skipped < offset) {
        skipped++;
        continue;
      }
      matched.push(row);
      if (matched.length >= limit) break;
    }

    dbOffset += batch.length;
    if (batch.length < batchSize) break;
  }

  return matched;
}

function getRelatedInvoicesForRow(invoice, relatedById) {
  const relatedInvoices = [{ id: invoice.id, number: invoice.invoice_number }];
  if (invoice.parent_id) {
    const parent = relatedById.get(invoice.parent_id);
    if (parent) {
      relatedInvoices.push({ id: parent.id, number: parent.invoice_number });
    }
    for (const inv of relatedById.values()) {
      if (inv.parent_id === invoice.parent_id && inv.id !== invoice.id) {
        relatedInvoices.push({ id: inv.id, number: inv.invoice_number });
      }
    }
  } else {
    for (const inv of relatedById.values()) {
      if (inv.parent_id === invoice.id) {
        relatedInvoices.push({ id: inv.id, number: inv.invoice_number });
      }
    }
  }

  const uniqueRelatedInvoices = [];
  const seenInvoiceIds = new Set();
  for (const inv of relatedInvoices) {
    if (!seenInvoiceIds.has(inv.id)) {
      seenInvoiceIds.add(inv.id);
      uniqueRelatedInvoices.push(inv);
    }
  }
  return uniqueRelatedInvoices;
}

function statementMatchesInvoice(stmt, inv) {
  if (inv.number && stmt.invoice_number) {
    const stmtNumbers = String(stmt.invoice_number)
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (stmtNumbers.includes(inv.number)) return true;
  }
  const tokens = parseLinkedPurchaseIds(stmt.linked_purchase_ids);
  return tokens.includes(`IP${inv.id}`);
}

async function enrichInvoicesWithDetails(conn, rows) {
  if (!rows.length) return [];

  const invoiceMap = {};
  const invoiceNumberToIdMap = {};
  for (const inv of rows) {
    invoiceMap[inv.id] = { ...inv };
    if (inv.invoice_number) invoiceNumberToIdMap[inv.invoice_number] = inv.id;
  }

  const pageIds = rows.map((inv) => inv.id);
  const parentIds = [...new Set(rows.map((inv) => inv.parent_id).filter(Boolean))];
  const anchorIds = [...new Set([...pageIds, ...parentIds])];

  console.time("[invoice-table] related-invoices");
  let relatedRows = [];
  if (anchorIds.length > 0) {
    const placeholders = anchorIds.map(() => "?").join(",");
    const [result] = await conn.execute(
      `SELECT id, invoice_number, grand_total, parent_id
       FROM invoices
       WHERE id IN (${placeholders}) OR parent_id IN (${placeholders})`,
      [...anchorIds, ...anchorIds],
    );
    relatedRows = result;
  }
  console.timeEnd("[invoice-table] related-invoices");

  const relatedById = new Map();
  for (const inv of relatedRows) {
    relatedById.set(inv.id, inv);
    if (!invoiceMap[inv.id]) invoiceMap[inv.id] = inv;
    if (inv.invoice_number) invoiceNumberToIdMap[inv.invoice_number] = inv.id;
  }

  const relatedInvoiceIds = Object.keys(invoiceMap).map(Number);
  const relatedInvoiceNumbers = [
    ...new Set(
      Object.values(invoiceMap)
        .map((inv) => inv.invoice_number)
        .filter(Boolean),
    ),
  ];

  console.time("[invoice-table] statements");
  let allLinkedStatements = [];
  if (relatedInvoiceIds.length > 0 || relatedInvoiceNumbers.length > 0) {
    const stmtWhere = [];
    const stmtValues = [];
    if (relatedInvoiceNumbers.length > 0) {
      stmtWhere.push(
        `invoice_number IN (${relatedInvoiceNumbers.map(() => "?").join(",")})`,
      );
      stmtValues.push(...relatedInvoiceNumbers);
    }
    if (relatedInvoiceIds.length > 0) {
      const likeParts = relatedInvoiceIds.map(() => "linked_purchase_ids LIKE ?");
      stmtWhere.push(`(${likeParts.join(" OR ")})`);
      stmtValues.push(...relatedInvoiceIds.map((id) => `%IP${id}%`));
    }
    const [statements] = await conn.execute(
      `SELECT id, trans_id, date, description, amount, invoice_status, linked_purchase_ids, invoice_number
       FROM statements
       WHERE ${stmtWhere.join(" OR ")}`,
      stmtValues,
    );
    allLinkedStatements = statements;
  }
  console.timeEnd("[invoice-table] statements");

  const transToInvoiceIdsMap = {};
  for (const stmt of allLinkedStatements) {
    const linkedIds = [];
    const seenIds = new Set();
    const tokens = parseLinkedPurchaseIds(stmt.linked_purchase_ids);
    for (const token of tokens) {
      if (token.startsWith("IP")) {
        const invId = parseInt(token.replace("IP", ""), 10);
        if (invoiceMap[invId] && !seenIds.has(invId)) {
          linkedIds.push(invId);
          seenIds.add(invId);
        }
      }
    }
    const stmtInvoiceNumbers = String(stmt.invoice_number || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const num of stmtInvoiceNumbers) {
      if (invoiceNumberToIdMap[num] && !seenIds.has(invoiceNumberToIdMap[num])) {
        linkedIds.push(invoiceNumberToIdMap[num]);
        seenIds.add(invoiceNumberToIdMap[num]);
      }
    }
    transToInvoiceIdsMap[stmt.trans_id] = linkedIds;
  }

  const allocationMap = {};
  const invoiceRemainingMap = {};
  for (const invId in invoiceMap) {
    invoiceRemainingMap[invId] = Number(invoiceMap[invId].grand_total) || 0;
  }

  for (const stmt of allLinkedStatements) {
    const linkedInvIds = transToInvoiceIdsMap[stmt.trans_id] || [];
    if (linkedInvIds.length === 0) continue;

    let remainingToAllocate = Math.abs(Number(stmt.amount) || 0);
    const invoicePaidForStmt = {};
    for (const invId of linkedInvIds) {
      if (remainingToAllocate <= 0) break;
      const invRemaining = invoiceRemainingMap[invId] || 0;
      if (invRemaining <= 0) continue;
      const toAllocate = Math.min(invRemaining, remainingToAllocate);
      if (toAllocate > 0) {
        invoicePaidForStmt[invId] = toAllocate;
        invoiceRemainingMap[invId] -= toAllocate;
        remainingToAllocate -= toAllocate;
      }
    }
    for (const invId of linkedInvIds) {
      const key = `${invId}-${stmt.trans_id}`;
      allocationMap[key] = invoicePaidForStmt[invId] || 0;
    }
  }

  console.time("[invoice-table] invoice-items");
  const itemsByInvoiceId = new Map();
  if (pageIds.length > 0) {
    const placeholders = pageIds.map(() => "?").join(",");
    const [items] = await conn.execute(
      `SELECT invoice_id, item_code as product_code, product_number, item_name, quantity, rate as price_per_unit, image_url as imageUrl, hsn_code, taxable_value, cgst_amount, sgst_amount, igst_amount
       FROM invoice_items
       WHERE invoice_id IN (${placeholders})`,
      pageIds,
    );
    for (const item of items) {
      if (!itemsByInvoiceId.has(item.invoice_id)) {
        itemsByInvoiceId.set(item.invoice_id, []);
      }
      itemsByInvoiceId.get(item.invoice_id).push(item);
    }
  }
  console.timeEnd("[invoice-table] invoice-items");

  return rows.map((invoice) => {
    const uniqueRelatedInvoices = getRelatedInvoicesForRow(invoice, relatedById);
    const linkedStatements = [];
    const seenStmtIds = new Set();
    for (const inv of uniqueRelatedInvoices) {
      for (const stmt of allLinkedStatements) {
        if (!seenStmtIds.has(stmt.id) && statementMatchesInvoice(stmt, inv)) {
          seenStmtIds.add(stmt.id);
          linkedStatements.push(stmt);
        }
      }
    }

    const totalLinkedAmount = linkedStatements.reduce((sum, stmt) => {
      const key = `${invoice.id}-${stmt.trans_id}`;
      return sum + (allocationMap[key] || 0);
    }, 0);
    const newBalanceAmount = Math.max(
      0,
      Number(invoice.grand_total) - totalLinkedAmount,
    );

    const displayStatus = derivePaymentDisplayStatus({
      grandTotal: invoice.grand_total,
      balanceAmount: newBalanceAmount,
      totalLinkedAmount,
      amountPaid: invoice.amount_paid,
      storedStatus: invoice.status,
    });

    return {
      ...invoice,
      items: itemsByInvoiceId.get(invoice.id) || [],
      linkedStatements,
      balance_amount: newBalanceAmount,
      payment_status: displayStatus,
      status: displayStatus,
    };
  });
}

export async function GET(req) {
  try {
    // const cookieStore = cookies();
    // const token = cookieStore.get("token")?.value;
    // if (!token) {
    //   return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    // }

    const payload = await getSessionPayload();
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);

    if (searchParams.get("distinctEmployees") === "1") {
      const conn = await getDbConnection();
      const [rows] = await conn.execute(
        `SELECT DISTINCT TRIM(employee_name) AS name
         FROM invoices
         WHERE employee_name IS NOT NULL AND TRIM(employee_name) <> ''
         ORDER BY name ASC`,
      );
      return NextResponse.json({
        success: true,
        employees: (rows || []).map((r) => r.name).filter(Boolean),
      });
    }

    const page = Number(searchParams.get("page")) || 1;
    const limit = Number(searchParams.get("limit")) || 20;
    const offset = (page - 1) * limit;

    const sortByRaw = searchParams.get("sort") || "created_at";
    const allowedSort = ["created_at", "invoice_date", "invoice_number"];
    const sortBy = allowedSort.includes(sortByRaw) ? sortByRaw : "created_at";
    const sortOrder = searchParams.get("order") === "asc" ? "ASC" : "DESC";

    const search = searchParams.get("search");
    const fromDate = searchParams.get("fromDate");
    const toDate = searchParams.get("toDate");
    const invoiceType = searchParams.get("invoiceType");
    const statusFilter = searchParams.get("status");
    const includeDetails = searchParams.get("includeDetails") !== "0";
    const includeCount = searchParams.get("includeCount") !== "0";

    console.time("[invoice-table] total");
    const conn = await getDbConnection();
    await ensureDocumentFromCompanyColumns(conn);

    let where = "WHERE 1=1";
    const values = [];

    const invoiceIdsParam = searchParams.get("invoiceIds");
    if (invoiceIdsParam) {
      const ids = invoiceIdsParam
        .split(",")
        .map((s) => parseInt(String(s).trim(), 10))
        .filter((n) => Number.isFinite(n) && n > 0);
      if (ids.length > 0) {
        where += ` AND id IN (${ids.map(() => "?").join(",")})`;
        values.push(...ids);
      }
    }

    if (search) {
      where = appendInvoiceTableSearchWhere(search, where, values);
    }

    if (fromDate) {
      where += " AND invoice_date >= ?";
      values.push(fromDate);
    }

    if (toDate) {
      where += " AND invoice_date <= ?";
      values.push(toDate);
    }

    if (invoiceType) {
      where += " AND type = ?";
      values.push(invoiceType);
    }

    const employeeNameFilter = searchParams.get("employeeName");
    if (employeeNameFilter) {
      where += " AND employee_name = ?";
      values.push(employeeNameFilter);
    }

    // Role-based access: non-privileged users can only see invoices they created
    const userRole = String(payload?.role || "").toUpperCase().trim();
    const sessionUsername = payload?.username || null;
    const PRIVILEGED_ROLES = [
      "SUPERADMIN",
      "ADMIN",
      "EA",
      "DIRECTOR",
      "SERVICE HEAD",
      "TEAM LEADER",
      "SALES HEAD",
      "HR HEAD",
      "HR MANAGER",
    ];
    const hasAccountant = isAccountantRole(userRole);
    const isPrivileged = PRIVILEGED_ROLES.includes(userRole) || hasAccountant;
    const isSuperadmin = userRole === "SUPERADMIN";
    const seeAllPerforma = canSeeAllPerformaInvoices(payload);
    const isPerformaOnly =
      String(invoiceType || "").trim().toLowerCase() === "performa";

    if (isPerformaOnly) {
      // Performa list: SUPERADMIN + ACCOUNTANT see all; others see only own
      if (!seeAllPerforma && sessionUsername) {
        where += ` AND ${OWN_INVOICE_CREATOR_SQL}`;
        values.push(sessionUsername, sessionUsername);
      }
    } else if (!isPrivileged && sessionUsername) {
      // Tax / mixed list: non-privileged users only see invoices they created
      where += ` AND ${OWN_INVOICE_CREATOR_SQL}`;
      values.push(sessionUsername, sessionUsername);
    } else if (isPrivileged && !seeAllPerforma && sessionUsername) {
      // Privileged roles see all tax invoices; performa limited to own unless accountant/superadmin
      where += ` AND ((type IS NULL OR LOWER(TRIM(type)) <> 'performa') OR ${OWN_INVOICE_CREATOR_SQL})`;
      values.push(sessionUsername, sessionUsername);
    }

    let total = null;
    let totalPages = null;
    let rows;

    console.time("[invoice-table] main-query");
    if (statusFilter) {
      rows = await fetchInvoicesFastWithStatusFilter(conn, {
        where,
        values,
        sortBy,
        sortOrder,
        limit,
        offset,
        statusFilter,
      });
    } else {
      rows = await fetchInvoicesFast(conn, {
        where,
        values,
        sortBy,
        sortOrder,
        limit,
        offset,
      });
    }
    console.timeEnd("[invoice-table] main-query");

    let data;
    if (!includeDetails) {
      data = rows.map((invoice) => ({
        ...invoice,
        items: [],
        linkedStatements: [],
      }));
    } else {
      console.time("[invoice-table] enrich");
      data = await enrichInvoicesWithDetails(conn, rows);
      console.timeEnd("[invoice-table] enrich");
    }

    const hasMore = rows.length === limit;
    console.timeEnd("[invoice-table] total");

    return NextResponse.json({
      success: true,
      data,
      meta: {
        page,
        limit,
        total,
        totalPages,
        hasMore,
      },
    });
  } catch (err) {
    console.error("Invoice list error:", err);
    return NextResponse.json(
      {
        error: "Failed to fetch invoices",
        detail: err?.message || String(err),
      },
      { status: 500 },
    );
  }
}

export async function POST(req) {
  let conn;
  try {
    const token = req.cookies.get("token")?.value;
    if (!token)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const payload = await getSessionPayload();
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();

    console.log("Invoice creation request body:", { quotation_id: body.quotation_id, customer_name: body.customer_name });

    const {
      quotation_id = null,
      invoice_date,
      order_date = null,
      due_date,
      customer_name,
      customer_email = null,
      customer_phone = null,
      billing_address,
      shipping_address = null,
      Consignee = null,
      Consignee_Contact = null,
      gst_number = null,
      state = null,
      state_code = null,
      items,
      subtotal,
      cgst,
      sgst,
      igst,
      total_tax,
      round_off,
      grand_total,
      amount_paid = 0,
      balance_amount,
      payment_status = "UNPAID",
      notes = null,
      terms_conditions = null,
      buyers_order_no = null,
      order_id: bodyOrderId = null,
      eway_bill_no = null,
      delivery_challan_no = null,
      linked_trans_ids = null,
      customer_id: bodyCustomerId,
      cgst_rate: bodyCgstRate = 0,
      sgst_rate: bodySgstRate = 0,
      igst_rate: bodyIgstRate = 0,
      invoice_type = "tax",
      status: bodyStatus = null,
    } = body;

    const customerIdSql =
      bodyCustomerId != null && String(bodyCustomerId).trim() !== ""
        ? String(bodyCustomerId).trim()
        : null;

    const linkedTransIdsJson =
      linked_trans_ids && linked_trans_ids.length > 0
        ? JSON.stringify(linked_trans_ids)
        : null;

    const resolvedBuyersOrderNo = String(
      buyers_order_no ?? bodyOrderId ?? "",
    ).trim();
    const buyersOrderNoSql = resolvedBuyersOrderNo || null;

    const pool = await getDbConnection();
    conn = await pool.getConnection();
    await ensureDocumentFromCompanyColumns(conn);

    const isPerformaCreate =
      String(invoice_type || "").trim().toLowerCase() === "performa";
    if (!isPerformaCreate) {
      const existing = await findActiveInvoiceForOrder(conn, {
        order_id: buyersOrderNoSql,
        quote_number: quotation_id,
      });
      if (existing?.invoice_number) {
        return NextResponse.json(
          {
            error:
              `An invoice already exists for this order (${existing.invoice_number}). ` +
              "Delete or cancel the existing invoice before creating a new tax invoice.",
            existing_invoice_number: existing.invoice_number,
            existing_invoice_id: existing.id,
          },
          { status: 409 },
        );
      }
    }

    const createdBy = payload?.username || null;

    // Fetch employee name from quotation if quotation_id is provided
    let employeeName = payload?.username || null;
    let quotationLetterheadRow = null;
    console.log("Initial employeeName from session:", employeeName);
    console.log("quotation_id:", quotation_id);
    if (quotation_id) {
      try {
        const quoteLetterheadCols =
          "emp_name, from_company, from_gst, from_address, from_mobile, from_email, from_state, logo_file, `CIN_new`";
        // First try to find by quote_number
        let [quoteResult] = await conn.execute(
          `SELECT ${quoteLetterheadCols} FROM quotations_records WHERE quote_number = ?`,
          [quotation_id]
        );
        console.log("Quotation query result (by quote_number):", quoteResult);

        // If not found by quote_number, try by primary key S.No.
        if (quoteResult.length === 0) {
          [quoteResult] = await conn.execute(
            `SELECT ${quoteLetterheadCols} FROM quotations_records WHERE \`S.No.\` = ?`,
            [quotation_id]
          );
          console.log("Quotation query result (by S.No.):", quoteResult);
        }

        if (quoteResult.length > 0) {
          quotationLetterheadRow = quoteResult[0];
          if (quoteResult[0].emp_name) {
            employeeName = quoteResult[0].emp_name;
            console.log("Employee name from quotation (emp_name):", employeeName);
          } else {
            console.log("Quotation found but no emp_name, using session username:", employeeName);
          }
        }
      } catch (err) {
        console.error("Failed to fetch employee name from quotation:", err);
        // Fall back to session username
      }
    } else {
      console.log("No quotation_id provided, using session username:", employeeName);
    }

    await ensureQuotationHideGstColumn(conn);
    const hideGstBreakdown = hideGstBreakdownFromBody(body);

    await conn.beginTransaction();

    // Generate invoice number from DB sequence (no hardcoded segment)
    const now = new Date();
    // Indian FY: Apr–Mar → e.g. DYN/2026-27/001 (not calendar month like 2026-04)
    const getDefaultPrefix = (date) => {
      const month = date.getMonth() + 1; // 1–12
      const year = date.getFullYear();
      const startYear = month >= 4 ? year : year - 1;
      const endYear2Digits = String((startYear + 1) % 100).padStart(2, "0");
      return `DYN/${startYear}-${endYear2Digits}/`;
    };

    // For performa invoices, use DYN/PI- prefix
    const getPerformaPrefix = () => {
      return `DYN/PI-`;
    };

    const serverInvoiceDate = invoice_date || now.toISOString().split("T")[0];
    const serverOrderDate =
      order_date != null && String(order_date).trim() !== ""
        ? String(order_date).slice(0, 10)
        : null;
    const dateForPrefix = invoice_date
      ? new Date(`${String(invoice_date).slice(0, 10)}T12:00:00`)
      : now;
    
    // Choose prefix based on invoice type
    const invoicePrefix = invoice_type === "performa" ? getPerformaPrefix() : getDefaultPrefix(dateForPrefix);

    let attempt = 0;
    let finalInvoiceNumber = "";
    let invoiceId = null;

    while (attempt < 5) {
      const [existing] = await conn.execute(
        `SELECT invoice_number FROM invoices 
         WHERE invoice_number LIKE ? 
         ORDER BY invoice_number DESC 
         LIMIT 1`,
        [`${invoicePrefix}%`],
      );

      let increment = 1;
      if (existing.length > 0) {
        const lastInvoice = existing[0].invoice_number || "";
        const lastIncrement = parseInt(
          lastInvoice.replace(invoicePrefix, ""),
          10,
        );
        if (!Number.isNaN(lastIncrement)) increment = lastIncrement + 1;
      }

      // Format the number with padding (3 digits for tax invoices, 3 digits for performa)
      const paddingLength = 3;
      finalInvoiceNumber = `${invoicePrefix}${increment.toString().padStart(paddingLength, "0")}`;

      try {
        // Insert the invoice header
        // Ensure linked_trans_ids column exists
        try {
          await conn.execute("SELECT linked_trans_ids FROM invoices LIMIT 1");
        } catch (_) {
          try {
            await conn.execute(
              "ALTER TABLE invoices ADD COLUMN linked_trans_ids TEXT NULL"
            );
          } catch (__) {}
        }
        try {
          await conn.execute("SELECT customer_id FROM invoices LIMIT 1");
        } catch (_) {
          try {
            await conn.execute(
              "ALTER TABLE invoices ADD COLUMN customer_id VARCHAR(64) NULL",
            );
          } catch (__) {}
        }

        // Ensure cgst_rate, sgst_rate, igst_rate columns exist
        try {
          await conn.execute("SELECT cgst_rate FROM invoices LIMIT 1");
        } catch (_) {
          try {
            await conn.execute("ALTER TABLE invoices ADD COLUMN cgst_rate DECIMAL(5,2) NULL DEFAULT 0");
            await conn.execute("ALTER TABLE invoices ADD COLUMN sgst_rate DECIMAL(5,2) NULL DEFAULT 0");
            await conn.execute("ALTER TABLE invoices ADD COLUMN igst_rate DECIMAL(5,2) NULL DEFAULT 0");
          } catch (__) {}
        }

        // Check if employee_name column exists
        let employeeNameColumnExists = false;
        try {
          await conn.execute("SELECT employee_name FROM invoices LIMIT 1");
          employeeNameColumnExists = true;
          console.log("employee_name column exists in invoices table (POST)");
        } catch (_) {
          try {
            await conn.execute("ALTER TABLE invoices ADD COLUMN employee_name VARCHAR(255) NULL DEFAULT NULL AFTER gst_number");
            employeeNameColumnExists = true;
            console.log("Added employee_name column to invoices table (POST)");
          } catch (__) {
            console.error("Failed to add employee_name column to invoices table (POST)");
          }
        }

        // Ensure status column exists
        let statusColumnExists = false;
        try {
          await conn.execute("SELECT status FROM invoices LIMIT 1");
          statusColumnExists = true;
        } catch (_) {
          try {
            await conn.execute("ALTER TABLE invoices ADD COLUMN status ENUM('PAID', 'PARTIAL PAID', 'CANCELLED') NULL DEFAULT NULL");
            statusColumnExists = true;
          } catch (__) {}
        }

        // Ensure created_by column exists
        let createdByColumnExists = false;
        try {
          await conn.execute("SELECT created_by FROM invoices LIMIT 1");
          createdByColumnExists = true;
        } catch (_) {
          try {
            await conn.execute("ALTER TABLE invoices ADD COLUMN created_by VARCHAR(255) NULL DEFAULT NULL AFTER employee_name");
            try {
              await conn.execute("CREATE INDEX idx_invoice_created_by ON invoices(created_by)");
            } catch (___) {}
            createdByColumnExists = true;
          } catch (__) {
            console.error("Failed to add created_by column to invoices table (POST)");
          }
        }

        // Dynamically build INSERT so columns, placeholders, and values always match
        const columns = [];
        const values = [];
        const placeholders = [];

        const pushCol = (name, val) => {
          columns.push(name);
          placeholders.push("?");
          values.push(val);
        };

        pushCol("quotation_id", quotation_id);
        pushCol("invoice_number", finalInvoiceNumber);
        pushCol("invoice_date", serverInvoiceDate);
        pushCol("order_date", serverOrderDate);
        pushCol("due_date", due_date);
        pushCol("customer_name", customer_name);
        pushCol("customer_email", customer_email);
        pushCol("customer_phone", customer_phone);
        pushCol("billing_address", billing_address);
        pushCol("shipping_address", shipping_address);
        pushCol("Consignee", Consignee);
        pushCol("Consignee_Contact", Consignee_Contact);
        pushCol("gst_number", gst_number);

        if (employeeNameColumnExists) {
          pushCol("employee_name", employeeName);
        }
        if (createdByColumnExists) {
          pushCol("created_by", createdBy);
        }

        pushCol("state", state);
        pushCol("state_code", state_code);
        pushCol("subtotal", subtotal);
        pushCol("cgst", cgst);
        pushCol("sgst", sgst);
        pushCol("igst", igst);
        pushCol("total_tax", total_tax);
        pushCol("round_off", round_off || 0);
        pushCol("grand_total", grand_total);
        pushCol("amount_paid", amount_paid);
        pushCol("balance_amount", balance_amount);
        pushCol("payment_status", payment_status);
        pushCol("notes", notes);
        pushCol("terms_conditions", terms_conditions);
        pushCol("buyers_order_no", buyersOrderNoSql);
        pushCol("eway_bill_no", eway_bill_no);
        pushCol("delivery_challan_no", delivery_challan_no);
        pushCol("customer_id", customerIdSql);
        pushCol("linked_trans_ids", linkedTransIdsJson);
        pushCol("cgst_rate", bodyCgstRate);
        pushCol("sgst_rate", bodySgstRate);
        pushCol("igst_rate", bodyIgstRate);
        pushCol("type", invoice_type);
        pushCol("hide_gst_breakdown", hideGstBreakdown ? 1 : 0);

        if (statusColumnExists) {
          pushCol("status", bodyStatus);
        }

        const letterhead = letterheadPayloadForRole(
          body,
          payload.role,
          quotationLetterheadRow,
        );
        pushCol("from_company", letterhead.from_company);
        pushCol("from_gst", letterhead.from_gst);
        pushCol("from_address", letterhead.from_address);
        pushCol("from_mobile", letterhead.from_mobile);
        pushCol("from_email", letterhead.from_email);
        pushCol("from_state", letterhead.from_state);
        pushCol("logo_file", letterhead.logo_file);
        pushCol("CIN_new", letterhead.CIN_new);

        columns.push("created_at");
        placeholders.push("NOW()");

        const insertQuery = `INSERT INTO invoices (${columns.join(", ")}) VALUES (${placeholders.join(", ")})`;
        const insertValues = values;

        const [result] = await conn.execute(insertQuery, insertValues);

        console.log("Inserted invoice with employee_name:", { invoice_number: finalInvoiceNumber, employee_name: employeeName, insertId: result.insertId });

        invoiceId = result.insertId;
        // Success, break retry loop
        break;
      } catch (err) {
        // If unique constraint exists and we hit duplicate, retry with next seq
        if (err && (err.code === "ER_DUP_ENTRY" || err.errno === 1062)) {
          attempt += 1;
          continue;
        }
        throw err;
      }
    }

    if (!finalInvoiceNumber || !invoiceId) {
      throw new Error("Failed to generate unique invoice number");
    }

    await ensureInvoiceItemsInsertReady(conn);

    // Insert invoice_items for each item
    for (let item of items) {
      const item_name = item.item_name || null;
      const item_code = item.item_code || null;
      const description = item.description || null;
      const hsn_code = item.hsn_code || null;
      const quantity = item.quantity || 0;
      const rate = item.rate || 0;
      const discount_percent = item.discount_percent || 0;
      const discount_amount = item.discount_amount || 0;
      const taxable_value = item.taxable_value ?? 0;
      const cgst_percent = hideGstBreakdown ? null : item.cgst_percent ?? 0;
      const sgst_percent = hideGstBreakdown ? null : item.sgst_percent ?? 0;
      const igst_percent = hideGstBreakdown ? null : item.igst_percent ?? 0;
      const cgst_amount = hideGstBreakdown ? null : item.cgst_amount ?? 0;
      const sgst_amount = hideGstBreakdown ? null : item.sgst_amount ?? 0;
      const igst_amount = hideGstBreakdown ? null : item.igst_amount ?? 0;
      const total_amount = item.total_amount ?? taxable_value;

      await conn.execute(
        `INSERT INTO invoice_items 
         (invoice_id, item_code, product_number, item_name, description, hsn_code, quantity, rate, discount_percent, 
          discount_amount, taxable_value, cgst_percent, sgst_percent, igst_percent, 
          cgst_amount, sgst_amount, igst_amount, total_amount, image_url, created_at) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
        [
          invoiceId,
          item_code,
          item.product_number || null,
          item_name,
          description,
          hsn_code,
          quantity,
          rate,
          discount_percent,
          discount_amount,
          taxable_value,
          cgst_percent,
          sgst_percent,
          igst_percent,
          cgst_amount,
          sgst_amount,
          igst_amount,
          total_amount,
          item.imageUrl || item.image_url || null,
        ],
      );
    }

    await conn.commit();

    const isPerformaInvoice =
      String(invoice_type || "").trim().toLowerCase() === "performa";
    if (!isPerformaInvoice && resolvedBuyersOrderNo) {
      try {
        await linkCreatedInvoiceToNeworder(conn, {
          orderId: resolvedBuyersOrderNo,
          invoiceNumber: finalInvoiceNumber,
          invoiceDate: invoice_date,
        });
      } catch (linkErr) {
        console.error("Invoice POST link neworder.invoice_number:", linkErr);
      }
    }

    try {
      const transIdsForSettle = parseTransIds(linkedTransIdsJson);
      if (invoiceId && transIdsForSettle.length) {
        await settleStatementsForInvoicePayment(conn, {
          invoiceId,
          invoiceNumber: finalInvoiceNumber,
          transIds: transIdsForSettle,
        });
      }
    } catch (settleErr) {
      console.error("Invoice POST statement settle:", settleErr);
    }

    try {
      const orderId = resolvedBuyersOrderNo;
      await syncInvoiceAndOrderPaymentLink(conn, {
        invoiceNumbers: [finalInvoiceNumber],
        orderIds: orderId ? [orderId] : [],
      });
    } catch (syncErr) {
      console.error("Invoice POST order payment sync:", syncErr);
    }

    return NextResponse.json({
      success: true,
      invoiceNumber: finalInvoiceNumber,
      invoiceId: invoiceId,
    });
  } catch (e) {
    console.error("Invoice submission error:", e);
    if (conn) {
      try {
        await conn.rollback();
      } catch (rollbackError) {
        console.error("Rollback Error:", rollbackError);
      }
    }
    return NextResponse.json(
      { success: false, error: e.message },
      { status: 500 },
    );
  } finally {
    try {
      conn?.release?.();
    } catch {}
  }
}
