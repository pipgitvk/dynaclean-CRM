"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";

export default function SummaryStatCard({
  href,
  label,
  count,
  suffix,
  icon: Icon,
  iconWrapClass,
  arrowClass,
  loading,
  themed = false,
}) {
  if (loading) {
    return (
      <div className="flex min-h-[88px] flex-1 animate-pulse items-center gap-3 rounded-xl border border-slate-100 bg-white p-4 shadow-sm">
        <div className="h-11 w-11 shrink-0 rounded-xl bg-slate-100" />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="h-3 w-24 rounded bg-slate-100" />
          <div className="h-7 w-14 rounded bg-slate-100" />
          <div className="h-2.5 w-16 rounded bg-slate-100" />
        </div>
        <div className="h-4 w-4 shrink-0 rounded bg-slate-100" />
      </div>
    );
  }

  return (
    <Link
      href={href}
      className={
        themed
          ? "sales-theme-card group relative overflow-hidden flex min-h-[88px] min-w-0 flex-1 items-center gap-3 rounded-xl border p-4 shadow-[0_4px_6px_-1px_rgba(0,0,0,0.06),0_2px_4px_-2px_rgba(0,0,0,0.04)] transition hover:shadow-md min-[1671px]:min-h-[76px] min-[1671px]:gap-2 min-[1671px]:p-2.5"
          : "group flex min-h-[88px] min-w-0 flex-1 items-center gap-3 rounded-xl border border-slate-100 bg-white p-4 shadow-[0_4px_6px_-1px_rgba(0,0,0,0.08),0_2px_4px_-2px_rgba(0,0,0,0.05)] transition hover:border-slate-200 hover:shadow-md"
      }
    >
      <div
        className={`relative grid h-11 w-11 shrink-0 place-items-center rounded-xl ${iconWrapClass} ${themed ? "min-[1671px]:h-9 min-[1671px]:w-9" : ""
          }`}
      >
        {Icon && <Icon size={20} strokeWidth={2} className={`text-white ${themed ? "min-[1671px]:h-4 min-[1671px]:w-4" : ""}`} />}
      </div>

      <div className="relative min-w-0 flex-1">
        <p
          className={`truncate text-sm ${
            themed
              ? "font-bold text-slate-700 min-[1671px]:text-xs"
              : "font-medium text-slate-600"
          }`}
        >
          {label}
        </p>
        <p
          className={`text-2xl leading-tight tabular-nums text-slate-900 ${
            themed
              ? "font-extrabold min-[1671px]:text-xl"
              : "font-bold"
          }`}
        >
          {count}
        </p>
        {suffix ? (
          <p
            className={`truncate text-xs ${
              themed
                ? "font-semibold text-slate-500 min-[1671px]:text-[10px]"
                : "text-slate-400"
            }`}
          >
            {suffix}
          </p>
        ) : null}
      </div>

      <ArrowRight
        size={18}
        strokeWidth={2}
        className={`relative shrink-0 transition group-hover:translate-x-0.5 ${arrowClass} ${themed ? "min-[1671px]:h-3.5 min-[1671px]:w-3.5" : ""
          }`}
      />
    </Link>
  );
}
