"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { formatCrmDatetimeForISTDisplay } from "@/lib/timezone";

function relocationHistoryEntries(row) {
  const relocationHistory = Array.isArray(row?.relocation_history) ? row.relocation_history : [];
  const currentAddress = String(row?.relocate_address || "").trim();
  if (relocationHistory.length) return relocationHistory;
  if (currentAddress) return [{ relocate_address: currentAddress }];
  return [];
}

export function SbiRelocationHistoryModal({ row, open, onClose }) {
  const currentAddress = String(row?.relocate_address || "").trim();
  const deliveryAddress = String(row?.delivery_address || "").trim();
  const historyEntries = relocationHistoryEntries(row);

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
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="relocation-history-title" className="text-lg font-bold text-slate-900">
              Relocation Address History
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Serial number: {row?.serial_number || "—"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onClose?.()}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            aria-label="Close relocation history"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="space-y-4 overflow-y-auto px-5 py-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Delivery address
            </p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800">
              {deliveryAddress || "—"}
            </p>
          </div>

          {currentAddress ? (
            <div className="rounded-xl border border-violet-200 bg-violet-50 p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-violet-700">
                Current relocation address
              </p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800">{currentAddress}</p>
            </div>
          ) : null}

          <div>
            <h3 className="mb-2 text-sm font-bold text-slate-800">Saved relocation addresses</h3>
            {historyEntries.length ? (
              <ol className="space-y-2">
                {historyEntries.map((item, index) => (
                  <li
                    key={`${item.relocated_at || item.relocate_address}-${index}`}
                    className="rounded-xl border border-slate-200 p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        Relocation {index + 1}
                      </p>
                      {item.relocated_at ? (
                        <time className="shrink-0 text-xs text-slate-500">
                          {formatCrmDatetimeForISTDisplay(item.relocated_at)}
                        </time>
                      ) : null}
                    </div>
                    {item.previous_address ? (
                      <p className="mt-2 whitespace-pre-wrap text-xs text-slate-500">
                        From: {item.previous_address}
                      </p>
                    ) : null}
                    <p className="mt-1 whitespace-pre-wrap text-sm font-medium text-slate-800">
                      To: {item.relocate_address}
                    </p>
                    {item.site_person ? (
                      <p className="mt-1 whitespace-pre-wrap text-xs text-slate-600">
                        Site person: {item.site_person}
                      </p>
                    ) : null}
                    {item.site_contact ? (
                      <p className="mt-1 whitespace-pre-wrap text-xs text-slate-600">
                        Site contact: {item.site_contact}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">
                No relocation addresses saved.
              </p>
            )}
          </div>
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