"use client";

import { OPEN_INSTALLATION_OVERDUE_DASHBOARD_CARD } from "@/lib/serviceBeforeInstallationHub";
import { formatSbiNum } from "@/components/ServiceBeforeInstallation/ServiceBeforeInstallationKpiCard";

/** Compact header KPI — same layout as Leads Manage meta_leads card. */
export default function OpenInstallationOverdueDashboardCard({
  total,
  loading = false,
  active = false,
  onClick,
}) {
  const card = OPEN_INSTALLATION_OVERDUE_DASHBOARD_CARD;
  const numericTotal = Number(total);
  const hasNumber = total != null && total !== "" && Number.isFinite(numericTotal);
  const waiting = !hasNumber || (Boolean(loading) && !(numericTotal > 0));
  const displayTotal = hasNumber ? numericTotal : 0;

  const activeRing = active
    ? "ring-2 ring-rose-500/75 ring-offset-2 ring-offset-rose-50/60"
    : "";

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={`${card.title}: ${waiting ? "loading" : formatSbiNum(displayTotal)}. Delivered 2 or more days ago with no follow-up.`}
      className={`group relative flex min-h-[7rem] w-full max-w-[7rem] flex-none items-center justify-center overflow-hidden rounded-xl border border-white/30 bg-gradient-to-br from-[#e96e79] to-[#bd3e51] text-white shadow-md shadow-rose-900/15 transition-all duration-200 hover:-translate-y-px hover:shadow-lg ${activeRing}`}
    >
      <div className="relative z-10 flex h-full w-full flex-col items-center justify-center px-2 py-2 text-center">
        <span className="text-[1.85rem] font-extrabold leading-none tabular-nums tracking-tight text-white">
          {waiting ? "…" : formatSbiNum(displayTotal)}
        </span>
        <span className="mt-1 text-[9px] font-bold leading-tight text-white/95">
          Overdue: delivered 2+ days ago, no follow-up
        </span>
      </div>
    </button>
  );
}
