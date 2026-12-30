"use client";

import Link from "next/link";
import { Sparkles, CalendarClock, AlertTriangle } from "lucide-react";

const CARD_META = [
  {
    key: "fresh",
    title: "Fresh Inquiries",
    subtitle: "Status: New",
    href: "/sales-dashboard/fresh-inquiries",
    icon: Sparkles,
    cardClass: "border-violet-200 bg-violet-50/70 hover:bg-violet-50 hover:shadow-md",
    iconClass: "bg-violet-600 text-white",
    countClass: "text-violet-800",
  },
  {
    key: "today",
    title: "Today Required Follow-up",
    subtitle: "Follow-up due today",
    href: "/sales-dashboard/today-followups",
    icon: CalendarClock,
    cardClass: "border-amber-200 bg-amber-50/70 hover:bg-amber-50 hover:shadow-md",
    iconClass: "bg-amber-500 text-white",
    countClass: "text-amber-800",
  },
  {
    key: "overdue",
    title: "Overdue Follow-ups",
    subtitle: "Due before today",
    href: "/sales-dashboard/overdue-followups",
    icon: AlertTriangle,
    cardClass: "border-red-200 bg-red-50/70 hover:bg-red-50 hover:shadow-md",
    iconClass: "bg-red-600 text-white",
    countClass: "text-red-700",
  },
];

export default function UpcomingEnquirySummaryCards({
  freshCount = 0,
  todayCount = 0,
  overdueCount = 0,
}) {
  const counts = {
    fresh: freshCount,
    today: todayCount,
    overdue: overdueCount,
  };

  return (
    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
      {CARD_META.map((meta) => {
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
                {counts[meta.key]}
              </p>
              <p className="truncate text-xs text-slate-500">
                {meta.subtitle}
              </p>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
