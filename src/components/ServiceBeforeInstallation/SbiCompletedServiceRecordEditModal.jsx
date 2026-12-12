"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { FileUp, Loader2, Pencil, Trash2, UserCog, X } from "lucide-react";
import toast from "react-hot-toast";
import { canAssignServiceEngineer } from "@/lib/serviceRecordStatusPermissions";
import { openInstallationServiceReportHref } from "@/components/installation/OpenInstallationReportButton";
import { parseUpcomingInstallationServiceDetails } from "@/components/installation/UpcomingInstallationServiceStatusColumn";
import { isServiceRecordAssigned } from "@/lib/serviceRecordAssignment";

function assignedToForCompletedService(row, serviceId) {
  const sid = String(serviceId || "").trim();
  const items = parseUpcomingInstallationServiceDetails(row?.service_details);
  const item = items.find((it) => String(it.serviceId || "").trim() === sid);
  const fromItem = item?.assignedTo;
  if (isServiceRecordAssigned(fromItem)) return String(fromItem).trim();
  if (isServiceRecordAssigned(row?.assigned_to)) return String(row.assigned_to).trim();
  if (isServiceRecordAssigned(row?.service_engineer)) {
    return String(row.service_engineer).trim();
  }
  return "";
}

function canShowCompletedEdit(role) {
  return canAssignServiceEngineer(role);
}

export default function SbiCompletedServiceRecordEditModal({
  open,
  onClose,
  row,
  dashboardBase,
  serviceIds = [],
  serviceType = "",
  userRole = "",
  onAssignEngineer,
}) {
  const [selectedId, setSelectedId] = useState("");
  const [removing, setRemoving] = useState(false);
  const [kindLoading, setKindLoading] = useState(false);
  const [reportKind, setReportKind] = useState(null);
  const [hasReport, setHasReport] = useState(false);

  const ids = useMemo(
    () => [...new Set(serviceIds.map((id) => String(id || "").trim()).filter(Boolean))],
    [serviceIds],
  );

  useEffect(() => {
    if (!open) return;
    setSelectedId(ids[0] || "");
  }, [open, ids]);

  const activeId = selectedId || ids[0] || "";

  useEffect(() => {
    if (!open || !activeId) {
      setReportKind(null);
      setHasReport(false);
      return;
    }
    let cancelled = false;
    setKindLoading(true);
    (async () => {
      try {
        const res = await fetch(
          `/api/service-before-installation/completed-service-record/report-kind?service_id=${encodeURIComponent(activeId)}`,
          { credentials: "include", cache: "no-store" },
        );
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok || !data.success) {
          setReportKind(null);
          setHasReport(false);
          return;
        }
        setReportKind(data.kind ?? null);
        setHasReport(Boolean(data.hasReport));
      } catch {
        if (!cancelled) {
          setReportKind(null);
          setHasReport(false);
        }
      } finally {
        if (!cancelled) setKindLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, activeId]);

  if (!open || !row) return null;

  if (!canShowCompletedEdit(userRole)) {
    return null;
  }

  const type = String(serviceType || row.service_type || "")
    .trim()
    .toUpperCase();
  const isInstallation = type === "INSTALLATION";
  const id = activeId;
  const enc = id ? encodeURIComponent(id) : "";
  const manualHref = isInstallation
    ? `/${dashboardBase}/complete-service/${enc}`
    : `/${dashboardBase}/service-report-steps/${enc}`;
  const uploadHref = isInstallation
    ? `/${dashboardBase}/installation-report-upload/${enc}`
    : `/${dashboardBase}/quick-service-report/${enc}`;
  const viewHref = openInstallationServiceReportHref(dashboardBase, id) || manualHref;

  const showManual = reportKind === "manual" || (!kindLoading && reportKind !== "upload");
  const showUpload = reportKind === "upload" || (!kindLoading && reportKind !== "manual");

  const removeReport = async () => {
    if (!id) return;
    if (
      !window.confirm(
        "Remove all saved report data for this service? The record stays COMPLETED; you can upload or fill the manual report again.",
      )
    ) {
      return;
    }
    try {
      setRemoving(true);
      const res = await fetch(
        "/api/service-before-installation/completed-service-record/remove-report",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ service_id: id }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to remove report");
      }
      toast.success("Report removed");
      setReportKind(null);
      setHasReport(false);
      onClose?.();
    } catch (e) {
      toast.error(e.message || "Failed to remove report");
    } finally {
      setRemoving(false);
    }
  };

  const openAssign = () => {
    if (!id || !onAssignEngineer) return;
    onAssignEngineer({
      ...row,
      service_id: id,
      service_type: type || row.service_type || "COMPLAINT",
      status: "COMPLETED",
      assigned_to: assignedToForCompletedService(row, id) || row.assigned_to,
      _assignAssignedToOnly: true,
    });
    onClose?.();
  };

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
      role="presentation"
      onClick={onClose}
    >
      <section
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sbi-completed-edit-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2
              id="sbi-completed-edit-title"
              className="flex items-center gap-2 text-lg font-bold text-slate-900"
            >
              <Pencil className="h-5 w-5 text-violet-600" aria-hidden />
              Edit completed
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {kindLoading
                ? "Checking how this report was saved…"
                : reportKind === "upload"
                  ? "This service used an uploaded report."
                  : reportKind === "manual"
                    ? "This service used a manual report."
                    : "Choose how to add or edit the report."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {ids.length > 1 ? (
          <label className="mb-4 block text-sm">
            <span className="mb-1 block font-medium text-slate-700">Service ID</span>
            <select
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              {ids.map((sid) => (
                <option key={sid} value={sid}>
                  {sid}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p className="mb-4 text-sm text-slate-700">
            <span className="font-medium text-slate-500">Service ID: </span>
            <span className="font-mono font-semibold">{id || "—"}</span>
          </p>
        )}

        {kindLoading ? (
          <div className="mb-4 flex items-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            Loading report type…
          </div>
        ) : null}

        <div className="grid gap-2">
          {id && showUpload && !kindLoading ? (
            <Link
              href={uploadHref}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-900 transition hover:bg-emerald-100"
            >
              <FileUp className="h-4 w-4" aria-hidden />
              {hasReport && reportKind === "upload" ? "Edit upload report" : "Upload report"}
            </Link>
          ) : null}
          {id && showManual && !kindLoading ? (
            <Link
              href={manualHref}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm font-bold text-violet-900 transition hover:bg-violet-100"
            >
              <Pencil className="h-4 w-4" aria-hidden />
              {hasReport && reportKind === "manual" ? "Edit manual report" : "Manual report"}
            </Link>
          ) : null}
          {id && hasReport && !kindLoading ? (
            <Link
              href={viewHref}
              className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-100"
            >
              View saved report
            </Link>
          ) : null}
          {onAssignEngineer ? (
            <button
              type="button"
              onClick={openAssign}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm font-bold text-indigo-900 transition hover:bg-indigo-100"
            >
              <UserCog className="h-4 w-4" aria-hidden />
              Edit assigned to
            </button>
          ) : null}
          {id && hasReport && !kindLoading ? (
            <button
              type="button"
              onClick={removeReport}
              disabled={removing}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-800 transition hover:bg-rose-100 disabled:opacity-60"
            >
              {removing ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <Trash2 className="h-4 w-4" aria-hidden />
              )}
              Remove report
            </button>
          ) : null}
        </div>
      </section>
    </div>
  );
}

export { canShowCompletedEdit };