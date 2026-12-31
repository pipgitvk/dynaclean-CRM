"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, RotateCcw, Clock, AlertTriangle } from "lucide-react";
import {
  formatCrmDatetimeForISTDisplay,
  getCrmDateKeyIST,
  getCrmInstantMs,
} from "@/lib/timezone";

function isNotFollowedOnTlReport(row) {
  if (!row?.reporting_date) return false;
  const reportingMs = getCrmInstantMs(row.reporting_date);
  if (!reportingMs) return false;
  const lastFollowedMs = row.last_followed_date
    ? getCrmInstantMs(row.last_followed_date)
    : null;
  return !lastFollowedMs || lastFollowedMs < reportingMs;
}

function isNoEmployeeFollowupAfterTl(row) {
  if (!row?.tl_followed_date) return false;
  const tlMs = getCrmInstantMs(row.tl_followed_date);
  if (!tlMs) return false;
  const ownerMs = row.owner_last_followed_date
    ? getCrmInstantMs(row.owner_last_followed_date)
    : null;
  return !ownerMs || ownerMs <= tlMs;
}

function getReportingBadge(dateVal, lastFollowedDate) {
  if (!dateVal) return null;

  // If a follow-up already happened on or after the reporting date, not overdue
  const reportingMs = getCrmInstantMs(dateVal);
  const lastFollowedMs = lastFollowedDate
    ? getCrmInstantMs(lastFollowedDate)
    : null;
  if (reportingMs && lastFollowedMs && lastFollowedMs >= reportingMs) {
    return null;
  }

  const todayKey = getCrmDateKeyIST(new Date().toISOString());
  const rowKey = getCrmDateKeyIST(dateVal);
  if (!todayKey || !rowKey) return null;
  if (rowKey === todayKey) {
    return { label: "Today", cls: "bg-emerald-50 text-emerald-700" };
  }
  if (rowKey < todayKey) {
    const [ty, tm, td] = todayKey.split("-").map(Number);
    const [ry, rm, rd] = rowKey.split("-").map(Number);
    const diffDays = Math.max(
      1,
      Math.round(
        (Date.UTC(ty, tm - 1, td) - Date.UTC(ry, rm - 1, rd)) /
          (1000 * 60 * 60 * 24)
      )
    );
    return {
      label: `${diffDays} day${diffDays === 1 ? "" : "s"} overdue`,
      cls: "bg-rose-50 text-rose-700",
    };
  }
  return null;
}

export default function TlReportTable({
  items = [],
  isExactSales = false,
  serverNowMs = 0,
}) {
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [activeCard, setActiveCard] = useState("all"); // all | not_followed_tl | overdue_followup

  const viewBase = isExactSales ? "sales-dashboard" : "user-dashboard";

  const nowMs = serverNowMs || 0;

  const cardCounts = useMemo(() => {
    let notFollowedTl = 0;
    let overdueFollowup = 0;
    for (const r of items) {
      if (isNotFollowedOnTlReport(r)) notFollowedTl += 1;
      if (isNoEmployeeFollowupAfterTl(r)) overdueFollowup += 1;
    }
    return { notFollowedTl, overdueFollowup };
  }, [items]);

  const toggleCard = (tab) => {
    setActiveCard((prev) => (prev === tab ? "all" : tab));
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((r) => {
      if (activeCard === "not_followed_tl" && !isNotFollowedOnTlReport(r)) {
        return false;
      }
      if (activeCard === "overdue_followup" && !isNoEmployeeFollowupAfterTl(r)) {
        return false;
      }
      if (q) {
        const idMatch = String(r.customer_id ?? "").toLowerCase().includes(q);
        const phoneMatch = String(r.phone ?? "").toLowerCase().includes(q);
        if (!idMatch && !phoneMatch) return false;
      }
      if (fromDate || toDate) {
        const key = r.reporting_date ? getCrmDateKeyIST(r.reporting_date) : "";
        if (!key) return false;
        if (fromDate && key < fromDate) return false;
        if (toDate && key > toDate) return false;
      }
      return true;
    });
  }, [items, activeCard, search, fromDate, toDate]);

  const hasFilters = Boolean(
    search.trim() || fromDate || toDate || activeCard !== "all"
  );

  const resetFilters = () => {
    setSearch("");
    setFromDate("");
    setToDate("");
    setActiveCard("all");
  };

  return (
    <div className="font-plus-jakarta w-full space-y-4">
      {/* Dynamic-theme Hero Banner */}
      <div className="sales-theme-hero flex flex-col gap-3 rounded-2xl px-5 py-4 text-white sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-5">
        <div className="flex items-center gap-3.5 min-w-0">
          <Link
            href="/sales-dashboard"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white transition hover:bg-white/20"
            title="Back to Dashboard"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold tracking-tight sm:text-2xl">
              TL Report
            </h1>
            <p className="mt-0.5 text-sm text-white/80">
              Latest TL reporting due today or overdue • {filtered.length}{" "}
              {filtered.length === 1 ? "report" : "reports"}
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

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <input
          type="date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          aria-label="From reporting date"
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-700 shadow-xs focus:outline-none focus:ring-2 focus:ring-slate-300"
        />
        <input
          type="date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          aria-label="To reporting date"
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-700 shadow-xs focus:outline-none focus:ring-2 focus:ring-slate-300"
        />
        <button
          type="button"
          onClick={resetFilters}
          disabled={!hasFilters}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset filters
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => toggleCard("not_followed_tl")}
          className={`flex items-center gap-4 rounded-xl border p-4 text-left shadow-sm transition hover:shadow-md cursor-pointer ${
            activeCard === "not_followed_tl"
              ? "border-amber-500 bg-amber-50 ring-2 ring-amber-200"
              : "border-amber-200 bg-amber-50/50 hover:border-amber-400"
          }`}
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-sm">
            <Clock className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-700">
              Not Follow-up on TL Report Date &amp; Time
            </p>
            <p className="text-3xl font-bold leading-tight text-amber-800 tabular-nums">
              {cardCounts.notFollowedTl}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Reporting date/time ke baad follow-up nahi hua hai
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => toggleCard("overdue_followup")}
          className={`flex items-center gap-4 rounded-xl border p-4 text-left shadow-sm transition hover:shadow-md cursor-pointer ${
            activeCard === "overdue_followup"
              ? "border-rose-500 bg-rose-50 ring-2 ring-rose-200"
              : "border-rose-200 bg-rose-50/50 hover:border-rose-400"
          }`}
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-rose-500 text-white shadow-sm">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-700">
              Overdue Follow-up (Day &amp; Time)
            </p>
            <p className="text-3xl font-bold leading-tight text-rose-700 tabular-nums">
              {cardCounts.overdueFollowup}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              TL follow-up ke baad lead owner ka koi follow-up nahi hua
            </p>
          </div>
        </button>
      </div>

      {/* Full-width Table */}
      <div className="sales-theme-table-shell overflow-hidden rounded-2xl border bg-white shadow-sm">
        {filtered.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-500">
            No TL report records found.
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-white text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Customer</th>
                    <th className="px-5 py-3.5 whitespace-nowrap">
                      Reporting Date
                    </th>
                    <th className="px-5 py-3.5 whitespace-nowrap">
                      Followed Date
                    </th>
                    <th className="px-5 py-3.5 whitespace-nowrap">
                      Next Follow-up Date
                    </th>
                    <th className="px-5 py-3.5 whitespace-nowrap">Status</th>
                    <th className="px-5 py-3.5">Tags</th>
                    <th className="px-5 py-3.5">Notes</th>
                    <th className="px-5 py-3.5">TL Tags</th>
                    <th className="px-5 py-3.5">TL Notes</th>
                    <th className="px-5 py-3.5 whitespace-nowrap">
                      Followed By
                    </th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((r) => {
                    const badge = getReportingBadge(r.reporting_date, r.last_followed_date);
                    const tags = String(r.tl_tags || "")
                      .split(",")
                      .map((t) => t.trim())
                      .filter(Boolean);
                    const customerTags = [
                      ...new Set(
                        String(r.customer_tags || "")
                          .split(",")
                          .map((t) => t.trim())
                          .filter(Boolean)
                      ),
                    ];
                    return (
                      <tr
                        key={`${r.customer_id}-${r.tl_followup_id}`}
                        className="transition hover:bg-slate-50/70"
                      >
                        <td className="px-5 py-4 align-middle">
                          <div className="font-semibold text-slate-900">
                            {r.name}
                          </div>
                          <div className="mt-0.5 text-[13px] text-slate-600 tabular-nums">
                            {r.phone ? `${r.phone} · ` : ""}
                            <span className="font-semibold text-slate-800">
                              ID {r.customer_id}
                            </span>
                          </div>
                          {r.email && (
                            <div className="text-xs text-slate-400">
                              {r.email}
                            </div>
                          )}
                          {r.company && (
                            <div className="text-xs text-slate-500">
                              {r.company}
                            </div>
                          )}
                        </td>
                        <td className="px-5 py-4 align-middle whitespace-nowrap">
                          <div className="font-medium text-slate-800">
                            {r.reporting_date
                              ? formatCrmDatetimeForISTDisplay(
                                  r.reporting_date,
                                  "DD MMM YYYY, hh:mm A"
                                )
                              : "-"}
                          </div>
                          {badge && (
                            <span
                              className={`mt-1 inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}
                            >
                              {badge.label}
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-4 align-middle whitespace-nowrap text-slate-700">
                          {r.last_followed_date ? (
                            <div className="font-medium text-slate-800">
                              {formatCrmDatetimeForISTDisplay(
                                r.last_followed_date,
                                "DD MMM YYYY, hh:mm A"
                              ) || "-"}
                            </div>
                          ) : (
                            <span className="text-slate-400">-</span>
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
                        <td className="px-5 py-4 align-middle whitespace-nowrap">
                          {r.status ? (
                            <span className="inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                              {r.status}
                            </span>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="px-5 py-4 align-middle">
                          {customerTags.length > 0 ? (
                            <div className="flex flex-wrap gap-1 max-w-[220px]">
                              {customerTags.map((t, idx) => (
                                <span
                                  key={`${r.tl_followup_id}-ctag-${idx}`}
                                  className="inline-block rounded-md bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-800"
                                >
                                  {t}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="px-5 py-4 align-middle text-slate-700 max-w-xs">
                          <div className="line-clamp-2" title={r.notes}>
                            {r.notes || "-"}
                          </div>
                        </td>
                        <td className="px-5 py-4 align-middle">
                          {tags.length > 0 ? (
                            <div className="flex flex-wrap gap-1 max-w-[220px]">
                              {tags.map((t, idx) => (
                                <span
                                  key={`${r.tl_followup_id}-tag-${idx}`}
                                  className="inline-block rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-800"
                                >
                                  {t}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="px-5 py-4 align-middle text-slate-700 max-w-xs">
                          <div className="line-clamp-2" title={r.tl_notes}>
                            {r.tl_notes || "-"}
                          </div>
                        </td>
                        <td className="px-5 py-4 align-middle whitespace-nowrap text-slate-700">
                          <div>{r.followed_by || "-"}</div>
                          {r.followed_date && (
                            <div className="text-xs text-slate-400">
                              {formatCrmDatetimeForISTDisplay(
                                r.followed_date,
                                "DD MMM YYYY"
                              )}
                            </div>
                          )}
                        </td>
                        <td className="px-5 py-4 align-middle whitespace-nowrap">
                          <div className="flex items-center justify-end gap-2">
                            <Link
                              href={`/${viewBase}/view-customer/${r.customer_id}`}
                              className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                            >
                              View
                            </Link>
                            <Link
                              href={`/${viewBase}/view-customer/${r.customer_id}/follow-up`}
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
              {filtered.map((r) => {
                const badge = getReportingBadge(r.reporting_date, r.last_followed_date);
                return (
                  <div
                    key={`${r.customer_id}-${r.tl_followup_id}`}
                    className="space-y-2.5 p-4 text-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">{r.name}</p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {r.phone ? `${r.phone} · ` : ""}
                          <span className="font-semibold text-slate-800">
                            ID {r.customer_id}
                          </span>
                        </p>
                        {r.email && (
                          <p className="text-xs text-slate-400">{r.email}</p>
                        )}
                      </div>
                      {badge && (
                        <span
                          className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-semibold ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      )}
                    </div>
                    <div className="space-y-1 text-xs text-slate-600">
                      <p>
                        <span className="text-slate-400">Reporting Date:</span>{" "}
                        <span className="text-slate-800">
                          {r.reporting_date
                            ? formatCrmDatetimeForISTDisplay(
                                r.reporting_date,
                                "DD MMM YYYY, hh:mm A"
                              )
                            : "-"}
                        </span>
                      </p>
                      <p>
                        <span className="text-slate-400">Followed Date:</span>{" "}
                        <span className="text-slate-800">
                          {r.last_followed_date
                            ? formatCrmDatetimeForISTDisplay(
                                r.last_followed_date,
                                "DD MMM YYYY, hh:mm A"
                              ) || "-"
                            : "-"}
                        </span>
                      </p>
                      <p>
                        <span className="text-slate-400">Next Follow-up Date:</span>{" "}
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
                        <span className="text-slate-400">Status:</span>{" "}
                        <span className="text-slate-800">{r.status || "-"}</span>
                      </p>
                      <p>
                        <span className="text-slate-400">Tags:</span>{" "}
                        <span className="text-slate-800">
                          {[
                            ...new Set(
                              String(r.customer_tags || "")
                                .split(",")
                                .map((t) => t.trim())
                                .filter(Boolean)
                            ),
                          ].join(", ") || "-"}
                        </span>
                      </p>
                      <p>
                        <span className="text-slate-400">Notes:</span>{" "}
                        <span className="text-slate-800">{r.notes || "-"}</span>
                      </p>
                      <p>
                        <span className="text-slate-400">TL Notes:</span>{" "}
                        {r.tl_notes || "-"}
                      </p>
                      <p>
                        <span className="text-slate-400">Followed By:</span>{" "}
                        {r.followed_by || "-"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <Link
                        href={`/${viewBase}/view-customer/${r.customer_id}`}
                        className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700"
                      >
                        View
                      </Link>
                      <Link
                        href={`/${viewBase}/view-customer/${r.customer_id}/follow-up`}
                        className="sales-theme-btn inline-flex items-center justify-center rounded-lg px-3.5 py-1.5 text-xs font-semibold"
                      >
                        Follow up
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="border-t border-slate-100 bg-white px-5 py-3 text-xs text-slate-500">
              Showing {filtered.length} of {items.length} TL reports
            </div>
          </>
        )}
      </div>
    </div>
  );
}
