"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Eye,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  DIRECT_L1_STATUSES,
  labelDirectCallStatus,
  labelDirectL1Status,
} from "@/lib/gemDirectL1Links";
import { formatProductModelsDisplay } from "@/lib/gemSalesL1Links";

function formatInr(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

const STATUS_COLORS = {
  pending: "bg-slate-100 text-slate-700",
  won: "bg-emerald-100 text-emerald-800",
  lost: "bg-rose-100 text-rose-800",
};

function DepartmentCell({ row }) {
  const customerId =
    row.customer_id != null && String(row.customer_id).trim() !== ""
      ? String(row.customer_id).trim()
      : null;
  const company = row.dept_company?.trim() || null;
  const client = row.dept_client_name?.trim() || null;
  const contact = row.dept_contact?.trim() || null;
  const email = row.dept_email?.trim() || null;
  if (!customerId && !company && !client && !contact && !email) {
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
      {company ? (
        <p>
          <span className="font-medium text-slate-500">Company name: </span>
          <span className="text-slate-900">{company}</span>
        </p>
      ) : null}
      {client ? (
        <p>
          <span className="font-medium text-slate-500">Client name: </span>
          <span className="text-slate-900">{client}</span>
        </p>
      ) : null}
      {contact ? (
        <p>
          <span className="font-medium text-slate-500">Contact: </span>
          <span className="text-slate-900">{contact}</span>
        </p>
      ) : null}
      {email ? (
        <p className="break-all">
          <span className="font-medium text-slate-500">Mail ID: </span>
          <span className="text-slate-900">{email}</span>
        </p>
      ) : null}
    </div>
  );
}

export default function GemDirectL1LinksListPage() {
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
  const [deletingId, setDeletingId] = useState(null);

  const handleDelete = async (row) => {
    const code = row.direct_l1_id || `#${row.id}`;
    if (
      !window.confirm(
        `Delete Direct L1 record ${code}? Follow-ups, documents, and payment follow-up data for this row will be removed. This cannot be undone.`,
      )
    ) {
      return;
    }
    try {
      setDeletingId(row.id);
      const res = await fetch(`/api/gem-crm/support/direct-l1-links/${row.id}`, {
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
      const res = await fetch(`/api/gem-crm/support/direct-l1-links?${qs}`);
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
  }, [pagination.page, pagination.limit, searchDebounced, statusFilter]);

  useEffect(() => {
    fetchRows();
  }, [fetchRows]);

  useEffect(() => {
    setPagination((p) => ({ ...p, page: 1 }));
  }, [searchDebounced, statusFilter]);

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
          <h1 className="text-2xl font-bold text-slate-900">Direct L1 Creation – Own Orders</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            L1 links generated for direct orders (self). Track status, follow-ups, and bid submission
            proof.
          </p>
          <p className="mt-2 text-sm text-slate-600">
            Total: <strong>{summary.count.toLocaleString("en-IN")}</strong> links ·{" "}
            <strong>{formatInr(summary.totalValue)}</strong> order value
          </p>
        </div>
        <button
          type="button"
          onClick={() => router.push("/admin-dashboard/gem-crm/l1-links-direct/new")}
          className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700"
        >
          <Plus className="h-4 w-4" aria-hidden />
          Add new — Direct L1 (own order)
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[200px] flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            placeholder="Search ID, company, client, model…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
        >
          <option value="">All statuses</option>
          {DIRECT_L1_STATUSES.map((s) => (
            <option key={s} value={s}>
              {labelDirectL1Status(s)}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-10 w-10 animate-spin text-amber-600" aria-hidden />
          </div>
        ) : rows.length === 0 ? (
          <p className="py-12 text-center text-slate-500">No direct L1 links yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-[1100px] w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-3 py-3 text-left font-semibold text-slate-600">Ref</th>
                  <th className="px-3 py-3 text-left font-semibold text-slate-600">L1 Creation Date</th>
                  <th className="px-3 py-3 text-left font-semibold text-slate-600">
                    Department (Company name)
                  </th>
                  <th className="px-3 py-3 text-left font-semibold text-slate-600">Product Model</th>
                  <th className="px-3 py-3 text-right font-semibold text-slate-600">Order Value</th>
                  <th className="px-3 py-3 text-left font-semibold text-slate-600">L1 Link</th>
                  <th className="px-3 py-3 text-left font-semibold text-slate-600">L1 Link Status</th>
                  <th className="px-3 py-3 text-left font-semibold text-slate-600">Last Follow-up Note</th>
                  <th className="px-3 py-3 text-left font-semibold text-slate-600">Call Status</th>
                  <th className="sticky right-0 bg-slate-50 px-3 py-3 text-center font-semibold text-slate-600">
                    History
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.id} className="hover:bg-amber-50/50">
                    <td className="whitespace-nowrap px-3 py-3 font-semibold text-amber-800">
                      <Link
                        href={`/admin-dashboard/gem-crm/l1-links-direct/${row.id}?mode=view`}
                        className="hover:underline"
                      >
                        {row.direct_l1_id}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-slate-600">
                      {row.l1_creation_date
                        ? new Date(row.l1_creation_date).toLocaleDateString("en-IN")
                        : "—"}
                    </td>
                    <td className="px-3 py-3 align-top">
                      <DepartmentCell row={row} />
                    </td>
                    <td
                      className="max-w-[160px] truncate px-3 py-3"
                      title={formatProductModelsDisplay(row.product_model, 20)}
                    >
                      {formatProductModelsDisplay(row.product_model)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                      {formatInr(row.order_value)}
                    </td>
                    <td className="px-3 py-3">
                      {row.l1_link_url ? (
                        <a
                          href={row.l1_link_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sky-700 underline hover:text-sky-900"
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
                        {labelDirectL1Status(row.status)}
                      </span>
                    </td>
                    <td
                      className="max-w-[180px] truncate px-3 py-3 text-slate-600"
                      title={
                        String(row.status || "").toLowerCase() === "won"
                          ? row.last_followup_note
                          : undefined
                      }
                    >
                      {String(row.status || "").toLowerCase() === "won"
                        ? row.last_followup_note || "—"
                        : "—"}
                    </td>
                    <td className="px-3 py-3 text-slate-600">
                      {labelDirectCallStatus(row.call_status)}
                    </td>
                    <td className="sticky right-0 bg-white px-3 py-3">
                      <div className="flex items-center justify-center gap-1.5">
                        <Link
                          href={`/admin-dashboard/gem-crm/l1-links-direct/${row.id}?mode=view`}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          title="Documents (bid submission proof) & follow-up history"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden />
                          View
                        </Link>
                        <Link
                          href={`/admin-dashboard/gem-crm/l1-links-direct/${row.id}?mode=edit`}
                          className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                          title="Edit record, documents; follow-up when status is Won"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden />
                          Edit
                        </Link>
                        <button
                          type="button"
                          disabled={deletingId === row.id}
                          onClick={() => handleDelete(row)}
                          className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-50"
                          title="Delete Direct L1 record"
                        >
                          {deletingId === row.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" aria-hidden />
                          )}
                          Delete
                        </button>
                      </div>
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