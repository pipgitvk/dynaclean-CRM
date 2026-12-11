"use client";

import { buildOpenInstallationServiceLineItems } from "@/lib/openInstallationServiceLineItems";
import { OpenInstallationServiceLineTableRow } from "@/components/installation/OpenInstallationServiceLineCard";
import { normalizeOpenInstallationBucket } from "@/lib/serviceBeforeInstallationFilters";

export default function OpenInstallationServicesModal({
  isOpen,
  onClose,
  title,
  row,
  dashboardBase = "",
  role,
  onRowPatched,
  onAssignEngineer,
  showStatusEditor = true,
  showSerial = true,
  openInstallationBucket = "",
  reportsOnly = false,
}) {
  if (!isOpen || !row) return null;

  let lines = buildOpenInstallationServiceLineItems(row);
  const bucket = normalizeOpenInstallationBucket(openInstallationBucket);
  if (bucket === "completed") {
    lines = lines.filter(
      (line) => String(line.status || "").trim().toUpperCase() === "COMPLETED",
    );
  } else if (bucket === "delivered_pending") {
    lines = lines.filter(
      (line) => String(line.status || "").trim().toUpperCase() === "PENDING",
    );
  } else if (bucket === "installation_planned") {
    lines = lines.filter((line) => {
      const s = String(line.status || "").trim().toUpperCase();
      return s === "PLANNED" || s === "IN PROGRESS";
    });
  }
  if (reportsOnly) {
    lines = lines.filter(
      (line) =>
        String(line.status || "").trim().toUpperCase() === "COMPLETED" &&
        line.reportIds?.length > 0,
    );
  }
  const modalTitle = title || `Services (${lines.length})`;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="installation-reports-modal max-h-[min(85vh,560px)] w-full max-w-4xl overflow-hidden rounded-xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 sm:px-5">
          <h3 className="text-base font-bold text-slate-900">{modalTitle}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-3 py-1.5 text-sm font-semibold text-slate-600 hover:bg-slate-100"
          >
            Close
          </button>
        </div>
        <div className="max-h-[calc(min(85vh,560px)-3.5rem)] overflow-auto p-3 sm:p-4">
          {lines.length === 0 ? (
            <p className="p-3 text-sm text-slate-500">No service lines found.</p>
          ) : (
            <table className="installation-reports-modal-table w-full min-w-[640px] border-collapse text-left text-sm text-slate-800">
              <thead className="sticky top-0 z-[1] bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="border-b border-slate-200 px-3 py-2.5">Service ID</th>
                  {showSerial ? (
                    <th className="border-b border-slate-200 px-3 py-2.5">S/N</th>
                  ) : null}
                  <th className="border-b border-slate-200 px-3 py-2.5">Product</th>
                  <th className="border-b border-slate-200 px-3 py-2.5">Status</th>
                  <th className="border-b border-slate-200 px-3 py-2.5 text-right">Report</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((line) => (
                  <OpenInstallationServiceLineTableRow
                    key={line.serviceId}
                    row={row}
                    line={line}
                    dashboardBase={dashboardBase}
                    role={role}
                    onRowPatched={onRowPatched}
                    onAssignEngineer={onAssignEngineer}
                    showStatusEditor={showStatusEditor}
                    showSerial={showSerial}
                  />
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}