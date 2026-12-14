"use client";

import { useCallback, useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { getGemCrmBasePath } from "@/lib/gemCrmBasePath";
import {
  Award,
  ChevronLeft,
  ChevronRight,
  CircleX,
  Clock3,
  ClipboardList,
  History,
  Loader2,
  Eye,
  MessageSquarePlus,
  Plus,
  Search,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  formatProductModelsDisplay,
  labelCallStatus,
  labelL1Status,
  L1_LINK_STATUSES,
} from "@/lib/gemSalesL1Links";
import GemL1FollowupModal from "@/components/gem-crm/GemL1FollowupModal";
import GemL1FollowupHistoryModal from "@/components/gem-crm/GemL1FollowupHistoryModal";
import TypeableDateFilterInput, {
  parseFlexibleDateToIso,
} from "@/components/ui/TypeableDateFilterInput";
import { canSeeAllGemSupportWork } from "@/lib/roleKeyUtils";
import { jakartaSans } from "@/lib/plusJakartaSans";

function formatInr(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function formatCreatedDate(row) {
  const raw = row?.record_created_date || row?.created_date;
  if (!raw) return "—";
  const d = new Date(raw);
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

const STATUS_COLORS = {
  pending: "bg-amber-100 text-amber-800",
  won: "bg-emerald-100 text-emerald-800",
  lost: "bg-rose-100 text-rose-800",
};

export default function GemL1LinksListPage() {
  const router = useRouter();
  const gemCrmBase = getGemCrmBasePath(usePathname());
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [appliedDateFrom, setAppliedDateFrom] = useState("");
  const [appliedDateTo, setAppliedDateTo] = useState("");
  const [createdByFilter, setCreatedByFilter] = useState("");
  const [appliedCreatedByFilter, setAppliedCreatedByFilter] = useState("");
  const [seeAllSupportWork, setSeeAllSupportWork] = useState(false);
  const [createdByOptions, setCreatedByOptions] = useState([]);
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
  const [followupRow, setFollowupRow] = useState(null);
  const [historyRow, setHistoryRow] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const meRes = await fetch("/api/me", { credentials: "include" });
        if (!meRes.ok) return;
        const me = await meRes.json();
        if (cancelled) return;
        const seeAll = canSeeAllGemSupportWork(me?.userRole);
        setSeeAllSupportWork(seeAll);
        if (!seeAll) return;
        const optRes = await fetch("/api/gem-crm/support/l1-links/created-by-options", {
          credentials: "include",
        });
        const optJson = await optRes.json();
        if (!cancelled && optRes.ok && optJson.success) {
          setCreatedByOptions(Array.isArray(optJson.data) ? optJson.data : []);
        }
      } catch {
        if (!cancelled) setCreatedByOptions([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const applySearch = useCallback(() => {
    const toIso = (raw) => {
      const t = String(raw || "").trim();
      if (!t) return "";
      if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
      return parseFlexibleDateToIso(t) || "";
    };
    const from = toIso(dateFrom);
    const to = toIso(dateTo);
    if (String(dateFrom || "").trim() && !from) {
      toast.error("Invalid created-from date (use DD-MM-YYYY)");
      return;
    }
    if (String(dateTo || "").trim() && !to) {
      toast.error("Invalid created-to date (use DD-MM-YYYY)");
      return;
    }
    setAppliedSearch(search.trim());
    setAppliedDateFrom(from);
    setAppliedDateTo(to);
    setAppliedCreatedByFilter(seeAllSupportWork ? createdByFilter : "");
    setDateFrom(from);
    setDateTo(to);
  }, [search, dateFrom, dateTo, createdByFilter, seeAllSupportWork]);

  const clearExtraFilters = useCallback(() => {
    setDateFrom("");
    setDateTo("");
    setAppliedDateFrom("");
    setAppliedDateTo("");
    setCreatedByFilter("");
    setAppliedCreatedByFilter("");
  }, []);

  const hasExtraFilters = useMemo(
    () => Boolean(appliedDateFrom || appliedDateTo || appliedCreatedByFilter),
    [appliedDateFrom, appliedDateTo, appliedCreatedByFilter],
  );

  const fetchRows = useCallback(async () => {
    try {
      setLoading(true);
      const qs = new URLSearchParams({
        page: String(pagination.page),
        limit: String(pagination.limit),
        ...(appliedSearch && { search: appliedSearch }),
        ...(statusFilter && { status: statusFilter }),
        ...(appliedDateFrom && { dateFrom: appliedDateFrom }),
        ...(appliedDateTo && { dateTo: appliedDateTo }),
        ...(appliedCreatedByFilter && { createdBy: appliedCreatedByFilter }),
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
  }, [
    pagination.page,
    pagination.limit,
    appliedSearch,
    statusFilter,
    appliedDateFrom,
    appliedDateTo,
    appliedCreatedByFilter,
  ]);

  useEffect(() => {
    fetchRows();
  }, [fetchRows]);

  useEffect(() => {
    setPagination((p) => ({ ...p, page: 1 }));
  }, [appliedSearch, statusFilter, appliedDateFrom, appliedDateTo, appliedCreatedByFilter]);

  return (
    <div className={`${jakartaSans.variable} [font-family:var(--font-jakarta)] min-h-screen bg-[#f3f4f6] px-2 py-4 sm:px-5 sm:py-6`}>
      <div className="mx-auto w-full max-w-[96rem] space-y-5">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
          <button
            type="button"
            onClick={() => router.push(`${gemCrmBase}/support`)}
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
            onClick={() => router.push(`${gemCrmBase}/l1-links-sales/new`)}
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
          <div className="flex w-full flex-wrap items-end justify-end gap-2 sm:w-auto">
            <div className="flex flex-wrap items-end gap-2">
              {seeAllSupportWork ? (
                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
                  Created by
                  <select
                    value={createdByFilter}
                    onChange={(e) => setCreatedByFilter(e.target.value)}
                    className="h-[2.375rem] min-w-[11rem] rounded-xl border border-slate-200 bg-white px-2.5 text-sm text-slate-800 shadow-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-100"
                  >
                    <option value="">All creators</option>
                    {createdByOptions.map((opt) => (
                      <option key={opt.empId} value={String(opt.empId)}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
                Created from
                <TypeableDateFilterInput
                  value={dateFrom}
                  onChange={setDateFrom}
                  className="w-[10.5rem] rounded-xl border border-slate-200 px-2.5 py-2 text-sm shadow-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-100"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-500">
                Created to
                <TypeableDateFilterInput
                  value={dateTo}
                  onChange={setDateTo}
                  className="w-[10.5rem] rounded-xl border border-slate-200 px-2.5 py-2 text-sm shadow-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-100"
                />
              </label>
              {hasExtraFilters ? (
                <button
                  type="button"
                  onClick={clearExtraFilters}
                  className="mb-0.5 inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-600 shadow-sm hover:bg-slate-50"
                >
                  Clear filters
                </button>
              ) : null}
            </div>
            <div className="relative min-w-[220px] flex-1 sm:w-64 sm:flex-none">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                placeholder="Search L1 ID, customer, company…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    applySearch();
                  }
                }}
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
            <button
              type="button"
              onClick={applySearch}
              className="inline-flex h-[2.375rem] items-center justify-center rounded-xl bg-amber-500 px-4 text-sm font-bold text-white shadow-sm transition hover:bg-amber-600"
            >
              Search
            </button>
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
                onClick={() => router.push(`${gemCrmBase}/l1-links-sales/new`)}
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
                    <th className="px-3 py-3 text-left text-[11px] font-bold uppercase tracking-wide text-slate-700">Created date</th>
                    <th className="px-3 py-3 text-left text-[11px] font-bold uppercase tracking-wide text-slate-700">Created by</th>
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
                          href={`${gemCrmBase}/l1-links-sales/${row.id}?mode=view`}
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
                        {formatCreatedDate(row)}
                      </td>
                      <td className="max-w-[120px] truncate px-3 py-3 text-slate-700" title={createdByLabel(row)}>
                        {createdByLabel(row)}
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
                            href={`${gemCrmBase}/l1-links-sales/${row.id}?mode=view`}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800"
                            title="View L1 link"
                            aria-label="View L1 link"
                          >
                            <Eye className="h-4 w-4" aria-hidden />
                          </Link>
                          <button
                            type="button"
                            onClick={() => setFollowupRow(row)}
                            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-amber-200 bg-white px-2.5 text-xs font-semibold text-amber-700 shadow-sm transition hover:border-amber-300 hover:bg-amber-50"
                            title="Add follow-up"
                            aria-label="Add follow-up"
                          >
                            <MessageSquarePlus className="h-4 w-4" aria-hidden />
                            Follow-up
                          </button>
                          <button
                            type="button"
                            onClick={() => setHistoryRow(row)}
                            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-sky-200 bg-white px-2.5 text-xs font-semibold text-sky-700 shadow-sm transition hover:border-sky-300 hover:bg-sky-50"
                            title="Follow-up history"
                            aria-label="Follow-up history"
                          >
                            <History className="h-4 w-4" aria-hidden />
                            History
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

      {followupRow ? (
        <GemL1FollowupModal
          link={followupRow}
          onClose={() => setFollowupRow(null)}
          onSaved={fetchRows}
        />
      ) : null}

      {historyRow ? (
        <GemL1FollowupHistoryModal link={historyRow} onClose={() => setHistoryRow(null)} />
      ) : null}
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
