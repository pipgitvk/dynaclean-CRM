"use client";

import * as React from "react";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ChevronLeft, FileText, Calendar, User, Package } from "lucide-react";
import { displayComplaintDateForServiceRecord } from "@/lib/serviceRecordComplaintDisplay";
import { serviceRecordStatusDisplayLabel } from "@/lib/serviceRecordStatusPermissions";

function decodeSerialParam(value) {
  const raw = Array.isArray(value) ? value[0] : value;
  const s = String(raw || "").trim();
  if (!s) return "";
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

function statusTint(status) {
  const key = String(status || "").trim().toUpperCase();
  if (key === "COMPLETED") return "bg-emerald-100 text-emerald-800";
  if (key === "CANCELLED") return "bg-slate-200 text-slate-700";
  if (key.includes("PENDING")) return "bg-amber-100 text-amber-800";
  if (key === "PLANNED" || key === "IN PROGRESS" || key === "WORKED") {
    return "bg-sky-100 text-sky-800";
  }
  return "bg-slate-100 text-slate-700";
}

export default function SerialReportsListPage({ dashboardBase = "admin-dashboard" }) {
  const params = useParams();
  const router = useRouter();
  const serial_number = decodeSerialParam(params?.serial_number);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reports, setReports] = useState([]);

  useEffect(() => {
    if (!serial_number) return;
    let mounted = true;
    setLoading(true);
    setError(null);
    fetch(`/api/service-reports-by-serial?serial_number=${encodeURIComponent(serial_number)}`, {
      cache: "no-store",
      credentials: "same-origin",
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.message || "Failed to load complaints");
        }
        return data;
      })
      .then((data) => {
        if (!mounted) return;
        setReports(Array.isArray(data?.reports) ? data.reports : []);
        setLoading(false);
      })
      .catch((err) => {
        if (!mounted) return;
        setError(err?.message || "Failed to load complaints");
        setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [serial_number]);

  const openReport = (service_id, report_id) => {
    const base = `/${dashboardBase}/view-service-report/${encodeURIComponent(service_id)}`;
    router.push(report_id ? `${base}?reportId=${encodeURIComponent(report_id)}` : base);
  };

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-6">
      <div className="mx-auto max-w-4xl">
        <button
          onClick={() => router.back()}
          className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-slate-600 hover:text-slate-900"
        >
          <ChevronLeft className="h-4 w-4" /> Back
        </button>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-lg font-extrabold text-slate-900">Complaints for this serial</h1>
              <p className="text-sm text-slate-500">
                Serial: <span className="font-semibold text-slate-700">{serial_number}</span>
              </p>
            </div>
            <div className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
              {reports.length} complaint{reports.length === 1 ? "" : "s"}
            </div>
          </div>

          {loading && (
            <div className="py-12 text-center text-sm text-slate-500">Loading complaints…</div>
          )}

          {!loading && error && (
            <div className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</div>
          )}

          {!loading && !error && reports.length === 0 && (
            <div className="py-12 text-center text-sm text-slate-500">
              No complaints found for this serial number.
            </div>
          )}

          {!loading && !error && reports.length > 0 && (
            <div className="space-y-3">
              {reports.map((rep, idx) => {
                const title =
                  String(rep.complaint_summary || "").trim() ||
                  String(rep.nature_of_complaint || "").trim() ||
                  "Service complaint";
                return (
                  <button
                    key={`${rep.service_id}-${rep.report_id ?? idx}`}
                    onClick={() => openReport(rep.service_id, rep.report_id)}
                    className="w-full rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-indigo-400 hover:bg-indigo-50/40 hover:shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600">
                          <FileText className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="font-bold text-slate-900">{title}</div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            {rep.service_type ? (
                              <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-violet-800">
                                {rep.service_type}
                              </span>
                            ) : null}
                            {rep.status ? (
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${statusTint(rep.status)}`}
                              >
                                {serviceRecordStatusDisplayLabel(rep.status)}
                              </span>
                            ) : null}
                          </div>
                          {rep.customer_name && (
                            <div className="mt-1 inline-flex items-center gap-1 text-xs text-slate-500">
                              <User className="h-3 w-3" /> {rep.customer_name}
                            </div>
                          )}
                          {rep.model && (
                            <div className="mt-0.5 inline-flex items-center gap-1 text-xs text-slate-500">
                              <Package className="h-3 w-3" /> {rep.model}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-700">
                          <Calendar className="h-3 w-3" />
                          {displayComplaintDateForServiceRecord(rep)}
                        </div>
                        <div className="mt-1 text-xs text-slate-400">
                          Service ID: {rep.service_id}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
