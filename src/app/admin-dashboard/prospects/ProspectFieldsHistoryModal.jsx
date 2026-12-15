"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import ProspectFieldsHistoryPanel from "./[id]/edit/ProspectFieldsHistoryPanel";

export default function ProspectFieldsHistoryModal({
  isOpen,
  onClose,
  title,
  fieldsHistory = [],
  commitmentDates = [],
}) {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const hasContent =
    (fieldsHistory?.length ?? 0) > 0 || (commitmentDates?.length ?? 0) > 0;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="prospect-fields-history-title"
      onClick={onClose}
    >
      <div
        className="max-h-[min(85vh,32rem)] w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-3">
          <div className="min-w-0">
            <h2
              id="prospect-fields-history-title"
              className="text-base font-semibold text-slate-900"
            >
              Commitment & notes history
            </h2>
            {title ? (
              <p className="mt-0.5 truncate text-xs text-slate-500">{title}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="max-h-[calc(min(85vh,32rem)-4rem)] overflow-y-auto px-4 py-3">
          {hasContent ? (
            <ProspectFieldsHistoryPanel
              fieldsHistory={fieldsHistory}
              commitmentDates={commitmentDates}
            />
          ) : (
            <p className="text-sm text-slate-600">
              No commitment or notes changes recorded yet.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}