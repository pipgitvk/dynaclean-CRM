"use client";

import { OPEN_INSTALLATION_NOT_REGISTERED_DASHBOARD_CARD } from "@/lib/serviceBeforeInstallationHub";
import { formatSbiNum } from "@/components/ServiceBeforeInstallation/ServiceBeforeInstallationKpiCard";

/** Header KPI — completed installation, warranty not registered. */
export default function OpenInstallationNotRegisteredDashboardCard({
  total,
  loading = false,
  active = false,
  onClick,
}) {
  const card = OPEN_INSTALLATION_NOT_REGISTERED_DASHBOARD_CARD;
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
      aria-label={`${card.title}: ${waiting ? "loading" : formatSbiNum(displayTotal)}. Installation completed, warranty pending.`}
      className={`group relative flex min-h-[7rem] w-full max-w-[7rem] flex-none items-center justify-center overflow-hidden rounded-xl border border-white/30 bg-gradient-to-br from-[#f6bd53] to-[#e78d32] text-white shadow-md shadow-amber-900/15 transition-all duration-200 hover:-translate-y-px hover:shadow-lg ${activeRing}`}
    >
      <div className="relative z-10 flex h-full w-full flex-col items-center justify-center px-2 py-2 text-center">
        <span className="text-[1.85rem] font-extrabold leading-none tabular-nums tracking-tight text-white">
          {waiting ? "…" : formatSbiNum(displayTotal)}
        </span>
        <span className="mt-1 text-[9px] font-bold leading-tight text-white/95">
          Not registered: installed, warranty pending
        </span>
      </div>
    </button>
  );
}
