"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ClipboardList,
  Eye,
  FilePlus,
  History,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import SbiCompletedServiceRecordEditModal, {
  canShowCompletedEdit,
} from "@/components/ServiceBeforeInstallation/SbiCompletedServiceRecordEditModal";
import GoogleFeedbackProofCell from "@/components/services/GoogleFeedbackProofCell";
import ServiceRecordStatusInlineCell from "@/components/services/ServiceRecordStatusInlineCell";
import { normalizeOpenCompletionsBucket } from "@/lib/serviceBeforeInstallationFilters";
import {
  FollowUpActionButtons,
  toFollowupTarget,
} from "@/components/service/MachineFollowupModals";
import { displayComplaintDateForServiceRecord } from "@/lib/serviceRecordComplaintDisplay";
import { sbiSerialReportsHref } from "@/lib/serviceBeforeInstallationSerialReports";
import { sbiMachineReportsHref } from "@/lib/serviceBeforeInstallationMachineReports";
import { formatFollowedAtDisplay } from "@/lib/enrichSbiLastFollowup";
import { serviceRecordStatusDisplayLabel } from "@/lib/serviceRecordStatusPermissions";
import { engineerAssignedByLabel, isServiceRecordAssigned } from "@/lib/serviceRecordAssignment";
import { SbiInstallationAddressCell } from "@/components/ServiceBeforeInstallation/SbiInstallationAddressCell";
import SbiSiteContactDetailsCell from "@/components/ServiceBeforeInstallation/SbiSiteContactDetailsCell";
import SbiStateBadge from "@/components/ServiceBeforeInstallation/SbiStateBadge";
import UpcomingInstallationReferenceIds from "@/components/installation/UpcomingInstallationReferenceIds";
import { formatCrmDateOnly } from "@/lib/crmDateFormat";

const TH =
  "px-1.5 py-3.5 text-left text-[10px] font-extrabold uppercase tracking-wide text-slate-900";
export const SERVICE_REPORT_STEP_VIDEOS = [
  { key: "video_360", label: "360°" },
  { key: "video_problem", label: "Problem" },
  { key: "video_damaged", label: "Damaged" },
  { key: "video_completion", label: "Completion" },
];

const STEP_VIDEOS = SERVICE_REPORT_STEP_VIDEOS;

export function serviceRecordHasStepVideos(row) {
  return STEP_VIDEOS.some((step) => row?.[step.key]);
}

function actionBtn(colorClass) {
  return `inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-900 shadow-[0_4px_10px_-4px_rgba(15,23,42,0.35)] transition hover:-translate-y-0.5 ${colorClass}`;
}

export function formatOpenCompletionsStatusLabel(status) {
  return serviceRecordStatusDisplayLabel(status);
}

export function openCompletionsShowsGoogleFeedbackColumn(openCompletionsBucket) {
  return normalizeOpenCompletionsBucket(openCompletionsBucket) === "google_feedback";
}

/** Completed KPI table — summary lives on serial-reports (view) page only. */
export function openCompletionsUsesCompletedTableLayout(openCompletionsBucket) {
  return normalizeOpenCompletionsBucket(openCompletionsBucket) === "completed";
}

export function openCompletionsShowsLastSummaryColumn(openCompletionsBucket) {
  return !openCompletionsUsesCompletedTableLayout(openCompletionsBucket);
}

export function openCompletionsTableColumnCount(openCompletionsBucket) {
  if (openCompletionsUsesCompletedTableLayout(openCompletionsBucket)) return 8;
  let cols = openCompletionsShowsGoogleFeedbackColumn(openCompletionsBucket) ? 13 : 12;
  if (!openCompletionsShowsLastSummaryColumn(openCompletionsBucket)) cols -= 1;
  return cols;
}

function formatOpenCompletionsCompletedDate(row) {
  const raw = row?.completed_date;
  if (raw == null || raw === "") return "—";
  const s = String(raw).trim();
  if (!s || s.startsWith("0000-00-00")) return "—";
  return formatCrmDateOnly(s) || s.slice(0, 10) || s;
}

function formatOpenCompletionsServiceTypeLabel(serviceType) {
  const t = String(serviceType || "").trim();
  if (!t) return "—";
  const upper = t.toUpperCase();
  if (upper === "COMPLAINT") return "COMPLAINT";
  if (upper === "INSTALLATION") return "INSTALLATION";
  if (upper === "PREVENTIVE MAINTENANCE") return "PREVENTIVE MAINTENANCE";
  return t.replace(/\b\w/g, (c) => c.toUpperCase());
}

function openCompletionsServiceTypeClass(serviceType) {
  const upper = String(serviceType || "").trim().toUpperCase();
  if (upper === "INSTALLATION") return "border-teal-200 bg-teal-50 text-teal-900";
  if (upper === "PREVENTIVE MAINTENANCE") {
    return "border-cyan-200 bg-cyan-50 text-cyan-900";
  }
  return "border-violet-200 bg-violet-50 text-violet-900";
}

function OpenCompletionsTypeCell({ row }) {
  return (
    <span
      className={`inline-flex max-w-[11rem] rounded-md border px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide ${openCompletionsServiceTypeClass(row.service_type)}`}
    >
      {formatOpenCompletionsServiceTypeLabel(row.service_type)}
    </span>
  );
}

function OpenCompletionsCompletedCompanyCell({ row }) {
  const company = String(row.customer_name || "").trim() || "—";
  const sitePerson = String(row.site_person || row.contact_person || "").trim();
  const contact = String(row.contact || "").trim();
  return (
    <div className="min-w-[9rem] max-w-[14rem] space-y-1 text-sm">
      <div className="font-semibold text-slate-900 break-words">{company}</div>
      {sitePerson ? (
        <div className="break-words text-xs text-black">
          <span className="font-medium">Site Person:</span> {sitePerson}
        </div>
      ) : null}
      {contact ? (
        <div className="text-xs text-black">
          <span className="font-medium">Contact:</span>{" "}
          <strong className="font-extrabold">{contact}</strong>
        </div>
      ) : null}
    </div>
  );
}

function OpenCompletionsInstallationStatusCell({ row, showCompletedDate = false }) {
  const statusLabel = formatOpenCompletionsStatusLabel(row.status);
  const completedDate = showCompletedDate
    ? formatOpenCompletionsCompletedDate(row)
    : "";
  return (
    <div className="min-w-[7rem] space-y-1.5">
      <div>
        <span className="inline-flex rounded-full bg-emerald-200 px-3 py-1 text-[10px] font-extrabold text-emerald-900">
          {statusLabel}
        </span>
      </div>
      {showCompletedDate ? (
        <div className="text-[11px] font-semibold tabular-nums leading-snug text-slate-700">
          <span className="font-medium text-slate-500">Completed: </span>
          {completedDate}
        </div>
      ) : null}
    </div>
  );
}

/** Full Assign Service modal (site + planned date + engineer), not engineer-only. */
export function openCompletionsUsesInstallationAssignForm(openCompletionsBucket) {
  const bucket = normalizeOpenCompletionsBucket(openCompletionsBucket);
  return bucket !== "completed";
}

export function openCompletionsAssignPayload(row, openCompletionsBucket) {
  const base = {
    ...row,
    service_type: row?.service_type || "COMPLAINT",
  };
  if (openCompletionsUsesInstallationAssignForm(openCompletionsBucket)) {
    return base;
  }
  return { ...base, _assignAssignedToOnly: true };
}

function openCompletionsShowMakeReportIcon(row) {
  const status = String(row?.status || "")
    .trim()
    .toUpperCase();
  return status !== "COMPLETED" && status !== "CANCELLED";
}

/** Eye: serial has prior complaints (2+). Hidden for a lone pending-only history. */
function openCompletionsShowSerialReportsIcon(row) {
  const serial = String(row?.serial_number || "").trim();
  if (!serial) return false;
  return Number(row?.serial_complaint_count ?? 0) > 1;
}

function OpenCompletionsComplaintDetailsCell({ row, dashboardBase }) {
  const orderId = String(row.order_id || "").trim();
  return (
  <div className="min-w-[7rem] space-y-1">
    {orderId ? (
      <div className="break-words text-xs font-bold text-slate-800">
        <span className="font-semibold text-slate-500">Order ID</span>
        <span className="mx-1 text-slate-400">:</span>
        <Link
          href={`/${dashboardBase}/order/${encodeURIComponent(orderId)}`}
          className="font-extrabold text-violet-700 hover:underline"
        >
          {orderId}
        </Link>
      </div>
    ) : null}
    <div className="whitespace-nowrap text-xs font-semibold text-slate-600">
      {displayComplaintDateForServiceRecord(row)}
    </div>
    <span className="mt-1 block font-mono text-sm font-extrabold text-orange-700">
      {row.service_id}
    </span>
    {row.serial_number ? (
      (() => {
        const href = sbiSerialReportsHref(dashboardBase, row.serial_number);
        return href ? (
          <Link
            href={href}
            className="mt-1 block max-w-[8rem] break-all text-xs font-bold text-teal-700 underline decoration-dotted hover:text-teal-900"
          >
            {row.serial_number}
          </Link>
        ) : (
          <span className="mt-1 block max-w-[8rem] break-all text-xs font-bold text-teal-800">
            {row.serial_number}
          </span>
        );
      })()
    ) : (
      <span className="mt-0.5 block text-xs text-slate-400">—</span>
    )}
  </div>
  );
}

function OpenCompletionsCompanyCell({ row }) {
  const company = String(row.customer_name || "").trim() || "—";
  const sitePerson = String(row.site_person || row.contact_person || "").trim();
  const contact = String(row.contact || "").trim();
  return (
    <div className="min-w-[9rem] max-w-[14rem] space-y-1 text-sm">
      <div className="font-semibold text-slate-900 break-words">{company}</div>
      {sitePerson ? (
        <div className="break-words text-xs text-black">
          <span className="font-medium">Site Person:</span> {sitePerson}
        </div>
      ) : null}
      {contact ? (
        <div className="text-xs text-black">
          <span className="font-medium">Contact:</span>{" "}
          <strong className="font-extrabold">{contact}</strong>
        </div>
      ) : null}
    </div>
  );
}

function OpenCompletionsAssignCell({ row }) {
  const assignedBy = engineerAssignedByLabel(row);
  const assignedToRaw = String(row.assigned_to || "").trim();
  const assignedTo = isServiceRecordAssigned(assignedToRaw) ? assignedToRaw : "";
  if (!assignedBy && !assignedTo) {
    return <span className="text-slate-400">—</span>;
  }
  const assignedByInitial = assignedBy.charAt(0).toUpperCase();
  return (
    <div
      className="min-w-[7.5rem] space-y-2"
      title={row.completed_by_service_engineer ? `Completed by ${row.completed_by_service_engineer}` : ""}
    >
      {assignedBy ? (
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-orange-200 text-[10px] font-extrabold text-orange-900">
            {assignedByInitial}
          </span>
          <span className="break-words text-xs font-extrabold text-slate-900">{assignedBy}</span>
        </div>
      ) : null}
      <div className="text-[11px] leading-snug">
        <span className="text-slate-500">Assigned to </span>
        <span className="font-extrabold text-slate-900">{assignedTo || "—"}</span>
      </div>
    </div>
  );
}

export function OpenCompletionsActionsCell({
  row,
  dashboardBase,
  openCompletionsBucket = "",
  userRole = "",
  onMachineFollowUp,
  onMachineHistory,
  onAssignEngineer,
  onRefreshRows,
  onRowUpdated,
  hideSerialReportsLink = false,
  /** Machine followup: show eye whenever serial has a reports page (open complaints: 2+ complaints only). */
  showSerialReportsWhenSerial = false,
  /** Machine followup view icon → machine-reports route (open completions keeps serial-reports). */
  machineReportsDetail = false,
  /** Machine followup: handlers receive full table row (customer followup_machine), not warranty product. */
  followupHandlersUseTableRow = false,
}) {
  const isCompletedBucket =
    normalizeOpenCompletionsBucket(openCompletionsBucket) === "completed";
  const [reportOptionsOpen, setReportOptionsOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const reportHref = `/${dashboardBase}/view-service-report/${encodeURIComponent(row.service_id)}`;
  const makeReportHref = `/${dashboardBase}/service-report-steps/${encodeURIComponent(row.service_id)}`;
  const videoCallReportHref = `/${dashboardBase}/service-video/${encodeURIComponent(row.service_id)}`;
  const quickReportHref = `/${dashboardBase}/quick-service-report/${encodeURIComponent(row.service_id)}`;
  const detailReportsHref = machineReportsDetail
    ? sbiMachineReportsHref(dashboardBase, row.serial_number)
    : sbiSerialReportsHref(dashboardBase, row.serial_number);
  const serialReportsHref = detailReportsHref || reportHref;
  const viewHistoryTitle = machineReportsDetail
    ? "View machine complaints & installation history"
    : "View serial complaints history";
  const product = {
    machine_id: row.machine_id,
    service_id: row.service_id,
    serial_number: row.serial_number,
    model: row.model,
    contact: row.contact,
    email: row.email,
    includeCustomerFollowups: false,
  };
  const followTarget = toFollowupTarget(product);
  const hasServiceId = Boolean(String(row?.service_id ?? "").trim());
  const showMakeReport =
    hasServiceId && openCompletionsShowMakeReportIcon(row);
  const showSerialReports =
    !hideSerialReportsLink &&
    (showSerialReportsWhenSerial
      ? Boolean(String(row?.serial_number || "").trim()) && Boolean(serialReportsHref)
      : openCompletionsShowSerialReportsIcon(row));

  if (isCompletedBucket) {
    const showEdit = canShowCompletedEdit(userRole);
    const cols = 2 + (showEdit ? 1 : 0) + (row.serial_number ? 1 : 0);
    const gridCols = cols >= 3 ? "grid-cols-3" : cols === 2 ? "grid-cols-2" : "grid-cols-1";
    const serviceId = String(row.service_id || "").trim();
    return (
      <>
        <div className={`inline-grid gap-2 py-0.5 ${gridCols}`}>
          {showEdit ? (
            <button
              type="button"
              title="Remove saved report"
              className={actionBtn("bg-rose-300 hover:bg-rose-400")}
              onClick={() => setEditOpen(true)}
            >
              <Trash2 className="h-4 w-4" />
            </button>
          ) : null}
          <button
            type="button"
            title="Follow-up history"
            className={actionBtn("bg-purple-300 hover:bg-purple-400")}
            onClick={() => onMachineHistory?.(product)}
          >
            <History className="h-4 w-4" />
          </button>
          {row.serial_number ? (
            <Link
              href={serialReportsHref}
              title={viewHistoryTitle}
              className={actionBtn("bg-sky-300 hover:bg-sky-400")}
            >
              <Eye className="h-4 w-4" />
            </Link>
          ) : null}
        </div>
        <SbiCompletedServiceRecordEditModal
          open={editOpen}
          onClose={() => setEditOpen(false)}
          row={row}
          serviceIds={serviceId ? [serviceId] : []}
          userRole={userRole}
          onRemoved={(payload) => {
            if (payload?.serviceId && payload?.status) {
              onRowUpdated?.(payload.serviceId, {
                status: payload.status,
                service_record_status: payload.status,
              });
            }
            onRefreshRows?.();
          }}
        />
      </>
    );
  }

  return (
    <>
      <div className="inline-grid grid-cols-4 gap-2 py-0.5">
        <button
          type="button"
          title="Follow up"
          className={actionBtn("bg-green-300 hover:bg-green-400")}
          onClick={() =>
            followupHandlersUseTableRow
              ? onMachineFollowUp?.(row)
              : onMachineFollowUp?.(followTarget)
          }
        >
          <ClipboardList className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Follow-up history"
          className={actionBtn("bg-purple-300 hover:bg-purple-400")}
          onClick={() =>
            followupHandlersUseTableRow ? onMachineHistory?.(row) : onMachineHistory?.(product)
          }
        >
          <History className="h-4 w-4" />
        </button>
        {hasServiceId ? (
          <button
            type="button"
            title="Assign engineer"
            className={actionBtn("bg-indigo-300 hover:bg-indigo-400")}
            onClick={() => onAssignEngineer?.(row)}
          >
            <UserPlus className="h-4 w-4" />
          </button>
        ) : null}
        {showMakeReport ? (
          <button
            type="button"
            title="Make report"
            aria-haspopup="dialog"
            className={actionBtn("bg-pink-300 hover:bg-pink-400")}
            onClick={() => setReportOptionsOpen(true)}
          >
            <FilePlus className="h-4 w-4" />
          </button>
        ) : null}
        {showSerialReports ? (
          <Link
            href={serialReportsHref}
            title={viewHistoryTitle}
            className={actionBtn("bg-sky-300 hover:bg-sky-400")}
          >
            <Eye className="h-4 w-4" />
          </Link>
        ) : null}
      </div>
      {reportOptionsOpen ? (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
          role="presentation"
          onClick={() => setReportOptionsOpen(false)}
        >
          <section
            className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-5 shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`make-report-title-${row.service_id}`}
            onClick={(event) => event.stopPropagation()}
          >
            <h2
              id={`make-report-title-${row.service_id}`}
              className="text-lg font-bold text-slate-900"
            >
              Make Report
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Choose how this service report will be completed.
            </p>
            <div className="mt-5 grid gap-3">
              <Link
                href={makeReportHref}
                className="rounded-lg border border-violet-200 bg-violet-50 px-4 py-3 text-center text-sm font-bold text-violet-800 transition hover:bg-violet-100"
              >
                Manually
              </Link>
              <Link
                href={quickReportHref}
                className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-center text-sm font-bold text-emerald-800 transition hover:bg-emerald-100"
              >
                Upload Report
              </Link>
              <Link
                href={videoCallReportHref}
                className="rounded-lg bg-violet-700 px-4 py-3 text-center text-sm font-bold text-white transition hover:bg-violet-800"
              >
                On Video Call
              </Link>
              <button
                type="button"
                onClick={() => setReportOptionsOpen(false)}
                className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}

export function OpenCompletionsStepVideosModal({ row, onClose }) {
  if (!row) return null;
  const videos = STEP_VIDEOS.filter((step) => row[step.key]);
  if (!videos.length) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      role="presentation"
      onClick={onClose}
    >
      <section
        className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-white/70 bg-white p-5 shadow-2xl sm:p-6"
        role="dialog"
        aria-modal="true"
        aria-labelledby="open-completions-videos-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2
              id="open-completions-videos-title"
              className="text-lg font-extrabold text-slate-900"
            >
              Step Videos
            </h2>
            <p className="mt-1 text-sm font-medium text-slate-500">
              Service ID: {row.service_id}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-slate-200 hover:text-slate-900"
            aria-label="Close step videos"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {videos.map((step) => (
            <div
              key={step.key}
              className="rounded-xl border border-slate-200 bg-slate-50 p-3"
            >
              <h3 className="mb-2 text-sm font-bold text-slate-800">{step.label}</h3>
              <video
                src={row[step.key]}
                controls
                playsInline
                preload="metadata"
                className="aspect-video w-full rounded-lg bg-slate-950"
              >
                Your browser does not support embedded video.
              </video>
              <a
                href={row[step.key]}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-block text-xs font-semibold text-violet-700 hover:underline"
              >
                Open video in new tab
              </a>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function OpenCompletionsComplaintTableHead({
  showGoogleFeedbackColumn = false,
  showLastSummaryColumn = true,
  openCompletionsBucket = "",
} = {}) {
  const completedLayout = openCompletionsUsesCompletedTableLayout(openCompletionsBucket);
  const bucket = normalizeOpenCompletionsBucket(openCompletionsBucket);
  const companyColumnLabel =
    bucket === "total_registered" ? "Company Details" : "Company";
  const headers = completedLayout
    ? [
        ["Order Details", "bg-indigo-200"],
        ["Company Details", "bg-violet-200"],
        ["Delivery Address", "bg-emerald-200"],
        ["Model", "bg-sky-200"],
        ["State", "bg-amber-200"],
        ["Type", "bg-cyan-200"],
        ["Installation Status", "bg-teal-200"],
        ["History", "bg-fuchsia-200"],
      ]
    : [
        ["Complaint Details", "bg-pink-200"],
        ["Type", "bg-cyan-200"],
        [companyColumnLabel, "bg-violet-200"],
        ["Model", "bg-sky-200"],
        ["Delivery Address", "bg-emerald-200"],
        ["State", "bg-amber-200"],
        ["Assigned By", "bg-rose-200"],
        ["Status", "bg-indigo-200"],
        ["Site Contact Details", "bg-teal-200"],
        ...(showLastSummaryColumn ? [["Complaint Summary", "bg-green-200"]] : []),
        ["Last Followed", "bg-orange-200"],
        ...(showGoogleFeedbackColumn ? [["Google Feedback", "bg-cyan-200"]] : []),
        ["Actions", "bg-fuchsia-200"],
      ];
  return (
    <tr>
      {headers.map(([label, color]) => (
        <th
          key={label}
          className={`${TH} ${
            label === "Actions" || label === "History" ? "min-w-[6.5rem]" : ""
          }`}
        >
          <div className={`min-h-9 rounded-xl px-2.5 py-2.5 ${color}`}>{label}</div>
        </th>
      ))}
    </tr>
  );
}

export function OpenCompletionsComplaintRows({
  rows,
  dashboardBase,
  page,
  pageSize,
  userRole,
  onMachineFollowUp,
  onMachineHistory,
  onRowUpdated,
  onRefreshRows,
  onAssignEngineer,
  showGoogleFeedbackColumn = false,
  hideSerialReportsLink = false,
  openCompletionsBucket = "total_registered",
}) {
  const requestAssign = (row) => {
    if (!onAssignEngineer) return;
    onAssignEngineer(openCompletionsAssignPayload(row, openCompletionsBucket));
  };
  const showLastSummaryColumn = openCompletionsShowsLastSummaryColumn(openCompletionsBucket);
  const completedLayout = openCompletionsUsesCompletedTableLayout(openCompletionsBucket);

  return (
    <>
      {rows.map((row, idx) => {
        const rowTints = ["bg-pink-50", "bg-blue-50", "bg-emerald-50", "bg-amber-50"];
        const tintIndex = (page * pageSize + idx) % rowTints.length;
        const rowTint = rowTints[tintIndex];
        if (completedLayout) {
          return (
            <tr
              key={row.service_id}
              className={`${rowTint} border-b-2 border-white transition-colors hover:bg-violet-100/80`}
            >
              <td className="min-w-[9rem] px-3 py-4 align-top">
                <UpcomingInstallationReferenceIds
                  record={row}
                  dashboardBase={dashboardBase}
                  hideServiceAndSerialLists
                  showServiceId
                  hideQuote
                  screenshotStyle
                  clickableInvoiceOrder
                />
              </td>
              <td className="min-w-[8rem] px-3 py-4 align-top">
                <OpenCompletionsCompletedCompanyCell row={row} />
              </td>
              <td className="min-w-[10rem] max-w-[18rem] px-3 py-4 text-xs font-semibold leading-snug align-top">
                <SbiInstallationAddressCell row={row} />
              </td>
              <td className="min-w-[5rem] px-3 py-4 align-top">
                {row.model ? (
                  <span className="inline-block rounded-lg border border-blue-300 bg-blue-100 px-2.5 py-1.5 font-mono text-xs font-extrabold leading-tight text-blue-900">
                    {row.model}
                  </span>
                ) : (
                  <span className="text-slate-400">—</span>
                )}
              </td>
              <td className="min-w-[5rem] px-3 py-4 align-top">
                <SbiStateBadge state={row.state} className="text-[11px] font-extrabold" />
              </td>
              <td className="min-w-[8rem] px-3 py-4 align-top">
                <OpenCompletionsTypeCell row={row} />
              </td>
              <td className="min-w-[7rem] px-3 py-4 align-top">
                <OpenCompletionsInstallationStatusCell row={row} showCompletedDate />
              </td>
              <td className="min-w-[6.5rem] px-3 py-4 align-top">
                <OpenCompletionsActionsCell
                  row={row}
                  dashboardBase={dashboardBase}
                  openCompletionsBucket={openCompletionsBucket}
                  userRole={userRole}
                  onMachineFollowUp={onMachineFollowUp}
                  onMachineHistory={onMachineHistory}
                  onAssignEngineer={requestAssign}
                  onRefreshRows={onRefreshRows}
                  onRowUpdated={onRowUpdated}
                  hideSerialReportsLink={hideSerialReportsLink}
                />
              </td>
            </tr>
          );
        }
        return (
          <tr
            key={row.service_id}
            className={`${rowTint} border-b-2 border-white transition-colors hover:bg-violet-100/80`}
          >
            <td className="min-w-[7rem] px-3 py-4 align-top">
              <OpenCompletionsComplaintDetailsCell row={row} dashboardBase={dashboardBase} />
            </td>
            <td className="min-w-[8rem] px-3 py-4 align-top">
              <OpenCompletionsTypeCell row={row} />
            </td>
            <td className="min-w-[8rem] px-3 py-4 align-top">
              <OpenCompletionsCompanyCell row={row} />
            </td>
            <td className="min-w-[5rem] px-3 py-4 align-top">
              {row.model ? (
                <span className="inline-block rounded-lg border border-blue-300 bg-blue-100 px-2.5 py-1.5 font-mono text-xs font-extrabold leading-tight text-blue-900">
                  {row.model}
                </span>
              ) : (
                <span className="text-slate-400">—</span>
              )}
            </td>
            <td className="min-w-[10rem] max-w-[18rem] px-3 py-4 text-xs font-semibold leading-snug align-top">
              <SbiInstallationAddressCell row={row} />
            </td>
            <td className="min-w-[5rem] px-3 py-4 align-top">
              <SbiStateBadge state={row.state} className="text-[11px] font-extrabold" />
            </td>
            <td className="min-w-[7rem] px-3 py-4 align-top">
              <OpenCompletionsAssignCell row={row} />
            </td>
            <td className="min-w-[7rem] px-3 py-4 align-top">
              <ServiceRecordStatusInlineCell
                record={row}
                role={userRole}
                onRecordUpdated={(patch) => onRowUpdated?.(row.service_id, patch)}
                onRequestAssign={() => requestAssign(row)}
                compactStatusPill
              />
            </td>
            <td className="min-w-[9rem] max-w-[14rem] px-3 py-4 align-top">
              <SbiSiteContactDetailsCell
                row={row}
                submittedOnly
                textClassName="text-xs font-semibold leading-snug text-slate-800"
              />
            </td>
            {showLastSummaryColumn ? (
              <td className="min-w-[10rem] max-w-[14rem] px-3 py-4 align-top text-xs leading-snug text-slate-800">
                <span className="line-clamp-4 whitespace-pre-wrap break-words font-medium">
                  {row.complaint_summary?.trim() || "—"}
                </span>
              </td>
            ) : null}
            <td className="min-w-[10rem] max-w-[14rem] px-3 py-4 text-xs align-top">
              {(() => {
                const at = formatFollowedAtDisplay(row.last_followup_at);
                const remark = String(row.last_followup_notes ?? "").trim();
                const followedBy = String(row.last_followup_by ?? "").trim();
                if (!at && !remark && !followedBy) return <span className="text-slate-400">—</span>;
                return (
                  <>
                    {at ? (
                      <div className="whitespace-nowrap">
                        <span className="font-bold tabular-nums text-amber-700">{at}</span>
                      </div>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                    {remark ? (
                      <div
                        className="mt-1 line-clamp-4 whitespace-pre-wrap break-words text-xs font-semibold text-slate-800"
                        title={remark}
                      >
                        {remark}
                      </div>
                    ) : null}
                    {followedBy ? (
                      <div className="mt-1 text-[11px] font-bold text-slate-600">{followedBy}</div>
                    ) : null}
                  </>
                );
              })()}
            </td>
            {showGoogleFeedbackColumn ? (
              <td className="min-w-[6rem] px-3 py-4 align-top">
                <GoogleFeedbackProofCell record={row} showNullState />
              </td>
            ) : null}
            <td className="min-w-[11rem] px-3 py-4 align-top">
              <OpenCompletionsActionsCell
                row={row}
                dashboardBase={dashboardBase}
                openCompletionsBucket={openCompletionsBucket}
                userRole={userRole}
                onMachineFollowUp={onMachineFollowUp}
                onMachineHistory={onMachineHistory}
                onAssignEngineer={requestAssign}
                onRefreshRows={onRefreshRows}
                onRowUpdated={onRowUpdated}
                hideSerialReportsLink={hideSerialReportsLink}
              />
            </td>
          </tr>
        );
      })}
    </>
  );
}
