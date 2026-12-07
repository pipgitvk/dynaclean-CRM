"use client";

import Link from "next/link";
import { FileText } from "lucide-react";
import { parseUpcomingInstallationServiceDetails } from "@/components/installation/UpcomingInstallationServiceStatusColumn";
import { listOpenInstallationReportIdsForService } from "@/lib/openInstallationServiceLineItems";

function openInstallationPrimaryServiceId(row) {
  const items = parseUpcomingInstallationServiceDetails(row?.service_details);
  const completed = items.find(
    (it) => String(it.status || "").trim().toUpperCase() === "COMPLETED",
  );
  if (completed?.serviceId) return completed.serviceId;
  return (
    items[0]?.serviceId ||
    String(row?.service_id || "")
      .split(",")[0]
      ?.trim() ||
    ""
  );
}

export function openInstallationServiceReportHref(dashboardBase, serviceId, reportId) {
  const id = String(serviceId || "").trim();
  const base = String(dashboardBase || "").trim();
  if (!id || !base) return "";
  const rid = String(reportId || "").trim();
  if (rid) {
    return `/${base}/view-service-report/${encodeURIComponent(id)}?reportId=${encodeURIComponent(rid)}`;
  }
  return `/${base}/complete-service/${encodeURIComponent(id)}`;
}

/** FilePlus “make report” — opens method picker; default on-site flow is installation-completion-video. */
export function openInstallationMakeReportHref(dashboardBase, serviceId) {
  return openInstallationMakeReportFlowHref(dashboardBase, serviceId, "site");
}

/** @param {"site"|"video"|"upload"} flow */
export function openInstallationMakeReportFlowHref(dashboardBase, serviceId, flow) {
  const id = String(serviceId || "").trim();
  const base = String(dashboardBase || "").trim();
  if (!id || !base) return "";
  const f = String(flow || "site").trim().toLowerCase();
  const enc = encodeURIComponent(id);
  if (f === "video") return `/${base}/installation-report-by-video/${enc}`;
  if (f === "upload") return `/${base}/installation-report-upload/${enc}`;
  return `/${base}/installation-completion-video/${enc}`;
}

const openInstallationReportBtnClass =
  "inline-flex items-center gap-1 rounded bg-emerald-700 px-2 py-1 text-xs font-medium text-white whitespace-nowrap hover:bg-emerald-800";

export default function OpenInstallationReportButton({
  row,
  dashboardBase,
  serviceId: serviceIdProp,
  reportId = "",
  compactLabel = false,
  labelPrefix = "Report",
  label,
  iconOnly = false,
}) {
  const serviceId = serviceIdProp || openInstallationPrimaryServiceId(row);
  const href = openInstallationServiceReportHref(dashboardBase, serviceId, reportId);
  if (!href) return null;

  const text =
    label ||
    (compactLabel && serviceId ? `${labelPrefix} ${serviceId}` : "Installation Report");

  if (iconOnly) {
    return (
      <Link
        href={href}
        title={text}
        aria-label={text}
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-800 shadow-sm transition hover:bg-emerald-200"
      >
        <FileText className="h-4 w-4" aria-hidden />
      </Link>
    );
  }

  return (
    <Link href={href} className={openInstallationReportBtnClass}>
      <FileText className="h-3 w-3 shrink-0" aria-hidden />
      {text}
    </Link>
  );
}

/** One report-viewer button per saved service report on this service_id. */
export function OpenInstallationServiceReportButtons({
  row,
  dashboardBase,
  serviceId: serviceIdProp,
  compactLabel = true,
  labelPrefix = "Report",
  reportIds: reportIdsProp,
  iconOnly = false,
}) {
  const serviceId = serviceIdProp || openInstallationPrimaryServiceId(row);
  const reportIds =
    Array.isArray(reportIdsProp) && reportIdsProp.length
      ? reportIdsProp
      : listOpenInstallationReportIdsForService(row, serviceId);
  if (!reportIds.length) return null;
  const items = reportIds;
  const many = items.length > 1;

  return (
    <div className="flex flex-col items-stretch gap-1">
      {items.map((reportId, index) => (
        <OpenInstallationReportButton
          key={reportId || `report-${serviceId}-${index}`}
          row={row}
          dashboardBase={dashboardBase}
          serviceId={serviceId}
          reportId={reportId}
          compactLabel={compactLabel}
          labelPrefix={labelPrefix}
          label={many ? `Report ${index + 1}` : undefined}
          iconOnly={iconOnly}
        />
      ))}
    </div>
  );
}
