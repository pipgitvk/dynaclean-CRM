import { getAdminOrderTotalAmount } from "@/lib/adminOrderAmounts";
import { sumOrderPaymentAmounts } from "@/lib/orderPaymentHistory";
import {
  computeOrderPaymentRemaining,
  derivePaymentStatus,
  roundInr,
} from "@/lib/paymentOrderStatus";

/** Core neworder columns only (no invoice_* — not on all DBs). */
const NEWORDER_PAYMENT_COLUMNS = `
  order_id, totalamt, baseAmount, taxamt, payment_amount, payment_status,
  payment_id, transaction_id
`;

export function formatNeworderPaymentStatusLabel(statusKey) {
  const k = String(statusKey || "")
    .trim()
    .toLowerCase();
  if (k === "paid") return "Paid";
  if (k === "partially paid" || k === "partial paid") return "Partially paid";
  if (k === "over due" || k === "overdue") return "Over due";
  if (!k) return "Pending";
  return statusKey;
}

/** Map CRM neworder status label to GEM payment follow-up filter keys. */
export function gemPaymentKeyFromNeworderStatus(statusKey) {
  const k = String(statusKey || "")
    .trim()
    .toLowerCase();
  if (k === "paid") return "paid";
  if (k === "partially paid" || k === "partial paid") return "partial_paid";
  return "pending";
}

function resolveNeworderPaymentStatusKey(order, paid, total) {
  const stored = String(order?.payment_status || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
  if (stored) {
    if (stored === "paid") return "paid";
    if (stored === "partially paid" || stored === "partial paid") return "partially paid";
    if (stored === "overdue" || stored === "over due") return "over due";
    return stored;
  }
  return derivePaymentStatus({
    total,
    paidAmount: paid,
    deductionAmount: 0,
    isOverdue: false,
  });
}

export function neworderPaymentDisplayPayload(order) {
  if (!order) return null;
  const paid = Math.max(0, roundInr(sumOrderPaymentAmounts(order)));
  const total = getAdminOrderTotalAmount(order);
  const statusKey = resolveNeworderPaymentStatusKey(order, paid, total);
  const { remaining } = computeOrderPaymentRemaining(total, paid, 0);
  return {
    neworder_id: order.order_id,
    order_payment_status: statusKey,
    order_payment_status_label: formatNeworderPaymentStatusLabel(statusKey),
    order_payment_status_raw: order.payment_status,
    order_payment_amount: paid > 0 ? paid : null,
    order_total_amount: total > 0 ? total : null,
    order_payment_remaining: remaining > 0 ? remaining : null,
  };
}

export function mergeNeworderPaymentIntoFollowupRow(mapped, order) {
  const pay = neworderPaymentDisplayPayload(order);
  if (!pay) return mapped;
  return {
    ...mapped,
    payment_from_neworder: true,
    neworder_id: pay.neworder_id,
    payment_status_display: pay.order_payment_status_label,
    payment_status: gemPaymentKeyFromNeworderStatus(pay.order_payment_status),
    payment_received_amount: pay.order_payment_amount,
    payment_remaining_amount: pay.order_payment_remaining,
  };
}

export async function ensureNeworderOrderExists(conn, orderIdRaw) {
  const row = await fetchNeworderPaymentRow(conn, orderIdRaw);
  if (!row) {
    return {
      ok: false,
      error: "Order not found in New Order. Search and select a saved CRM order ID.",
    };
  }
  return { ok: true, row };
}

/** Exact order match — company / client / sales for GEM paste-only Order ID field. */
export async function fetchNeworderOrderLinkPreview(conn, orderIdRaw) {
  const key = String(orderIdRaw || "").trim();
  if (!key) return null;
  const [rows] = await conn.execute(
    `SELECT CAST(o.order_id AS CHAR) AS order_id,
            o.client_name,
            o.created_by,
            c.company AS customer_company,
            TRIM(CONCAT(COALESCE(c.first_name,''), ' ', COALESCE(c.last_name,''))) AS customer_contact_name,
            qr.company_name AS quotation_company,
            qr.emp_name AS quotation_emp_name
     FROM neworder o
     LEFT JOIN customers c ON c.customer_id = o.customer_id
     LEFT JOIN quotations_records qr ON qr.quote_number = o.quote_number
     WHERE CAST(o.order_id AS CHAR) = ? OR TRIM(CAST(o.order_id AS CHAR)) = ?
     LIMIT 1`,
    [key, key],
  );
  const row = rows[0];
  if (!row) return null;
  const company_name =
    String(row.quotation_company || row.customer_company || "").trim() || null;
  const client_name =
    String(row.client_name || row.customer_contact_name || "").trim() || null;
  const sales_person_name =
    String(row.created_by || row.quotation_emp_name || "").trim() || null;
  return {
    order_id: String(row.order_id ?? "").trim(),
    company_name,
    client_name,
    sales_person_name,
  };
}

/** Typeahead for manual order_id (CRM neworder.order_id only). */
export async function searchNeworderOrders(conn, queryRaw, limit = 12) {
  const q = String(queryRaw || "").trim();
  if (!q) return [];
  const cap = Math.min(25, Math.max(1, Number(limit) || 12));
  const pattern = `%${q}%`;
  const [rows] = await conn.execute(
    `SELECT CAST(o.order_id AS CHAR) AS order_id,
            o.totalamt,
            o.payment_status,
            o.payment_amount,
            c.company AS company_name
     FROM neworder o
     LEFT JOIN customers c ON c.customer_id = o.customer_id
     WHERE CAST(o.order_id AS CHAR) LIKE ?
        OR TRIM(CAST(o.order_id AS CHAR)) LIKE ?
     ORDER BY o.order_id DESC
     LIMIT ?`,
    [pattern, pattern, cap],
  );
  return rows;
}

/** Single neworder by GEM / CRM order id string. */
export async function fetchNeworderPaymentRow(conn, orderIdRaw) {
  const key = String(orderIdRaw || "").trim();
  if (!key) return null;
  const [rows] = await conn.execute(
    `SELECT ${NEWORDER_PAYMENT_COLUMNS}
     FROM neworder
     WHERE CAST(order_id AS CHAR) = ? OR TRIM(CAST(order_id AS CHAR)) = ?
     LIMIT 1`,
    [key, key],
  );
  return rows[0] || null;
}

/** Batch lookup for payment follow-up list cards. */
export async function loadNeworderPaymentMap(conn, orderIds) {
  const ids = [...new Set(orderIds.map((id) => String(id || "").trim()).filter(Boolean))];
  if (!ids.length) return new Map();
  const placeholders = ids.map(() => "?").join(",");
  const [rows] = await conn.execute(
    `SELECT ${NEWORDER_PAYMENT_COLUMNS}
     FROM neworder
     WHERE CAST(order_id AS CHAR) IN (${placeholders})`,
    ids,
  );
  const map = new Map();
  for (const row of rows) {
    const k = String(row.order_id ?? "").trim();
    if (k) map.set(k, row);
  }
  return map;
}