import { normalizeOrderApprovalStatus } from "@/lib/orderApprovalVisibility";

export function isOrderRejectedForResubmit(order) {
  return normalizeOrderApprovalStatus(order?.approval_status) === "rejected";
}

export function isOrderCreatedBy(order, username) {
  const creator = String(order?.created_by ?? "").trim();
  const viewer = String(username ?? "").trim();
  return Boolean(creator && viewer && creator === viewer);
}

/** Rejected orders: only the creator may edit and resubmit for approval. */
export function canEditRejectedOrder(order, username) {
  if (!isOrderRejectedForResubmit(order)) return false;
  return isOrderCreatedBy(order, username);
}

export function orderEditPath(dashboardBase, orderId) {
  const base = String(dashboardBase || "admin-dashboard").replace(/^\/+|\/+$/g, "");
  const id = encodeURIComponent(String(orderId ?? "").trim());
  return `/${base}/order/edit/${id}`;
}