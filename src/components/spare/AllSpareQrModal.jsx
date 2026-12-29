"use client";

import { useEffect, useMemo, useState } from "react";
import {
  X,
  Search,
  Download,
  Printer,
  QrCode,
  ExternalLink,
  CheckSquare,
  Square,
  Loader2,
} from "lucide-react";
import {
  buildSpareQrUrl,
  createQrDataUrl,
  downloadSingleSpareLabelPng,
  downloadSparesQrPdf,
  getDefaultQrBaseUrl,
  openSparesQrPrintWindow,
  saveQrBaseUrl,
} from "@/lib/spareQrClient";

const PAGE_SIZE = 24;

function QrThumb({ spareId, baseUrl }) {
  const [src, setSrc] = useState("");
  const qrUrl = baseUrl ? buildSpareQrUrl(spareId, baseUrl) : "";

  useEffect(() => {
    if (!qrUrl) {
      setSrc("");
      return;
    }
    let active = true;
    createQrDataUrl(qrUrl, 220)
      .then((url) => {
        if (active) setSrc(url);
      })
      .catch(() => {
        if (active) setSrc("");
      });
    return () => {
      active = false;
    };
  }, [qrUrl]);

  if (!src) {
    return (
      <div className="w-full h-36 bg-slate-100 rounded border border-slate-200 flex items-center justify-center text-[10px] text-slate-400">
        Loading…
      </div>
    );
  }
  return (
    <div className="w-full bg-white rounded border border-slate-200 p-2">
      <img
        src={src}
        alt={`QR ${spareId}`}
        style={{ imageRendering: "pixelated" }}
        className="w-32 h-32 object-contain mx-auto block"
      />
    </div>
  );
}

export default function AllSpareQrModal({ isOpen, onClose }) {
  const [spares, setSpares] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [stockFilter, setStockFilter] = useState("all"); // all | instock | outofstock
  const [baseUrl, setBaseUrl] = useState("");
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [page, setPage] = useState(1);
  const [busyMode, setBusyMode] = useState(""); // "" | "pdf" | "print"
  const [progress, setProgress] = useState({ current: 0, total: 0 });

  useEffect(() => {
    if (!isOpen) return;
    setBaseUrl(getDefaultQrBaseUrl());
    setLoading(true);
    setError("");
    fetch("/api/spare/qr-list", { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) {
          throw new Error("Failed to load spares");
        }
        return r.json();
      })
      .then((data) => {
        const list = Array.isArray(data) ? data : [];
        setSpares(list);
        setSelectedIds(new Set(list.map((s) => s.spare_id)));
        setPage(1);
      })
      .catch((err) => {
        console.error(err);
        setError("Failed to fetch spares list.");
      })
      .finally(() => setLoading(false));
  }, [isOpen]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return spares.filter((s) => {
      if (stockFilter === "instock" && Number(s.available_qty) <= 0) return false;
      if (stockFilter === "outofstock" && Number(s.available_qty) > 0) return false;
      if (!q) return true;
      return (
        String(s.spare_id).toLowerCase().includes(q) ||
        String(s.spare_number || "").toLowerCase().includes(q) ||
        String(s.item_name || "").toLowerCase().includes(q) ||
        String(s.location || "").toLowerCase().includes(q)
      );
    });
  }, [spares, search, stockFilter]);

  useEffect(() => {
    setPage(1);
  }, [search, stockFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pagedSpares = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  const selectedFilteredCount = useMemo(
    () => filtered.filter((s) => selectedIds.has(s.spare_id)).length,
    [filtered, selectedIds]
  );

  if (!isOpen) return null;

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllFiltered = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      filtered.forEach((s) => next.add(s.spare_id));
      return next;
    });
  };

  const deselectAllFiltered = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      filtered.forEach((s) => next.delete(s.spare_id));
      return next;
    });
  };

  const getSelectedSpares = () => spares.filter((s) => selectedIds.has(s.spare_id));

  const handleBaseUrlChange = (e) => {
    const val = e.target.value;
    setBaseUrl(val);
    if (/^https?:\/\//i.test(val.trim())) {
      saveQrBaseUrl(val);
    }
  };

  const handleDownloadPdf = async () => {
    const target = getSelectedSpares();
    if (target.length === 0) {
      alert("Please select at least one spare.");
      return;
    }
    setBusyMode("pdf");
    setProgress({ current: 0, total: target.length });
    try {
      await downloadSparesQrPdf(target, baseUrl, (current, total) => {
        setProgress({ current, total });
      });
    } catch (err) {
      console.error("Failed to generate PDF:", err);
      alert("Failed to generate PDF. Please try again.");
    } finally {
      setBusyMode("");
      setProgress({ current: 0, total: 0 });
    }
  };

  const handlePrint = async () => {
    const target = getSelectedSpares();
    if (target.length === 0) {
      alert("Please select at least one spare.");
      return;
    }
    setBusyMode("print");
    setProgress({ current: 0, total: target.length });
    try {
      await openSparesQrPrintWindow(target, baseUrl, (current, total) => {
        setProgress({ current, total });
      });
    } catch (err) {
      console.error("Failed to open print window:", err);
      alert(err.message || "Failed to open print sheet.");
    } finally {
      setBusyMode("");
      setProgress({ current: 0, total: 0 });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl shadow-2xl w-full max-w-[96vw] xl:max-w-7xl max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-slate-900 text-white px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <QrCode className="w-5 h-5 text-sky-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold truncate">
                All Spares QR Codes
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                Scan any QR code to view live Spare ID, Name, Image, Available Qty &amp; Storage Location
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-300 hover:text-white p-1"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Controls */}
        <div className="p-3 sm:p-4 border-b bg-slate-50 space-y-2.5 shrink-0">
          <div className="flex flex-col md:flex-row gap-2.5 md:items-center">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by spare ID, spare no, name, or location..."
                className="w-full pl-8 pr-3 py-1.5 border border-slate-300 rounded-md text-xs sm:text-sm bg-white"
              />
            </div>

            <select
              value={stockFilter}
              onChange={(e) => setStockFilter(e.target.value)}
              className="border border-slate-300 rounded-md px-2.5 py-1.5 text-xs sm:text-sm bg-white"
            >
              <option value="all">All Spares ({spares.length})</option>
              <option value="instock">In Stock (&gt; 0)</option>
              <option value="outofstock">Out of Stock (0)</option>
            </select>

            <div className="flex items-center gap-1.5 md:w-72">
              <span className="text-[11px] font-medium text-slate-600 shrink-0">
                Base URL:
              </span>
              <input
                type="text"
                value={baseUrl}
                onChange={handleBaseUrlChange}
                placeholder="http://localhost:3000"
                className="w-full border border-slate-300 rounded-md px-2 py-1.5 text-xs bg-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-slate-700">
                Selected: {selectedIds.size} / {spares.length}
              </span>
              <span className="text-slate-400">|</span>
              <span className="text-slate-600">
                Showing {filtered.length} ({selectedFilteredCount} selected)
              </span>
              <button
                type="button"
                onClick={selectAllFiltered}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700"
              >
                <CheckSquare className="w-3.5 h-3.5" />
                Select Filtered
              </button>
              <button
                type="button"
                onClick={deselectAllFiltered}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700"
              >
                <Square className="w-3.5 h-3.5" />
                Clear Filtered
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrint}
                disabled={Boolean(busyMode) || selectedIds.size === 0 || loading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-100 disabled:opacity-50"
              >
                {busyMode === "print" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Printer className="w-3.5 h-3.5" />
                )}
                {busyMode === "print"
                  ? `Preparing ${progress.current}/${progress.total}`
                  : "Print Sheet"}
              </button>
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={Boolean(busyMode) || selectedIds.size === 0 || loading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50"
              >
                {busyMode === "pdf" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                {busyMode === "pdf"
                  ? `PDF ${progress.current}/${progress.total}`
                  : `Download PDF (${selectedIds.size})`}
              </button>
            </div>
          </div>
        </div>

        {/* Grid Body */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 bg-white">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-500 text-sm">
              <Loader2 className="w-6 h-6 animate-spin" />
              Loading all spares…
            </div>
          ) : error ? (
            <div className="py-16 text-center text-red-600 text-sm">{error}</div>
          ) : pagedSpares.length === 0 ? (
            <div className="py-16 text-center text-slate-500 text-sm">
              No spares match your search/filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
              {pagedSpares.map((s) => {
                const isSelected = selectedIds.has(s.spare_id);
                return (
                  <div
                    key={s.spare_id}
                    className={`border rounded-xl p-3 flex flex-col items-center text-center transition ${
                      isSelected
                        ? "border-slate-900 bg-slate-50/60 shadow-sm"
                        : "border-slate-200 bg-white opacity-75"
                    }`}
                  >
                    <div className="w-full flex items-center justify-between gap-2 mb-2">
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelect(s.spare_id)}
                          className="accent-slate-900 w-3.5 h-3.5"
                        />
                        ID: {s.spare_id}
                      </label>
                      {s.spare_number && (
                        <span className="text-[10px] bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded font-medium truncate max-w-[160px]">
                          {s.spare_number}
                        </span>
                      )}
                    </div>

                    <QrThumb spareId={s.spare_id} baseUrl={baseUrl} />

                    <p className="mt-2 text-xs font-bold text-slate-900 line-clamp-2 min-h-[2rem]">
                      {s.item_name || "-"}
                    </p>

                    <div className="mt-1.5 w-full flex items-center justify-between text-[11px] px-1">
                      <span
                        className={`font-bold ${
                          Number(s.available_qty) > 0
                            ? "text-emerald-700"
                            : "text-red-600"
                        }`}
                      >
                        Qty: {Number(s.available_qty ?? 0)}
                      </span>
                      <span className="text-blue-700 font-medium truncate max-w-[220px]">
                        {s.location || "No loc"}
                      </span>
                    </div>

                    <div className="mt-2.5 w-full grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          downloadSingleSpareLabelPng(s, baseUrl).catch(() =>
                            alert("Failed to download PNG")
                          )
                        }
                        className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded border border-slate-300 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Download className="w-3 h-3" />
                        PNG
                      </button>
                      <a
                        href={`/spare-qr/${s.spare_id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded border border-slate-300 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <ExternalLink className="w-3 h-3" />
                        View
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Pagination Footer */}
        {!loading && filtered.length > PAGE_SIZE && (
          <div className="px-4 py-2.5 border-t bg-slate-50 flex items-center justify-between text-xs shrink-0">
            <span className="text-slate-600">
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="px-2.5 py-1 border rounded bg-white hover:bg-slate-100 disabled:opacity-40"
              >
                Prev
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="px-2.5 py-1 border rounded bg-white hover:bg-slate-100 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
