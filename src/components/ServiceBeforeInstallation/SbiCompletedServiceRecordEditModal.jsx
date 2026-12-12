"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, Trash2, X } from "lucide-react";
import toast from "react-hot-toast";
import { canAssignServiceEngineer } from "@/lib/serviceRecordStatusPermissions";

function canShowCompletedEdit(role) {
  return canAssignServiceEngineer(role);
}

export default function SbiCompletedServiceRecordEditModal({
  open,
  onClose,
  row,
  serviceIds = [],
  userRole = "",
  onRemoved,
}) {
  const [selectedId, setSelectedId] = useState("");
  const [removing, setRemoving] = useState(false);
  const [checking, setChecking] = useState(false);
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
      setHasReport(false);
      return;
    }
    let cancelled = false;
    setChecking(true);
    (async () => {
      try {
        const res = await fetch(
          `/api/service-before-installation/completed-service-record/report-kind?service_id=${encodeURIComponent(activeId)}`,
          { credentials: "include", cache: "no-store" },
        );
        const data = await res.json();
        if (cancelled) return;
        setHasReport(Boolean(data.success && data.hasReport));
      } catch {
        if (!cancelled) setHasReport(false);
      } finally {
        if (!cancelled) setChecking(false);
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

  const id = activeId;

  const removeReport = async () => {
    if (!id) return;
    if (
      !window.confirm(
        "Remove saved report and move this service back to PENDING or PLANNED (same as before it was completed)?",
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
      const nextStatus = data.status ? String(data.status) : "";
      toast.success(
        nextStatus ? `Report removed · status set to ${nextStatus}` : "Report removed",
      );
      setHasReport(false);
      onRemoved?.({
        serviceId: id,
        status: nextStatus,
        service_record_updated: data.service_record_updated === true,
      });
      onClose?.();
    } catch (e) {
      toast.error(e.message || "Failed to remove report");
    } finally {
      setRemoving(false);
    }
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
              <Trash2 className="h-5 w-5 text-rose-600" aria-hidden />
              Remove report
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Removes the report and restores PENDING or PLANNED (whichever applied before completion).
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

        {checking ? (
          <div className="mb-4 flex items-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            Checking saved report…
          </div>
        ) : null}

        {!checking && !hasReport ? (
          <p className="mb-4 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            No saved report found for this service.
          </p>
        ) : null}

        <div className="grid gap-2">
          {id && hasReport && !checking ? (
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