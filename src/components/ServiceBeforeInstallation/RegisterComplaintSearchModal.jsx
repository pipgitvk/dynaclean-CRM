"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, Search, Siren, X } from "lucide-react";
import {
  TotalRegisteredProductsTableHead,
  TotalRegisteredProductsTableRows,
} from "@/components/ServiceBeforeInstallation/TotalRegisteredProductsTable";

const SEARCH_PLACEHOLDER =
  "Search customer ID, mobile, serial, company name…";

export default function RegisterComplaintSearchModal({
  open,
  onClose,
  dashboardBase = "admin-dashboard",
  userRole = "",
  onWarrantyAction,
  onMachineHistory,
  onServiceHistory,
  ProductFollowupIcons,
}) {
  const [mounted, setMounted] = useState(false);
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const debounceRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setRows([]);
    setError("");
    const t = window.setTimeout(() => inputRef.current?.focus(), 50);
    return () => window.clearTimeout(t);
  }, [open]);

  const fetchSuggestions = useCallback((q) => {
    const trimmed = String(q || "").trim();
    if (trimmed.length < 2) {
      setRows([]);
      setLoading(false);
      setError("");
      return;
    }
    setLoading(true);
    setError("");
    fetch(
      `/api/service-before-installation/total-registered/search-suggestions?q=${encodeURIComponent(trimmed)}`,
      { cache: "no-store", credentials: "same-origin" },
    )
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.success) {
          throw new Error(data?.error || "Search failed");
        }
        return data;
      })
      .then((data) => {
        setRows(Array.isArray(data?.data) ? data.data : []);
        setLoading(false);
      })
      .catch((err) => {
        setError(err?.message || "Search failed");
        setRows([]);
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => fetchSuggestions(query), 280);
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, [open, query, fetchSuggestions]);

  const handleWarrantyAction = useCallback(
    (type, serial, row) => {
      onWarrantyAction?.(type, serial, row);
      if (type === "complaint") onClose?.();
    },
    [onWarrantyAction, onClose],
  );

  if (!mounted || !open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[220] flex items-start justify-center overflow-y-auto bg-slate-900/50 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="register-complaint-search-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="flex w-full max-w-[min(100%,96rem)] flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex flex-wrap items-start gap-3 border-b border-slate-200 px-4 py-4 sm:px-5">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <motionIcon />
            <div className="min-w-0 flex-1">
              <h2
                id="register-complaint-search-title"
                className="text-lg font-extrabold text-slate-900"
              >
                Register complaint
              </h2>
              <p className="mt-0.5 text-sm text-slate-500">
                Find a registered product — same columns as Total Registered list.
              </p>
              <label className="relative mt-3 block">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden
                />
                <input
                  ref={inputRef}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={SEARCH_PLACEHOLDER}
                  className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-800 placeholder:text-slate-500 focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                  autoComplete="off"
                />
              </label>
              {error ? (
                <p className="mt-2 text-sm font-medium text-red-600">{error}</p>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onClose?.()}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[min(70vh,42rem)] overflow-auto px-2 py-3 sm:px-3">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm font-medium text-slate-600">
              <Loader2 className="h-5 w-5 animate-spin text-violet-600" aria-hidden />
              Searching…
            </div>
          ) : query.trim().length < 2 ? (
            <p className="py-14 text-center text-sm text-slate-500">
              Type at least 2 characters to search.
            </p>
          ) : rows.length === 0 ? (
            <p className="py-14 text-center text-sm text-slate-500">
              No registered products match your search.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="min-w-[1280px] w-full border-collapse text-left">
                <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50/95 backdrop-blur">
                  <TotalRegisteredProductsTableHead />
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <TotalRegisteredProductsTableRows
                    rows={rows}
                    dashboardBase={dashboardBase}
                    page={0}
                    pageSize={rows.length}
                    userRole={userRole}
                    ProductFollowupIcons={ProductFollowupIcons}
                    onMachineHistory={onMachineHistory}
                    onWarrantyAction={handleWarrantyAction}
                    onServiceHistory={onServiceHistory}
                  />
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function motionIcon() {
  return (
    <div className="shrink-0 rounded-xl bg-gradient-to-br from-red-600 to-rose-700 p-2.5 text-white shadow-lg shadow-black/10">
      <Siren className="h-5 w-5" strokeWidth={2.25} aria-hidden />
    </div>
  );
}