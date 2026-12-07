"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { formatCrmDatetimeForISTDisplay } from "@/lib/timezone";
import { latestDeliveryAddressChange } from "@/lib/serviceBeforeInstallationWpList";

export function SbiRelocationHistoryModal({ row, open, onClose }) {
  const latest = latestDeliveryAddressChange(row);

  useEffect(() => {
    if (!open) return undefined;

    const previousOverflow = document.body.style.overflow;
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose?.();
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[10050] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
      onClick={() => onClose?.()}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="relocation-history-title"
        className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="relocation-history-title" className="text-lg font-bold text-slate-900">
              Delivery address changed
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Serial number: {row?.serial_number || "—"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onClose?.()}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="overflow-y-auto px-5 py-4">
          {latest ? (
            <div className="rounded-xl border border-violet-200 bg-violet-50/80 p-4">
              {latest.relocated_at ? (
                <time className="block text-xs font-medium text-violet-800">
                  {formatCrmDatetimeForISTDisplay(latest.relocated_at)}
                </time>
              ) : null}
              <div className={`space-y-1 text-sm text-slate-800 ${latest.relocated_at ? "mt-2" : ""}`}>
                <p>
                  <span className="font-semibold text-slate-600">Previous address:</span>{" "}
                  {String(latest.previous_address ?? "").trim() || "—"}
                </p>
                <p>
                  <span className="font-semibold text-slate-600">New address:</span>{" "}
                  {String(latest.relocate_address ?? "").trim() || "—"}
                </p>
                {String(latest.site_person ?? "").trim() || String(latest.site_contact ?? "").trim() ? (
                  <>
                    <p>
                      <span className="font-semibold text-slate-600">Site person:</span>{" "}
                      {String(latest.site_person ?? "").trim() || "—"}
                    </p>
                    <p>
                      <span className="font-semibold text-slate-600">Contact:</span>{" "}
                      {String(latest.site_contact ?? "").trim() || "—"}
                    </p>
                  </>
                ) : null}
              </div>
              {latest.relocated_by ? (
                <p className="mt-2 text-xs text-slate-500">By: {latest.relocated_by}</p>
              ) : null}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">
              Delivery address has not been changed for this serial.
            </p>
          )}
        </div>

        <footer className="flex justify-end border-t border-slate-200 px-5 py-3">
          <button
            type="button"
            onClick={() => onClose?.()}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700"
          >
            Close
          </button>
        </footer>
      </section>
    </div>,
    document.body,
  );
}