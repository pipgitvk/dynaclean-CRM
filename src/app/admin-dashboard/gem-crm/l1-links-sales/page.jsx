"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Award,
  ChevronLeft,
  ChevronRight,
  CircleX,
  Clock3,
  ClipboardList,
  Loader2,
  Eye,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  formatProductModelsDisplay,
  labelCallStatus,
  labelL1Status,
  L1_LINK_STATUSES,
} from "@/lib/gemSalesL1Links";

function formatInr(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

const STATUS_COLORS = {
  pending: "bg-amber-100 text-amber-800",
  won: "bg-emerald-100 text-emerald-800",
  lost: "bg-rose-100 text-rose-800",
};

export default function GemL1LinksListPage() {
  const router = useRouter();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [searchDebounced, setSearchDebounced] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [summary, setSummary] = useState({
    count: 0,
    totalValue: 0,
    pendingCount: 0,
    wonCount: 0,
    lostCount: 0,
  });
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 0,
  });
  const [deletingId, setDeletingId] = useState(null);

  const handleDelete = async (row) => {
    const code = row.l1_link_id || `#${row.id}`;
    if (
      !window.confirm(
        `Delete Sales L1 record ${code}? Follow-ups, documents, and payment follow-up data for this row will be removed. This cannot be undone.`,
      )
    ) {
      return;
    }
    try {
      setDeletingId(row.id);
      const res = await fetch(`/api/gem-crm/support/l1-links/${row.id}`, {
        method: "DELETE",
        credentials: "include",
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Delete failed");
      toast.success("Deleted");
      fetchRows();
    } catch (e) {
      toast.error(e.message || "Delete failed");
    } finally {
      setDeletingId(null);
    }
  };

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
        ...(statusFilter && { status: statusFilter }),
      });
      const res = await fetch(`/api/gem-crm/support/l1-links?${qs}`);
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to load");
      setRows(json.data || []);
      setSummary(json.summary || {
        count: 0,
        totalValue: 0,
        pendingCount: 0,
        wonCount: 0,
        lostCount: 0,
      });
      setPagination((p) => ({ ...p, ...json.pagination }));
    } catch (e) {
      toast.error(e.message || "Failed to load L1 links");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [pagination.page, pagination.limit, searchDebounced, statusFilter]);

  useEffect(() => {
    fetchRows();
  }, [fetchRows]);

  useEffect(() => {
    setPagination((p) => ({ ...p, page: 1 }));
  }, [searchDebounced, statusFilter]);

  return (
    <div className="min-h-screen bg-[#f3f4f6] px-2 py-4 sm:px-5 sm:py-6">
      <div className="mx-auto w-full max-w-[96rem] space-y-5">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
          <button
            type="button"
            onClick={() => router.push("/admin-dashboard/gem-crm/support")}
            className="text-amber-700 transition hover:text-amber-900"
          >
            GEM Support
          </button>
          <ChevronRight className="h-3.5 w-3.5" />
          <span className="font-semibold text-slate-800">Sales L1 Links</span>
        </div>

        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-md shadow-amber-200">
              <ClipboardList className="h-6 w-6" aria-hidden />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl font-extrabold tracking-tight text-slate-950 sm:text-2xl">
                Sales L1 Links
              </h1>
              <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
                Track L1 orders, customers and sales follow-ups.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => router.push("/admin-dashboard/gem-crm/l1-links-sales/new")}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-2.5 text-sm font-bold text-white shadow-md shadow-amber-200 transition hover:-translate-y-0.5 hover:from-amber-600 hover:to-orange-600 sm:w-auto"
          >
            <Plus className="h-4 w-4" aria-hidden />
            Add New Sales L1
          </button>
        </header>

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            icon={ClipboardList}
            label="Total L1 Links"
            value={summary.count.toLocaleString("en-IN")}
            detail={`${formatInr(summary.totalValue)} total L1 value`}
            tone="amber"
          />
          <SummaryCard
            icon={Award}
            label="Order Won"
            value={summary.wonCount.toLocaleString("en-IN")}
            detail="Successfully won"
            tone="emerald"
          />
          <SummaryCard
            icon={CircleX}
            label="Lost Bid"
            value={summary.lostCount.toLocaleString("en-IN")}
            detail="Marked as lost"
            tone="rose"
          />
          <SummaryCard
            icon={Clock3}
            label="Pending"
            value={summary.pendingCount.toLocaleString("en-IN")}
            detail="Awaiting outcome"
            tone="sky"
          />
        </section>

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <p className="text-xs text-slate-600 sm:text-sm">
            Showing page <strong className="text-slate-900">{pagination.page}</strong> of{" "}
            <strong className="text-slate-900">{pagination.totalPages || 1}</strong>
            <span className="mx-2 text-slate-300">|</span>
            Total records <strong className="text-slate-900">{pagination.total}</strong>
            <span className="mx-2 text-slate-300">|</span>
            L1 value <strong className="text-slate-900">{formatInr(summary.totalValue)}</strong>
          </p>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="relative min-w-[220px] flex-1 sm:w-64 sm:flex-none">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                placeholder="Search L1 ID, customer, company…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm shadow-sm outline-none transition placeholder:text-slate-400 focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-w-36 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm shadow-sm outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
            >
              <option value="">All statuses</option>
              {L1_LINK_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {labelL1Status(s)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {loading ? (
            <div className="flex min-h-64 flex-col items-center justify-center gap-3 text-amber-600">
              <Loader2 className="h-9 w-9 animate-spin" aria-hidden />
              <p className="text-sm font-medium">Loading Sales L1 links…</p>
            </div>
          ) : rows.length === 0 ? (
            <div className="flex min-h-64 flex-col items-center justify-center px-4 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
                <ClipboardList className="h-7 w-7" aria-hidden />
              </span>
              <h3 className="mt-4 text-base font-bold text-slate-900">No L1 links found</h3>
              <p className="mt-1 max-w-sm text-sm text-slate-500">
                Change the search or status filter, or create your first Sales L1 link.
              </p>
              <button
                type="button"
                onClick={() => router.push("/admin-dashboard/gem-crm/l1-links-sales/new")}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-amber-600"
              >
                <Plus className="h-4 w-4" aria-hidden />
                Create Sales L1
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-[1200px] w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-[#fffdf4]">
                  <tr>
                    <th className="px-3 py-3 text-left text-[11px] font-bold uppercase tracking-wide text-slate-700">L1 Link ID</th>
                    <th className="px-3 py-3 text-left text-[11px] font-bold uppercase tracking-wide text-slate-700">Customer</th>
                    <th className="px-3 py-3 text-left text-[11px] font-bold uppercase tracking-wide text-slate-700">Created</th>
                    <th className="px-3 py-3 text-left text-[11px] font-bold uppercase tracking-wide text-slate-700">Company</th>
                    <th className="px-3 py-3 text-left text-[11px] font-bold uppercase tracking-wide text-slate-700">Sales executive</th>
                    <th className="px-3 py-3 text-left text-[11px] font-bold uppercase tracking-wide text-slate-700">Product models</th>
                    <th className="px-3 py-3 text-right text-[11px] font-bold uppercase tracking-wide text-slate-700">L1 amount</th>
                    <th className="px-3 py-3 text-left text-[11px] font-bold uppercase tracking-wide text-slate-700">L1 link</th>
                    <th className="px-3 py-3 text-left text-[11px] font-bold uppercase tracking-wide text-slate-700">Status</th>
                    <th className="px-3 py-3 text-left text-[11px] font-bold uppercase tracking-wide text-slate-700">Call status</th>
                    <th className="px-3 py-3 text-left text-[11px] font-bold uppercase tracking-wide text-slate-700">Last follow-up</th>
                    <th className="sticky right-0 bg-[#fffdf4] px-3 py-3 text-center text-[11px] font-bold uppercase tracking-wide text-slate-700">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((row) => (
                    <tr key={row.id} className="transition-colors hover:bg-amber-50/40">
                      <td className="whitespace-nowrap px-3 py-3 font-semibold text-amber-800">
                        <Link
                          href={`/admin-dashboard/gem-crm/l1-links-sales/${row.id}?mode=view`}
                          className="hover:underline"
                        >
                          {row.l1_link_id}
                        </Link>
                      </td>
                      <td className="px-3 py-3 align-top" onClick={(e) => e.stopPropagation()}>
                        {row.gem_customer_id ? (
                          <div className="min-w-[140px] space-y-0.5 text-sm">
                            <span className="font-bold text-amber-700">
                              {row.gem_customer_code ||
                                `GEM-${String(row.gem_customer_id).padStart(3, "0")}`}
                            </span>
                            {row.customer_contact_name ? (
                              <p className="text-slate-800">{row.customer_contact_name}</p>
                            ) : null}
                            {row.customer_phone ? (
                              <p className="text-xs text-slate-600">{row.customer_phone}</p>
                            ) : null}
                          </div>
                        ) : row.customer_id ? (
                          <div className="min-w-[140px] space-y-0.5 text-sm">
                            <Link
                              href={`/admin-dashboard/view-customer/${row.customer_id}`}
                              className="font-semibold text-amber-700 hover:underline"
                            >
                              #{row.customer_id}
                            </Link>
                            {row.customer_contact_name ? (
                              <p className="text-slate-800">{row.customer_contact_name}</p>
                            ) : null}
                            {row.customer_phone ? (
                              <p className="text-xs text-slate-600">{row.customer_phone}</p>
                            ) : null}
                          </div>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-slate-600">
                        {row.created_date
                          ? new Date(row.created_date).toLocaleDateString("en-IN")
                          : "—"}
                      </td>
                      <td className="max-w-[140px] truncate px-3 py-3" title={row.company_name}>
                        {row.company_name || "—"}
                      </td>
                      <td className="max-w-[120px] truncate px-3 py-3" title={row.sales_executive}>
                        {row.sales_executive || "—"}
                      </td>
                      <td
                        className="max-w-[160px] truncate px-3 py-3"
                        title={formatProductModelsDisplay(row.product_model, 20)}
                      >
                        {formatProductModelsDisplay(row.product_model)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums text-slate-800">
                        {formatInr(row.l1_order_value)}
                      </td>
                      <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                        {row.l1_link_url ? (
                          <a
                            href={row.l1_link_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-medium text-amber-700 underline hover:text-amber-900"
                          >
                            Open
                          </a>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            STATUS_COLORS[row.status] || STATUS_COLORS.pending
                          }`}
                        >
                          {labelL1Status(row.status)}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-slate-600">
                        {labelCallStatus(row.call_status)}
                      </td>
                      <td
                        className="max-w-[200px] truncate px-3 py-3 text-slate-600"
                        title={row.last_followup_note}
                      >
                        {row.last_followup_note || "—"}
                      </td>
                      <td className="sticky right-0 bg-white px-3 py-3">
                        <div className="flex items-center justify-center gap-1.5">
                          <Link
                            href={`/admin-dashboard/gem-crm/l1-links-sales/${row.id}?mode=view`}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800"
                            title="View L1 link"
                            aria-label="View L1 link"
                          >
                            <Eye className="h-4 w-4" aria-hidden />
                          </Link>
                          <Link
                            href={`/admin-dashboard/gem-crm/l1-links-sales/${row.id}?mode=edit`}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-violet-200 bg-white text-violet-600 shadow-sm transition hover:bg-violet-50"
                            title="Edit L1 link"
                            aria-label="Edit L1 link"
                          >
                            <Pencil className="h-4 w-4" aria-hidden />
                          </Link>
                          <button
                            type="button"
                            disabled={deletingId === row.id}
                            onClick={() => handleDelete(row)}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 shadow-sm transition hover:bg-rose-50 disabled:opacity-50"
                            title="Delete L1 link"
                            aria-label="Delete L1 link"
                          >
                            {deletingId === row.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                            ) : (
                              <Trash2 className="h-4 w-4" aria-hidden />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {pagination.totalPages > 1 ? (
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              disabled={pagination.page <= 1 || loading}
              onClick={() => setPagination((p) => ({ ...p, page: p.page - 1 }))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm transition hover:border-amber-300 hover:bg-amber-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" /> Prev
            </button>
            <span className="text-sm text-slate-600">
              Page {pagination.page} / {pagination.totalPages}
            </span>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages || loading}
              onClick={() => setPagination((p) => ({ ...p, page: p.page + 1 }))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm transition hover:border-amber-300 hover:bg-amber-50 disabled:opacity-40"
            >
              Next <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function SummaryCard({ icon: Icon, label, value, detail, tone = "amber" }) {
  const tones = {
    amber: {
      card: "border-amber-400 bg-gradient-to-br from-amber-50 to-yellow-100",
      icon: "bg-amber-100 text-amber-700",
      detail: "text-amber-800",
      shape: "bg-amber-300/30",
    },
    emerald: {
      card: "border-emerald-200 bg-gradient-to-br from-emerald-50 to-emerald-100",
      icon: "bg-emerald-100 text-emerald-700",
      detail: "text-emerald-700",
      shape: "bg-emerald-300/30",
    },
    rose: {
      card: "border-rose-200 bg-gradient-to-br from-rose-50 to-rose-100",
      icon: "bg-rose-100 text-rose-600",
      detail: "text-rose-700",
      shape: "bg-rose-300/30",
    },
    sky: {
      card: "border-sky-200 bg-gradient-to-br from-sky-50 to-sky-100",
      icon: "bg-sky-100 text-sky-700",
      detail: "text-sky-700",
      shape: "bg-sky-300/30",
    },
  };
  const theme = tones[tone] || tones.amber;

  return (
    <div className={`relative min-h-32 overflow-hidden rounded-2xl border p-4 shadow-sm ${theme.card}`}>
      <span className={`absolute -bottom-7 -right-2 h-20 w-24 rounded-tl-[3rem] ${theme.shape}`} />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold text-slate-700">{label}</p>
          <p className="mt-1 text-3xl font-extrabold leading-none tracking-tight text-slate-950">
            {value}
          </p>
          <p className={`mt-2 truncate text-xs font-semibold ${theme.detail}`} title={detail}>
            {detail}
          </p>
        </div>
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${theme.icon}`}>
          <Icon className="h-5 w-5" aria-hidden />
        </span>
      </div>
    </div>
  );
}
