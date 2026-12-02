import {
  orderInvoiceHasPaymentLink,
  parseOrderLinkedPayments,
  sumStatementLinkedOrderPayments,
  getOrderPaymentsLinkedToInvoice,
  orderHasInvoiceNumber,
  parseInvoiceLinkedTransIds,
} from "@/lib/orderLinkedPaymentsDisplay";
import { getAdminOrderTotalAmount } from "@/lib/adminOrderAmounts";

/** Without invoice link, neworder.payment_amount counts only for orders before this date. */
export const LEGACY_NEWORDER_PAYMENT_AMOUNT_BEFORE_YMD = "2026-04-08";

export function orderDateYmdForPaymentRules(order) {
  if (!order) return null;
  const created = order.created_at;
  if (created != null && created !== "") {
    if (created instanceof Date && !Number.isNaN(created.getTime())) {
      return created.toISOString().slice(0, 10);
    }
    const s = String(created).trim();
    const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
    if (m) return m[1];
  }
  const invDate = order.invoice_date;
  if (invDate != null && invDate !== "") {
    const s = String(invDate).trim();
    const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
    if (m) return m[1];
  }
  const oid = String(order.order_id ?? "").trim();
  if (/^\d{8}/.test(oid)) {
    return `${oid.slice(0, 4)}-${oid.slice(4, 6)}-${oid.slice(6, 8)}`;
  }
  return null;
}

/** Show booking / neworder payment_amount when there is no invoice Link Payment. */
export function allowNeworderPaymentAmountWithoutInvoiceLink(order) {
  const ymd = orderDateYmdForPaymentRules(order);
  if (!ymd) return false;
  return ymd < LEGACY_NEWORDER_PAYMENT_AMOUNT_BEFORE_YMD;
}

/** Accountant-recorded `payment_amount` on neworder (excludes booking advance only). */
export function neworderRecordedPaymentAmountIsEmpty(order) {
  const raw = order?.payment_amount;
  if (raw == null || String(raw).trim() === "") return true;
  return sumOrderPaymentAmounts(order) <= 0;
}

function advanceRequestedForOrderListPaid(order) {
  const adv = Number(order?.advance_requested);
  if (!Number.isFinite(adv) || adv <= 0) return 0;
  return adv;
}

function orderTotalForPaidCap(order) {
  const invGrand = Number(order?.invoice_grand_total);
  if (Number.isFinite(invGrand) && invGrand > 0) return invGrand;
  return getAdminOrderTotalAmount(order);
}

/**
 * Order payments are stored as comma-separated CSV on neworder:
 * payment_id, payment_date, payment_amount.
 * Booking advance may only set transaction_id + payment_amount (payment_id empty).
 */

function splitCsv(value) {
  return (value ?? "")
    .toString()
    .split(",")
    .map((s) => s.trim());
}

function lookupStatementPaymentForTransId(order, transId) {
  const map = order?.statement_payments_by_trans_id;
  if (!map || typeof map !== "object" || !transId) return null;
  const key = String(transId).trim();
  if (map[key]) return map[key];
  const lower = key.toLowerCase();
  for (const [k, v] of Object.entries(map)) {
    if (String(k).trim().toLowerCase() === lower) return v;
  }
  return null;
}

/** Amounts from `statements` table (attached on server as statement_payments_by_trans_id). */
function applyStatementAmountsToPaymentRows(order, rows) {
  if (!order?.statement_payments_by_trans_id) return rows;
  return rows.map((row) => {
    const stmt = lookupStatementPaymentForTransId(order, row.id);
    if (!stmt || !(Number(stmt.amount) > 0)) return row;
    return {
      ...row,
      amount: String(stmt.amount),
      date: stmt.date || row.date,
    };
  });
}

export function buildOrderPaymentRows(order) {
  const amounts = splitCsv(order?.payment_amount).filter(Boolean);
  if (!amounts.length) return [];

  const dates = splitCsv(order?.payment_date);
  const idsFromPaymentId = splitCsv(order?.payment_id);
  const transactionId = (order?.transaction_id ?? "").toString().trim();

  let rows = amounts.map((amount, i) => {
    let id = idsFromPaymentId[i] || "";
    if (!id && i === 0 && transactionId) id = transactionId;
    const date =
      dates[i] ||
      dates[0] ||
      (i === 0 ? (order?.payment_date ?? "") : "") ||
      "";
    return { id, date, amount };
  });

  rows = collapseDuplicateAdvanceEntry(rows);
  rows = applyStatementAmountsToPaymentRows(order, rows);
  return rows.filter((r) => {
    const amt = Number(r.amount);
    return !Number.isNaN(amt) && amt !== 0;
  });
}

/** Payment history modal: rows with statement amounts when available. */
export function buildOrderPaymentHistoryRows(order) {
  const rows = buildOrderPaymentRows(order);
  const map = order?.statement_payments_by_trans_id;
  if (!map || typeof map !== "object") {
    return rows;
  }

  const seen = new Set(
    rows.map((r) => String(r.id || "").trim().toLowerCase()).filter(Boolean),
  );
  const merged = [...rows];

  for (const stmt of Object.values(map)) {
    const tid = String(stmt?.trans_id ?? "").trim();
    const amt = Number(stmt?.amount);
    if (!tid || !(amt > 0) || seen.has(tid.toLowerCase())) continue;
    merged.push({
      id: tid,
      date: stmt.date || "",
      amount: String(amt),
    });
    seen.add(tid.toLowerCase());
  }

  return merged.filter((r) => Number(r.amount) > 0);
}

export function sumOrderPaymentHistoryAmount(order) {
  return buildOrderPaymentHistoryRows(order).reduce(
    (sum, r) => sum + (Number(r.amount) || 0),
    0,
  );
}

/**
 * Invoice / approval column hover: one row per trans_id, amount from `statements` when attached.
 */
export function getOrderPaymentHoverLines(order) {
  const invoiceLinked =
    orderHasInvoiceNumber(order) && orderInvoiceHasPaymentLink(order);
  const linkedIds = invoiceLinked
    ? parseInvoiceLinkedTransIds(order?.invoice_linked_trans_ids)
    : [];
  const linkedIdSet =
    invoiceLinked && linkedIds.length
      ? new Set(linkedIds.map((id) => id.toLowerCase()))
      : null;

  let lines = buildOrderPaymentHistoryRows(order)
    .map((r) => ({
      trans_id: String(r.id || "").trim(),
      date: (r.date || "").trim() || null,
      amount: Number(r.amount) || 0,
    }))
    .filter((l) => l.trans_id && l.amount > 0);

  if (linkedIdSet?.size) {
    lines = lines.filter((l) => linkedIdSet.has(l.trans_id.toLowerCase()));
  }

  if (!lines.length && invoiceLinked) {
    lines = getOrderPaymentsLinkedToInvoice(order)
      .map((p) => {
        const tid = String(p.trans_id || "").trim();
        const stmt = lookupStatementPaymentForTransId(order, tid);
        const amount =
          Number(stmt?.amount) > 0
            ? Number(stmt.amount)
            : Number(p.amount) || 0;
        return {
          trans_id: tid,
          date: p.date || stmt?.date || null,
          amount,
        };
      })
      .filter((l) => l.trans_id && l.amount > 0);
  }

  const deduped = new Map();
  for (const line of lines) {
    const key = line.trans_id.toLowerCase();
    if (!deduped.has(key)) {
      deduped.set(key, line);
    }
  }

  return [...deduped.values()];
}

export function sumOrderPaymentHoverLines(order) {
  return getOrderPaymentHoverLines(order).reduce(
    (s, p) => s + (Number(p.amount) || 0),
    0,
  );
}

/** Same advance recorded at booking and again via Edit Payment (amount CSV doubled). */
function collapseDuplicateAdvanceEntry(rows) {
  if (rows.length !== 2) return rows;
  const amt0 = Number(rows[0].amount);
  const amt1 = Number(rows[1].amount);
  if (Number.isNaN(amt0) || amt0 !== amt1) return rows;

  const withId = rows.filter((r) => (r.id || "").trim());
  const withoutId = rows.filter((r) => !(r.id || "").trim());
  if (withId.length === 1 && withoutId.length === 1) {
    return [withId[0]];
  }
  return rows;
}

/** Payment-pending popover / reports: CSV rows + statement linked_payments_json. */
export function buildPaymentLinesForDisplay(order) {
  const csvLines = buildOrderPaymentRows(order).map((row) => ({
    ref: (row.id || "").trim() || null,
    date: (row.date || "").trim() || null,
    amount: Number(row.amount) || 0,
  }));

  const linked = parseOrderLinkedPayments(order);
  if (!linked.length) {
    return csvLines;
  }

  const fromLinked = linked
    .map((p) => ({
      ref: String(p.trans_id ?? "").trim() || null,
      date: p.date ? String(p.date).slice(0, 10) : null,
      amount: Number(p.amount) || 0,
    }))
    .filter((r) => r.amount > 0);

  if (!csvLines.length) {
    return fromLinked;
  }

  const linkedHasMeta = fromLinked.some((l) => l.date || l.ref);
  if (fromLinked.length === csvLines.length) {
    return csvLines.map((line, i) => {
      const linkedLine =
        fromLinked.find(
          (l) =>
            l.ref &&
            line.ref &&
            l.ref.toLowerCase() === line.ref.toLowerCase(),
        ) ?? fromLinked[i];
      const stmt = lookupStatementPaymentForTransId(order, line.ref);
      const stmtAmt = Number(stmt?.amount);
      const linkedAmt = Number(linkedLine?.amount);
      const csvAmt = Number(line.amount);
      let amount = csvAmt || 0;
      if (Number.isFinite(linkedAmt) && linkedAmt > 0) amount = linkedAmt;
      if (Number.isFinite(stmtAmt) && stmtAmt > 0) amount = stmtAmt;
      return {
        amount,
        date: line.date || linkedLine?.date || stmt?.date || null,
        ref: line.ref || linkedLine?.ref || null,
      };
    });
  }

  if (linkedHasMeta && fromLinked.length >= csvLines.length) {
    return fromLinked;
  }

  return csvLines.map((line, i) => {
    const linkedLine =
      fromLinked.find(
        (l) =>
          l.ref && line.ref && l.ref.toLowerCase() === line.ref.toLowerCase(),
      ) ?? fromLinked[i];
    const stmt = lookupStatementPaymentForTransId(order, line.ref);
    const stmtAmt = Number(stmt?.amount);
    const linkedAmt = Number(linkedLine?.amount);
    const csvAmt = Number(line.amount);
    let amount = csvAmt || 0;
    if (Number.isFinite(linkedAmt) && linkedAmt > 0) amount = linkedAmt;
    if (Number.isFinite(stmtAmt) && stmtAmt > 0) amount = stmtAmt;
    return {
      amount,
      date: line.date || linkedLine?.date || stmt?.date || null,
      ref: line.ref || linkedLine?.ref || null,
    };
  });
}

export function sumOrderPaymentAmounts(order) {
  return buildOrderPaymentRows(order)
    .map((r) => Number(r.amount))
    .filter((n) => !Number.isNaN(n))
    .reduce((sum, n) => sum + n, 0);
}

const inrAmountOptions = {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
};

function formatInrNumber(n) {
  return `₹${n.toLocaleString("en-IN", inrAmountOptions)}`;
}

/** Display on order view: booking advance (`advance_requested` only). */
export function formatOrderRequestedAmountInr(order) {
  const adv = order?.advance_requested;
  if (adv != null && String(adv).trim() !== "") {
    const n = Number(adv);
    if (Number.isFinite(n)) {
      return formatInrNumber(n);
    }
  }
  return "";
}

/** Display on order view: recorded payments (`payment_amount`, or invoice Link Payment). */
export function formatOrderPaymentAmountInr(order) {
  if (orderInvoiceHasPaymentLink(order)) {
    const linked = getOrderPaymentsLinkedToInvoice(order);
    const formattedLinked = linked
      .map((p) => Number(p.amount))
      .filter((n) => Number.isFinite(n) && n > 0)
      .map((n) => formatInrNumber(n));
    if (formattedLinked.length) {
      return formattedLinked.join(", ");
    }
    const invPaid = Number(order?.invoice_amount_paid);
    if (Number.isFinite(invPaid) && invPaid > 0) {
      return formatInrNumber(invPaid);
    }
  }

  const raw = order?.payment_amount;
  if (raw == null || String(raw).trim() === "") return "";
  const parts = String(raw)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!parts.length) return "";
  return parts
    .map((p) => {
      const n = Number(p);
      return Number.isFinite(n) ? formatInrNumber(n) : p;
    })
    .join(", ");
}

/** Sales order view: requested until `payment_amount` is set, then payment (label always Payment Amount). */
export function getSalesOrderAmountFieldDisplay(order) {
  const paymentValue = formatOrderPaymentAmountInr(order);
  if (paymentValue) {
    return { label: "Payment Amount", value: paymentValue };
  }
  return {
    label: "Requested Amount",
    value: formatOrderRequestedAmountInr(order),
  };
}

/** Accountant / superadmin: separate requested + recorded payment on order view. */
export function roleShowsDualOrderAmountFields(userRole) {
  const role = String(userRole || "").toUpperCase();
  return role.includes("ACCOUNTANT") || role.includes("SUPERADMIN");
}

/** Booking advance from new order form (`advance_requested`, else legacy payment_amount). */
export function sumAdvanceRequestedForDisplay(order) {
  const adv = order?.advance_requested;
  if (adv != null && String(adv).trim() !== "") {
    const n = Number(adv);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return sumOrderPaymentAmounts(order);
}

/**
 * Order list Paid / Balance (admin / accounts / superadmin).
 * Invoice Link Payment → invoice-linked amounts; otherwise neworder payment fields:
 * — before LEGACY_NEWORDER_PAYMENT_AMOUNT_BEFORE_YMD: advance_requested or payment_amount;
 * — after that date: advance_requested only until accountant sets payment_amount.
 */
/**
 * Accounts balance: deduct only payments linked on the invoice (Link Payment).
 * Booking advance / neworder payment_amount without invoice link → 0.
 */
export function getOrderInvoiceLinkedPaidAmount(order) {
  if (!orderInvoiceHasPaymentLink(order)) return 0;

  let paid =
    sumOrderPaymentHoverLines(order) || sumStatementLinkedOrderPayments(order);

  if (!(paid > 0)) {
    const invPaid = Number(order?.invoice_amount_paid);
    if (Number.isFinite(invPaid) && invPaid > 0) {
      paid = invPaid;
    }
  }

  const orderTotal = orderTotalForPaidCap(order);
  if (orderTotal > 0) {
    paid = Math.min(paid, orderTotal);
  }
  return Math.max(0, paid);
}

export function getOrderPaidAmountForDisplay(order) {
  const orderTotal = orderTotalForPaidCap(order);
  let paid = 0;

  if (orderInvoiceHasPaymentLink(order)) {
    const invPaid = Number(order?.invoice_amount_paid);
    if (Number.isFinite(invPaid) && invPaid >= 0) {
      paid = invPaid;
    } else {
      paid = sumStatementLinkedOrderPayments(order);
    }
  } else if (allowNeworderPaymentAmountWithoutInvoiceLink(order)) {
    paid = sumAdvanceRequestedForDisplay(order);
  } else if (neworderRecordedPaymentAmountIsEmpty(order)) {
    paid = advanceRequestedForOrderListPaid(order);
  } else {
    paid = sumOrderPaymentAmounts(order);
  }

  if (orderTotal > 0) {
    paid = Math.min(paid, orderTotal);
  }
  return paid;
}

/** Order list UI: paid figure is booking advance only (no invoice link, no payment_amount). */
export function orderListPaidAmountIsRequestedOnly(order) {
  if (getOrderPaidAmountForDisplay(order) <= 0) return false;
  if (orderInvoiceHasPaymentLink(order)) return false;
  if (!neworderRecordedPaymentAmountIsEmpty(order)) return false;
  return advanceRequestedForOrderListPaid(order) > 0;
}

/** Payment lines for list / View Payment when no invoice link (date cutoff applies). */
export function buildOrderOnlyPaymentLinesForDisplay(order) {
  if (orderInvoiceHasPaymentLink(order)) {
    return [];
  }
  const legacyNeworderPayments = allowNeworderPaymentAmountWithoutInvoiceLink(
    order,
  );
  if (!legacyNeworderPayments && !neworderRecordedPaymentAmountIsEmpty(order)) {
    return [];
  }
  const adv = Number(order?.advance_requested);
  if (Number.isFinite(adv) && adv > 0) {
    const tid = String(order?.transaction_id || order?.payment_id || "")
      .split(",")[0]
      .trim();
    const pDate = order?.payment_date
      ? String(order.payment_date).split(",")[0].trim().slice(0, 10)
      : null;
    return [
      {
        ref: tid || null,
        date: pDate,
        amount: adv,
      },
    ];
  }
  return buildOrderPaymentRows(order).map((row) => ({
    ref: (row.id || "").trim() || null,
    date: (row.date || "").trim() || null,
    amount: Number(row.amount) || 0,
  }));
}

function paymentFieldsFromRows(rows) {
  if (!rows.length) {
    return { payment_id: null, payment_date: null, payment_amount: null };
  }
  return {
    payment_id: rows.map((r) => (r.id || "").trim()).join(",") || null,
    payment_date: rows.map((r) => (r.date || "").trim()).join(",") || null,
    payment_amount: rows.map((r) => (r.amount || "").trim()).join(",") || null,
  };
}

/** Sum neworder.payment_amount whether single value or comma-separated. */
export function sumPaymentAmountCsv(value) {
  const parts = (value ?? "")
    .toString()
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!parts.length) return 0;
  return parts
    .map((p) => Number(p))
    .filter((n) => !Number.isNaN(n))
    .reduce((sum, n) => sum + n, 0);
}

function rowsFromPaymentCsvFields(payment_id, payment_date, payment_amount) {
  const amounts = splitCsv(payment_amount).filter(Boolean);
  if (!amounts.length) return [];

  const dates = splitCsv(payment_date);
  const ids = splitCsv(payment_id);
  return amounts.map((amount, i) => ({
    id: ids[i] || "",
    date: dates[i] || dates[0] || "",
    amount: String(amount).trim(),
  }));
}

/**
 * Keep existing order payments; append statement-linked lines (skip duplicate UTR/trans_id).
 */
export function mergeOrderPaymentWithLinkedCsv(order, linkedCsv) {
  const existing = buildOrderPaymentRows(order);
  if (!linkedCsv?.payment_amount) {
    return paymentFieldsFromRows(existing);
  }

  const linked = rowsFromPaymentCsvFields(
    linkedCsv.payment_id,
    linkedCsv.payment_date,
    linkedCsv.payment_amount,
  ).filter((r) => {
    const amt = Number(r.amount);
    return !Number.isNaN(amt) && amt !== 0;
  });

  if (!linked.length) {
    return paymentFieldsFromRows(existing);
  }

  const seenTransIds = new Set(
    existing
      .map((r) => (r.id || "").trim())
      .filter(Boolean),
  );

  const merged = [...existing];
  for (const row of linked) {
    const id = (row.id || "").trim();
    if (id) {
      if (seenTransIds.has(id)) continue;
      seenTransIds.add(id);
    }
    merged.push(row);
  }

  return paymentFieldsFromRows(merged);
}

/**
 * Accountant order report upload: payment CSV from form + invoice/statement link only.
 * Does not include booking advance already on neworder (order/new).
 */
export function resolveAccountUploadPaymentCsv(
  { payment_id, payment_date, payment_amount },
  linkedCsv,
) {
  const base = {
    payment_id: (payment_id ?? "").toString().trim(),
    payment_date: (payment_date ?? "").toString().trim(),
    payment_amount:
      payment_amount != null && payment_amount !== ""
        ? String(payment_amount).trim()
        : "",
    transaction_id: "",
  };

  if (linkedCsv?.payment_amount) {
    return mergeOrderPaymentWithLinkedCsv(base, linkedCsv);
  }

  return paymentFieldsFromRows(buildOrderPaymentRows(base));
}

/** Map statement-linked payment lines → neworder payment_id / payment_date / payment_amount CSV. */
export function linkedPaymentsToOrderPaymentCsv(payments) {
  const rows = (payments || []).map((p) => ({
    id: p.trans_id ? String(p.trans_id).trim() : "",
    date: p.date ? String(p.date).slice(0, 10) : "",
    amount:
      p.amount != null && p.amount !== "" && !Number.isNaN(Number(p.amount))
        ? String(Number(p.amount))
        : "",
  }));
  return paymentFieldsFromRows(rows.filter((r) => r.amount !== ""));
}

/**
 * When recording payment via API: avoid appending duplicate advance from booking.
 */
export function resolveNextPaymentCsv(order, { paymentId, paymentDate, paymentAmount }) {
  const prevIdsRaw = (order.payment_id || "").toString().trim();
  const prevDatesRaw = (order.payment_date || "").toString().trim();
  const prevAmountsRaw = (order.payment_amount || "").toString().trim();

  const transactionId = (order.transaction_id ?? "").toString().trim();
  const hasMultipleAmounts = prevAmountsRaw.includes(",");

  const addingAmount =
    paymentAmount !== null && paymentAmount !== undefined && !Number.isNaN(Number(paymentAmount));

  const legacyAdvanceOnly =
    transactionId &&
    prevAmountsRaw &&
    !hasMultipleAmounts &&
    !prevIdsRaw;

  if (legacyAdvanceOnly && addingAmount) {
    const existingAmt = Number(prevAmountsRaw);
    const sameAmount = Number(paymentAmount) === existingAmt;
    const newId = (paymentId ?? "").toString().trim();
    const sameOrMissingId = !newId || newId === transactionId;

    if (sameAmount && sameOrMissingId) {
      const nextIds = newId || transactionId;
      const nextDates =
        paymentDate ||
        prevDatesRaw ||
        (order.payment_date ? String(order.payment_date).trim() : null);
      return {
        nextIds,
        nextDates: nextDates || null,
        nextAmounts: prevAmountsRaw,
        skipAppend: true,
      };
    }
  }

  // No new amount: only attach UTR to existing line(s) — never append extra date/amount CSV slots
  if (!addingAmount) {
    const rows = buildOrderPaymentRows(order);
    const newId = (paymentId ?? "").toString().trim();
    if (newId && rows.length === 1 && !(rows[0].id || "").trim()) {
      rows[0].id = newId;
      if (paymentDate) rows[0].date = paymentDate;
      return { ...paymentFieldsFromRows(rows), skipAppend: true };
    }
    return {
      nextIds: prevIdsRaw || null,
      nextDates: prevDatesRaw || null,
      nextAmounts: prevAmountsRaw || null,
      skipAppend: true,
    };
  }

  let prevIds = prevIdsRaw;
  if (!prevIds && transactionId && prevAmountsRaw && !hasMultipleAmounts) {
    prevIds = transactionId;
  }

  const nextIds = paymentId
    ? prevIds ? `${prevIds},${paymentId}` : String(paymentId)
    : prevIds || null;
  const nextDates = paymentDate
    ? prevDatesRaw ? `${prevDatesRaw},${paymentDate}` : paymentDate
    : prevDatesRaw || null;
  const nextAmounts = prevAmountsRaw
    ? `${prevAmountsRaw},${paymentAmount}`
    : String(paymentAmount);

  return { nextIds, nextDates, nextAmounts, skipAppend: false };
}

/** Fix misaligned CSV (extra dates, duplicate advance). Returns null if unchanged. */
export function normalizeStoredPaymentFields(order) {
  const rows = buildOrderPaymentRows(order);
  const next = paymentFieldsFromRows(rows);

  const same =
    (order.payment_id || "").toString().trim() === (next.payment_id || "").trim() &&
    (order.payment_date || "").toString().trim() === (next.payment_date || "").trim() &&
    (order.payment_amount || "").toString().trim() === (next.payment_amount || "").trim();

  return same ? null : next;
}
