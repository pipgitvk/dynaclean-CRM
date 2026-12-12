"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import GemPaymentFollowupBidsPanel from "@/components/gem-crm/GemPaymentFollowupBidsPanel";
import { getGemCrmBasePath } from "@/lib/gemCrmBasePath";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Eye,
  History,
  Link2,
  Loader2,
  Search,
  Wallet,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  DISPATCH_STATUSES,
  labelDispatchStatus,
  labelPaymentCallStatus,
  labelPaymentSource,
  labelPaymentStatus,
  PAYMENT_STATUSES,
} from "@/lib/gemPaymentFollowups";

function formatInr(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

const PAYMENT_COLORS = {
  received: "bg-emerald-100 text-emerald-800",
  pending: "bg-amber-100 text-amber-900",
  overdue: "bg-rose-100 text-rose-800",
};

const DISPATCH_COLORS = {
  dispatch_done: "bg-sky-100 text-sky-800",
  pending: "bg-slate-100 text-slate-700",
};

function DepartmentCell({ row }) {
  const d = row.department || {};
  const customerId =
    row.customer_id != null && String(row.customer_id).trim() !== ""
      ? String(row.customer_id).trim()
      : null;
  if (!customerId && !d.company && !d.client_name && !d.contact && !d.email) {
    return <span className="text-slate-400">—</span>;
  }
  return (
    <div className="min-w-[10rem] max-w-xs space-y-0.5 text-xs leading-snug">
      {customerId ? (
        <Link
          href={`/admin-dashboard/view-customer/${customerId}`}
          className="font-semibold text-violet-700 hover:underline"
        >
          Customer ID: #{customerId}
        </Link>
      ) : null}
      {d.company ? (
        <p>
          <span className="font-medium text-slate-500">Company: </span>
          <span className="text-slate-900">{d.company}</span>
        </p>
      ) : null}
      {d.client_name ? (
        <p>
          <span className="font-medium text-slate-500">Client: </span>
          <span className="text-slate-900">{d.client_name}</span>
        </p>
      ) : null}
      {d.contact ? (
        <p>
          <span className="font-medium text-slate-500">Contact: </span>
          <span className="text-slate-900">{d.contact}</span>
        </p>
      ) : null}
      {d.email ? (
        <p className="break-all">
          <span className="font-medium text-slate-500">Mail: </span>
          <span className="text-slate-900">{d.email}</span>
        </p>
      ) : null}
    </div>
  );
}

function paymentFollowupsView(raw) {
  return String(raw || "").trim().toLowerCase() === "bids" ? "bids" : "l1";
}

export default function GemPaymentFollowupsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const gemCrmBase = getGemCrmBasePath(usePathname());
  const view = paymentFollowupsView(searchParams.get("view"));

  const setView = (next) => {
    const v = paymentFollowupsView(next);
    const path = `${gemCrmBase}/payment-followups`;
    router.replace(v === "l1" ? path : `${path}?view=bids`, { scroll: false });
  };
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [searchDebounced, setSearchDebounced] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("");
  const [dispatchFilter, setDispatchFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [summary, setSummary] = useState({ count: 0, totalValue: 0 });
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 0,
  });
  const [historyRow, setHistoryRow] = useState(null);
  const [bidsPaymentStats, setBidsPaymentStats] = useState({ count: 0, amount: 0 });
  const [bidsPaymentStatsLoading, setBidsPaymentStatsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setBidsPaymentStatsLoading(true);
        const res = await fetch("/api/gem-crm/support/stats");
        const json = await res.json();
        if (!cancelled && res.ok && json.success) {
          setBidsPaymentStats({
            count: Number(json.data?.bidsOrderConfirmedCount) || 0,
            amount: Number(json.data?.bidsOrderConfirmedAmount) || 0,
          });
        }
      } catch {
        if (!cancelled) setBidsPaymentStats({ count: 0, amount: 0 });
      } finally {
        if (!cancelled) setBidsPaymentStatsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setSearchDebounced(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);

  const fetchRows = useCallback(async () => {
    try {
      setLoading(true);
      const qs = new URLSearchParams({
        page: String(pagination.page),
        limit: String(pagination.limit),
        ...(searchDebounced && { search: searchDebounced }),
        ...(paymentFilter && { payment_status: paymentFilter }),
        ...(dispatchFilter && { dispatch_status: dispatchFilter }),
        ...(sourceFilter && { source: sourceFilter }),
      });
      const res = await fetch(`/api/gem-crm/support/payment-followups?${qs}`);
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to load");
      setRows(json.data || []);
      setSummary(json.summary || { count: 0, totalValue: 0 });
      setPagination((p) => ({ ...p, ...json.pagination }));
    } catch (e) {
      toast.error(e.message || "Failed to load");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [pagination.page, pagination.limit, searchDebounced, paymentFilter, dispatchFilter, sourceFilter]);

  useEffect(() => {
    if (view !== "l1") return;
    fetchRows();
  }, [fetchRows, view]);

  useEffect(() => {
    setPagination((p) => ({ ...p, page: 1 }));
  }, [searchDebounced, paymentFilter, dispatchFilter, sourceFilter]);

  return (
    <div className="space-y-6 p-1 sm:p-2">
      <div>
        <button
          type="button"
          onClick={() => router.push(`${gemCrmBase}/support`)}
          className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-violet-700 hover:text-violet-900"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          GEM Support
        </button>
        <h1 className="text-2xl font-bold text-slate-900">GEM payment follow-up</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-500">
          L1 Direct / Sales payment tracking and bid-based payment follow-up (order confirmed) on
          this page — switch using the cards below.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => setView("l1")}
          className={`relative overflow-hidden rounded-2xl border-2 p-5 text-left shadow-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
            view === "l1"
              ? "border-emerald-500 bg-gradient-to-br from-emerald-50 via-white to-emerald-50/40 ring-2 ring-emerald-500/20"
              : "border-slate-200 bg-white hover:border-emerald-300"
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-emerald-900">L1 Direct / Sales</p>
              <p className="mt-1 text-xs text-slate-600">
                Won Sales L1 and Direct own orders — payment & dispatch tracking
              </p>
              <p className="mt-3 text-3xl font-extrabold tabular-nums text-slate-900">
                {summary.count.toLocaleString("en-IN")}
              </p>
              <p className="mt-1 text-sm font-semibold text-emerald-800">
                {formatInr(summary.totalValue)}
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100">
              <Wallet className="h-6 w-6 text-emerald-700" aria-hidden />
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setView("bids")}
          className={`relative overflow-hidden rounded-2xl border-2 p-5 text-left shadow-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
            view === "bids"
              ? "border-indigo-500 bg-gradient-to-br from-indigo-50 via-white to-violet-50/50 ring-2 ring-indigo-500/20"
              : "border-slate-200 bg-gradient-to-br from-indigo-50/40 via-white to-violet-50/30 hover:border-indigo-300"
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-indigo-950">Bids Payment followup</p>
              <p className="mt-1 text-xs text-slate-600">
                Bid submissions with status <strong>Order confirmed</strong>
              </p>
              {bidsPaymentStatsLoading ? (
                <Loader2
                  className="mt-4 h-7 w-7 animate-spin text-indigo-600"
                  aria-hidden
                />
              ) : (
                <>
                  <p className="mt-3 text-3xl font-extrabold tabular-nums text-slate-900">
                    {bidsPaymentStats.count.toLocaleString("en-IN")}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-indigo-800">
                    {formatInr(bidsPaymentStats.amount)}
                  </p>
                </>
              )}
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-100">
              <Link2 className="h-6 w-6 text-indigo-700" aria-hidden />
            </div>
          </div>
        </button>
      </div>

      {view === "bids" ? (
        <GemPaymentFollowupBidsPanel gemCrmBase={gemCrmBase} />
      ) : (
        <>
      <div>
        <h2 className="text-lg font-bold text-slate-900">L1 Direct / Sales</h2>
        <p className="mt-1 text-sm text-slate-600">
          Total: <strong>{summary.count.toLocaleString("en-IN")}</strong> orders ·{" "}
          <strong>{formatInr(summary.totalValue)}</strong> order value
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[200px] flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            placeholder="Search GEM order ID, PO, department, model…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
          />
        </div>
        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
        >
          <option value="">All sources</option>
          <option value="sales">L1 (Sales)</option>
          <option value="direct">Direct (own)</option>
        </select>
        <select
          value={paymentFilter}
          onChange={(e) => setPaymentFilter(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
        >
          <option value="">Payment — all</option>
          {PAYMENT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {labelPaymentStatus(s)}
            </option>
          ))}
        </select>
        <select
          value={dispatchFilter}
          onChange={(e) => setDispatchFilter(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
        >
          <option value="">Dispatch — all</option>
          {DISPATCH_STATUSES.map((s) => (
            <option key={s} value={s}>
              {labelDispatchStatus(s)}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-10 w-10 animate-spin text-emerald-600" aria-hidden />
          </div>
        ) : rows.length === 0 ? (
          <p className="py-12 text-center text-slate-500">
            No won L1 orders yet. Mark Sales L1 or Direct L1 as Won to track payment here.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-3 py-3">Source</th>
                  <th className="px-3 py-3">GEM Order ID</th>
                  <th className="px-3 py-3">Department</th>
                  <th className="px-3 py-3">Product</th>
                  <th className="px-3 py-3">Order date</th>
                  <th className="px-3 py-3">Value</th>
                  <th className="px-3 py-3">PO</th>
                  <th className="px-3 py-3">Payment</th>
                  <th className="px-3 py-3">Dispatch</th>
                  <th className="px-3 py-3">Call</th>
                  <th className="px-3 py-3">Follow-up</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => {
                  const rowKey = `${row.source_type}-${row.l1_row_id}`;
                  const payKey = String(row.payment_status || "pending").toLowerCase();
                  const dispKey = String(row.dispatch_status || "pending").toLowerCase();
                  const count = row.followup_count || 0;
                  const last = row.last_followup;
                  return (
                    <tr key={rowKey} className="hover:bg-slate-50/80">
                      <td className="px-3 py-3 text-xs font-medium text-slate-700">
                        {labelPaymentSource(row.source_type)}
                        <div className="text-slate-400">{row.link_code}</div>
                      </td>
                      <td className="px-3 py-3 font-mono text-xs text-slate-800">
                        {row.gem_order_id || "—"}
                      </td>
                      <td className="px-3 py-3">
                        <DepartmentCell row={row} />
                      </td>
                      <td className="max-w-[140px] truncate px-3 py-3" title={row.product_display}>
                        {row.product_display}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-slate-700">
                        {row.order_date
                          ? new Date(row.order_date).toLocaleDateString("en-IN")
                          : "—"}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 font-medium text-slate-900">
                        {formatInr(row.order_value)}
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
                        {labelPaymentCallStatus(row.call_status)}
                      </td>
                      <td className="max-w-[200px] px-3 py-3 align-top">
                        {last ? (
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
                                `${gemCrmBase}/payment-followups/${row.source_type}/${row.l1_row_id}#followups`,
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
        <div className="flex items-center justify-between gap-4 text-sm">
          <p className="text-slate-600">
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} orders)
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => setPagination((p) => ({ ...p, page: p.page - 1 }))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" /> Prev
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setPagination((p) => ({ ...p, page: p.page + 1 }))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 disabled:opacity-40"
            >
              Next <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : null}

      {historyRow ? (
        <FollowUpHistoryModal row={historyRow} onClose={() => setHistoryRow(null)} />
      ) : null}
        </>
      )}
    </div>
  );
}

function FollowUpHistoryModal({ row, onClose }) {
  const count = row.followup_count || 0;
  const list = row.followups || [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-followup-history-title"
    >
      <button
        type="button"
        className="absolute inset-0 bg-slate-900/50"
        aria-label="Close"
        onClick={onClose}
      />
      <div className="relative flex max-h-[min(85vh,640px)] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="payment-followup-history-title" className="text-lg font-semibold text-slate-900">
              Follow-up history
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              {row.link_code}
              {row.gem_order_id ? ` · ${row.gem_order_id}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            aria-label="Close dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {count === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No follow-up history yet.</p>
          ) : (
            <ul className="space-y-3">
              {list.map((f) => (
                <li
                  key={f.followup_id}
                  className="rounded-lg border border-slate-100 bg-slate-50 p-3 text-sm"
                >
                  <p className="whitespace-pre-wrap text-slate-800">{f.note}</p>
                  <p className="mt-2 text-xs text-slate-500">
                    {labelPaymentCallStatus(f.call_status)} · {f.created_by || "—"} ·{" "}
                    {f.created_at ? new Date(f.created_at).toLocaleString("en-IN") : "—"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="border-t border-slate-200 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-lg border border-slate-200 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}