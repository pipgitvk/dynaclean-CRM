import { parseUpcomingInstallationServiceDetails } from "@/components/installation/UpcomingInstallationServiceStatusColumn";

/** `235803:COMPLETED;;235268:PLANNED` from enrich query. */
export function parseInstallationReportStatusByService(raw) {
  const map = new Map();
  for (const part of String(raw || "").split(";;")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const colon = trimmed.indexOf(":");
    const serviceId = (colon === -1 ? trimmed : trimmed.slice(0, colon)).trim();
    const status =
      colon === -1 ? "" : trimmed.slice(colon + 1).trim().toUpperCase();
    if (!serviceId) continue;
    map.set(serviceId, status);
  }
  return map;
}

export function installationReportStatusForService(row, serviceId) {
  const id = String(serviceId || "").trim();
  if (!id) return "";
  return (
    parseInstallationReportStatusByService(row?.installation_report_status_by_service).get(
      id,
    ) || ""
  );
}

/** SR status, unless latest installation report is COMPLETED (overrides PLANNED/PENDING). */
export function effectiveOpenInstallationServiceStatus(row, itemOrServiceId, maybeStatus) {
  let serviceId;
  let srStatus;
  if (itemOrServiceId != null && typeof itemOrServiceId === "object") {
    serviceId = itemOrServiceId.serviceId;
    srStatus = itemOrServiceId.status;
  } else {
    serviceId = itemOrServiceId;
    srStatus = maybeStatus;
  }
  const normalized = String(srStatus || "")
    .trim()
    .toUpperCase();
  if (normalized === "COMPLETED" || normalized === "WORKED") return normalized || "COMPLETED";
  const reportStatus = installationReportStatusForService(row, serviceId);
  if (reportStatus === "COMPLETED") return "COMPLETED";
  return normalized || "PENDING";
}

export function effectiveOpenInstallationServiceItems(row) {
  const items = parseUpcomingInstallationServiceDetails(row?.service_details);
  return items.map((it) => ({
    ...it,
    status: effectiveOpenInstallationServiceStatus(row, it),
  }));
}

/** Delivered-pending bucket: order still has at least one PENDING install line (post-enrich guard). */
export function openInstallationRowHasDeliveredPendingWork(row) {
  const orderDone =
    Number(row?.order_installation_status) === 1 || Number(row?.installation_completed) === 1;
  if (orderDone) return false;
  const items = effectiveOpenInstallationServiceItems(row);
  if (!items.length) return true;
  const statuses = items.map((it) => String(it.status || "").trim().toUpperCase());
  if (statuses.some((s) => s === "PENDING")) return true;
  return false;
}