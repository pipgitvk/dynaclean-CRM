"use client";

import { useMemo, useState } from "react";
import TypeableDateFilterInput from "@/components/ui/TypeableDateFilterInput";
import { formatCrmDateOnly } from "@/lib/crmDateFormat";
import {
  SERVICE_RECORD_INLINE_STATUS_OPTIONS,
  applyServiceStatusUpdate,
  canChangeServiceStatus,
  plannedDateForInput,
  serviceRecordStatusBadgeClass,
  serviceRecordStatusBadgeFocusClass,
  serviceRecordStatusDisplayLabel,
} from "@/lib/serviceRecordStatusPermissions";

export default function ServiceRecordStatusInlineCell({
  record,
  role,
  onRecordUpdated,
  onRequestAssign,
  serviceIdLabel,
  statusOptions,
  compactStatusPill = false,
  screenshotStyle = false,
}) {
  const inlineOptions = useMemo(
    () =>
      Array.from(
        new Set([
          "PENDING",
          "PLANNED",
          ...(statusOptions ?? SERVICE_RECORD_INLINE_STATUS_OPTIONS).filter(Boolean),
        ]),
      ),
    [statusOptions],
  );
  const [localRecord, setLocalRecord] = useState(record);
  const [inlinePlannedDateSaving, setInlinePlannedDateSaving] = useState(false);

  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [statusForm, setStatusForm] = useState(null);
  const [statusError, setStatusError] = useState("");
  const [statusSubmitting, setStatusSubmitting] = useState(false);

  const r = { ...record, ...localRecord };
  const serviceId = r.service_id;
  const status = r.status || "PENDING";
  const normalizedStatus = status.toUpperCase();
  const canEdit = canChangeServiceStatus(role, r);
  const isPending = normalizedStatus === "PENDING";
  const isPlanned = normalizedStatus === "PLANNED";
  const isPendingByCustomer = normalizedStatus === "PENDING BY CUSTOMER";
  const openInstallationPendingPill =
    compactStatusPill && normalizedStatus === "PENDING";
  const statusBadgeClass = openInstallationPendingPill
    ? "border-violet-200 bg-violet-100 text-violet-950"
    : serviceRecordStatusBadgeClass(status);
  const statusBadgeFocus = openInstallationPendingPill
    ? "focus:ring-violet-400"
    : serviceRecordStatusBadgeFocusClass(status);
  const pillTextClass = compactStatusPill
    ? "text-[11px] font-semibold uppercase tracking-wide"
    : "text-[10px] font-extrabold";
  const statusPillClass = `inline-flex w-fit rounded-full border px-3 py-1 ${pillTextClass} ${statusBadgeClass}`;
  const statusSelectPillClass = compactStatusPill
    ? `w-fit min-w-[7rem] max-w-full cursor-pointer rounded-full border px-3 py-1 pr-7 ${pillTextClass} focus:outline-none focus:ring-2 ${statusBadgeClass} ${statusBadgeFocus}`
    : `w-full rounded-full border px-3 py-1.5 text-[10px] font-extrabold focus:outline-none focus:ring-2 ${statusBadgeClass} ${statusBadgeFocus}`;

  const patchLocal = (patch) => {
    setLocalRecord((prev) => ({ ...prev, ...patch }));
    onRecordUpdated?.(patch);
  };

  const applyUpdate = async (payload) => {
    await applyServiceStatusUpdate(payload);
    const patch = {
      status: payload.status,
      status_description: payload.description || "",
      planned_date: payload.planned_date ?? null,
    };
    patchLocal(patch);
  };

  const requestAssign = () => {
    onRequestAssign?.(r);
  };

  const handleInlinePendingStatusChange = (newStatus) => {
    const current = r.status || "PENDING";
    if (newStatus === current) return;

    if (newStatus.toUpperCase() === "PLANNED") {
      requestAssign();
      return;
    }

    if (newStatus.toUpperCase() === "PENDING BY CUSTOMER") {
      patchLocal({ status: newStatus });
      setStatusError("");
      setStatusForm({
        service_id: r.service_id,
        currentStatus: current,
        newStatus,
        revertStatus: current,
        description: r.status_description || "",
        plannedDate: plannedDateForInput(r.planned_date),
        plannedNotes: (r.status_description || "").trim(),
      });
      setStatusModalOpen(true);
      return;
    }

    applyUpdate({
      service_id: r.service_id,
      status: newStatus,
      description: r.status_description || "",
      planned_date: null,
    }).catch((err) => {
      window.alert(err.message || "Failed to update status.");
    });
  };

  const handleInlinePlannedDateChange = async (dateYmd) => {
    const next = (dateYmd || "").trim();
    if (!next || next === plannedDateForInput(r.planned_date)) return;
    try {
      setInlinePlannedDateSaving(true);
      await applyUpdate({
        service_id: r.service_id,
        status: "PLANNED",
        description: r.status_description || "",
        planned_date: next,
      });
    } catch (err) {
      window.alert(err.message || "Failed to update planned date.");
    } finally {
      setInlinePlannedDateSaving(false);
    }
  };

  const openStatusModalForEdit = () => {
    setStatusError("");
    setStatusForm({
      service_id: r.service_id,
      currentStatus: r.status || "",
      newStatus: r.status || "",
      description: r.status_description || "",
      plannedDate: plannedDateForInput(r.planned_date),
      plannedNotes: (r.status_description || "").trim(),
    });
    setStatusModalOpen(true);
  };

  const handleStatusSubmit = async () => {
    if (!statusForm?.service_id || !statusForm?.newStatus) {
      setStatusError("Please select a status.");
      return;
    }
    const newStatus = statusForm.newStatus.trim();
    if (newStatus.toUpperCase() === "PLANNED") {
      setStatusModalOpen(false);
      setStatusForm(null);
      requestAssign();
      return;
    }
    const description = (statusForm.description || "").trim();

    try {
      setStatusSubmitting(true);
      setStatusError("");
      await applyUpdate({
        service_id: statusForm.service_id,
        status: newStatus,
        description,
        planned_date: null,
      });
      setStatusModalOpen(false);
      setStatusForm(null);
    } catch (err) {
      setStatusError(err.message || "Something went wrong.");
    } finally {
      setStatusSubmitting(false);
    }
  };

  const formatDate = (value) => formatCrmDateOnly(value, "");

  const rootClass = screenshotStyle
    ? "min-w-[8rem] max-w-[11rem]"
    : "min-w-[8.5rem] max-w-[12rem]";

  return (
    <div className={rootClass}>
      {serviceIdLabel ? (
        <p
          className={
            screenshotStyle
              ? "mb-1 text-[11px] font-semibold tabular-nums leading-snug text-slate-800"
              : "mb-1 text-[10px] font-semibold text-slate-500"
          }
        >
          {serviceIdLabel}
        </p>
      ) : null}

      {canEdit && (isPending || isPlanned) ? (
        <div className="flex flex-col gap-1.5">
          <select className={statusSelectPillClass}
            value={status}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => handleInlinePendingStatusChange(e.target.value)}
          >
            {inlineOptions.map((s) => (
              <option key={s} value={s}>
                {serviceRecordStatusDisplayLabel(s)}
              </option>
            ))}
          </select>
          {isPlanned ? (
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] font-medium text-indigo-700">Planned date</span>
              <TypeableDateFilterInput
                value={plannedDateForInput(r.planned_date)}
                onChange={handleInlinePlannedDateChange}
                disabled={inlinePlannedDateSaving}
                className="w-full rounded-md border border-indigo-200 bg-indigo-50/40 px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-300 disabled:opacity-60"
                onClick={(e) => e.stopPropagation()}
              />
            </label>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          <span className={statusPillClass}>
            {serviceRecordStatusDisplayLabel(status)}
          </span>
          {isPlanned && r.planned_date ? (
            <span className="text-[10px] font-medium text-indigo-700">
              Planned: {formatDate(r.planned_date)}
            </span>
          ) : null}
          {status.toUpperCase() === "COMPLETED" && r.completed_date ? (
            <span className="text-[10px] font-medium text-emerald-700">
              Installed: {formatDate(r.completed_date)}
            </span>
          ) : null}
          {(status.toUpperCase() === "PENDING BY CUSTOMER" || isPlanned) &&
          r.status_description ? (
            <span className="text-[10px] text-slate-600 break-words">{r.status_description}</span>
          ) : null}
          {canEdit && status.toUpperCase() !== "COMPLETED" ? (
            <button
              type="button"
              onClick={() => void openStatusModalForEdit()}
              className="text-left text-[10px] font-semibold text-violet-700 hover:underline"
            >
              Change status
            </button>
          ) : null}
        </div>
      )}

      {statusModalOpen && statusForm ? (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/20 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl">
            <h3 className="mb-4 text-lg font-semibold text-gray-800">
              Change Status (Service ID: {statusForm.service_id})
            </h3>
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  New Status
                </label>
                <select
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                  value={statusForm.newStatus || ""}
                  onChange={(e) => {
                    const next = e.target.value;
                    if (String(next).toUpperCase() === "PLANNED") {
                      setStatusModalOpen(false);
                      setStatusForm(null);
                      requestAssign();
                      return;
                    }
                    setStatusForm((prev) =>
                      prev ? { ...prev, newStatus: next } : prev,
                    );
                  }}
                >
                  <option value="">Select status</option>
                  {inlineOptions.map((s) => (
                    <option key={s} value={s}>
                      {serviceRecordStatusDisplayLabel(s)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Description{" "}
                  {statusForm.newStatus?.toUpperCase() === "PENDING BY CUSTOMER" ? (
                    <span className="text-red-500">*</span>
                  ) : null}
                </label>
                <textarea
                  rows={3}
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                  value={statusForm.description || ""}
                  onChange={(e) =>
                    setStatusForm((prev) =>
                      prev ? { ...prev, description: e.target.value } : prev,
                    )
                  }
                />
              </div>
              {statusError ? <p className="text-sm text-red-600">{statusError}</p> : null}
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (statusSubmitting) return;
                    if (statusForm?.revertStatus) {
                      patchLocal({ status: statusForm.revertStatus });
                    }
                    setStatusModalOpen(false);
                    setStatusForm(null);
                  }}
                  className="rounded-md border border-gray-300 px-4 py-2 text-sm text-gray-700 bg-white hover:bg-gray-50"
                  disabled={statusSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleStatusSubmit}
                  className="rounded-md bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700 disabled:opacity-60"
                  disabled={statusSubmitting}
                >
                  {statusSubmitting ? "Updating..." : "Update Status"}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
