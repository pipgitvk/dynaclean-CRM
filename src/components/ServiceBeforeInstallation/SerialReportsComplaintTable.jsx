"use client";

import { useState } from "react";
import Link from "next/link";
import { Eye, Video } from "lucide-react";
import { formatCrmDateOnly } from "@/lib/crmDateFormat";
import { serialReportModelName } from "@/lib/serialReportModelName";
import { serviceRecordStatusDisplayLabel } from "@/lib/serviceRecordStatusPermissions";
import {
  OpenCompletionsStepVideosModal,
  serviceRecordHasStepVideos,
} from "@/components/ServiceBeforeInstallation/OpenCompletionsComplaintTable";

function formatCompletedDate(row) {
  const raw = row?.completed_date;
  if (raw == null || raw === "") return "—";
  const s = String(raw).trim();
  if (!s || s.startsWith("0000-00-00")) return "—";
  return formatCrmDateOnly(s) || s.slice(0, 10) || s;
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
  ["Completed Date", "bg-amber-200"],
  ["Status", "bg-emerald-200"],
  ["Type", "bg-violet-200"],
  ["Service Details", "bg-pink-200"],
  ["Model", "bg-sky-200"],
  ["Summary", "bg-green-200"],
  ["Completed By", "bg-violet-200"],
  ["Reports", "bg-fuchsia-200"],
];

export function SerialReportsTableHead() {
  return (
    <tr>
      {HEADERS.map(([label, color]) => (
        <th key={label} className={`${TH} ${label === "Reports" ? "min-w-[6.5rem]" : ""}`}>
          <div className={`min-h-9 rounded-xl px-2.5 py-2.5 ${color}`}>{label}</div>
        </th>
      ))}
    </tr>
  );
}

export function SerialReportsTableRows({ rows, dashboardBase }) {
  const [videoRecord, setVideoRecord] = useState(null);

  return (
    <>
      {rows.map((row, idx) => {
        const rowTint = ROW_TINTS[idx % ROW_TINTS.length];
        const reportHref = `/${dashboardBase}/view-service-report/${encodeURIComponent(row.service_id)}`;
        const model = serialReportModelName(row.product_name, row.model);
        const summary =
          String(row.complaint_summary || row.status_description || "").trim() || "—";
        const isInstallation =
          String(row.service_type || "").trim().toUpperCase() === "INSTALLATION";
        const completedByRaw = isInstallation
          ? String(row.completed_by_service_engineer || "").trim()
          : String(row.assigned_to || "").trim();
        const completedBy =
          isInstallation && !completedByRaw ? "" : completedByRaw || "—";
        const reportType = String(row.report_type || "Manual").trim();
        const reportTypeClass =
          reportType === "Service Report"
            ? "bg-emerald-100 text-emerald-800"
            : reportType === "Video Call"
              ? "bg-violet-100 text-violet-800"
              : "bg-slate-100 text-slate-700";
        const hasStepVideos = serviceRecordHasStepVideos(row);

        return (
          <tr
            key={row.service_id}
            className={`${rowTint} border-b-2 border-white transition-colors hover:bg-violet-100/80`}
          >
            <td className="min-w-[6rem] whitespace-nowrap px-3 py-4 align-top text-xs font-semibold tabular-nums text-slate-700">
              {formatCompletedDate(row)}
            </td>
            <td className="min-w-[7rem] px-3 py-4 align-top">
              <span className="inline-flex rounded-full bg-emerald-200 px-3 py-1 text-[10px] font-extrabold text-emerald-900">
                {serviceRecordStatusDisplayLabel(row.status)}
              </span>
            </td>
            <td className="min-w-[8rem] px-3 py-4 align-top">
              <span
                className={`inline-flex whitespace-nowrap rounded-full px-3 py-1 text-[10px] font-extrabold ${reportTypeClass}`}
              >
                {reportType}
              </span>
            </td>
            <td className="min-w-[7rem] px-3 py-4 align-top">
              <span className="block font-mono text-sm font-extrabold text-orange-700">
                {row.service_id}
              </span>
              {row.service_type ? (
                <span className="mt-2 inline-block rounded-md border border-violet-200 bg-violet-50 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-violet-900">
                  {row.service_type}
                </span>
              ) : null}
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
            <td className="min-w-[8rem] max-w-[12rem] px-3 py-4 align-top text-sm font-semibold text-slate-800 break-words">
              {completedBy ? completedBy : <span className="text-slate-400">—</span>}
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