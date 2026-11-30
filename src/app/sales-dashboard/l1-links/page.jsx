"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronLeft, ChevronRight, Eye, Loader2, Search } from "lucide-react";
import toast from "react-hot-toast";
import {
  formatProductModelsDisplay,
  labelL1Status,
  L1_LINK_STATUSES,
} from "@/lib/gemSalesL1Links";

function formatInr(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

const STATUS_COLORS = {
  pending: "bg-slate-100 text-slate-700",
  won: "bg-emerald-100 text-emerald-800",
  lost: "bg-rose-100 text-rose-800",
};

export default function SalesL1LinksPage() {
  const router = useRouter();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [searchDebounced, setSearchDebounced] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [summary, setSummary] = useState({ count: 0, totalValue: 0 });
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 0,
  });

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
      const res = await fetch(`/api/sales/l1-links?${qs}`, { credentials: "include" });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to load");
      setRows(json.data || []);
      setSummary(json.summary || { count: 0, totalValue: 0 });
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
    <div className="mx-auto max-w-[1200px] space-y-6 p-2 sm:p-4">
      <div>
        <button
          type="button"
          onClick={() => router.push("/sales-dashboard")}
          className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-violet-700 hover:text-violet-900"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Sales dashboard
        </button>
        <h1 className="text-2xl font-bold text-slate-900">L1 links (your assignments)</h1>
        <p className="mt-1 text-sm text-slate-500">
          GEM team L1 links where you are the sales executive. View details and GEM link status.
        </p>
        <p className="mt-2 text-sm text-slate-600">
          Total: <strong>{summary.count.toLocaleString("en-IN")}</strong> links ·{" "}
          <strong>{formatInr(summary.totalValue)}</strong> L1 value
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[200px] flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            placeholder="Search ID, company, product…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
        >
          <option value="">All statuses</option>
          {L1_LINK_STATUSES.map((s) => (
            <option key={s} value={s}>
              {labelL1Status(s)}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-10 w-10 animate-spin text-violet-600" aria-hidden />
          </div>
        ) : rows.length === 0 ? (
          <p className="py-12 text-center text-slate-500">No L1 links assigned to you yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-[900px] w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-3 py-3 text-left font-semibold text-slate-600">L1 ID</th>
                  <th className="px-3 py-3 text-left font-semibold text-slate-600">Customer</th>
                  <th className="px-3 py-3 text-left font-semibold text-slate-600">Created</th>
                  <th className="px-3 py-3 text-left font-semibold text-slate-600">Company</th>
                  <th className="px-3 py-3 text-left font-semibold text-slate-600">Products</th>
                  <th className="px-3 py-3 text-right font-semibold text-slate-600">L1 value</th>
                  <th className="px-3 py-3 text-left font-semibold text-slate-600">GEM link</th>
                  <th className="px-3 py-3 text-left font-semibold text-slate-600">Status</th>
                  <th className="px-3 py-3 text-center font-semibold text-slate-600">View</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.id} className="hover:bg-violet-50/40">
                    <td className="whitespace-nowrap px-3 py-3 font-semibold text-violet-800">
                      {row.l1_link_id}
                    </td>
                    <td className="px-3 py-3 align-top">
                      {row.customer_id ? (
                        <div className="min-w-[120px] space-y-0.5">
                          <p className="font-medium text-slate-800">#{row.customer_id}</p>
                          {row.customer_contact_name ? (
                            <p className="text-slate-700">{row.customer_contact_name}</p>
                          ) : null}
                          {row.customer_phone ? (
                            <p className="text-xs text-slate-500">{row.customer_phone}</p>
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
                    <td className="max-w-[160px] truncate px-3 py-3" title={row.company_name}>
                      {row.company_name || "—"}
                    </td>
                    <td
                      className="max-w-[140px] truncate px-3 py-3"
                      title={formatProductModelsDisplay(row.product_model, 20)}
                    >
                      {formatProductModelsDisplay(row.product_model)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums font-medium">
                      {formatInr(row.l1_order_value)}
                    </td>
                    <td className="px-3 py-3">
                      {row.l1_link_url ? (
                        <a
                          href={row.l1_link_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-violet-700 underline hover:text-violet-900"
                        >
                          Open
                        </a>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          STATUS_COLORS[row.status] || STATUS_COLORS.pending
                        }`}
                      >
                        {labelL1Status(row.status)}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-center">
                      <Link
                        href={`/sales-dashboard/l1-links/${row.id}`}
                        className="inline-flex items-center gap-1 rounded-md border border-violet-200 bg-violet-50 px-2.5 py-1.5 text-xs font-semibold text-violet-800 hover:bg-violet-100"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden />
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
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
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm disabled:opacity-40"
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
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm disabled:opacity-40"
          >
            Next <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      ) : null}
    </div>
  );
}