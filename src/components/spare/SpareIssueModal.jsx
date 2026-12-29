"use client";

import { useEffect, useMemo, useState } from "react";
import {
  X,
  Search,
  ArrowLeft,
  Loader2,
  AlertCircle,
  CheckCircle2,
  PackageMinus,
} from "lucide-react";

const GODOWNS = [
  { value: "Delhi - Mundka", label: "Delhi - Mundka", key: "delhi_qty" },
  { value: "Tamil_Nadu - Coimbatore", label: "South (Coimbatore)", key: "south_qty" },
];

export default function SpareIssueModal({ open, spare, onClose, onIssued }) {
  const [bomRows, setBomRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");

  const [selectedMachine, setSelectedMachine] = useState(null);
  const [godown, setGodown] = useState("Delhi - Mundka");
  const [issueQty, setIssueQty] = useState("1");
  const [remark, setRemark] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [needLogin, setNeedLogin] = useState(false);

  useEffect(() => {
    if (!open) return;

    setSelectedMachine(null);
    setSearch("");
    setIssueQty("1");
    setRemark("");
    setSubmitError("");
    setNeedLogin(false);

    // Default to godown that currently has stock
    const delhi = Number(spare?.delhi_qty ?? 0);
    const south = Number(spare?.south_qty ?? 0);
    if (delhi > 0) setGodown("Delhi - Mundka");
    else if (south > 0) setGodown("Tamil_Nadu - Coimbatore");
    else setGodown("Delhi - Mundka");

    setLoading(true);
    setLoadError("");
    fetch("/api/productions/bom/list", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || "Failed to load BOM list");
        setBomRows(Array.isArray(data) ? data : data.items || []);
      })
      .catch((err) => {
        setLoadError(err?.message || "Failed to load production machines.");
        setBomRows([]);
      })
      .finally(() => setLoading(false));
  }, [open, spare?.delhi_qty, spare?.south_qty]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return bomRows;
    return bomRows.filter(
      (r) =>
        String(r.product_code || "").toLowerCase().includes(q) ||
        String(r.product_name || "").toLowerCase().includes(q) ||
        String(r.bom_status || "").toLowerCase().includes(q)
    );
  }, [bomRows, search]);

  if (!open) return null;

  const selectedGodownObj = GODOWNS.find((g) => g.value === godown) || GODOWNS[0];
  const godownAvailable = Number(spare?.[selectedGodownObj.key] ?? 0);
  const totalAvailable = Number(spare?.available_qty ?? 0);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting || !selectedMachine) return;

    const qtyNum = Number(issueQty);
    if (!Number.isInteger(qtyNum) || qtyNum <= 0) {
      setSubmitError("Issue qty must be a positive whole number.");
      return;
    }
    if (qtyNum > godownAvailable) {
      setSubmitError(
        `Insufficient stock in ${selectedGodownObj.label}. Available: ${godownAvailable}`
      );
      return;
    }

    setSubmitting(true);
    setSubmitError("");
    setNeedLogin(false);

    try {
      const res = await fetch("/api/spare/qr/issue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          spare_id: spare.spare_id,
          bom_id: selectedMachine.bom_id ?? null,
          product_code: selectedMachine.product_code,
          product_name: selectedMachine.product_name,
          bom_status: selectedMachine.bom_status || "active",
          godown,
          issue_qty: qtyNum,
          remark: remark.trim(),
        }),
      });
      const data = await res.json();
      if (res.status === 401) {
        setNeedLogin(true);
        setSubmitError(data?.error || "Please login first to issue stock.");
        return;
      }
      if (!res.ok || !data?.success) {
        setSubmitError(data?.error || "Failed to issue spare stock.");
        return;
      }
      onIssued?.(data.spare, {
        issue_id: data.issue_id,
        product_code: selectedMachine.product_code,
        product_name: selectedMachine.product_name,
        issue_qty: qtyNum,
      });
      onClose?.();
    } catch {
      setSubmitError("Network error while issuing spare. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white w-full sm:max-w-2xl rounded-t-3xl sm:rounded-2xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#3D1298] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {selectedMachine ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedMachine(null);
                  setSubmitError("");
                }}
                className="p-1 rounded-lg bg-white/15 hover:bg-white/25 text-white shrink-0"
                aria-label="Back to machine list"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            ) : (
              <PackageMinus className="w-5 h-5 text-[#F7D969] shrink-0" />
            )}
            <div className="min-w-0">
              <h3 className="text-base font-bold truncate">
                {selectedMachine ? "Issue Spare Stock" : "Select Production Machine"}
              </h3>
              <p className="text-[11px] text-white/80 truncate">
                {spare.item_name} (ID: {spare.spare_id}) • Available: {totalAvailable}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-white/80 hover:text-white p-1 shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        {!selectedMachine ? (
          <>
            {/* Search */}
            <div className="p-3.5 border-b bg-slate-50 shrink-0">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by product code, name or status..."
                  className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#3D1298]/30"
                />
              </div>
            </div>

            {/* BOM List */}
            <div className="flex-1 overflow-y-auto p-3.5">
              {loading ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-500 text-sm">
                  <Loader2 className="w-6 h-6 animate-spin text-[#3D1298]" />
                  Loading production machines…
                </div>
              ) : loadError ? (
                <div className="py-10 text-center text-sm text-red-600">{loadError}</div>
              ) : filteredRows.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500">
                  No production machines found.
                </div>
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="hidden sm:block overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-100 text-left text-xs text-slate-600">
                        <tr>
                          <th className="p-2.5">Image</th>
                          <th className="p-2.5">Product Code</th>
                          <th className="p-2.5">Product Name</th>
                          <th className="p-2.5">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredRows.map((row) => (
                          <tr
                            key={`${row.product_code}-${row.bom_id}`}
                            onClick={() => setSelectedMachine(row)}
                            className="border-t border-slate-100 hover:bg-[#F3F4FC] cursor-pointer transition"
                          >
                            <td className="p-2.5">
                              {row.product_image ? (
                                <img
                                  src={row.product_image}
                                  alt={row.product_name || row.product_code}
                                  className="w-12 h-12 object-cover rounded-lg bg-slate-100"
                                />
                              ) : (
                                <div className="w-12 h-12 rounded-lg bg-slate-100 flex items-center justify-center text-[10px] text-slate-400">
                                  No img
                                </div>
                              )}
                            </td>
                            <td className="p-2.5 font-semibold text-slate-900 whitespace-nowrap">
                              {row.product_code}
                            </td>
                            <td className="p-2.5 text-slate-800">
                              {row.product_name || "-"}
                            </td>
                            <td className="p-2.5">
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 capitalize">
                                {row.bom_status || "active"}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Cards */}
                  <div className="sm:hidden space-y-2.5">
                    {filteredRows.map((row) => (
                      <button
                        type="button"
                        key={`${row.product_code}-${row.bom_id}`}
                        onClick={() => setSelectedMachine(row)}
                        className="w-full text-left flex items-center gap-3 p-3 border border-slate-200 rounded-xl bg-white hover:border-[#3D1298] hover:bg-[#F3F4FC] transition"
                      >
                        {row.product_image ? (
                          <img
                            src={row.product_image}
                            alt={row.product_name || row.product_code}
                            className="w-14 h-14 object-cover rounded-lg bg-slate-100 shrink-0"
                          />
                        ) : (
                          <div className="w-14 h-14 rounded-lg bg-slate-100 flex items-center justify-center text-[10px] text-slate-400 shrink-0">
                            No img
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#3D1298] truncate">
                              {row.product_code}
                            </span>
                            <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800 capitalize">
                              {row.bom_status || "active"}
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-slate-900 mt-0.5 line-clamp-2">
                            {row.product_name || "-"}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </>
        ) : (
          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {/* Selected Machine Summary */}
            <div className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 bg-[#F3F4FC]">
              {selectedMachine.product_image ? (
                <img
                  src={selectedMachine.product_image}
                  alt={selectedMachine.product_name || selectedMachine.product_code}
                  className="w-14 h-14 object-cover rounded-lg bg-white shrink-0 border border-slate-200"
                />
              ) : (
                <div className="w-14 h-14 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-[10px] text-slate-400 shrink-0">
                  No img
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-[#3D1298]">
                  {selectedMachine.product_code}
                </p>
                <p className="text-sm font-bold text-slate-900 break-words">
                  {selectedMachine.product_name || "-"}
                </p>
                <span className="inline-flex mt-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800 capitalize">
                  {selectedMachine.bom_status || "active"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedMachine(null);
                  setSubmitError("");
                }}
                className="text-xs font-semibold text-[#3D1298] underline shrink-0"
              >
                Change
              </button>
            </div>

            {/* Godown Selection */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Godown
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {GODOWNS.map((g) => {
                  const avail = Number(spare?.[g.key] ?? 0);
                  const active = godown === g.value;
                  return (
                    <button
                      key={g.value}
                      type="button"
                      onClick={() => {
                        setGodown(g.value);
                        setSubmitError("");
                      }}
                      className={`rounded-xl border px-3 py-2.5 text-left transition ${
                        active
                          ? "border-[#3D1298] bg-[#3D1298]/5 ring-1 ring-[#3D1298]"
                          : "border-slate-200 bg-white hover:bg-slate-50"
                      }`}
                    >
                      <p className="text-xs font-semibold text-slate-800">{g.label}</p>
                      <p
                        className={`text-sm font-extrabold mt-0.5 ${
                          avail > 0 ? "text-emerald-700" : "text-red-600"
                        }`}
                      >
                        {avail} available
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Issue Qty */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Issue Qty <span className="text-red-600">*</span>
              </label>
              <input
                type="number"
                min={1}
                max={Math.max(1, godownAvailable)}
                step={1}
                value={issueQty}
                onChange={(e) => setIssueQty(e.target.value)}
                required
                className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#3D1298]/30"
                placeholder="Enter quantity to issue"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Max available in {selectedGodownObj.label}:{" "}
                <strong className="text-slate-800">{godownAvailable}</strong>
              </p>
            </div>

            {/* Remark */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Remark
              </label>
              <textarea
                rows={3}
                value={remark}
                onChange={(e) => setRemark(e.target.value)}
                placeholder="Enter issue remark (optional)"
                className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#3D1298]/30"
              />
            </div>

            {submitError && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p>{submitError}</p>
                  {needLogin && (
                    <a
                      href="/login"
                      className="inline-block mt-1 font-bold underline text-red-800"
                    >
                      Go to Login
                    </a>
                  )}
                </div>
              </div>
            )}

            {/* Submit Actions */}
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || godownAvailable <= 0}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#3D1298] hover:bg-[#310e7d] text-white text-sm font-bold shadow-sm transition disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Submitting…
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Submit
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
