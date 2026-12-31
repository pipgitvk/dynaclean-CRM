"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Loader2,
  RotateCcw,
} from "lucide-react";
import {
  formatCrmDatetimeForISTDisplay,
  getCrmDateKeyIST,
  getCrmInstantMs,
} from "@/lib/timezone";
import { useUser } from "@/context/UserContext";
import { useIsExactSalesFromLayout } from "@/components/layouts/SalesLayoutShell";

const PAGE_SIZE = 20;

const CALL_STATUS_OPTIONS = [
  "New",
  "Not Contacted",
  "Ringing",
  "Not Response",
  "Switch Off",
  "Language Issue",
  "Wrong Number",
  "Not Reachable",
  "Contacted",
];

function getReceivedDateParts(value) {
  if (!value) return { label: "-", ageLabel: "", ageClass: "" };
  const label = formatCrmDatetimeForISTDisplay(value, "DD MMM YYYY") || "-";
  const ms = getCrmInstantMs(value);
  if (!ms) return { label, ageLabel: "", ageClass: "" };

  const todayKey = getCrmDateKeyIST(new Date().toISOString());
  const rowKey = getCrmDateKeyIST(value);
  if (!todayKey || !rowKey) return { label, ageLabel: "", ageClass: "" };

  const [ty, tm, td] = todayKey.split("-").map(Number);
  const [ry, rm, rd] = rowKey.split("-").map(Number);
  const diffDays = Math.max(
    0,
    Math.round(
      (Date.UTC(ty, tm - 1, td) - Date.UTC(ry, rm - 1, rd)) /
        (1000 * 60 * 60 * 24)
    )
  );

  let ageLabel = "";
  let ageClass = "";
  if (diffDays === 0) {
    ageLabel = "Today";
    ageClass = "bg-emerald-50 text-emerald-700";
  } else if (diffDays === 1) {
    ageLabel = "1 day ago";
    ageClass = "bg-emerald-50 text-emerald-700";
  } else if (diffDays <= 3) {
    ageLabel = `${diffDays} days ago`;
    ageClass = "bg-emerald-50 text-emerald-700";
  } else if (diffDays <= 10) {
    ageLabel = `${diffDays} days ago`;
    ageClass = "bg-amber-50 text-amber-800";
  } else {
    ageLabel = `${diffDays} days ago`;
    ageClass = "bg-rose-50 text-rose-700";
  }

  return { label, ageLabel, ageClass };
}

function getCallStatusBadgeClass(status) {
  const s = String(status || "").trim().toLowerCase();
  if (s === "contacted") return "bg-emerald-50 text-emerald-700";
  if (s === "new") return "bg-sky-50 text-sky-700";
  if (
    s === "not contacted" ||
    s === "ringing" ||
    s === "not response" ||
    s === "switch off" ||
    s === "language issue" ||
    s === "wrong number" ||
    s === "not reachable"
  ) {
    return "bg-rose-50 text-rose-700";
  }
  return "bg-slate-100 text-slate-700";
}

export default function InquiryListPage({
  apiUrl,
  title,
  subtitle,
  backHref = "/sales-dashboard",
  topContent = null,
  onDataLoaded = null,
}) {
  const { user } = useUser() || {};
  const isExactSalesLayout = useIsExactSalesFromLayout();
  const isExactSales =
    isExactSalesLayout ||
    String(user?.role || "").trim().toUpperCase() === "SALES";
  const getFollowUpHref = (customerId) =>
    isExactSales
      ? `/sales-dashboard/view-customer/${customerId}/follow-up`
      : `/user-dashboard/view-customer/${customerId}/follow-up`;
  const getViewCustomerHref = (customerId) =>
    isExactSales
      ? `/sales-dashboard/view-customer/${customerId}`
      : `/user-dashboard/view-customer/${customerId}`;

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [leadCampaignFilter, setLeadCampaignFilter] = useState("");
  const [callStatusFilter, setCallStatusFilter] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    fetch(apiUrl, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok || !data?.success) {
          throw new Error(data?.error || "Failed to load records");
        }
        if (active) {
          setRows(Array.isArray(data.items) ? data.items : []);
          if (typeof onDataLoaded === "function") onDataLoaded(data);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err?.message || "Failed to load records.");
          setRows([]);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [apiUrl, onDataLoaded]);

  const leadCampaignOptions = useMemo(() => {
    const set = new Set();
    for (const r of rows) {
      const val = String(r.lead_campaign || "").trim();
      if (val) set.add(val);
    }
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [rows]);

  const callStatusOptions = useMemo(() => {
    const map = new Map();
    for (const s of CALL_STATUS_OPTIONS) {
      map.set(s.toLowerCase(), s);
    }
    for (const r of rows) {
      const val = String(r.call_status || "").trim();
      if (val && !map.has(val.toLowerCase())) {
        map.set(val.toLowerCase(), val);
      }
    }
    return [...map.values()];
  }, [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const campaignQ = leadCampaignFilter.trim().toLowerCase();
    const callStatusQ = callStatusFilter.trim().toLowerCase();

    return rows.filter((r) => {
      if (q) {
        const idMatch = String(r.customer_id ?? "").toLowerCase().includes(q);
        const phoneMatch = String(r.phone ?? "").toLowerCase().includes(q);
        if (!idMatch && !phoneMatch) return false;
      }

      if (campaignQ) {
        if (String(r.lead_campaign ?? "").trim().toLowerCase() !== campaignQ) {
          return false;
        }
      }

      if (callStatusQ) {
        if (String(r.call_status ?? "").trim().toLowerCase() !== callStatusQ) {
          return false;
        }
      }

      if (fromDate || toDate) {
        const dateKey = r.date_created ? getCrmDateKeyIST(r.date_created) : "";
        if (!dateKey) return false;
        if (fromDate && dateKey < fromDate) return false;
        if (toDate && dateKey > toDate) return false;
      }

      return true;
    });
  }, [rows, search, fromDate, toDate, leadCampaignFilter, callStatusFilter]);

  const hasActiveFilters = Boolean(
    search.trim() || fromDate || toDate || leadCampaignFilter || callStatusFilter
  );

  const resetFilters = () => {
    setSearch("");
    setFromDate("");
    setToDate("");
    setLeadCampaignFilter("");
    setCallStatusFilter("");
  };

  useEffect(() => {
    setPage(1);
  }, [search, fromDate, toDate, leadCampaignFilter, callStatusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pagedRows = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  return (
    <div className="font-plus-jakarta mx-auto w-full max-w-[1600px] space-y-4">
      {/* Dynamic-theme Dark Hero Banner */}
      <div className="sales-theme-hero flex flex-col gap-3 rounded-2xl px-5 py-4 text-white sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-5">
        <div className="flex items-center gap-3.5 min-w-0">
          <Link
            href={backHref}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white transition hover:bg-white/20"
            title="Back to Dashboard"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold tracking-tight sm:text-2xl">
              {title}
            </h1>
            <p className="mt-0.5 text-sm text-white/80">
              {subtitle ? `${subtitle} • ` : ""}
              {filtered.length} {filtered.length === 1 ? "lead" : "leads"}
            </p>
          </div>
        </div>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by phone or ID"
          className="w-full rounded-xl bg-white px-4 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-sm focus:outline-none focus:ring-2 focus:ring-white/60 sm:w-72"
        />
      </div>

      {/* Inline Filter Pills */}
      <div className="flex flex-wrap items-center gap-2.5">
        <input
          type="date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          aria-label="From date"
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-700 shadow-xs focus:outline-none focus:ring-2 focus:ring-slate-300"
        />
        <input
          type="date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          aria-label="To date"
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-700 shadow-xs focus:outline-none focus:ring-2 focus:ring-slate-300"
        />
        <select
          value={leadCampaignFilter}
          onChange={(e) => setLeadCampaignFilter(e.target.value)}
          aria-label="Filter by lead campaign"
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-700 shadow-xs focus:outline-none focus:ring-2 focus:ring-slate-300"
        >
          <option value="">All campaigns</option>
          {leadCampaignOptions.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={callStatusFilter}
          onChange={(e) => setCallStatusFilter(e.target.value)}
          aria-label="Filter by call status"
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-700 shadow-xs focus:outline-none focus:ring-2 focus:ring-slate-300"
        >
          <option value="">All call statuses</option>
          {callStatusOptions.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={resetFilters}
          disabled={!hasActiveFilters}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset filters
        </button>
      </div>

      {topContent}

      {/* Table Card */}
      <div className="sales-theme-table-shell overflow-hidden rounded-2xl border bg-white shadow-sm">
        {loading ? (
          <div className="flex flex-col items-center justify-center gap-2 py-16 text-sm text-slate-500">
            <Loader2 className="sales-theme-accent-text h-6 w-6 animate-spin" />
            Loading records…
          </div>
        ) : error ? (
          <div className="py-16 text-center text-sm text-red-600">{error}</div>
        ) : pagedRows.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-500">
            No records found.
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-white text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Customer</th>
                    <th className="px-5 py-3.5">Product enquiry</th>
                    <th className="px-5 py-3.5 whitespace-nowrap">
                      Received enquiry date
                    </th>
                    <th className="px-5 py-3.5 whitespace-nowrap">
                      Next follow-up date
                    </th>
                    <th className="px-5 py-3.5">Lead campaign</th>
                    <th className="px-5 py-3.5 whitespace-nowrap">
                      Call status
                    </th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedRows.map((r) => {
                    const received = getReceivedDateParts(r.date_created);
                    return (
                      <tr
                        key={r.customer_id}
                        className="transition hover:bg-slate-50/70"
                      >
                        <td className="px-5 py-4 align-middle">
                          <div className="font-semibold text-slate-900">
                            {r.first_name || "-"}
                          </div>
                          <div className="mt-0.5 text-[13px] text-slate-600 tabular-nums">
                            {r.phone && String(r.phone).trim()
                              ? `${r.phone} · `
                              : ""}
                            <span className="font-semibold text-slate-800">
                              ID {r.customer_id}
                            </span>
                          </div>
                          {r.email && String(r.email).trim() && (
                            <div className="text-xs text-slate-400">
                              {r.email}
                            </div>
                          )}
                        </td>
                        <td className="px-5 py-4 align-middle text-slate-700 max-w-xs">
                          {r.products_interest &&
                          String(r.products_interest).trim()
                            ? r.products_interest
                            : "-"}
                        </td>
                        <td className="px-5 py-4 align-middle whitespace-nowrap">
                          <div className="font-medium text-slate-800">
                            {received.label}
                          </div>
                          {received.ageLabel && (
                            <span
                              className={`mt-1 inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${received.ageClass}`}
                            >
                              {received.ageLabel}
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-4 align-middle whitespace-nowrap text-slate-700">
                          {r.next_followup_date ? (
                            <div className="font-medium text-slate-800">
                              {formatCrmDatetimeForISTDisplay(
                                r.next_followup_date,
                                "DD MMM YYYY, hh:mm A"
                              ) || "-"}
                            </div>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="px-5 py-4 align-middle text-slate-700">
                          {r.lead_campaign && String(r.lead_campaign).trim()
                            ? r.lead_campaign
                            : "-"}
                        </td>
                        <td className="px-5 py-4 align-middle whitespace-nowrap">
                          {r.call_status && String(r.call_status).trim() ? (
                            <span
                              className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${getCallStatusBadgeClass(
                                r.call_status
                              )}`}
                            >
                              {r.call_status}
                            </span>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="px-5 py-4 align-middle whitespace-nowrap">
                          <div className="flex items-center justify-end gap-2">
                            <Link
                              href={getViewCustomerHref(r.customer_id)}
                              className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                            >
                              View
                            </Link>
                            <Link
                              href={getFollowUpHref(r.customer_id)}
                              className="sales-theme-btn inline-flex items-center justify-center rounded-lg px-3.5 py-1.5 text-xs font-semibold transition"
                            >
                              Follow up
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="divide-y divide-slate-100 md:hidden">
              {pagedRows.map((r) => {
                const received = getReceivedDateParts(r.date_created);
                return (
                  <div key={r.customer_id} className="space-y-2.5 p-4 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">
                          {r.first_name || "-"}
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {r.phone && String(r.phone).trim()
                            ? `${r.phone} · `
                            : ""}
                          <span className="font-semibold text-slate-800">
                            ID {r.customer_id}
                          </span>
                        </p>
                        {r.email && String(r.email).trim() && (
                          <p className="text-xs text-slate-400">{r.email}</p>
                        )}
                      </div>
                      {r.call_status && String(r.call_status).trim() && (
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getCallStatusBadgeClass(
                            r.call_status
                          )}`}
                        >
                          {r.call_status}
                        </span>
                      )}
                    </div>
                    <div className="space-y-1 text-xs text-slate-600">
                      <p>
                        <span className="text-slate-400">Product enquiry:</span>{" "}
                        {r.products_interest &&
                        String(r.products_interest).trim()
                          ? r.products_interest
                          : "-"}
                      </p>
                      <p className="flex flex-wrap items-center gap-1.5">
                        <span className="text-slate-400">Received:</span>{" "}
                        <span className="text-slate-800">{received.label}</span>
                        {received.ageLabel && (
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${received.ageClass}`}
                          >
                            {received.ageLabel}
                          </span>
                        )}
                      </p>
                      <p>
                        <span className="text-slate-400">Next follow-up:</span>{" "}
                        <span className="text-slate-800">
                          {r.next_followup_date
                            ? formatCrmDatetimeForISTDisplay(
                                r.next_followup_date,
                                "DD MMM YYYY, hh:mm A"
                              ) || "-"
                            : "-"}
                        </span>
                      </p>
                      <p>
                        <span className="text-slate-400">Lead campaign:</span>{" "}
                        {r.lead_campaign && String(r.lead_campaign).trim()
                          ? r.lead_campaign
                          : "-"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <Link
                        href={getViewCustomerHref(r.customer_id)}
                        className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700"
                      >
                        View
                      </Link>
                      <Link
                        href={getFollowUpHref(r.customer_id)}
                        className="sales-theme-btn inline-flex items-center justify-center rounded-lg px-3.5 py-1.5 text-xs font-semibold"
                      >
                        Follow up
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Footer count + Pagination */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-white px-5 py-3 text-xs text-slate-500">
              <span>
                Showing {pagedRows.length} of {filtered.length} leads
                {totalPages > 1 ? ` · Page ${page} of ${totalPages}` : ""}
              </span>
              {filtered.length > PAGE_SIZE && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page === 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={page === totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
