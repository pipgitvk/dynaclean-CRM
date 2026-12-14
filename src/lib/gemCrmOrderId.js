/** Manual CRM / neworder id on GEM L1 + payment follow-up (column `order_id`). */

/** Manual CRM neworder id only (`order_id` column — not bid `gem_order_id` / GEMC). */
export function pickGemCrmOrderId(...sources) {
  for (const src of sources) {
    if (!src || typeof src !== "object") continue;
    const fromOrderId = String(src.order_id ?? "").trim();
    if (fromOrderId) return fromOrderId;
  }
  return null;
}

export function normalizeGemCrmOrderIdInput(body) {
  if (!body || typeof body !== "object") return null;
  const v = String(body.order_id ?? body.gem_order_id ?? body.orderId ?? "").trim();
  return v || null;
}

/** Persist manual CRM order id (`order_id` only — does not touch bid `gem_order_id`). */
export function pushManualCrmOrderIdSql(updates, values, orderIdRaw) {
  const v = String(orderIdRaw ?? "").trim() || null;
  updates.push("order_id = ?");
  values.push(v);
  return v;
}

/** @deprecated Use pushManualCrmOrderIdSql — bid GEMC stays in gem_order_id. */
export function pushGemCrmOrderIdSql(updates, values, orderIdRaw) {
  return pushManualCrmOrderIdSql(updates, values, orderIdRaw);
}

/** For `assign(field, value)` style PATCH builders (manual order_id only). */
export function assignManualCrmOrderIdField(assign, orderIdRaw) {
  const v = String(orderIdRaw ?? "").trim() || null;
  assign("order_id", v);
}