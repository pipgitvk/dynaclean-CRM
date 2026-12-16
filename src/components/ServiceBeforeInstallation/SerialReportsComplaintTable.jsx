"use client";

import { useState } from "react";
import Link from "next/link";
import { Eye, Video } from "lucide-react";
import { formatCrmDateOnly } from "@/lib/crmDateFormat";
import { serialReportModelName } from "@/lib/serialReportModelName";
import { serviceRecordStatusDisplayLabel } from "@/lib/serviceRecordStatusPermissions";
import {
  serviceRecordAssignedByColumnDisplay,
  serviceRecordCompletedByLabel,
} from "@/lib/serviceRecordAssignment";
import { displayComplaintDateForServiceRecord } from "@/lib/serviceRecordComplaintDisplay";
import {
  OpenCompletionsStepVideosModal,
  serviceRecordHasStepVideos,
} from "@/components/ServiceBeforeInstallation/OpenCompletionsComplaintTable";
import {
  ExpenseApprovalStatusBadge,
  formatExpenseStatusLabel,
} from "@/components/ServiceBeforeInstallation/ExpenseApprovalSbiUi";
import { sbiExpenseApprovalViewPath } from "@/lib/sbiExpenseApprovalPaths";

function formatCompletedDate(row) {
  const raw = row?.completed_date;
  if (raw == null || raw === "") return "—";
  const s = String(raw).trim();
  if (!s || s.startsWith("0000-00-00")) return "—";
  return formatCrmDateOnly(s) || s.slice(0, 10) || s;
}

function formatServiceTypeLabel(serviceType) {
  const t = String(serviceType || "").trim();
  if (!t) return "—";
  const upper = t.toUpperCase();
  if (upper === "COMPLAINT") return "Complaint";
  if (upper === "INSTALLATION") return "Installation";
  return t.replace(/\b\w/g, (c) => c.toUpperCase());
}

function viewActionBtnClass() {
  return "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-300 text-slate-900 shadow-[0_4px_10px_-4px_rgba(15,23,42,0.35)] transition hover:-translate-y-0.5 hover:bg-sky-400";
}

function videoActionBtnClass() {
  return "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-300 text-slate-900 shadow-[0_4px_10px_-4px_rgba(15,23,42,0.35)] transition hover:-translate-y-0.5 hover:bg-red-400";
}

const TH =
  "px-1.5 py-3.5 text-left text-[10px] font-extrabold uppercase tracking-wide text-slate-900";

const ROW_TINTS = ["bg-pink-50", "bg-blue-50", "bg-emerald-50", "bg-amber-50"];

const HEADERS = [
  ["Complaint Details", "bg-pink-200"],
  ["Completed Date", "bg-amber-200"],
  ["Type", "bg-violet-200"],
  ["Status", "bg-emerald-200"],
  ["Model Name", "bg-sky-200"],
  ["Complaint Summary", "bg-green-200"],
  ["Assigned By", "bg-rose-200"],
  ["Completed By", "bg-indigo-200"],
  ["Expenses", "bg-orange-200"],
  ["Reports", "bg-fuchsia-200"],
];

function expenseRowAmount(exp) {
  return (
    Number(exp?.TicketCost || 0) +
    Number(exp?.HotelCost || 0) +
    Number(exp?.MealsCost || 0) +
    Number(exp?.OtherExpenses || 0)
  );
}

function SerialReportsExpensesCell({ expenses, dashboardBase }) {
  const list = Array.isArray(expenses) ? expenses : [];
  if (!list.length) {
    return <span className="text-xs text-slate-400">—</span>;
  }
  return (
    <ul className="min-w-[9rem] max-w-[14rem] space-y-2">
      {list.map((exp) => {
        const id = exp?.ID;
        const href = id ? sbiExpenseApprovalViewPath(dashboardBase, id) : null;
        const amount = expenseRowAmount(exp);
        const approved =
          String(exp?.approval_status || "").trim().toLowerCase() === "approved" &&
          Number(exp?.approved_amount) > 0
            ? Number(exp.approved_amount)
            : null;
        return (
          <li
            key={id}
            className="rounded-lg border border-orange-200/80 bg-orange-50/60 px-2 py-1.5 text-[11px] leading-snug"
          >
            {href ? (
              <Link
                href={href}
                className="font-extrabold tabular-nums text-orange-800 underline decoration-orange-300 hover:text-orange-950"
              >
                Expense #{id}
              </Link>
            ) : (
              <span className="font-extrabold text-orange-800">Expense</span>
            )}
            <div className="mt-0.5 flex flex-wrap items-center gap-1">
              <span className="font-semibold text-slate-700">
                {formatExpenseStatusLabel(exp?.expense_status)}
              </span>
              <span className="tabular-nums font-bold text-slate-900">
                ₹{amount.toFixed(2)}
              </span>
            </div>
            {approved != null ? (
              <div className="mt-0.5 text-[10px] font-medium text-emerald-800">
                Approved ₹{approved.toFixed(2)}
              </div>
            ) : null}
            <div className="mt-1">
              <ExpenseApprovalStatusBadge status={exp?.approval_status} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function machineRowMobile(row) {
  return (
    String(row?.site_contact || row?.contact || "").trim() || "—"
  );
}

function tableHeaders(showSerialColumn) {
  if (!showSerialColumn) return HEADERS;
  return [
    ["Serial No.", "bg-orange-200"],
    ["Mobile", "bg-lime-200"],
    ...HEADERS,
  ];
}

export function SerialReportsTableHead({ showSerialColumn = false } = {}) {
  return (
    <tr>
      {tableHeaders(showSerialColumn).map(([label, color]) => (
        <th key={label} className={`${TH} ${label === "Reports" ? "min-w-[6.5rem]" : ""}`}>
          <div className={`min-h-9 rounded-xl px-2.5 py-2.5 ${color}`}>{label}</div>
        </th>
      ))}
    </tr>
  );
}

export function SerialReportsTableRows({
  rows,
  dashboardBase,
  showSerialColumn = false,
  highlightSerial = "",
} = {}) {
  const [videoRecord, setVideoRecord] = useState(null);

  return (
    <>
      {rows.map((row, idx) => {
        const rowTint = ROW_TINTS[idx % ROW_TINTS.length];
        const reportHref = `/${dashboardBase}/view-service-report/${encodeURIComponent(row.service_id)}`;
        const model = serialReportModelName(row.product_name, row.model);
        const summary = String(row.complaint_summary || "").trim() || "—";
        const assignedByDisplay = serviceRecordAssignedByColumnDisplay(row);
        const completedBy = serviceRecordCompletedByLabel(row);
        const serviceTypeClass =
          String(row.service_type || "").trim().toUpperCase() === "INSTALLATION"
            ? "border-teal-200 bg-teal-50 text-teal-900"
            : "border-violet-200 bg-violet-50 text-violet-900";
        const statusUpper = String(row.status || "").trim().toUpperCase();
        const statusBadgeClass =
          statusUpper === "COMPLETED"
            ? "bg-emerald-200 text-emerald-900"
            : statusUpper === "PENDING" || statusUpper === "PLANNED"
              ? "bg-amber-200 text-amber-950"
              : "bg-slate-200 text-slate-800";
        const hasStepVideos = serviceRecordHasStepVideos(row);
        const rowSerial = String(row.serial_number || "").trim();
        const serialHighlight =
          showSerialColumn &&
          highlightSerial &&
          rowSerial.toLowerCase() === String(highlightSerial).trim().toLowerCase();

        return (
          <tr
            key={row.service_id}
            className={`${rowTint} border-b-2 border-white transition-colors hover:bg-violet-100/80`}
          >
            {showSerialColumn ? (
              <td className="min-w-[7rem] px-3 py-4 align-top">
                <span
                  className={`font-mono text-xs font-extrabold ${
                    serialHighlight ? "text-teal-800" : "text-orange-800"
                  }`}
                >
                  {rowSerial || "—"}
                </span>
              </td>
            ) : null}
            {showSerialColumn ? (
              <td className="min-w-[6.5rem] whitespace-nowrap px-3 py-4 align-top text-xs font-extrabold tabular-nums text-slate-900">
                {machineRowMobile(row)}
              </td>
            ) : null}
            <td className="min-w-[7rem] px-3 py-4 align-top">
              <div className="whitespace-nowrap text-xs font-semibold text-slate-600">
                {displayComplaintDateForServiceRecord(row)}
              </div>
              <span className="mt-1 block font-mono text-sm font-extrabold text-orange-700">
                {row.service_id}
              </span>
            </td>
            <td className="min-w-[6rem] whitespace-nowrap px-3 py-4 align-top text-xs font-semibold tabular-nums text-slate-700">
              {formatCompletedDate(row)}
            </td>
            <td className="min-w-[7rem] px-3 py-4 align-top">
              <span
                className={`inline-flex rounded-md border px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide ${serviceTypeClass}`}
              >
                {formatServiceTypeLabel(row.service_type)}
              </span>
            </td>
            <td className="min-w-[7rem] px-3 py-4 align-top">
              <span
                className={`inline-flex rounded-full px-3 py-1 text-[10px] font-extrabold ${statusBadgeClass}`}
              >
                {serviceRecordStatusDisplayLabel(row.status)}
              </span>
            </td>
            <td className="min-w-[5rem] px-3 py-4 align-top">
              {model ? (
                <span className="inline-block rounded-lg border border-blue-300 bg-blue-100 px-2.5 py-1.5 font-mono text-xs font-extrabold leading-tight text-blue-900">
                  {model}
                </span>
              ) : (
                <span className="text-slate-400">—</span>
              )}
            </td>
            <td className="min-w-[10rem] max-w-[18rem] px-3 py-4 align-top text-xs font-medium leading-snug text-slate-800">
              <span className="line-clamp-4 whitespace-pre-wrap break-words">{summary}</span>
            </td>
            <td className="min-w-[8rem] max-w-[12rem] px-3 py-4 align-top text-sm text-slate-800 break-words">
              {assignedByDisplay.mode === "assigned" ? (
                <span className="font-semibold">{assignedByDisplay.value}</span>
              ) : assignedByDisplay.mode === "registered" ? (
                <div className="text-[11px] leading-snug">
                  <span className="text-slate-500">Registered by </span>
                  <span className="font-extrabold text-slate-900">{assignedByDisplay.value}</span>
                </div>
              ) : (
                <span className="text-slate-400">—</span>
              )}
            </td>
            <td className="min-w-[8rem] max-w-[12rem] px-3 py-4 align-top text-sm font-extrabold text-slate-900 break-words">
              {completedBy ? completedBy : <span className="font-normal text-slate-400">—</span>}
            </td>
            <td className="min-w-[9rem] px-3 py-4 align-top">
              <SerialReportsExpensesCell
                expenses={row.expenses}
                dashboardBase={dashboardBase}
              />
            </td>
            <td className="min-w-[6.5rem] px-3 py-4 align-top">
              <div className="inline-flex flex-wrap gap-2">
                <Link
                  href={reportHref}
                  title="View service report"
                  className={viewActionBtnClass()}
                  aria-label={`View service report ${row.service_id}`}
                >
                  <Eye className="h-4 w-4" aria-hidden />
                </Link>
                {hasStepVideos ? (
                  <button
                    type="button"
                    title="View step videos"
                    aria-label={`View step videos for service ${row.service_id}`}
                    className={videoActionBtnClass()}
                    onClick={() => setVideoRecord(row)}
                  >
                    <Video className="h-4 w-4" aria-hidden />
                  </button>
                ) : null}
              </div>
            </td>
          </tr>
        );
      })}
      <OpenCompletionsStepVideosModal
        row={videoRecord}
        onClose={() => setVideoRecord(null)}
      />
    </>
  );
}