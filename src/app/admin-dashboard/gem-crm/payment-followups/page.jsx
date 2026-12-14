"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { jakartaSans } from "@/lib/plusJakartaSans";
import GemPaymentFollowupBidsPanel from "@/components/gem-crm/GemPaymentFollowupBidsPanel";
import GemPaymentFollowupHistoryModal from "@/components/gem-crm/GemPaymentFollowupHistoryModal";
import { getGemCrmBasePath } from "@/lib/gemCrmBasePath";
import {
  ChevronLeft,
  ChevronRight,
  Link2,
  Loader2,
  Search,
  Wallet,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  labelPaymentCallStatus,
  labelPaymentSource,
  labelPaymentStatus,
  normalizePaymentStatus,
  PAYMENT_STATUSES,
} from "@/lib/gemPaymentFollowups";

function formatInr(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

const PAYMENT_COLORS = {
  pending: "bg-amber-100 text-amber-900",
  paid: "bg-emerald-100 text-emerald-800",
  partial_paid: "bg-lime-100 text-lime-900",
  payment_under_process: "bg-sky-100 text-sky-800",
  bill_submitted: "bg-violet-100 text-violet-800",
  payment_on_hold: "bg-amber-100 text-amber-900",
  documents_required: "bg-orange-100 text-orange-900",
  client_not_responding: "bg-rose-100 text-rose-800",
  postponing: "bg-yellow-100 text-yellow-900",
  denying_payment: "bg-red-100 text-red-900",
  incident_raised: "bg-fuchsia-100 text-fuchsia-900",
};

function formatDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN");
}

function salesPersonLabel(row) {
  return String(row?.sales_person_name ?? "").trim() || null;
}

const L1_ACCENTS = [
  {
    bar: "border-l-violet-500",
    text: "text-violet-600",
    bg: "bg-gradient-to-r from-violet-50/60 via-white to-white",
  },
  {
    bar: "border-l-orange-400",
    text: "text-orange-500",
    bg: "bg-gradient-to-r from-orange-50/70 via-white to-white",
  },
  {
    bar: "border-l-pink-400",
    text: "text-pink-600",
    bg: "bg-gradient-to-r from-pink-50/70 via-white to-white",
  },
];

function L1DeptRow({ label, value, mail }) {
  if (!value) return null;
  return (
    <div className="flex gap-3 text-xs leading-snug">
      <span className="w-[4.5rem] shrink-0 font-medium text-slate-400">{label}</span>
      <span className={`font-medium text-slate-700 ${mail ? "break-all" : ""}`}>{value}</span>
    </div>
  );
}

function L1PaymentCard({ row, index, onHistory, onFollowUp }) {
  const accent = L1_ACCENTS[index % L1_ACCENTS.length];
  const sourceLabel = labelPaymentSource(row.source_type);
  const payKey = normalizePaymentStatus(row.payment_status);
  const department = row.department || {};
  const customerId =
    row.customer_id != null && String(row.customer_id).trim() !== ""
      ? String(row.customer_id).trim()
      : null;
  const line = Array.isArray(row.product_lines) ? row.product_lines[0] : null;
  const productName = line?.name?.trim() || row.product_display || null;
  const productCode = line?.productCode?.trim() || null;
  const initial = sourceLabel.trim().charAt(0).toUpperCase() || "?";
  const salesPerson = salesPersonLabel(row);

  return (
    <div
      className={`overflow-hidden rounded-2xl border border-slate-200 border-l-4 shadow-sm transition hover:shadow-md ${accent.bar} ${accent.bg}`}
    >
      <div className="grid grid-cols-1 gap-x-6 gap-y-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1.9fr)_minmax(0,1.7fr)_auto]">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-violet-700 text-[11px] font-bold text-white">
              {initial}
            </span>
            <span className="text-sm font-bold text-slate-900">{sourceLabel}</span>
          </div>
          <p className="mt-3 text-xs font-medium text-slate-500">{row.link_code || "—"}</p>
          <p className="mt-0.5 text-xs text-slate-400">Order date {formatDate(row.order_date)}</p>
          {salesPerson ? (
            <p className="mt-2 text-xs text-slate-500">
              Sales person:{" "}
              <span className="font-semibold text-slate-800">{salesPerson}</span>
            </p>
          ) : null}
        </div>

        <div className="min-w-0">
          {department.company ? (
            <p className="mb-1 text-[15px] font-bold text-slate-900">{department.company}</p>
          ) : null}
          <div className="space-y-0.5">
            <L1DeptRow label="Customer ID" value={customerId ? `#${customerId}` : null} />
            <L1DeptRow label="Client" value={department.client_name} />
            <L1DeptRow label="Contact" value={department.contact} />
            <L1DeptRow label="Mail" value={department.email} mail />
          </div>
        </div>

        <div className="min-w-0">
          {productName ? (
            <p className="line-clamp-2 text-[15px] font-bold text-slate-900" title={productName}>
              {productName}
            </p>
          ) : null}
          {productCode ? <p className="mt-0.5 text-xs text-slate-400">{productCode}</p> : null}
          <p className={`mt-1.5 text-[26px] font-extrabold leading-tight tabular-nums ${accent.text}`}>
            {formatInr(row.order_value)}
          </p>
          {row.payment_received_amount != null && Number(row.payment_received_amount) > 0 ? (
            <div className="mt-1 space-y-0.5 text-sm font-bold tabular-nums">
              <p className="text-emerald-700">
                Paid {formatInr(row.payment_received_amount)}
              </p>
              {payKey === "partial_paid" && row.payment_remaining_amount != null ? (
                <p className="text-lime-800">
                  Remaining {formatInr(row.payment_remaining_amount)}
                </p>
              ) : null}
            </div>
          ) : null}
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
            <span
              className={`inline-flex rounded-md px-2 py-0.5 font-semibold ${
                PAYMENT_COLORS[payKey] || PAYMENT_COLORS.pending
              }`}
            >
              {row.payment_status_display || labelPaymentStatus(payKey)}
            </span>
            {row.po_number ? (
              <span className="text-slate-400">
                PO: <span className="font-semibold text-slate-700">{row.po_number}</span>
              </span>
            ) : null}
            <span className="text-slate-400">
              Call:{" "}
              <span className="font-semibold text-slate-700">
                {labelPaymentCallStatus(row.call_status)}
              </span>
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-400">
            Next follow-up:{" "}
            <span className="font-semibold text-slate-700">
              {row.next_followup_date ? formatDate(row.next_followup_date) : "not set"}
            </span>
          </p>
        </div>

        <div className="flex w-full flex-col gap-2 lg:w-28 lg:items-stretch">
          <button
            type="button"
            onClick={onHistory}
            className="inline-flex items-center justify-center rounded-lg border border-violet-200 bg-violet-50 px-4 py-2 text-sm font-semibold text-violet-700 transition hover:bg-violet-100"
          >
            History
          </button>
          <button
            type="button"
            onClick={onFollowUp}
            className="inline-flex items-center justify-center rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:from-violet-700 hover:to-fuchsia-700"
          >
            Follow up
          </button>
        </div>
      </div>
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
  }, [pagination.page, pagination.limit, searchDebounced, paymentFilter, sourceFilter]);

  useEffect(() => {
    if (view !== "l1") return;
    fetchRows();
  }, [fetchRows, view]);

  useEffect(() => {
    setPagination((p) => ({ ...p, page: 1 }));
  }, [searchDebounced, paymentFilter, sourceFilter]);

  return (
    <div className={`${jakartaSans.variable} [font-family:var(--font-jakarta)] space-y-6 p-1 sm:p-2`}>
      <div>
        <button
          type="button"
          onClick={() => router.push(`${gemCrmBase}/support`)}
          className="inline-flex items-center gap-2 text-sm font-bold text-violet-700 hover:text-violet-900"
        >
          <span aria-hidden className="h-px w-4 bg-violet-400" />
          GEM Support
        </button>
        <h1 className="mt-1.5 text-3xl font-extrabold tracking-tight text-slate-800 sm:text-4xl">
          GEM payment{" "}
          <span className="bg-gradient-to-r from-fuchsia-600 to-violet-600 bg-clip-text text-transparent">
            follow-up
          </span>
        </h1>
        <p className="mt-2 max-w-xl text-sm text-slate-500">
          Track payments for L1 Direct / Sales orders and for bids with status Order confirmed. Pick
          a view below.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => setView("l1")}
          className={`relative overflow-hidden rounded-2xl border-2 p-5 text-left shadow-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
            view === "l1"
              ? "border-emerald-500 bg-gradient-to-br from-emerald-50 via-white to-white ring-2 ring-emerald-500/15"
              : "border-slate-200 bg-gradient-to-br from-emerald-50/40 via-white to-white hover:border-emerald-300"
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-base font-bold text-slate-900">L1 Direct / Sales</p>
              <p className="mt-0.5 text-xs text-slate-500">Won Sales L1 and Direct own orders</p>
              <p className="mt-4 text-4xl font-extrabold tabular-nums text-emerald-600">
                {summary.count.toLocaleString("en-IN")}
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-500">
                {formatInr(summary.totalValue)}
              </p>
            </div>
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-500 shadow-sm">
              <Wallet className="h-6 w-6 text-white" aria-hidden />
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setView("bids")}
          className={`relative overflow-hidden rounded-2xl border-2 p-5 text-left shadow-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${
            view === "bids"
              ? "border-violet-400 bg-gradient-to-br from-violet-50 via-white to-violet-50/60 ring-2 ring-violet-400/15"
              : "border-slate-200 bg-gradient-to-br from-violet-50/40 via-white to-violet-50/30 hover:border-violet-300"
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-base font-bold text-slate-900">Bids payment follow-up</p>
              <p className="mt-0.5 text-xs text-slate-500">Bids with status Order confirmed</p>
              {bidsPaymentStatsLoading ? (
                <Loader2 className="mt-4 h-8 w-8 animate-spin text-violet-600" aria-hidden />
              ) : (
                <>
                  <p className="mt-4 text-4xl font-extrabold tabular-nums text-violet-600">
                    {bidsPaymentStats.count.toLocaleString("en-IN")}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-slate-500">
                    {formatInr(bidsPaymentStats.amount)}
                  </p>
                </>
              )}
            </div>
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-fuchsia-500 to-violet-600 shadow-sm">
              <Link2 className="h-6 w-6 text-white" aria-hidden />
            </div>
          </div>
        </button>
      </div>

      {view === "bids" ? (
        <GemPaymentFollowupBidsPanel gemCrmBase={gemCrmBase} />
      ) : (
        <>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900">L1 Direct / Sales</h2>
          <p className="mt-1 text-sm text-slate-500">
            Total: <strong className="text-slate-700">{summary.count.toLocaleString("en-IN")}</strong>{" "}
            orders ·{" "}
            <strong className="text-slate-700">{formatInr(summary.totalValue)}</strong> order value
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1 sm:w-80 sm:flex-none">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              placeholder="Search GEM order ID, PO, department…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-violet-400 focus:outline-none focus:ring-1 focus:ring-violet-400"
            />
          </div>
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="">All sources</option>
            <option value="sales">L1 (Sales)</option>
            <option value="direct">Direct (own)</option>
          </select>
          <select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="">Payment — all</option>
            {PAYMENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {labelPaymentStatus(s)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-10 w-10 animate-spin text-violet-600" aria-hidden />
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white py-12 text-center text-slate-500 shadow-sm">
          No won L1 orders yet. Mark Sales L1 or Direct L1 as Won to track payment here.
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((row, index) => (
            <L1PaymentCard
              key={`${row.source_type}-${row.l1_row_id}`}
              row={row}
              index={index}
              onHistory={() => setHistoryRow(row)}
              onFollowUp={() =>
                router.push(
                  `${gemCrmBase}/payment-followups/${row.source_type}/${row.l1_row_id}#followups`,
                )
              }
            />
          ))}
        </div>
      )}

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
        <GemPaymentFollowupHistoryModal
          subtitle={`${historyRow.link_code}${historyRow.gem_order_id ? ` · ${historyRow.gem_order_id}` : ""}`}
          followupCount={historyRow.followup_count}
          followups={historyRow.followups || []}
          documents={historyRow.documents || []}
          paymentStatus={historyRow.payment_status}
          onClose={() => setHistoryRow(null)}
        />
      ) : null}
        </>
      )}
    </div>
  );
}