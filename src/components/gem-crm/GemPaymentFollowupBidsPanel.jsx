"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  History,
  Loader2,
  Search,
} from "lucide-react";
import toast from "react-hot-toast";
import GemPaymentFollowupHistoryModal from "@/components/gem-crm/GemPaymentFollowupHistoryModal";
import {
  labelDispatchStatus,
  labelPaymentCallStatus,
  labelPaymentStatus,
} from "@/lib/gemPaymentFollowups";

const BID_SUBMIT_FILTER = "order_confirmed";

const PAYMENT_COLORS = {
  received: "bg-emerald-100 text-emerald-800",
  pending: "bg-amber-100 text-amber-900",
  overdue: "bg-rose-100 text-rose-800",
};

const DISPATCH_COLORS = {
  dispatch_done: "bg-sky-100 text-sky-800",
  pending: "bg-slate-100 text-slate-700",
};

function formatInr(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function formatDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN");
}

function createdByLabel(row) {
  const name = String(row?.created_by_name ?? "").trim();
  if (name) return name;
  if (row?.created_by != null && String(row.created_by).trim() !== "") {
    return `Employee #${row.created_by}`;
  }
  return "—";
}

function CreatedByDateCell({ row }) {
  return (
    <div className="min-w-[7.5rem] text-sm leading-snug">
      <div className="font-semibold text-slate-800">{createdByLabel(row)}</div>
      <div className="mt-0.5 inline-flex items-center gap-1 text-xs text-slate-500">
        <Calendar className="h-3 w-3 shrink-0 text-slate-400" aria-hidden />
        {formatDate(row.created_date || row.created_at)}
      </div>
    </div>
  );
}

function DepartmentDetail({ label, value, mail }) {
  if (!value) return null;
  return (
    <p className="text-slate-700">
      <span className="font-medium text-slate-500">{label}: </span>
      <span className={mail ? "break-all text-slate-900" : "text-slate-900"}>{value}</span>
    </p>
  );
}

function DepartmentCell({ row }) {
  const customerId =
    row.customer_id != null && String(row.customer_id).trim() !== ""
      ? String(row.customer_id).trim()
      : null;
  const company =
    row.dept_company?.trim() || row.customer_company?.trim() || row.item_category?.trim() || null;
  const client = row.dept_client_name?.trim() || row.customer_contact_name?.trim() || null;
  const designation = row.dept_designation?.trim() || null;
  const phone = row.dept_contact?.trim() || row.customer_phone?.trim() || null;
  const email = row.dept_email?.trim() || row.customer_email?.trim() || null;
  if (!customerId && !company && !client && !designation && !phone && !email) {
    return <span className="text-slate-400">—</span>;
  }
  return (
    <div className="min-w-[11rem] max-w-sm space-y-0.5 text-xs leading-snug">
      <DepartmentDetail label="Customer ID" value={customerId ? `#${customerId}` : null} />
      <DepartmentDetail label="Company" value={company} />
      <DepartmentDetail label="Client" value={client} />
      <DepartmentDetail label="Designation" value={designation} />
      <DepartmentDetail label="Contact" value={phone} />
      <DepartmentDetail label="Mail" value={email} mail />
    </div>
  );
}

function ModelStateCell({ row }) {
  const title = row.bid_title?.trim() || null;
  const model = row.model_id?.trim() || null;
  const state = row.customer_state?.trim() || null;
  const primary = title || model;
  if (!primary && !state) return <span className="text-slate-400">—</span>;
  return (
    <div className="max-w-xs text-xs leading-snug">
      {primary ? (
        <p className="line-clamp-2 font-medium text-slate-900" title={primary}>
          {primary}
        </p>
      ) : null}
      {state ? <p className="text-slate-600">{state}</p> : null}
    </div>
  );
}

function CopyButton({ value }) {
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success("Copied");
    } catch {
      toast.error("Copy failed");
    }
  };
  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
      title="Copy"
    >
      <Copy className="h-3.5 w-3.5" />
    </button>
  );
}

function bidLabel(row) {
  return row.bid_number?.trim() || row.gem_bid_no?.trim() || `Bid #${row.bid_id}`;
}

export default function GemPaymentFollowupBidsPanel({ gemCrmBase }) {
  const router = useRouter();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 0,
  });
  const [historyRow, setHistoryRow] = useState(null);

  const fetchRows = useCallback(async () => {
    try {
      setLoading(true);
      const qs = new URLSearchParams({
        type: "submitted",
        page: String(pagination.page),
        limit: String(pagination.limit),
        bidSubmitStatus: BID_SUBMIT_FILTER,
        ...(appliedSearch && { search: appliedSearch }),
      });
      const res = await fetch(`/api/gem-crm/support/bids?${qs}`);
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to load");
      setRows(json.data || []);
      setPagination((p) => ({ ...p, ...json.pagination }));
    } catch (e) {
      toast.error(e.message || "Failed to load bids");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [pagination.page, pagination.limit, appliedSearch]);

  useEffect(() => {
    fetchRows();
  }, [fetchRows]);

  useEffect(() => {
    setPagination((p) => ({ ...p, page: 1 }));
  }, [appliedSearch]);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Bids Payment followup</h2>
        <p className="mt-1 text-sm text-slate-600">
          Bids with submit status <strong>Order confirmed</strong>. Payment follow-ups are stored
          separately from bid pipeline follow-ups.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1 sm:max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            placeholder="Search bid no., customer, payment note…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                setAppliedSearch(search.trim());
              }
            }}
            className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
          />
        </div>
        <button
          type="button"
          onClick={() => setAppliedSearch(search.trim())}
          className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Search
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-10 w-10 animate-spin text-indigo-600" aria-hidden />
          </div>
        ) : rows.length === 0 ? (
          <p className="py-12 text-center text-slate-500">No order-confirmed bids found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-indigo-50/60">
                <tr>
                  <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-semibold uppercase text-slate-600">
                    Bid
                  </th>
                  <th className="px-3 py-3 text-left text-xs font-semibold uppercase text-slate-600">
                    Department
                  </th>
                  <th className="px-3 py-3 text-left text-xs font-semibold uppercase text-slate-600">
                    Product
                  </th>
                  <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-semibold uppercase text-slate-600">
                    Value
                  </th>
                  <th className="px-3 py-3 text-left text-xs font-semibold uppercase text-slate-600">
                    PO
                  </th>
                  <th className="px-3 py-3 text-left text-xs font-semibold uppercase text-slate-600">
                    Payment
                  </th>
                  <th className="px-3 py-3 text-left text-xs font-semibold uppercase text-slate-600">
                    Dispatch
                  </th>
                  <th className="px-3 py-3 text-left text-xs font-semibold uppercase text-slate-600">
                    Call
                  </th>
                  <th className="px-3 py-3 text-left text-xs font-semibold uppercase text-slate-600">
                    Follow-up
                  </th>
                  <th className="px-3 py-3 text-right text-xs font-semibold uppercase text-slate-600">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => {
                  const payKey = String(row.payment_status || "pending").toLowerCase();
                  const dispKey = String(row.dispatch_status || "pending").toLowerCase();
                  const count = row.followup_count || 0;
                  const last = row.last_followup;
                  const bidNumber = bidLabel(row);
                  return (
                    <tr key={row.bid_id} className="hover:bg-indigo-50/30">
                      <td className="px-3 py-3 align-top">
                        <BidNumberCell
                          gemCrmBase={gemCrmBase}
                          bidId={row.bid_id}
                          bidNumber={bidNumber}
                        />
                        <CreatedByDateCell row={row} />
                      </td>
                      <td className="px-3 py-3">
                        <DepartmentCell row={row} />
                      </td>
                      <td className="px-3 py-3">
                        <ModelStateCell row={row} />
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 tabular-nums font-medium text-slate-900">
                        {formatInr(
                          row.total_bid_amount ?? row.bid_value ?? row.estimated_bid_value,
                        )}
                      </td>
                      <td className="px-3 py-3 text-xs">{row.po_number || "—"}</td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                            PAYMENT_COLORS[payKey] || PAYMENT_COLORS.pending
                          }`}
                        >
                          {labelPaymentStatus(payKey)}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                            DISPATCH_COLORS[dispKey] || DISPATCH_COLORS.pending
                          }`}
                        >
                          {labelDispatchStatus(dispKey)}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-xs text-slate-600">
                        {labelPaymentCallStatus(row.payment_call_status)}
                      </td>
                      <td className="max-w-[200px] px-3 py-3 align-top">
                        {last?.note ? (
                          <p className="line-clamp-2 text-xs text-slate-700" title={last.note}>
                            {last.note}
                          </p>
                        ) : (
                          <p className="text-xs text-slate-400">—</p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right">
                        <div className="inline-flex flex-col items-end gap-1.5 sm:flex-row sm:items-center">
                          <button
                            type="button"
                            onClick={() => setHistoryRow(row)}
                            className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1.5 text-xs font-semibold text-violet-800 hover:bg-violet-100"
                          >
                            <History className="h-3.5 w-3.5" />
                            History{count > 0 ? ` (${count})` : ""}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              router.push(
                                `${gemCrmBase}/payment-followups/bid/${row.bid_id}#followups`,
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Follow
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {pagination.totalPages > 1 ? (
        <div className="flex items-center justify-between gap-4 text-sm text-slate-600">
          <span>
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} bids)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => setPagination((p) => ({ ...p, page: p.page - 1 }))}
              className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" /> Prev
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setPagination((p) => ({ ...p, page: p.page + 1 }))}
              className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 disabled:opacity-40"
            >
              Next <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : null}

      {historyRow ? (
        <GemPaymentFollowupHistoryModal
          subtitle={`${bidLabel(historyRow)}${historyRow.order_id ? ` · Order ${historyRow.order_id}` : ""}`}
          followupCount={historyRow.followup_count}
          followups={historyRow.followups || []}
          onClose={() => setHistoryRow(null)}
        />
      ) : null}
    </div>
  );
}

function BidNumberCell({ gemCrmBase, bidId, bidNumber }) {
  return (
    <div className="mb-2 flex items-center gap-1">
      <Link
        href={`${gemCrmBase}/bids/${bidId}`}
        className="font-medium text-indigo-700 hover:underline"
      >
        {bidNumber}
      </Link>
      <CopyButton value={bidNumber} />
    </div>
  );
}