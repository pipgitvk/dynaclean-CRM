"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { formatCrmDatetimeForISTDisplay } from "@/lib/timezone";
import {
  RELOCATION_CHANGE_SOURCES,
  allDeliveryAddressChangeEntries,
  relocationChangeSourceDisplayLabel,
} from "@/lib/serviceBeforeInstallationWpList";

function changeSourceBadgeClass(source) {
  const normalized = String(source || "").trim().toUpperCase();
  if (normalized === RELOCATION_CHANGE_SOURCES.COMPLAINT) {
    return "bg-amber-100 text-amber-900 border-amber-200";
  }
  if (normalized === RELOCATION_CHANGE_SOURCES.INSTALLATION) {
    return "bg-sky-100 text-sky-900 border-sky-200";
  }
  return "bg-slate-100 text-slate-700 border-slate-200";
}

function sortRelocationEntriesNewestFirst(entries) {
  return [...entries].sort((a, b) => {
    const ta = a?.relocated_at ? new Date(a.relocated_at).getTime() : 0;
    const tb = b?.relocated_at ? new Date(b.relocated_at).getTime() : 0;
    if (tb !== ta) return tb - ta;
    return 0;
  });
}

const RELOCATION_HISTORY_API =
  "/api/service-before-installation/relocation-history";

export function SbiRelocationHistoryModal({ row, open, onClose }) {
  const serial = String(row?.serial_number || "").trim();
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) {
      setEntries([]);
      setLoading(false);
      return undefined;
    }

    const fallback = sortRelocationEntriesNewestFirst(allDeliveryAddressChangeEntries(row));
    setEntries(fallback);

    if (!serial) return undefined;

    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const res = await fetch(
          `${RELOCATION_HISTORY_API}?serial_number=${encodeURIComponent(serial)}`,
          { cache: "no-store" },
        );
        const data = await res.json();
        if (!cancelled && data?.success && Array.isArray(data.entries)) {
          setEntries(sortRelocationEntriesNewestFirst(data.entries));
        }
      } catch {
        if (!cancelled) setEntries(fallback);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, serial, row]);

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
              Serial number: {serial || "—"}
            </p>
            {entries.length > 0 ? (
              <p className="mt-0.5 text-xs font-semibold text-violet-700">
                {entries.length}{" "}
                {entries.length === 1 ? "address change" : "address changes"} — newest
                first
              </p>
            ) : null}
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
          {loading && !entries.length ? (
            <p className="text-sm text-slate-500">Loading full history…</p>
          ) : entries.length ? (
            <ul className="space-y-3">
              {entries.map((item, index) => {
                const key = [
                  item.relocated_at || "",
                  item.previous_address || "",
                  item.relocate_address || "",
                  index,
                ].join("|");
                const changeLabel = `Change ${index + 1} of ${entries.length}`;
                const sourceLabel = relocationChangeSourceDisplayLabel(item.change_source);
                return (
                  <li
                    key={key}
                    className="rounded-xl border border-violet-200 bg-violet-50/80 p-4"
                  >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-violet-900/80">
                        {changeLabel}
                      </p>
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${changeSourceBadgeClass(item.change_source)}`}
                      >
                        {sourceLabel
                          ? `Changed via ${sourceLabel}`
                          : "Source not recorded"}
                      </span>
                    </div>
                    {item.relocated_at ? (
                      <time className="block text-xs font-medium text-violet-800">
                        {formatCrmDatetimeForISTDisplay(item.relocated_at)}
                      </time>
                    ) : null}
                    <div
                      className={`space-y-1 text-sm text-slate-800 ${item.relocated_at ? "mt-2" : ""}`}
                    >
                      <p>
                        <span className="font-semibold text-slate-600">Previous address:</span>{" "}
                        {String(item.previous_address ?? "").trim() || "—"}
                      </p>
                      <p>
                        <span className="font-semibold text-slate-600">New address:</span>{" "}
                        {String(item.relocate_address ?? "").trim() || "—"}
                      </p>
                      {String(item.site_person ?? "").trim() ||
                      String(item.site_contact ?? "").trim() ? (
                        <>
                          <p>
                            <span className="font-semibold text-slate-600">Site person:</span>{" "}
                            {String(item.site_person ?? "").trim() || "—"}
                          </p>
                          <p>
                            <span className="font-semibold text-slate-600">Contact:</span>{" "}
                            {String(item.site_contact ?? "").trim() || "—"}
                          </p>
                        </>
                      ) : null}
                    </div>
                    {item.relocated_by ? (
                      <p className="mt-2 text-xs text-slate-500">By: {item.relocated_by}</p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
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