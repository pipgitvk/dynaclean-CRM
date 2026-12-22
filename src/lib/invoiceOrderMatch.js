/** Whether an order row is cancelled / rejected (not active for auto-link). */
export function orderRowIsTerminated(order) {
  if (!order) return false;
  return (
    order.is_cancelled === 1 ||
    String(order.approval_status || "").trim().toLowerCase() === "rejected"
  );
}

/**
 * Does this neworder row belong to this invoice row for list/status display?
 * Stricter than naive quotation match so multiple orders per quotation stay distinct.
 */
export function orderMatchesInvoice(invoice, order) {
  if (!invoice || !order) return false;

  const invNo = String(invoice.invoice_number || "").trim();
  const buyersOrder = String(invoice.buyers_order_no || "").trim();
  const orderInvNo = String(order.invoice_number || "").trim();
  const orderId = order.order_id != null ? String(order.order_id).trim() : "";

  if (buyersOrder) {
    return Boolean(orderId && buyersOrder === orderId);
  }

  if (invNo && orderInvNo) {
    return invNo === orderInvNo;
  }

  if (orderInvNo && invNo) {
    return false;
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

export function compareOrdersLatest(a, b) {
  const dateA = a.invoice_date || String(a.created_at || "").slice(0, 10);
  const dateB = b.invoice_date || String(b.created_at || "").slice(0, 10);
  if (dateA !== dateB) return dateB.localeCompare(dateA);

  const createdA = String(a.created_at || "");
  const createdB = String(b.created_at || "");
  if (createdA !== createdB) return createdB.localeCompare(createdA);

  return Number(b.id || 0) - Number(a.id || 0);
}

/** Pick the single order row that should drive list order_id / cancelled status. */
export function pickBestOrderForInvoice(invoice, orders) {
  if (!Array.isArray(orders) || !orders.length) return null;
  const matches = orders.filter((order) => orderMatchesInvoice(invoice, order));
  if (!matches.length) return null;
  if (matches.length === 1) return matches[0];
  matches.sort(compareOrdersLatest);
  return matches[0];
}