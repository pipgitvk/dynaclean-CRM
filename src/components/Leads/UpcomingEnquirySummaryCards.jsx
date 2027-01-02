"use client";

import Link from "next/link";

export default function UpcomingEnquirySummaryCards({
  freshCount = 0,
  todayCount = 0,
  overdueCount = 0,
}) {
  return (
    <div className="flex flex-1 flex-col justify-center gap-2.5">
      {/* Top Row: Fresh Inquiries & Today Required Follow-up side by side */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <Link
          href="/sales-dashboard/fresh-inquiries"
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
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full shadow-inner"
              style={{
                backgroundColor:
                  "color-mix(in srgb, var(--st-accent, #0d9488) 28%, #e2fdf6)",
                color:
                  "color-mix(in srgb, var(--st-accent, #0d9488) 32%, #07191f)",
              }}
              aria-hidden
            >
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current">
                <path d="M12 2L14.8 9.2L22 12L14.8 14.8L12 22L9.2 14.8L2 12L9.2 9.2L12 2Z" />
              </svg>
            </span>
            Fresh Inquiries
          </div>
          <p className="relative z-10 my-0.5 text-3xl font-black leading-tight tabular-nums text-white">
            {freshCount}
          </p>
          <p className="relative z-10 text-[11px] font-semibold text-white/80">
            Status: New
          </p>
        </Link>

        <Link
          href="/sales-dashboard/today-followups"
          className="group flex flex-col items-center justify-center rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-center shadow-xs transition hover:border-amber-300 hover:bg-amber-100/70 hover:shadow-sm"
        >
          <p className="text-xs font-bold text-slate-700">
            Today Required Follow-up
          </p>
          <p className="my-0.5 text-3xl font-black leading-tight tabular-nums text-amber-800">
            {todayCount}
          </p>
          <p className="text-[11px] font-semibold text-slate-600">
            Follow-up due today
          </p>
        </Link>
      </div>

      {/* Bottom Centered Card: Overdue Follow-ups */}
      <Link
        href="/sales-dashboard/overdue-followups"
        className="group mx-auto flex w-full flex-col items-center justify-center rounded-2xl border border-red-300 bg-red-100/90 px-4 py-3 text-center shadow-xs transition hover:border-red-400 hover:bg-red-200/70 hover:shadow-sm sm:w-[calc(50%-0.375rem)]"
      >
        <p className="text-xs font-bold text-slate-700">Overdue Follow-ups</p>
        <p className="my-0.5 text-3xl font-black leading-tight tabular-nums text-red-900">
          {overdueCount}
        </p>
        <p className="text-[11px] font-semibold text-slate-700">
          Due before today
        </p>
      </Link>
    </div>
  );
}
