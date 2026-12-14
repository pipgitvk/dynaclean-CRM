"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Eye, ExternalLink, Loader2, UserPlus, X } from "lucide-react";
import { formatCrmDateOnly } from "@/lib/crmDateFormat";
import { openInstallationServiceReportHref } from "@/components/installation/OpenInstallationReportButton";
import {
  incompleteServiceReportsRescheduleApprovalLabel,
  incompleteServiceReportsShowsChecklistColumn,
  incompleteServiceReportsShowsRescheduleApprovalColumn,
  incompleteServiceReportsShowsServiceDateColumn,
  parseIncompleteServiceReportSparesList,
} from "@/lib/incompleteServiceReportsHub";
import { sbiSerialReportsHref } from "@/lib/serviceBeforeInstallationSerialReports";

const TH =
  "px-4 py-3.5 text-left text-xs font-extrabold uppercase tracking-wide text-slate-900 bg-slate-50/95";

function fmtDate(v) {
  if (v == null || v === "") return "—";
  const s = String(v).trim();
  if (!s || s.startsWith("0000-00-00")) return "—";
  return formatCrmDateOnly(s) || s.slice(0, 10);
}

function cell(text) {
  const t = String(text ?? "").trim();
  return t || "—";
}

function isReschedulePendingRow(row) {
  return incompleteServiceReportsRescheduleApprovalLabel(row) === "Pending";
}

function RescheduleApprovalBadge({ label }) {
  if (label === "Approved") {
    return (
      <span className="inline-flex rounded-lg bg-emerald-100 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-emerald-800">
        Approved
      </span>
    );
  }
  if (label === "Rejected") {
    return (
      <span className="inline-flex rounded-lg bg-rose-100 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-rose-800">
        Rejected
      </span>
    );
  }
  if (label === "Pending") {
    return (
      <span className="inline-flex rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-amber-900">
        Pending
      </span>
    );
  }
  return "—";
}

function installationReportIdsForRow(row) {
  return String(row.installation_report_ids || "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
}

function actionIconBtn(colorClass) {
  return `inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-900 shadow-sm transition ${colorClass}`;
}

export function IncompleteServiceReportsTableHead({
  incompleteServiceReportsBucket = "",
} = {}) {
  const showChecklist = incompleteServiceReportsShowsChecklistColumn(
    incompleteServiceReportsBucket,
  );
  const showApproval = incompleteServiceReportsShowsRescheduleApprovalColumn(
    incompleteServiceReportsBucket,
  );
  const showServiceDate = incompleteServiceReportsShowsServiceDateColumn(
    incompleteServiceReportsBucket,
  );
  return (
    <tr>
      <th className={TH}>#</th>
      <th className={TH}>Service ID</th>
      <th className={TH}>Serial / Customer</th>
      <th className={TH}>Model</th>
      <th className={TH}>Type</th>
      <th className={TH}>Assigned to</th>
      <th className={TH}>Latest status</th>
      <th className={TH}>Record status</th>
      <th className={TH}>Planned date</th>
      {showServiceDate ? <th className={TH}>Service date</th> : null}
      {showChecklist ? <th className={TH}>Spares</th> : null}
      {showApproval ? <th className={TH}>Approve</th> : null}
      <th className={TH}>Reschedule date</th>
      <th className={TH}>Created at</th>
      <th className={`${TH} text-right`}>Action</th>
    </tr>
  );
}

export function IncompleteServiceReportsTableRows({
  rows,
  dashboardBase,
  page,
  pageSize,
  incompleteServiceReportsBucket = "",
  onRescheduleDecision,
  onAssignEngineer,
}) {
  const showChecklist = incompleteServiceReportsShowsChecklistColumn(
    incompleteServiceReportsBucket,
  );
  const showApproval = incompleteServiceReportsShowsRescheduleApprovalColumn(
    incompleteServiceReportsBucket,
  );
  const showServiceDate = incompleteServiceReportsShowsServiceDateColumn(
    incompleteServiceReportsBucket,
  );
  const showPendingSparesActions = showChecklist;
  const tints = ["bg-slate-50/80", "bg-sky-50/50", "bg-violet-50/40", "bg-amber-50/40"];
  const td = "px-4 py-3.5 text-sm text-slate-800 align-top";
  const [busyId, setBusyId] = useState(null);

  const runDecision = async (row, action) => {
    if (!onRescheduleDecision || busyId != null) return;
    const id = row.id;
    setBusyId(id);
    try {
      await onRescheduleDecision({ id, action, serviceId: row.service_id });
    } finally {
      setBusyId(null);
    }
  };

  return rows.map((row, idx) => {
    const tint = tints[(page * pageSize + idx) % tints.length];
    const serviceId = Number(row.service_id);
    const showRescheduleActions = isReschedulePendingRow(row);
    const isBusy = busyId === row.id;
    const installationReportIds = installationReportIdsForRow(row);
    const latestReportId = installationReportIds[installationReportIds.length - 1] || "";
    const canViewIsrSnapshot =
      showPendingSparesActions && row.id != null && String(row.id).trim() !== "";
    const reportHref =
      !showPendingSparesActions &&
      installationReportIds.length > 0 &&
      Number.isFinite(serviceId) &&
      serviceId > 0 &&
      latestReportId
        ? openInstallationServiceReportHref(dashboardBase, serviceId, latestReportId)
        : "";
    const sparesList = parseIncompleteServiceReportSparesList(row.checklist);
    const approvalLabel = incompleteServiceReportsRescheduleApprovalLabel(row);

    return (
      <tr key={row.id ?? `${row.service_id}-${idx}`} className={`border-b border-slate-100 ${tint}`}>
        <td className={`${td} font-medium text-slate-500`}>{page * pageSize + idx + 1}</td>
        <td className={`${td} font-semibold`}>{cell(row.service_id)}</td>
        <td className={td}>
          {(() => {
            const serial = cell(row.serial_number);
            const href = sbiSerialReportsHref(dashboardBase, row.serial_number);
            return (
              <div className="font-semibold text-slate-900">
                {href && serial !== "—" ? (
                  <Link href={href} className="text-violet-700 hover:underline">
                    {serial}
                  </Link>
                ) : (
                  serial
                )}
              </div>
            );
          })()}
          <div className="text-xs text-slate-500">{cell(row.customer_name)}</div>
        </td>
        <td className={td}>{cell(row.model)}</td>
        <td className={td}>{cell(row.service_type)}</td>
        <td className={`${td} font-medium text-slate-900`}>{cell(row.assigned_to)}</td>
        <td className={`${td} font-semibold text-slate-900`}>{cell(row.latest_status)}</td>
        <td className={td}>{cell(row.service_record_status || row.current_service_status)}</td>
        <td className={td}>{fmtDate(row.planned_date)}</td>
        {showServiceDate ? <td className={td}>{fmtDate(row.service_date)}</td> : null}
        {showChecklist ? (
          <td className={`${td} min-w-[11rem] max-w-[18rem]`}>
            {sparesList.length ? (
              <ul className="m-0 list-none space-y-1.5 p-0">
                {sparesList.map((item, spareIdx) => (
                  <li
                    key={`${row.service_id}-spare-${spareIdx}`}
                    className="text-xs font-semibold leading-snug text-slate-900"
                  >
                    {item}
                  </li>
                ))}
              </ul>
            ) : (
              "—"
            )}
          </td>
        ) : null}
        {showApproval ? (
          <td className={td}>
            <RescheduleApprovalBadge label={approvalLabel} />
          </td>
        ) : null}
        <td className={td}>
          <div className="font-medium text-violet-800">{fmtDate(row.reschedule_date)}</div>
          {row.reschedule_note ? (
            <div className="mt-0.5 line-clamp-2 text-xs text-slate-500">{row.reschedule_note}</div>
          ) : null}
        </td>
        <td className={td}>{fmtDate(row.created_at)}</td>
        <td className={`${td} text-right`}>
          <div className="flex flex-col items-end gap-2">
            {showRescheduleActions ? (
              <div className="flex flex-wrap justify-end gap-1.5">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => runDecision(row, "approve")}
                  className="inline-flex h-9 items-center gap-1 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
                >
                  {isBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                  ) : (
                    <Check className="h-3.5 w-3.5" aria-hidden />
                  )}
                  Approve
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => runDecision(row, "reject")}
                  className="inline-flex h-9 items-center gap-1 rounded-xl bg-rose-600 px-3 text-xs font-semibold text-white shadow-sm transition hover:bg-rose-700 disabled:opacity-60"
                >
                  {isBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                  ) : (
                    <X className="h-3.5 w-3.5" aria-hidden />
                  )}
                  Reject
                </button>
              </div>
            ) : null}
            {showPendingSparesActions ? (
              <div className="flex flex-wrap justify-end gap-1.5">
                {canViewIsrSnapshot ? (
                  <Link
                    href={`/${dashboardBase}/view-service-report/${encodeURIComponent(
                      String(serviceId),
                    )}?isrId=${encodeURIComponent(String(row.id))}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={actionIconBtn("bg-sky-300 hover:bg-sky-400")}
                    title="View service report (same layout as saved report)"
                  >
                    <Eye className="h-4 w-4" aria-hidden />
                  </Link>
                ) : null}
                {onAssignEngineer && Number.isFinite(serviceId) && serviceId > 0 ? (
                  <button
                    type="button"
                    title="Re-assign engineer"
                    className={actionIconBtn("bg-indigo-300 hover:bg-indigo-400")}
                    onClick={() =>
                      onAssignEngineer({
                        ...row,
                        service_id: serviceId,
                        service_type: row.service_type || "COMPLAINT",
                        status: row.current_service_status || row.service_record_status,
                        assigned_to: row.assigned_to,
                        _assignAssignedToOnly: true,
                      })
                    }
                  >
                    <UserPlus className="h-4 w-4" aria-hidden />
                  </button>
                ) : null}
              </div>
            ) : null}
            {reportHref ? (
              <Link
                href={reportHref}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-sky-600 px-3 text-xs font-semibold text-white shadow-sm transition hover:bg-sky-700"
                title={
                  installationReportIds.length > 1
                    ? `Open installation report (${installationReportIds.length} saved)`
                    : "Open installation report"
                }
              >
                Open
                <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              </Link>
            ) : null}
          </div>
        </td>
      </tr>
    );
  });
}