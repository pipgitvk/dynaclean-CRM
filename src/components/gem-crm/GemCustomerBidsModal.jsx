"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Loader2,
  X,
  Layers,
  Building2,
  Phone,
  Upload,
  MessageSquare,
  History,
} from "lucide-react";
import { BidPipelineTagCell } from "@/components/gem-crm/BidStatusTableCell";
import GemBidFollowupModal from "@/components/gem-crm/GemBidFollowupModal";
import BidFollowupHistoryModal from "@/components/gem-crm/BidFollowupHistoryModal";
import GemBidDocumentsModal from "@/components/gem-crm/GemBidDocumentsModal";
import { bidDocumentCount } from "@/lib/bidDocuments";

function ActionIcon({ label, onClick, className, children, badge }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={`relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200/90 bg-white text-slate-500 shadow-sm transition hover:shadow ${className}`}
    >
      {children}
      {badge}
    </button>
  );
}

function CustomerBidActions({ row, onFollowup, onDocuments, onHistory }) {
  const docCount = bidDocumentCount(row);

  return (
    <div
      className="inline-flex items-center gap-1 rounded-xl border border-slate-200/90 bg-slate-50/90 p-1 shadow-sm"
      role="group"
      aria-label="Bid actions"
    >
      <ActionIcon
        onClick={() => onDocuments(row)}
        label={docCount > 0 ? `Documents — view / upload (${docCount})` : "Documents — view / upload"}
        className="text-violet-600 hover:border-violet-200 hover:bg-violet-50 hover:text-violet-700"
        badge={
          docCount > 0 ? (
            <span className="absolute -right-1 -top-1 flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-violet-600 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white">
              {docCount > 9 ? "9+" : docCount}
            </span>
          ) : null
        }
      >
        <Upload className="h-[1.125rem] w-[1.125rem] stroke-[2.25]" />
      </ActionIcon>
      <span className="h-5 w-px shrink-0 bg-slate-200" aria-hidden />
      <ActionIcon
        onClick={() => onFollowup(row.bid_id)}
        label="Follow-up"
        className="text-emerald-600 hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-700"
      >
        <MessageSquare className="h-[1.125rem] w-[1.125rem] stroke-[2.25]" />
      </ActionIcon>
      <ActionIcon
        onClick={() => onHistory(row)}
        label="Follow-up history"
        className="text-amber-700 hover:border-amber-200 hover:bg-amber-50 hover:text-amber-800"
      >
        <History className="h-[1.125rem] w-[1.125rem] stroke-[2.25]" />
      </ActionIcon>
    </div>
  );
}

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
  const [followupBidId, setFollowupBidId] = useState(null);
  const [documentsRow, setDocumentsRow] = useState(null);
  const [historyRow, setHistoryRow] = useState(null);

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
      <div className="flex max-h-[90vh] w-full max-w-[95vw] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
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
            <table className="w-full min-w-[1450px] divide-y divide-slate-200 text-sm">
              <thead className="sticky top-0 bg-amber-50/80 backdrop-blur">
                <tr>
                  <th className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    #
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Customer ID
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Bid Number
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Created /<br />Submission Date
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Department (Company Name)
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Product Model
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Qty
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Bid Value
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Followup Status
                  </th>
                  <th className="min-w-[8rem] max-w-xs px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Remark
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row, idx) => {
                  const bidNumber =
                    row.bid_number?.trim() || row.gem_bid_no?.trim() || `#${row.bid_id}`;
                  const remark = remarkText(row);
                  const companyName =
                    row.dept_company?.trim() ||
                    row.customer_company?.trim() ||
                    row.item_category?.trim();
                  const department =
                    row.item_category?.trim() &&
                    row.customer_company?.trim() &&
                    row.item_category.trim() !== row.customer_company.trim()
                      ? row.item_category.trim()
                      : null;
                  const clientName =
                    row.dept_client_name?.trim() ||
                    row.customer_contact_name?.trim();
                  const designation = row.dept_designation?.trim();
                  const phone = row.dept_contact?.trim() || row.customer_phone?.trim();
                  const email = row.dept_email?.trim() || row.customer_email?.trim();
                  const product = row.bid_title?.trim() || row.model_id?.trim();
                  return (
                    <tr key={row.bid_id} className="hover:bg-amber-50/30">
                      <td className="px-3 py-3 text-sm font-medium text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {row.gem_customer_id != null &&
                        String(row.gem_customer_id).trim() !== "" ? (
                          <span className="font-semibold text-amber-700">
                            GEM-{String(row.gem_customer_id).padStart(3, "0")}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="min-w-[11rem] max-w-md px-4 py-3">
                        <span className="break-all font-medium text-amber-700" title={bidNumber}>
                          {bidNumber}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                        <div>
                          <span className="text-slate-400">Created: </span>
                          {formatDate(row.created_date || row.created_at)}
                        </div>
                        <div className="mt-0.5">
                          <span className="text-slate-400">Submission: </span>
                          {formatDate(row.submission_date || row.bid_open_date)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="min-w-[11rem] max-w-sm space-y-0.5 text-xs leading-snug">
                          {department ? (
                            <p className="font-semibold text-violet-900">{department}</p>
                          ) : null}
                          {row.customer_id != null &&
                          String(row.customer_id).trim() !== "" ? (
                            <p className="text-slate-700">
                              <span className="font-medium text-slate-500">Customer ID: </span>
                              <span className="text-slate-900">#{row.customer_id}</span>
                            </p>
                          ) : null}
                          {companyName ? (
                            <p className="text-slate-700">
                              <span className="font-medium text-slate-500">Company: </span>
                              <span className="text-slate-900">{companyName}</span>
                            </p>
                          ) : null}
                          {clientName ? (
                            <p className="text-slate-700">
                              <span className="font-medium text-slate-500">Client: </span>
                              <span className="text-slate-900">{clientName}</span>
                            </p>
                          ) : null}
                          {designation ? (
                            <p className="text-slate-700">
                              <span className="font-medium text-slate-500">Designation: </span>
                              <span className="text-slate-900">{designation}</span>
                            </p>
                          ) : null}
                          {phone ? (
                            <p className="text-slate-700">
                              <span className="font-medium text-slate-500">Contact: </span>
                              <span className="text-slate-900">{phone}</span>
                            </p>
                          ) : null}
                          {email ? (
                            <p className="text-slate-700">
                              <span className="font-medium text-slate-500">Mail: </span>
                              <span className="break-all text-slate-900">{email}</span>
                            </p>
                          ) : null}
                          {!department &&
                          row.customer_id == null &&
                          !companyName &&
                          !clientName &&
                          !designation &&
                          !phone &&
                          !email ? (
                            <span className="text-slate-400">—</span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {product || row.customer_state ? (
                          <div className="max-w-xs text-xs leading-snug">
                            {product ? (
                              <p className="line-clamp-2 font-medium text-slate-900" title={product}>
                                {product}
                              </p>
                            ) : null}
                            {row.customer_state ? (
                              <p className="text-slate-600">{row.customer_state}</p>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums font-medium text-slate-900">
                        {row.total_quantity != null && row.total_quantity !== ""
                          ? row.total_quantity
                          : "—"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-left tabular-nums">
                        <div className="text-xs text-slate-500">
                          Buyer value:{" "}
                          <span className="font-semibold text-slate-900">
                            {row.estimated_bid_value != null && row.estimated_bid_value !== ""
                              ? formatInr(row.estimated_bid_value)
                              : "—"}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          our value:{" "}
                          <span className="font-semibold text-slate-900">
                            {row.bid_value != null && row.bid_value !== ""
                              ? formatInr(row.bid_value)
                              : "—"}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          RA Value (₹)*:{" "}
                          <span className="font-semibold text-slate-900">
                            {row.ra_last_price != null && row.ra_last_price !== ""
                              ? formatInr(row.ra_last_price)
                              : "—"}
                          </span>
                        </div>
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
                      <td className="px-4 py-3">
                        <CustomerBidActions
                          row={row}
                          onFollowup={setFollowupBidId}
                          onDocuments={setDocumentsRow}
                          onHistory={setHistoryRow}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
      {historyRow ? (
        <BidFollowupHistoryModal row={historyRow} onClose={() => setHistoryRow(null)} />
      ) : null}
      {documentsRow ? (
        <GemBidDocumentsModal
          bid={documentsRow}
          onClose={() => setDocumentsRow(null)}
          onBidUpdated={(updated) => {
            setDocumentsRow(updated);
            setRows((prev) =>
              prev.map((row) => (row.bid_id === updated.bid_id ? { ...row, ...updated } : row)),
            );
          }}
        />
      ) : null}
      {followupBidId ? (
        <GemBidFollowupModal
          bidId={followupBidId}
          onClose={() => setFollowupBidId(null)}
          onSaved={load}
        />
      ) : null}
    </div>
  );
}
