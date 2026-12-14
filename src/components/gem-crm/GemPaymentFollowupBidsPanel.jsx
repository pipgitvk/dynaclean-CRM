"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Copy, Loader2, Search } from "lucide-react";
import toast from "react-hot-toast";
import GemPaymentFollowupHistoryModal from "@/components/gem-crm/GemPaymentFollowupHistoryModal";
import {
  labelPaymentCallStatus,
  labelPaymentStatus,
  normalizePaymentStatus,
} from "@/lib/gemPaymentFollowups";

const BID_SUBMIT_FILTER = "order_confirmed";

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

// Secondary accents rotated across cards (violet, orange, …) — matches the design.
const CARD_ACCENTS = [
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
    bar: "border-l-sky-500",
    text: "text-sky-600",
    bg: "bg-gradient-to-r from-sky-50/70 via-white to-white",
  },
  {
    bar: "border-l-rose-400",
    text: "text-rose-500",
    bg: "bg-gradient-to-r from-rose-50/70 via-white to-white",
  },
];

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

function bidLabel(row) {
  return row.bid_number?.trim() || row.gem_bid_no?.trim() || `Bid #${row.bid_id}`;
}

function DeptRow({ label, value, mail }) {
  if (!value) return null;
  return (
    <div className="flex gap-3 text-xs leading-snug">
      <span className="w-[4.5rem] shrink-0 font-medium text-slate-400">{label}</span>
      <span className={`font-medium text-slate-700 ${mail ? "break-all" : ""}`}>{value}</span>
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

function BidPaymentCard({ row, index, gemCrmBase, onHistory, onFollowUp }) {
  const accent = CARD_ACCENTS[index % CARD_ACCENTS.length];
  const payKey = normalizePaymentStatus(row.payment_status);
  const bidNumber = bidLabel(row);
  const submitter = createdByLabel(row);
  const initial = submitter.trim().charAt(0).toUpperCase() || "?";
  const customerId =
    row.customer_id != null && String(row.customer_id).trim() !== ""
      ? String(row.customer_id).trim()
      : null;
  const company = row.dept_company?.trim() || row.customer_company?.trim() || null;
  const client = row.dept_client_name?.trim() || row.customer_contact_name?.trim() || null;
  const designation = row.dept_designation?.trim() || null;
  const phone = row.dept_contact?.trim() || row.customer_phone?.trim() || null;
  const email = row.dept_email?.trim() || row.customer_email?.trim() || null;
  const product = row.bid_title?.trim() || row.model_id?.trim() || null;
  const amount = row.total_bid_amount ?? row.bid_value ?? row.estimated_bid_value;

  return (
    <div
      className={`overflow-hidden rounded-2xl border border-slate-200 border-l-4 shadow-sm transition hover:shadow-md ${accent.bar} ${accent.bg}`}
    >
      <div className="grid grid-cols-1 gap-x-6 gap-y-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)_minmax(0,1.7fr)_auto]">
        <div className="min-w-0">
          <div className="flex items-center gap-1">
            <Link
              href={`${gemCrmBase}/bids/${row.bid_id}`}
              className={`text-[15px] font-bold ${accent.text} hover:underline`}
            >
              {bidNumber}
            </Link>
            <CopyButton value={bidNumber} />
          </div>
          <div className="mt-3 flex items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-violet-700 text-[11px] font-bold text-white">
              {initial}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900">{submitter}</p>
              <p className="text-xs text-slate-400">
                Submitted {formatDate(row.submission_date || row.created_date || row.created_at)}
              </p>
            </div>
          </div>
        </div>

        <div className="min-w-0">
          {company ? (
            <p className="mb-1 text-[15px] font-bold text-slate-900">{company}</p>
          ) : null}
          <div className="space-y-0.5">
            <DeptRow label="Customer ID" value={customerId ? `#${customerId}` : null} />
            <DeptRow label="Client" value={client} />
            <DeptRow label="Designation" value={designation} />
            <DeptRow label="Contact" value={phone} />
            <DeptRow label="Mail" value={email} mail />
          </div>
        </div>

        <div className="min-w-0">
          {product ? (
            <p className="line-clamp-2 text-[15px] font-bold text-slate-900" title={product}>
              {product}
            </p>
          ) : null}
          <p className={`mt-1.5 text-[26px] font-extrabold leading-tight tabular-nums ${accent.text}`}>
            {formatInr(amount)}
          </p>
          {row.payment_received_amount != null && Number(row.payment_received_amount) > 0 ? (
            <div className="mt-1 space-y-0.5 text-sm font-bold tabular-nums">
              <p className="text-emerald-700">Paid {formatInr(row.payment_received_amount)}</p>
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
              {labelPaymentStatus(payKey)}
            </span>
            {row.po_number ? (
              <span className="text-slate-400">
                PO: <span className="font-semibold text-slate-700">{row.po_number}</span>
              </span>
            ) : null}
            <span className="text-slate-400">
              Call:{" "}
              <span className="font-semibold text-slate-700">
                {labelPaymentCallStatus(row.payment_call_status)}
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
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Bids payment follow-up</h2>
          <p className="mt-1 text-sm text-slate-500">
            Payment follow-ups are stored separately from bid pipeline follow-ups.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative min-w-[220px] flex-1 sm:w-80 sm:flex-none">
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
              className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-violet-400 focus:outline-none focus:ring-1 focus:ring-violet-400"
            />
          </div>
          <button
            type="button"
            onClick={() => setAppliedSearch(search.trim())}
            className="rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:from-violet-700 hover:to-fuchsia-700"
          >
            Search
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-10 w-10 animate-spin text-violet-600" aria-hidden />
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white py-12 text-center text-slate-500 shadow-sm">
          No order-confirmed bids found.
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((row, index) => (
            <BidPaymentCard
              key={row.bid_id}
              row={row}
              index={index}
              gemCrmBase={gemCrmBase}
              onHistory={() => setHistoryRow(row)}
              onFollowUp={() =>
                router.push(`${gemCrmBase}/payment-followups/bid/${row.bid_id}#followups`)
              }
            />
          ))}
        </div>
      )}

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
          documents={historyRow.documents || []}
          paymentStatus={historyRow.payment_status}
          onClose={() => setHistoryRow(null)}
        />
      ) : null}
    </div>
  );
}
