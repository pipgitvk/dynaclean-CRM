"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, X, Layers, Building2, Phone, ExternalLink } from "lucide-react";
import { BidPipelineTagCell } from "@/components/gem-crm/BidStatusTableCell";

function formatInr(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function formatDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN");
}

function remarkText(row) {
  const followupNote = String(row?.last_followup?.note ?? "").trim();
  if (followupNote) return followupNote;
  return String(row?.remarks ?? "").trim();
}

/**
 * Lists every bid of a single customer (company + contact).
 */
export default function GemCustomerBidsModal({
  company = "",
  contact = "",
  type = "submitted",
  onClose,
}) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const qs = new URLSearchParams({ type, company, contact });
      const res = await fetch(`/api/gem-crm/support/customer-bids?${qs}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to load bids");
      }
      setRows(json.data || []);
    } catch (e) {
      setError(e.message || "Failed to load bids");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [type, company, contact]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-3 sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-gradient-to-r from-amber-50 to-white px-5 py-4">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100">
              <Layers className="h-5 w-5 text-amber-600" aria-hidden />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900">
                Customer Bids
                {!loading ? (
                  <span className="ml-2 rounded-full bg-amber-600 px-2 py-0.5 text-xs font-semibold text-white">
                    {rows.length}
                  </span>
                ) : null}
              </h2>
              <div className="mt-0.5 space-y-0.5 text-xs text-slate-600">
                {company ? (
                  <p className="flex items-center gap-1.5">
                    <Building2 className="h-3.5 w-3.5 text-slate-400" />
                    <span className="truncate" title={company}>{company}</span>
                  </p>
                ) : null}
                {contact ? (
                  <p className="flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-slate-400" />
                    {contact}
                  </p>
                ) : null}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-white hover:text-slate-800"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* body */}
        <div className="flex-1 overflow-auto">
          {loading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-amber-600" aria-hidden />
            </div>
          ) : error ? (
            <p className="py-12 text-center text-sm text-rose-600">{error}</p>
          ) : rows.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500">No bids found.</p>
          ) : (
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="sticky top-0 bg-amber-50/80 backdrop-blur">
                <tr>
                  <th className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    #
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Bid Number
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Created
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Bid / Submission
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Bid Value
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Status
                  </th>
                  <th className="min-w-[8rem] max-w-xs px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Remark
                  </th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row, idx) => {
                  const bidNumber =
                    row.bid_number?.trim() || row.gem_bid_no?.trim() || `#${row.bid_id}`;
                  const totalAmt =
                    row.total_bid_amount ?? row.bid_value ?? row.estimated_bid_value;
                  const remark = remarkText(row);
                  return (
                    <tr key={row.bid_id} className="hover:bg-amber-50/30">
                      <td className="px-3 py-3 text-sm font-medium text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="min-w-[10rem] max-w-md px-4 py-3">
                        <span
                          className="break-all font-medium text-amber-700"
                          title={bidNumber}
                        >
                          {bidNumber}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                        {formatDate(row.created_date || row.created_at)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                        {formatDate(row.submission_date || row.bid_open_date)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums text-slate-900">
                        {totalAmt != null && totalAmt !== "" ? formatInr(totalAmt) : "—"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <BidPipelineTagCell
                          bidStatus={row.bid_status}
                          bidSubmitStatus={row.bid_submit_status}
                        />
                      </td>
                      <td className="max-w-xs px-4 py-3 text-slate-700">
                        {remark ? (
                          <span
                            className="line-clamp-2 whitespace-pre-wrap break-words"
                            title={remark}
                          >
                            {remark}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <Link
                          href={`/admin-dashboard/gem-crm/bids/${row.bid_id}`}
                          className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-white px-2.5 py-1 text-xs font-semibold text-amber-700 transition hover:bg-amber-50"
                        >
                          View
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
