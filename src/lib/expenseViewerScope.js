import { normalizeRoleKey } from "@/lib/roleKeyUtils";

/** SERVICE SUPPORT / SALES CUM BACKOFFICE — only service-engineer submitters. */
export function limitExpenseRowsToServiceEngineers(viewerRole) {
  const key = normalizeRoleKey(viewerRole);
  return key === "SERVICE SUPPORT" || key === "SALES CUM BACKOFFICE";
}

export function resolveExpenseViewerRole(payload) {
  if (!payload) return "";
  return String(payload.role ?? payload.userRole ?? "").trim();
}