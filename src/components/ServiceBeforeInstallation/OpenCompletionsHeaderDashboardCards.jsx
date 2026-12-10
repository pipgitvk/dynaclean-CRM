"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, MessageCircle, Siren, Users } from "lucide-react";
import { OPEN_COMPLETIONS_COMPLAINT_KPI_CARDS } from "@/lib/serviceBeforeInstallationHub";
import {
  formatSbiNum,
  SbiCardWave,
} from "@/components/ServiceBeforeInstallation/ServiceBeforeInstallationKpiCard";
import RegisterComplaintSearchModal from "@/components/ServiceBeforeInstallation/RegisterComplaintSearchModal";

function ThirdPartyEngineersHeaderCard({ dashboardBase = "admin-dashboard" }) {
  return (
    <Link
      href={`/${dashboardBase}/third-party-engineers`}
      className="relative flex min-h-[6.5rem] min-w-0 flex-1 basis-0 items-stretch overflow-hidden rounded-2xl border border-violet-200/60 bg-gradient-to-br from-violet-100 via-violet-50 to-white text-left shadow-sm transition-all duration-200 hover:-translate-y-px hover:from-violet-200 hover:shadow-md sm:max-w-[19rem] sm:flex-none sm:basis-auto sm:min-w-[14rem]"
    >
      <div
        className="absolute -left-8 -top-8 h-20 w-20 rounded-full bg-violet-400/25 opacity-80 blur-2xl"
        aria-hidden
      />
      <div className="relative z-10 flex w-full items-center gap-3 px-4 py-4">
        <div className="shrink-0 rounded-xl bg-gradient-to-br from-violet-600 to-indigo-700 p-2.5 text-white shadow-lg shadow-black/10">
          <Users className="h-5 w-5" strokeWidth={2.25} aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-bold leading-snug text-slate-900">
            Third Party Engineers
          </h2>
          <p className="mt-0.5 line-clamp-2 text-[11px] font-medium leading-snug text-violet-800/80 sm:text-xs">
            View &amp; manage engineers
          </p>
        </div>
      </div>
    </Link>
  );
}

function OpenCompletionsRegisterComplaintCard({ onOpen }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="relative flex min-h-[6.5rem] min-w-0 flex-1 basis-0 items-stretch overflow-hidden rounded-2xl border border-red-200/50 bg-gradient-to-br from-red-100 via-rose-50 to-white text-left shadow-sm transition-all duration-200 hover:-translate-y-px hover:from-red-200 hover:shadow-md sm:max-w-[19rem] sm:flex-none sm:basis-auto sm:min-w-[14rem]"
    >
      <div
        className="absolute -left-8 -top-8 h-20 w-20 rounded-full bg-red-400/25 opacity-80 blur-2xl"
        aria-hidden
      />
      <div className="relative z-10 flex w-full items-center gap-3 px-4 py-4">
        <div className="shrink-0 rounded-xl bg-gradient-to-br from-red-600 to-rose-700 p-2.5 text-white shadow-lg shadow-black/10">
          <Siren className="h-5 w-5" strokeWidth={2.25} aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-bold leading-snug text-slate-900">
            Register complaint
          </h2>
          <p className="mt-0.5 line-clamp-2 text-[11px] font-medium leading-snug text-red-800/80 sm:text-xs">
            Search by customer ID, mobile, serial, company
          </p>
        </div>
      </div>
    </button>
  );
}

const HEADER_CARDS = [
  {
    id: "oc-pending-48h",
    bucket: "pending_over_48h_no_plan",
    Icon: AlertTriangle,
    title: "No Follow-up > 48h",
    subtitleClass: "text-rose-700/90",
    activeRing: "ring-2 ring-rose-500/75 ring-offset-2 ring-offset-rose-50/60",
    waveId: "sbi-wave-oc-no-followup-header",
  },
  {
    id: "oc-google-feedback",
    bucket: "google_feedback",
    Icon: MessageCircle,
    title: "Google Feedback",
    subtitleClass: "text-sky-700/90",
    activeRing: "ring-2 ring-sky-500/75 ring-offset-2 ring-offset-sky-50/60",
    waveId: "sbi-wave-oc-google-feedback-header",
  },
];

function OpenCompletionsHeaderMiniCard({
  def,
  card,
  total,
  loading,
  active,
  onClick,
}) {
  const numericTotal = Number(total);
  const hasNumber = total != null && total !== "" && Number.isFinite(numericTotal);
  const waiting = !hasNumber || (Boolean(loading) && !(numericTotal > 0));
  const displayTotal = hasNumber ? numericTotal : 0;
  const Icon = def.Icon;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`group relative flex min-h-[6.5rem] min-w-0 flex-1 basis-0 items-stretch overflow-hidden rounded-2xl border text-left transition-all duration-200 hover:-translate-y-px hover:shadow-md sm:max-w-[19rem] sm:flex-none sm:basis-auto sm:min-w-[14rem] ${card.surface} ${
        active ? def.activeRing : ""
      }`}
    >
      <div
        className={`absolute -left-8 -top-8 h-20 w-20 rounded-full opacity-80 blur-2xl ${card.glow}`}
        aria-hidden
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/40 via-transparent to-white/20" aria-hidden />
      <div className="relative z-10 flex w-full items-center gap-3 px-4 py-4">
        <div
          className={`shrink-0 rounded-xl p-2.5 text-white shadow-lg shadow-black/10 ${card.iconSurface}`}
        >
          <Icon className="h-5 w-5" strokeWidth={2.25} aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-bold leading-snug text-slate-900">
            {def.title}
          </h2>
          <p
            className={`mt-0.5 line-clamp-2 text-[11px] font-medium leading-snug text-slate-500 sm:text-xs ${def.subtitleClass}`}
          >
            {card.subtitle}
          </p>
          <div className="mt-1">
            <span className="text-2xl font-bold tabular-nums leading-none tracking-tight text-slate-900 sm:text-[1.875rem]">
              {waiting ? "…" : formatSbiNum(displayTotal)}
            </span>
          </div>
        </div>
      </div>
      <div className="pointer-events-none absolute bottom-0 left-0 h-10 w-full overflow-hidden opacity-70">
        <SbiCardWave color={card.chartColor} gradientId={def.waveId} />
      </div>
    </button>
  );
}

export default function OpenCompletionsHeaderDashboardCards({
  totals = {},
  loading = false,
  activeBucket = "",
  onSelect,
  dashboardBase = "admin-dashboard",
  userRole = "",
  onWarrantyAction,
  onMachineHistory,
  onServiceHistory,
  ProductFollowupIcons,
}) {
  const active = String(activeBucket || "").trim();
  const [registerComplaintOpen, setRegisterComplaintOpen] = useState(false);

  return (
  <>
    <div className="flex w-full min-w-0 flex-row flex-wrap items-stretch gap-3">
      <ThirdPartyEngineersHeaderCard dashboardBase={dashboardBase} />
      <OpenCompletionsRegisterComplaintCard
        onOpen={() => setRegisterComplaintOpen(true)}
      />
      {HEADER_CARDS.map((def) => {
        const card = OPEN_COMPLETIONS_COMPLAINT_KPI_CARDS.find((c) => c.id === def.id);
        if (!card) return null;
        return (
          <OpenCompletionsHeaderMiniCard
            key={def.id}
            def={def}
            card={card}
            total={totals[card.field]}
            loading={loading}
            active={active === def.bucket}
            onClick={() => onSelect?.(def.bucket)}
          />
        );
      })}
    </div>
    <RegisterComplaintSearchModal
      open={registerComplaintOpen}
      onClose={() => setRegisterComplaintOpen(false)}
      dashboardBase={dashboardBase}
      userRole={userRole}
      onWarrantyAction={onWarrantyAction}
      onMachineHistory={onMachineHistory}
      onServiceHistory={onServiceHistory}
      ProductFollowupIcons={ProductFollowupIcons}
    />
  </>
  );
}