"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Users,
  Flame,
  ShoppingBag,
  BarChart3,
  MapPin,
  Video,
  ArrowRight,
  X,
  Phone,
  Building2,
  Search,
} from "lucide-react";
import SummaryStatCard from "@/components/sales/SummaryStatCard";
import TodaysReportingButton from "@/components/TodaysReportingButton";
import TodayReportButton from "@/components/TodayReportButton";

export default function SalesQuickActionCards() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({
    total_customers: 0,
    hot_leads: { count: 0, running_count: 0, repeat_count: 0, items: [] },
    l1_orders: { total: 0, won: 0 },
    lead_report: { total: 0, today: 0 },
    upcoming_visits: 0,
    online_demos: 0,
  });
  const [hotModalOpen, setHotModalOpen] = useState(false);
  const [hotFilter, setHotFilter] = useState("all"); // all | running | repeat
  const [hotSearch, setHotSearch] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/sales-dashboard/quick-cards", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json?.success) return;
        setData(json);
      })
      .catch(() => { })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredHotItems = useMemo(() => {
    const items = data.hot_leads?.items || [];
    const q = hotSearch.trim().toLowerCase();
    return items.filter((item) => {
      if (hotFilter === "running" && !item.is_running) return false;
      if (hotFilter === "repeat" && !item.is_repeat) return false;
      if (!q) return true;
      return (
        String(item.name || "").toLowerCase().includes(q) ||
        String(item.company || "").toLowerCase().includes(q) ||
        String(item.phone || "").toLowerCase().includes(q) ||
        String(item.multi_tag || "").toLowerCase().includes(q)
      );
    });
  }, [data.hot_leads?.items, hotFilter, hotSearch]);

  return (
    <>
      <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* 1. View Customers */}
        <SummaryStatCard
          href="/sales-dashboard/customers"
          label="View Customers"
          count={data.total_customers}
          suffix="Total"
          icon={Users}
          iconWrapClass="bg-blue-600"
          arrowClass="text-blue-600"
          loading={loading}
          themed
        />

        {/* 2. TL Report */}
        <TodaysReportingButton variant="sales" themed />

        {/* 3. Today's Report */}
        <TodayReportButton variant="sales" themed />

        {/* 4. Hot Leads (Running Order & Repeat Order only) */}
        {loading ? (
          <div className="flex min-h-[88px] flex-1 animate-pulse items-center gap-3 rounded-xl border border-slate-100 bg-white p-4 shadow-sm">
            <div className="h-11 w-11 shrink-0 rounded-xl bg-slate-100" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="h-3 w-24 rounded bg-slate-100" />
              <div className="h-7 w-14 rounded bg-slate-100" />
              <div className="h-2.5 w-20 rounded bg-slate-100" />
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setHotFilter("all");
              setHotSearch("");
              setHotModalOpen(true);
            }}
            className="sales-theme-card group relative overflow-hidden flex min-h-[88px] min-w-0 flex-1 items-center gap-3 rounded-xl border p-4 text-left shadow-[0_4px_6px_-1px_rgba(0,0,0,0.06),0_2px_4px_-2px_rgba(0,0,0,0.04)] transition hover:shadow-md"
          >
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-rose-500">
              <Flame size={20} strokeWidth={2} className="text-white" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-slate-600">
                Hot Leads
              </p>
              <p className="text-2xl font-bold leading-tight tabular-nums text-slate-900">
                {data.hot_leads.count}
              </p>
              <p className="truncate text-[11px] text-slate-400">
                Run: {data.hot_leads.running_count} · Rep:{" "}
                {data.hot_leads.repeat_count}
              </p>
            </div>
            <ArrowRight
              size={18}
              strokeWidth={2}
              className="shrink-0 text-rose-500 transition group-hover:translate-x-0.5"
            />
          </button>
        )}

        {/* 5. L1 Orders */}
        <SummaryStatCard
          href="/sales-dashboard/l1-links"
          label="L1 Orders"
          count={data.l1_orders.total}
          suffix={`Won: ${data.l1_orders.won}`}
          icon={ShoppingBag}
          iconWrapClass="bg-emerald-600"
          arrowClass="text-emerald-600"
          loading={loading}
          themed
        />

        {/* 6. Lead Report */}
        <SummaryStatCard
          href="/sales-dashboard/lead-reports"
          label="Lead Report"
          count={data.lead_report.total}
          suffix={`Today: ${data.lead_report.today}`}
          icon={BarChart3}
          iconWrapClass="bg-indigo-600"
          arrowClass="text-indigo-600"
          loading={loading}
          themed
        />

        {/* 7. Upcoming Visits */}
        <SummaryStatCard
          href="/sales-dashboard/schedule-visits"
          label="Upcoming Visits"
          count={data.upcoming_visits || 0}
          suffix="Scheduled"
          icon={MapPin}
          iconWrapClass="bg-teal-600"
          arrowClass="text-teal-600"
          loading={loading}
          themed
        />

        {/* 8. Online Demo Scheduled */}
        <SummaryStatCard
          href="/sales-dashboard/demo-registrations"
          label="Online Demo Scheduled"
          count={data.online_demos || 0}
          suffix="Pending demos"
          icon={Video}
          iconWrapClass="bg-sky-600"
          arrowClass="text-sky-600"
          loading={loading}
          themed
        />
      </div>

      {/* Hot Leads Modal (Running Order & Repeat Order only) */}
      {hotModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4"
          onClick={() => setHotModalOpen(false)}
        >
          <div
            className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 bg-rose-600 px-5 py-3.5 text-white">
              <div className="flex items-center gap-2 min-w-0">
                <Flame className="h-5 w-5 shrink-0" />
                <div className="min-w-0">
                  <h3 className="truncate text-base font-bold">
                    Hot Leads (Running &amp; Repeat Order)
                  </h3>
                  <p className="text-[11px] text-white/85">
                    Total: {data.hot_leads.count} • Running Order:{" "}
                    {data.hot_leads.running_count} • Repeat Order:{" "}
                    {data.hot_leads.repeat_count}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHotModalOpen(false)}
                className="rounded-lg p-1 text-white/80 hover:bg-white/15 hover:text-white"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex flex-col gap-2.5 border-b bg-slate-50 p-3.5 sm:flex-row sm:items-center">
              <div className="relative flex-1 min-w-0">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={hotSearch}
                  onChange={(e) => setHotSearch(e.target.value)}
                  placeholder="Search name, company, phone..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-rose-300"
                />
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {[
                  { id: "all", label: `All (${data.hot_leads.count})` },
                  {
                    id: "running",
                    label: `Running (${data.hot_leads.running_count})`,
                  },
                  {
                    id: "repeat",
                    label: `Repeat (${data.hot_leads.repeat_count})`,
                  },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setHotFilter(tab.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${hotFilter === tab.id
                      ? "bg-rose-600 text-white"
                      : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                      }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5">
              {filteredHotItems.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-500">
                  No Running Order or Repeat Order leads found.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {filteredHotItems.map((item) => (
                    <div
                      key={item.customer_id}
                      className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-slate-900">
                            {item.name}
                          </p>
                          {item.company && (
                            <p className="flex items-center gap-1 truncate text-xs text-slate-500 mt-0.5">
                              <Building2 className="h-3 w-3 shrink-0" />
                              {item.company}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-wrap justify-end gap-1 shrink-0">
                          {item.is_running && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                              Running Order
                            </span>
                          )}
                          {item.is_repeat && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                              Repeat Order
                            </span>
                          )}
                        </div>
                      </div>

                      {item.phone && (
                        <p className="flex items-center gap-1.5 text-xs text-slate-600">
                          <Phone className="h-3 w-3 text-slate-400" />
                          {item.phone}
                        </p>
                      )}

                      <div className="mt-1 flex gap-2">
                        <Link
                          href={`/user-dashboard/view-customer/${item.customer_id}`}
                          className="flex-1 rounded-lg border border-slate-200 py-1.5 text-center text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          View
                        </Link>
                        <Link
                          href={`/user-dashboard/view-customer/${item.customer_id}/follow-up`}
                          className="flex-1 rounded-lg bg-rose-600 py-1.5 text-center text-xs font-semibold text-white hover:bg-rose-700"
                        >
                          Follow Up
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
