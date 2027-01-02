"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { UserPlus } from "lucide-react";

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
    <div className="flex h-full flex-col space-y-3">
      <h2 className="sales-theme-accent-text text-lg font-bold">
        Upcoming Assigned Enquiries
      </h2>

      <div className="flex flex-1 flex-col justify-center gap-2.5">
        {/* Top Row: New Assigned Enquiries & Follow-up Due Today */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <Link
            href="/sales-dashboard/assigned/new"
            className="group relative flex flex-col items-center justify-center overflow-hidden rounded-2xl px-4 py-3 text-center text-white shadow-md transition hover:shadow-lg"
            style={{
              background:
                "linear-gradient(125deg, color-mix(in srgb, var(--st-accent, #0d9488) 38%, #07191f) 0%, color-mix(in srgb, var(--st-accent, #0d9488) 76%, #0f172a) 55%, var(--st-accent, #0d9488) 100%)",
            }}
          >
            <span
              aria-hidden
              className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full border-[16px] border-white/10"
            />
            <span
              aria-hidden
              className="pointer-events-none absolute -left-8 -bottom-8 h-24 w-24 rounded-full bg-white/5"
            />

            <div className="relative z-10 flex items-center gap-2 text-xs font-bold text-white/95">
              <span
                className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/25 bg-white/15 text-white"
                aria-hidden
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-amber-400/35" />
              </span>
              New Assigned Enquiries
            </div>
            <p className="relative z-10 my-0.5 text-3xl font-black leading-tight tabular-nums text-white">
              {loading ? "…" : counts.new_assigned}
            </p>
            <p className="relative z-10 text-[11px] font-semibold text-white/80">
              Status: New
            </p>
          </Link>

          <Link
            href="/sales-dashboard/assigned/due-today"
            className="group flex flex-col items-center justify-center rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-center shadow-xs transition hover:border-amber-300 hover:bg-amber-100/70 hover:shadow-sm"
          >
            <p className="text-xs font-bold text-slate-700">
              Follow-up Due Today
            </p>
            <p className="my-0.5 text-3xl font-black leading-tight tabular-nums text-amber-800">
              {loading ? "…" : counts.due_today}
            </p>
            <p className="text-[11px] font-semibold text-slate-600">
              Assigned due today
            </p>
          </Link>
        </div>

        {/* Bottom Row: Overdue Assigned Follow-ups & Total Re-assigned Enquiries */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <Link
            href="/sales-dashboard/assigned/overdue"
            className="group flex flex-col items-center justify-center rounded-2xl border border-red-300 bg-red-100/90 px-4 py-3 text-center shadow-xs transition hover:border-red-400 hover:bg-red-200/70 hover:shadow-sm"
          >
            <p className="text-xs font-bold text-slate-700">
              Overdue Assigned Follow-ups
            </p>
            <p className="my-0.5 text-3xl font-black leading-tight tabular-nums text-red-900">
              {loading ? "…" : counts.overdue}
            </p>
            <p className="text-[11px] font-semibold text-slate-700">
              Due before today
            </p>
          </Link>

          <Link
            href="/sales-dashboard/assigned/reassigned"
            className="group flex flex-col items-center justify-center rounded-2xl border border-teal-200 bg-teal-50/80 px-4 py-3 text-center shadow-xs transition hover:border-teal-300 hover:bg-teal-100/70 hover:shadow-sm"
          >
            <p className="text-xs font-bold text-slate-700">
              Total Re-assigned Enquiries
            </p>
            <p className="my-0.5 text-3xl font-black leading-tight tabular-nums text-teal-800">
              {loading ? "…" : counts.reassigned}
            </p>
            <p className="text-[11px] font-semibold text-slate-600">
              Assigned to you
            </p>
          </Link>
        </div>
      </div>
    </div>
  );
}
