"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Award,
  Ban,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileInput,
  Loader2,
  Pencil,
  History,
  FileText,
  Plus,
  Search,
  XCircle,
} from "lucide-react";
import toast from "react-hot-toast";
import { labelCallStatus } from "@/lib/gemSalesL1Links";
import {
  BidOutcomeStatusCell,
  BidPipelineTagCell,
} from "@/components/gem-crm/BidStatusTableCell";
import BidFollowupHistoryModal from "@/components/gem-crm/BidFollowupHistoryModal";
import GemBidDocumentsModal from "@/components/gem-crm/GemBidDocumentsModal";
import { formatBidNextFollowupDisplay } from "@/lib/gemBidFollowups";
import { bidDocumentCount } from "@/lib/bidDocuments";

const TYPE_META = {
  submissions: {
    apiType: "submitted",
    title: "Total bids submission",
    description: "All bids in the system (every status).",
  },
  won: {
    apiType: "won",
    title: "Order won",
    description: "Bids marked as won, with order value when linked.",
  },
  lost: {
    apiType: "lost",
    title: "Lost bid",
    description: "Bids marked as lost.",
  },
  cancelled: {
    apiType: "cancelled",
    title: "Cancelled bid",
    description: "Bids marked as cancelled.",
  },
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

function DepartmentDetail({ label, value, mail }) {
  if (!value) return null;
  return (
    <p className="text-slate-700">
      <span className="font-medium text-slate-500">{label}: </span>
      <span className={mail ? "break-all text-slate-900" : "text-slate-900"} title={value}>
        {value}
      </span>
    </p>
  );
}

function DepartmentCell({ row }) {
  const customerId = row.customer_id != null && String(row.customer_id).trim() !== "" ? String(row.customer_id).trim() : null;
  const company =
    row.dept_company?.trim() || row.customer_company?.trim() || row.item_category?.trim() || null;
  const client = row.dept_client_name?.trim() || row.customer_contact_name?.trim() || null;
  const phone = row.dept_contact?.trim() || row.customer_phone?.trim() || null;
  const email = row.dept_email?.trim() || row.customer_email?.trim() || null;
  const department =
    row.item_category?.trim() &&
    row.customer_company?.trim() &&
    row.item_category.trim() !== row.customer_company.trim()
      ? row.item_category.trim()
      : null;

  if (!customerId && !company && !client && !phone && !email && !department) {
    return <span className="text-slate-400">—</span>;
  }

  return (
    <div className="min-w-[11rem] max-w-sm space-y-0.5 text-xs leading-snug">
      {department ? (
        <p className="font-semibold text-violet-900">{department}</p>
      ) : null}
      <DepartmentDetail label="Customer ID" value={customerId ? `#${customerId}` : null} />
      <DepartmentDetail label="Company" value={company} />
      <DepartmentDetail label="Client" value={client} />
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

const BID_OVERVIEW_CARDS = [
  {
    slug: "submissions",
    title: "Total bids submission",
    icon: FileInput,
    countKey: "allBidsCount",
    amountKey: "allBidsAmount",
    accent: {
      border: "border-violet-200",
      activeBorder: "ring-2 ring-violet-400 border-violet-300",
      value: "text-violet-900",
      amount: "text-violet-700",
      iconBg: "bg-violet-100",
      icon: "text-violet-700",
    },
  },
  {
    slug: "won",
    title: "Order won",
    icon: Award,
    countKey: "orderWonCount",
    amountKey: "orderWonAmount",
    accent: {
      border: "border-emerald-200",
      activeBorder: "ring-2 ring-emerald-400 border-emerald-300",
      value: "text-emerald-900",
      amount: "text-emerald-700",
      iconBg: "bg-emerald-100",
      icon: "text-emerald-700",
    },
  },
  {
    slug: "lost",
    title: "Lost bid",
    icon: XCircle,
    countKey: "lostBidCount",
    amountKey: "lostBidAmount",
    accent: {
      border: "border-rose-200",
      activeBorder: "ring-2 ring-rose-400 border-rose-300",
      value: "text-rose-900",
      amount: "text-rose-700",
      iconBg: "bg-rose-100",
      icon: "text-rose-700",
    },
  },
  {
    slug: "cancelled",
    title: "Cancelled bid",
    icon: Ban,
    countKey: "cancelledBidCount",
    amountKey: "cancelledBidAmount",
    accent: {
      border: "border-gray-200",
      activeBorder: "ring-2 ring-gray-400 border-gray-300",
      value: "text-gray-900",
      amount: "text-gray-600",
      iconBg: "bg-gray-100",
      icon: "text-gray-700",
    },
  },
];

function BidOverviewCard({ card, stats, active, onSelect }) {
  const Icon = card.icon;
  const count = stats ? Number(stats[card.countKey] || 0) : 0;
  const amount = stats ? stats[card.amountKey] : 0;
  const { accent } = card;

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`w-full rounded-2xl border bg-white p-5 text-left shadow-sm transition hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
        active ? accent.activeBorder : accent.border
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{card.title}</p>
          <p className={`mt-2 text-3xl font-extrabold tabular-nums sm:text-4xl ${accent.value}`}>
            {count.toLocaleString("en-IN")}
          </p>
          <p className={`mt-1 text-base font-semibold tabular-nums sm:text-lg ${accent.amount}`}>
            {formatInr(amount)}
          </p>
          {active ? (
            <p className="mt-2 text-xs font-semibold text-slate-600">Showing below ↓</p>
          ) : (
            <p className="mt-2 text-xs font-semibold text-violet-600">View list →</p>
          )}
        </div>
        <div className={`shrink-0 rounded-xl p-3 ${accent.iconBg}`}>
          <Icon className={`h-6 w-6 sm:h-7 sm:w-7 ${accent.icon}`} aria-hidden />
        </div>
      </div>
    </button>
  );
}

export default function GemSupportDetailPage() {
  const params = useParams();
  const router = useRouter();
  const slug = String(params?.type || "");
  const meta = TYPE_META[slug];

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [searchDebounced, setSearchDebounced] = useState("");
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 0,
  });
  const [overviewStats, setOverviewStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [historyRow, setHistoryRow] = useState(null);
  const [documentsRow, setDocumentsRow] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setStatsLoading(true);
        const res = await fetch("/api/gem-crm/support/stats");
        const json = await res.json();
        if (!cancelled && res.ok && json.success) {
          setOverviewStats(json.data);
        }
      } catch {
        if (!cancelled) setOverviewStats(null);
      } finally {
        if (!cancelled) setStatsLoading(false);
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
    if (!meta) return;
    try {
      setLoading(true);
      const qs = new URLSearchParams({
        type: meta.apiType,
        page: String(pagination.page),
        limit: String(pagination.limit),
        ...(searchDebounced && { search: searchDebounced }),
      });
      const res = await fetch(`/api/gem-crm/support/bids?${qs}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to load");
      }
      setRows(json.data || []);
      setPagination((p) => ({ ...p, ...json.pagination }));
    } catch (e) {
      toast.error(e.message || "Failed to load data");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [meta, pagination.page, pagination.limit, searchDebounced]);

  useEffect(() => {
    fetchRows();
  }, [fetchRows]);

  useEffect(() => {
    setPagination((p) => ({ ...p, page: 1 }));
  }, [searchDebounced, slug]);

  const totals = useMemo(() => {
    return rows.reduce(
      (sum, row) =>
        sum +
        (parseFloat(row.total_bid_amount) ||
          parseFloat(row.bid_value) ||
          parseFloat(row.estimated_bid_value) ||
          0),
      0,
    );
  }, [rows]);

  if (!meta) {
    return (
      <div className="space-y-4 p-2">
        <p className="text-slate-600">Unknown view.</p>
        <Link
          href="/admin-dashboard/gem-crm/support"
          className="text-violet-700 hover:underline"
        >
          Back to GEM Support
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-1 sm:p-2">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={() => router.push("/admin-dashboard/gem-crm/support")}
            className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-violet-700 hover:text-violet-900"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            GEM Support
          </button>
          <h1 className="text-2xl font-bold text-slate-900">{meta.title}</h1>
          <p className="mt-1 text-sm text-slate-500">{meta.description}</p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto sm:justify-end">
          <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden
            />
            <input
              type="search"
              placeholder="Search GEM bid no., company, email…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
            />
          </div>
          <button
            type="button"
            onClick={() => router.push("/admin-dashboard/gem-crm/bids/new")}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" aria-hidden />
            Add Bid
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statsLoading ? (
          <div className="col-span-full flex justify-center py-8">
            <Loader2 className="h-8 w-8 animate-spin text-violet-600" aria-hidden />
          </div>
        ) : (
          BID_OVERVIEW_CARDS.map((card) => (
            <BidOverviewCard
              key={card.slug}
              card={card}
              stats={overviewStats}
              active={slug === card.slug}
              onSelect={() => {
                if (slug !== card.slug) {
                  router.push(`/admin-dashboard/gem-crm/support/${card.slug}`);
                }
              }}
            />
          ))
        )}
      </div>

      <div className="flex flex-wrap gap-4 text-sm text-slate-600">
        <span>
          Showing page <strong className="text-slate-900">{pagination.page}</strong> of{" "}
          <strong className="text-slate-900">{pagination.totalPages || 1}</strong>
        </span>
        <span>
          Total records:{" "}
          <strong className="text-slate-900">{pagination.total.toLocaleString("en-IN")}</strong>
        </span>
        {!loading && rows.length > 0 ? (
          <span>
            Page bid value total:{" "}
            <strong className="text-slate-900">{formatInr(totals)}</strong>
          </span>
        ) : null}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-10 w-10 animate-spin text-violet-600" aria-hidden />
          </div>
        ) : rows.length === 0 ? (
          <p className="py-12 text-center text-slate-500">No bids found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold text-slate-600">Bid number</th>
                  <th className="whitespace-nowrap px-4 py-3 text-left font-semibold text-slate-600">
                    Created date
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-left font-semibold text-slate-600">
                    Bid / submission date
                  </th>
                  <th className="px-4 py-3 text-left font-semibold text-slate-600">
                    Department (Company name)
                  </th>
                  <th className="px-4 py-3 text-left font-semibold text-slate-600">
                    Product model / state
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-right font-semibold text-slate-600">
                    Bid value
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-left font-semibold text-slate-600">
                    Call status
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-left font-semibold text-slate-600">
                    Next follow-up
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-left font-semibold text-slate-600">
                    Status
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-left font-semibold text-slate-600">
                    Pipeline tag
                  </th>
                  <th className="min-w-[8rem] max-w-xs px-4 py-3 text-left font-semibold text-slate-600">
                    Remark
                  </th>
                  <th className="whitespace-nowrap px-4 py-3 text-right font-semibold text-slate-600">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => {
                  const totalAmt =
                    row.total_bid_amount ?? row.bid_value ?? row.estimated_bid_value;
                  const docCount = bidDocumentCount(row);
                  return (
                    <tr key={row.bid_id} className="hover:bg-slate-50/80">
                      <td className="min-w-[11rem] max-w-md px-4 py-3 font-medium text-slate-900">
                        <span
                          className="inline-block whitespace-normal break-all leading-snug"
                          title={row.bid_number?.trim() || row.gem_bid_no?.trim() || ""}
                        >
                          {row.bid_number?.trim() || row.gem_bid_no?.trim() || `#${row.bid_id}`}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                        {formatDate(row.created_date || row.created_at)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                        {formatDate(row.submission_date || row.bid_open_date)}
                      </td>
                      <td className="px-4 py-3">
                        <DepartmentCell row={row} />
                      </td>
                      <td className="px-4 py-3">
                        <ModelStateCell row={row} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums font-medium text-slate-900">
                        {totalAmt != null && totalAmt !== "" ? formatInr(totalAmt) : "—"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                        {row.call_status ? labelCallStatus(row.call_status) : "—"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                        {formatBidNextFollowupDisplay(row.next_followup_date)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <BidOutcomeStatusCell bidStatus={row.bid_status} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <BidPipelineTagCell bidStatus={row.bid_status} />
                      </td>
                      <td className="max-w-xs px-4 py-3 text-slate-700">
                        {row.remarks?.trim() ? (
                          <span
                            className="line-clamp-2 whitespace-pre-wrap break-words text-sm"
                            title={row.remarks.trim()}
                          >
                            {row.remarks.trim()}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="ml-auto grid w-[11.5rem] grid-cols-2 gap-1.5">
                          <Link
                            href={`/admin-dashboard/gem-crm/bids/${row.bid_id}/followup?from=support&supportType=${encodeURIComponent(slug)}`}
                            className="inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-center text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                          >
                            Follow-up
                          </Link>
                          <button
                            type="button"
                            onClick={() => setHistoryRow(row)}
                            className="inline-flex items-center justify-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2 py-1.5 text-xs font-semibold text-violet-800 hover:bg-violet-100"
                          >
                            <History className="h-3.5 w-3.5 shrink-0" />
                            History
                            {(row.followup_count || 0) > 0 ? ` (${row.followup_count})` : ""}
                          </button>
                          <Link
                            href={`/admin-dashboard/gem-crm/bids/${row.bid_id}`}
                            className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            title="View bid"
                          >
                            <Eye className="h-3.5 w-3.5 shrink-0" />
                            View
                          </Link>
                          <Link
                            href={`/admin-dashboard/gem-crm/bids/${row.bid_id}/edit`}
                            className="inline-flex items-center justify-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-100"
                            title="Edit bid"
                          >
                            <Pencil className="h-3.5 w-3.5 shrink-0" />
                            Edit
                          </Link>
                          <button
                            type="button"
                            onClick={() => setDocumentsRow(row)}
                            className="col-span-2 inline-flex items-center justify-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                            title="Bid documents"
                          >
                            <FileText className="h-3.5 w-3.5 shrink-0" />
                            Docs
                            {docCount > 0 ? ` (${docCount})` : ""}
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
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            disabled={pagination.page <= 1 || loading}
            onClick={() => setPagination((p) => ({ ...p, page: p.page - 1 }))}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden />
            Prev
          </button>
          <span className="text-sm text-slate-600">
            Page {pagination.page} / {pagination.totalPages}
          </span>
          <button
            type="button"
            disabled={pagination.page >= pagination.totalPages || loading}
            onClick={() => setPagination((p) => ({ ...p, page: p.page + 1 }))}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 disabled:opacity-40"
          >
            Next
            <ChevronRight className="h-4 w-4" aria-hidden />
          </button>
        </div>
      ) : null}

      {historyRow ? (
        <BidFollowupHistoryModal row={historyRow} onClose={() => setHistoryRow(null)} />
      ) : null}
      {documentsRow ? (
        <GemBidDocumentsModal bid={documentsRow} onClose={() => setDocumentsRow(null)} />
      ) : null}
    </div>
  );
}