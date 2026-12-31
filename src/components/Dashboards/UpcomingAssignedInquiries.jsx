"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  UserPlus,
  CalendarClock,
  AlertTriangle,
  Repeat2,
} from "lucide-react";

const CARDS = [
  {
    key: "new_assigned",
    title: "New Assigned Enquiries",
    subtitle: "Status: New",
    href: "/sales-dashboard/assigned/new",
    icon: UserPlus,
    cardClass: "border-violet-200 bg-violet-50/70 hover:bg-violet-50 hover:shadow-md",
    iconClass: "bg-violet-600 text-white",
    countClass: "text-violet-800",
  },
  {
    key: "due_today",
    title: "Follow-up Due Today",
    subtitle: "Assigned due today",
    href: "/sales-dashboard/assigned/due-today",
    icon: CalendarClock,
    cardClass: "border-amber-200 bg-amber-50/70 hover:bg-amber-50 hover:shadow-md",
    iconClass: "bg-amber-500 text-white",
    countClass: "text-amber-800",
  },
  {
    key: "overdue",
    title: "Overdue Assigned Follow-ups",
    subtitle: "Due before today",
    href: "/sales-dashboard/assigned/overdue",
    icon: AlertTriangle,
    cardClass: "border-red-200 bg-red-50/70 hover:bg-red-50 hover:shadow-md",
    iconClass: "bg-red-600 text-white",
    countClass: "text-red-700",
  },
  {
    key: "reassigned",
    title: "Total Re-assigned Enquiries",
    subtitle: "Assigned to you",
    href: "/sales-dashboard/assigned/reassigned",
    icon: Repeat2,
    cardClass: "border-teal-200 bg-teal-50/70 hover:bg-teal-50 hover:shadow-md",
    iconClass: "bg-teal-600 text-white",
    countClass: "text-teal-800",
  },
];

export default function UpcomingAssignedInquiries() {
  const [counts, setCounts] = useState({
    new_assigned: 0,
    due_today: 0,
    overdue: 0,
    reassigned: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/sales-dashboard/assigned-inquiries?countsOnly=1", {
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.counts) return;
        setCounts(data.counts);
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
    <div className="space-y-3">
      <h2 className="sales-theme-accent-text text-lg font-bold">
        Upcoming Assigned Enquiries
      </h2>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {CARDS.map((meta) => {
          const Icon = meta.icon;
          return (
            <Link
              key={meta.key}
              href={meta.href}
              className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition shadow-sm ${meta.cardClass}`}
            >
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${meta.iconClass}`}
              >
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-700">
                  {meta.title}
                </p>
                <p
                  className={`text-3xl font-extrabold leading-tight tabular-nums ${meta.countClass}`}
                >
                  {loading ? "…" : counts[meta.key]}
                </p>
                <p className="truncate text-xs text-slate-500">
                  {meta.subtitle}
                </p>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
