"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Flame, Repeat, RotateCcw } from "lucide-react";
import { formatCrmDatetimeForISTDisplay } from "@/lib/timezone";

export default function HotLeadsTable({ items = [], isExactSales = false }) {
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState("all"); // all | running | repeat

  const viewBase = isExactSales ? "sales-dashboard" : "user-dashboard";

  const counts = useMemo(() => {
    let running = 0;
    let repeat = 0;
    for (const item of items) {
      if (item.is_running) running += 1;
      if (item.is_repeat) repeat += 1;
    }
    return { running, repeat };
  }, [items]);

  const toggleTab = (tab) => {
    setActiveTab((prev) => (prev === tab ? "all" : tab));
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((r) => {
      if (activeTab === "running" && !r.is_running) return false;
      if (activeTab === "repeat" && !r.is_repeat) return false;
      if (q) {
        const idMatch = String(r.customer_id ?? "").toLowerCase().includes(q);
        const phoneMatch = String(r.phone ?? "").toLowerCase().includes(q);
        if (!idMatch && !phoneMatch) return false;
      }
      return true;
    });
  }, [items, activeTab, search]);

  const hasFilters = Boolean(search.trim() || activeTab !== "all");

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
              Hot Leads
            </h1>
            <p className="mt-0.5 text-sm text-white/80">
              Running Order &amp; Repeat Order • {filtered.length}{" "}
              {filtered.length === 1 ? "lead" : "leads"}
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

      {/* Clickable Summary Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => toggleTab("running")}
          className={`flex items-center gap-4 rounded-xl border p-4 text-left shadow-sm transition hover:shadow-md cursor-pointer ${
            activeTab === "running"
              ? "border-amber-500 bg-amber-50 ring-2 ring-amber-200"
              : "border-amber-200 bg-amber-50/50 hover:border-amber-400"
          }`}
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-sm">
            <Flame className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-700">Running Order</p>
            <p className="text-3xl font-bold leading-tight text-amber-800 tabular-nums">
              {counts.running}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Customers with Running Order tag
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => toggleTab("repeat")}
          className={`flex items-center gap-4 rounded-xl border p-4 text-left shadow-sm transition hover:shadow-md cursor-pointer ${
            activeTab === "repeat"
              ? "border-emerald-500 bg-emerald-50 ring-2 ring-emerald-200"
              : "border-emerald-200 bg-emerald-50/50 hover:border-emerald-400"
          }`}
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
            <Repeat className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-700">Repeat Order</p>
            <p className="text-3xl font-bold leading-tight text-emerald-700 tabular-nums">
              {counts.repeat}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Customers with Repeat Order tag
            </p>
          </div>
        </button>
      </div>

      {hasFilters && (
        <div>
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setActiveTab("all");
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-50 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset filters
          </button>
        </div>
      )}

      {/* Full-width Table */}
      <div className="sales-theme-table-shell overflow-hidden rounded-2xl border bg-white shadow-sm">
        {filtered.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-500">
            No Running Order or Repeat Order leads found.
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-white text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Customer</th>
                    <th className="px-5 py-3.5">Tags</th>
                    <th className="px-5 py-3.5 whitespace-nowrap">Status</th>
                    <th className="px-5 py-3.5 whitespace-nowrap">Stage</th>
                    <th className="px-5 py-3.5 whitespace-nowrap">
                      Followed Date
                    </th>
                    <th className="px-5 py-3.5 whitespace-nowrap">
                      Next Follow-up Date
                    </th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((r) => {
                    const tags = String(r.multi_tag || "")
                      .split(",")
                      .map((t) => t.trim())
                      .filter(Boolean);
                    return (
                      <tr
                        key={r.customer_id}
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
                          {r.email && String(r.email).trim() && (
                            <div className="text-xs text-slate-400">
                              {r.email}
                            </div>
                          )}
                          {r.company && String(r.company).trim() && (
                            <div className="text-xs text-slate-500">
                              {r.company}
                            </div>
                          )}
                        </td>
                        <td className="px-5 py-4 align-middle">
                          <div className="flex flex-wrap gap-1 max-w-[240px]">
                            {tags.map((t, idx) => {
                              const low = t.toLowerCase();
                              const cls = low.includes("running order")
                                ? "bg-amber-100 text-amber-800"
                                : low.includes("repeat order")
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-indigo-50 text-indigo-800";
                              return (
                                <span
                                  key={`${r.customer_id}-tag-${idx}`}
                                  className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${cls}`}
                                >
                                  {t}
                                </span>
                              );
                            })}
                          </div>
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
                        <td className="px-5 py-4 align-middle whitespace-nowrap text-slate-700">
                          {r.stage || "-"}
                        </td>
                        <td className="px-5 py-4 align-middle whitespace-nowrap text-slate-700">
                          {r.followed_date
                            ? formatCrmDatetimeForISTDisplay(
                                r.followed_date,
                                "DD MMM YYYY, hh:mm A"
                              ) || "-"
                            : "-"}
                        </td>
                        <td className="px-5 py-4 align-middle whitespace-nowrap text-slate-700">
                          {r.next_followup_date
                            ? formatCrmDatetimeForISTDisplay(
                                r.next_followup_date,
                                "DD MMM YYYY, hh:mm A"
                              ) || "-"
                            : "-"}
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
              {filtered.map((r) => (
                <div key={r.customer_id} className="space-y-2.5 p-4 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900">{r.name}</p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {r.phone ? `${r.phone} · ` : ""}
                        <span className="font-semibold text-slate-800">
                          ID {r.customer_id}
                        </span>
                      </p>
                      {r.email && String(r.email).trim() && (
                        <p className="text-xs text-slate-400">{r.email}</p>
                      )}
                    </div>
                    <div className="flex flex-wrap justify-end gap-1 shrink-0">
                      {r.is_running && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                          Running
                        </span>
                      )}
                      {r.is_repeat && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          Repeat
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="space-y-1 text-xs text-slate-600">
                    <p>
                      <span className="text-slate-400">Status:</span>{" "}
                      {r.status || "-"} ·{" "}
                      <span className="text-slate-400">Stage:</span>{" "}
                      {r.stage || "-"}
                    </p>
                    <p>
                      <span className="text-slate-400">Followed Date:</span>{" "}
                      <span className="text-slate-800">
                        {r.followed_date
                          ? formatCrmDatetimeForISTDisplay(
                              r.followed_date,
                              "DD MMM YYYY, hh:mm A"
                            ) || "-"
                          : "-"}
                      </span>
                    </p>
                    <p>
                      <span className="text-slate-400">Next Follow-up:</span>{" "}
                      <span className="text-slate-800">
                        {r.next_followup_date
                          ? formatCrmDatetimeForISTDisplay(
                              r.next_followup_date,
                              "DD MMM YYYY, hh:mm A"
                            ) || "-"
                          : "-"}
                      </span>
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
              ))}
            </div>

            <div className="border-t border-slate-100 bg-white px-5 py-3 text-xs text-slate-500">
              Showing {filtered.length} of {items.length} hot leads
            </div>
          </>
        )}
      </div>
    </div>
  );
}
