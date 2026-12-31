"use client";

import { useEffect, useState } from "react";
import { Users, Flame, ShoppingBag, MapPin, Video } from "lucide-react";
import SummaryStatCard from "@/components/sales/SummaryStatCard";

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

  useEffect(() => {
    let active = true;
    fetch("/api/sales-dashboard/quick-cards", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json?.success) return;
        setData(json);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="sales-quick-cards-grid">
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

      {/* 2. Hot Leads (Running Order & Repeat Order only) */}
      <SummaryStatCard
        href="/sales-dashboard/hot-leads"
        label="Hot Leads"
        count={data.hot_leads.count}
        suffix={`Run: ${data.hot_leads.running_count} · Rep: ${data.hot_leads.repeat_count}`}
        icon={Flame}
        iconWrapClass="bg-rose-500"
        arrowClass="text-rose-500"
        loading={loading}
        themed
      />

      {/* 3. L1 Orders */}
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

      {/* 4. Upcoming Visits */}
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

      {/* 5. Online Schedule Demo */}
      <SummaryStatCard
        href="/sales-dashboard/demo-registrations"
        label="Online Schedule Demo"
        count={data.online_demos || 0}
        suffix="Pending demos"
        icon={Video}
        iconWrapClass="bg-sky-600"
        arrowClass="text-sky-600"
        loading={loading}
        themed
      />
    </div>
  );
}
