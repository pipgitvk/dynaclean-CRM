"use client";

import Link from "next/link";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  MessageCircle,
  MessageCircleOff,
  FileWarning,
  Package,
  PackageCheck,
  ReceiptIndianRupee,
  Truck,
  Shield,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Users,
  Wrench,
} from "lucide-react";
import { Area, AreaChart } from "recharts";

export const SBI_CARD_ICONS = {
  "total-registered": Package,
  "registered-installation-pending": Clock,
  "registered-installation-completed": CheckCircle2,
  "open-installation-delivered-pending": PackageCheck,
  "open-installation-overdue-delayed": AlertTriangle,
  "open-installation-delivery-pending": Truck,
  "open-installation-planned": CalendarClock,
  "open-installation-completed": CheckCircle2,
  "open-installation-feedback-collected": MessageCircle,
  "open-installation-no-feedback": MessageCircleOff,
  "open-installation": Wrench,
  "open-completions": ClipboardList,
  "oc-total-registered": ClipboardList,
  "oc-pending": Clock,
  "oc-planned": CalendarClock,
  "oc-completed": CheckCircle2,
  "oc-pending-customer": Users,
  "oc-pending-spares": Package,
  "oc-pending-48h": AlertTriangle,
  "oc-google-feedback": MessageCircle,
  "aw-active": ShieldCheck,
  "aw-expiring-30": CalendarClock,
  "aw-expired": Clock,
  "aa-active": Shield,
  "aa-expiring-30": CalendarClock,
  "aa-expired": Clock,
  "overdue-delayed-installation": AlertTriangle,
  "active-warranty": ShieldCheck,
  "due-warranty-expiry": CalendarClock,
  "active-amc": Shield,
  "due-amc-expiring": CalendarClock,
  "expense-approval-dashboard": ReceiptIndianRupee,
  "machine-followup": MessageCircle,
  "machine-followup-no-followup-15d": AlertTriangle,
  "isr-followup-engineer": MessageCircle,
  "isr-reschedule": CalendarClock,
  "isr-not-completed": AlertTriangle,
  "isr-accepted": CheckCircle2,
  "isr-pending-spares": Package,
  "incomplete-service-reports": FileWarning,
};

export const SBI_SPARK_SEED = {
  "total-registered": 3,
  "registered-installation-pending": 6,
  "registered-installation-completed": 9,
  "open-installation-delivered-pending": 4,
  "open-installation-overdue-delayed": 11,
  "open-installation-delivery-pending": 8,
  "open-installation-completed": 12,
  "open-installation-feedback-collected": 15,
  "open-installation-no-feedback": 15,
  "open-installation": 5,
  "open-completions": 7,
  "oc-total-registered": 7,
  "oc-pending": 8,
  "oc-planned": 10,
  "oc-completed": 12,
  "oc-pending-customer": 14,
  "oc-pending-spares": 16,
  "oc-google-feedback": 21,
  "aw-active": 13,
  "aw-expiring-30": 17,
  "aw-expired": 11,
  "aa-active": 19,
  "aa-expiring-30": 17,
  "aa-expired": 11,
  "overdue-delayed-installation": 11,
  "active-warranty": 13,
  "due-warranty-expiry": 17,
  "active-amc": 19,
  "due-amc-expiring": 23,
  "expense-approval-dashboard": 31,
  "machine-followup": 14,
  "machine-followup-no-followup-15d": 18,
  "isr-followup-engineer": 5,
  "isr-reschedule": 8,
  "isr-not-completed": 11,
  "isr-accepted": 14,
  "isr-pending-spares": 17,
};

const COMPACT_TITLES = {
  "overdue-delayed-installation": "Overdue (No Follow-up)",
  "open-installation-overdue-delayed": "Overdue (No Follow-up)",
  "open-installation-delivery-pending": "On the way",
  "open-installation-delivered-pending": "Delivered",
  "open-installation-planned": "Installation planned",
  "open-installation-completed": "Installation completed",
  "open-installation-feedback-collected": "Google feedback",
  "oc-pending-spares": "Pending by Us",
  "oc-pending-customer": "Pending by Customer",
  "oc-pending-48h": "No Follow-up > 48h",
  "oc-total-registered": "Total Complaints",
  "oc-pending": "Pending",
  "oc-planned": "Planned",
  "oc-completed": "Completed",
  "oc-google-feedback": "Google Feedback",
  "machine-followup": "Machine Followup",
  "machine-followup-no-followup-15d": "No follow-up 15d+",
  "isr-followup-engineer": "Follow-up by engineer",
  "isr-reschedule": "Reschedule requests",
  "isr-not-completed": "Not completed",
  "isr-accepted": "Accepted request",
  "isr-pending-spares": "Pending for spares",
};

export function formatSbiNum(n) {
  return Number(n || 0).toLocaleString("en-IN");
}

function CountCaptionText({ text }) {
  const caption = String(text || "");
  const marker = " OR ";
  const splitAt = caption.indexOf(marker);
  if (splitAt === -1) return caption;
  return (
    <>
      {caption.slice(0, splitAt)}
      {" "}
      <span className="text-red-600">OR</span>
      {" "}
      {caption.slice(splitAt + marker.length)}
    </>
  );
}

function sparkSeries(seed, value) {
  const base = Math.max(1, Number(value) || 0);
  return Array.from({ length: 12 }, (_, i) => ({
    i,
    v: Math.round(base * (0.55 + ((seed + i * 7) % 40) / 100)),
  }));
}

function SummarySparkline({ color, value, seed, size = "default" }) {
  const data = sparkSeries(seed, value);
  const box =
    size === "compact"
      ? "h-10 w-[4.75rem] sm:h-11 sm:w-20"
      : "h-12 w-24 shrink-0 opacity-90 sm:h-14 sm:w-28";
  const chartSize =
    size === "compact" ? { width: 76, height: 40 } : { width: 96, height: 48 };
  return (
    <div className={`${box} min-h-[2.5rem] min-w-[4.5rem]`}>
      <AreaChart
        width={chartSize.width}
        height={chartSize.height}
        data={data}
        margin={{ top: 4, right: 0, left: 0, bottom: 0 }}
      >
        <Area
          type="monotone"
          dataKey="v"
          stroke={color}
          fill={color}
          fillOpacity={size === "compact" ? 0.22 : 0.2}
          strokeWidth={2}
          dot={false}
        />
      </AreaChart>
    </div>
  );
}

function ChangePill({ value, invertTrend = false, className = "", size = "default" }) {
  const pad = size === "compact" ? "px-2 py-0.5 text-xs sm:text-sm" : "px-2.5 py-1 text-sm";

  if (value === null || value === undefined) {
    return (
      <span
        className={`inline-flex items-center rounded-full border border-slate-200 bg-slate-50 font-semibold text-slate-500 ${pad} ${className}`}
      >
        0.0%
      </span>
    );
  }
  const n = Number(value);
  const isZero = !Number.isFinite(n) || n === 0;
  const up = !isZero && n > 0;
  const Icon = isZero ? null : up ? TrendingUp : TrendingDown;
  const positiveVisual = invertTrend ? !up : up;

  if (isZero) {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 font-semibold text-slate-500 ${pad} ${className}`}
      >
        0.0%
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border font-semibold ${pad} ${
        positiveVisual
          ? "border-emerald-100 bg-emerald-50 text-emerald-700"
          : "border-rose-100 bg-rose-50 text-rose-700"
      } ${className}`}
    >
      {Icon ? <Icon className="h-3.5 w-3.5" aria-hidden /> : null}
      {up ? "+" : ""}
      {n}%
    </span>
  );
}

export function SbiCardWave({ color = "#8b5cf6", gradientId = "hub-wave", tall = false }) {
  return (
    <svg
      className={`pointer-events-none absolute bottom-0 left-0 w-full ${tall ? "h-[4.5rem]" : "h-14 sm:h-16"}`}
      viewBox={tall ? "0 0 400 72" : "0 0 400 64"}
      preserveAspectRatio="none"
      aria-hidden
    >
      <defs>
        <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={color} stopOpacity="0.35" />
          <stop offset="100%" stopColor={color} stopOpacity="0.12" />
        </linearGradient>
      </defs>
      <path
        d={tall ? "M0,40 C60,58 130,18 210,38 S330,58 400,28 L400,72 L0,72 Z" : "M0,34 C55,52 125,16 205,36 S328,54 400,24 L400,64 L0,64 Z"}
        fill={`url(#${gradientId})`}
      />
      <path
        d={tall ? "M0,50 C90,30 150,56 250,42 S340,22 400,48 L400,72 L0,72 Z" : "M0,44 C85,26 145,50 245,38 S342,20 400,42 L400,64 L0,64 Z"}
        fill={color}
        fillOpacity="0.14"
      />
      {tall ? (
        <path
          d="M0,58 C100,44 180,62 280,48 S360,36 400,54 L400,72 L0,72 Z"
          fill={color}
          fillOpacity="0.08"
        />
      ) : null}
    </svg>
  );
}

export default function ServiceBeforeInstallationKpiCard({
  card,
  total,
  changePct = null,
  loading = false,
  active = false,
  variant = "hub",
  showTrend = true,
  onClick,
  className: outerClassName = "",
}) {
  const Icon = SBI_CARD_ICONS[card.id] || Package;
  const seed = SBI_SPARK_SEED[card.id] ?? 1;
  const numericTotal = Number(total);
  const hasNumber = total != null && total !== "" && Number.isFinite(numericTotal);
  const waiting = !hasNumber || (Boolean(loading) && !(numericTotal > 0));
  const displayTotal = hasNumber ? numericTotal : 0;
  const title =
    variant === "compact" && COMPACT_TITLES[card.id] ? COMPACT_TITLES[card.id] : card.title;
  const invertTrend =
    card.id === "overdue-delayed-installation" ||
    card.id === "open-installation-overdue-delayed" ||
    card.id === "due-warranty-expiry";
  const isHub = variant === "hub";
  const isOpenInstallationCompact =
    variant === "compact" && card.id.startsWith("open-installation-");
  const isOpenComplaintsStripCompact =
    variant === "compact" &&
    card.id.startsWith("oc-") &&
    card.id !== "oc-google-feedback" &&
    card.id !== "oc-pending-48h";
  const isIncompleteReportsStripCompact =
    variant === "compact" && card.id.startsWith("isr-");
  const isDetailStripCompact =
    isOpenInstallationCompact ||
    isOpenComplaintsStripCompact ||
    isIncompleteReportsStripCompact;
  const hubLinkCard = Boolean(isHub && card.hubLinkCard);
  const detailStripTint = {
    "open-installation-delivery-pending": "from-sky-50/80 via-white to-blue-50/40",
    "open-installation-delivered-pending": "from-amber-50/80 via-white to-orange-50/50",
    "open-installation-planned": "from-violet-50/80 via-white to-indigo-50/40",
    "open-installation-completed": "from-emerald-50/80 via-white to-teal-50/40",
    "open-installation-feedback-collected": "from-rose-50/80 via-white to-pink-50/40",
    "oc-total-registered": "from-indigo-50/80 via-white to-violet-50/40",
    "oc-pending": "from-amber-50/80 via-white to-orange-50/50",
    "oc-planned": "from-violet-50/80 via-white to-indigo-50/40",
    "oc-completed": "from-emerald-50/80 via-white to-teal-50/40",
    "oc-pending-customer": "from-rose-50/80 via-white to-pink-50/40",
    "oc-pending-spares": "from-orange-50/80 via-white to-amber-50/50",
    "isr-followup-engineer": "from-cyan-50/80 via-white to-sky-50/40",
    "isr-no-followup-engineer": "from-cyan-50/80 via-white to-sky-50/40",
    "isr-planned-install-complaint": "from-violet-50/80 via-white to-indigo-50/40",
    "isr-reschedule": "from-violet-50/80 via-white to-indigo-50/40",
    "isr-not-completed": "from-rose-50/80 via-white to-red-50/40",
    "isr-accepted": "from-emerald-50/80 via-white to-teal-50/40",
    "isr-pending-spares": "from-amber-50/80 via-white to-orange-50/50",
  }[card.id];
  const detailStripTopAccent = {
    "open-installation-delivery-pending": "border-t-sky-500",
    "open-installation-delivered-pending": "border-t-amber-500",
    "open-installation-planned": "border-t-violet-600",
    "open-installation-completed": "border-t-emerald-500",
    "open-installation-feedback-collected": "border-t-rose-500",
    "oc-total-registered": "border-t-indigo-500",
    "oc-pending": "border-t-amber-500",
    "oc-planned": "border-t-violet-600",
    "oc-completed": "border-t-emerald-500",
    "oc-pending-customer": "border-t-rose-500",
    "oc-pending-spares": "border-t-orange-500",
    "isr-followup-engineer": "border-t-cyan-500",
    "isr-no-followup-engineer": "border-t-cyan-500",
    "isr-planned-install-complaint": "border-t-violet-600",
    "isr-reschedule": "border-t-violet-600",
    "isr-not-completed": "border-t-rose-500",
    "isr-accepted": "border-t-emerald-500",
    "isr-pending-spares": "border-t-amber-500",
  }[card.id];
  const detailStripActiveBorder = {
    "open-installation-delivery-pending":
      "z-[1] border-2 border-sky-500 bg-sky-50/30 shadow-[0_4px_14px_-6px_rgba(14,165,233,0.45)]",
    "open-installation-delivered-pending":
      "z-[1] border-2 border-amber-500 bg-amber-50/35 shadow-[0_4px_14px_-6px_rgba(245,158,11,0.45)]",
    "open-installation-planned":
      "z-[1] border-2 border-violet-600 bg-violet-50/35 shadow-[0_4px_14px_-6px_rgba(124,58,237,0.4)]",
    "open-installation-completed":
      "z-[1] border-2 border-emerald-500 bg-emerald-50/30 shadow-[0_4px_14px_-6px_rgba(16,185,129,0.4)]",
    "open-installation-feedback-collected":
      "z-[1] border-2 border-rose-500 bg-rose-50/30 shadow-[0_4px_14px_-6px_rgba(244,63,94,0.4)]",
    "oc-total-registered":
      "z-[1] border-2 border-indigo-500 bg-indigo-50/30 shadow-[0_4px_14px_-6px_rgba(99,102,241,0.4)]",
    "oc-pending":
      "z-[1] border-2 border-amber-500 bg-amber-50/35 shadow-[0_4px_14px_-6px_rgba(245,158,11,0.45)]",
    "oc-planned":
      "z-[1] border-2 border-violet-600 bg-violet-50/35 shadow-[0_4px_14px_-6px_rgba(124,58,237,0.4)]",
    "oc-completed":
      "z-[1] border-2 border-emerald-500 bg-emerald-50/30 shadow-[0_4px_14px_-6px_rgba(16,185,129,0.4)]",
    "oc-pending-customer":
      "z-[1] border-2 border-rose-500 bg-rose-50/30 shadow-[0_4px_14px_-6px_rgba(244,63,94,0.4)]",
    "oc-pending-spares":
      "z-[1] border-2 border-orange-500 bg-orange-50/30 shadow-[0_4px_14px_-6px_rgba(249,115,22,0.4)]",
    "isr-followup-engineer":
      "z-[1] border-2 border-cyan-500 bg-cyan-50/30 shadow-[0_4px_14px_-6px_rgba(6,182,212,0.4)]",
    "isr-no-followup-engineer":
      "z-[1] border-2 border-cyan-500 bg-cyan-50/30 shadow-[0_4px_14px_-6px_rgba(6,182,212,0.4)]",
    "isr-planned-install-complaint":
      "z-[1] border-2 border-violet-600 bg-violet-50/35 shadow-[0_4px_14px_-6px_rgba(124,58,237,0.4)]",
    "isr-reschedule":
      "z-[1] border-2 border-violet-600 bg-violet-50/35 shadow-[0_4px_14px_-6px_rgba(124,58,237,0.4)]",
    "isr-not-completed":
      "z-[1] border-2 border-rose-500 bg-rose-50/30 shadow-[0_4px_14px_-6px_rgba(244,63,94,0.4)]",
    "isr-accepted":
      "z-[1] border-2 border-emerald-500 bg-emerald-50/30 shadow-[0_4px_14px_-6px_rgba(16,185,129,0.4)]",
    "isr-pending-spares":
      "z-[1] border-2 border-amber-500 bg-amber-50/30 shadow-[0_4px_14px_-6px_rgba(245,158,11,0.4)]",
  }[card.id];
  const detailStripIdleBorder = `border border-slate-200/90 border-t-[3px] ${detailStripTopAccent}`;

  const compactHover =
    onClick || card.href
      ? " cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_32px_-12px_rgba(124,58,237,0.22)]"
      : "";
  const shell = isHub
    ? `min-h-[12.5rem] border transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl ${card.surface}`
    : isDetailStripCompact
      ? `relative min-h-[8.5rem] rounded-lg bg-white shadow-[0_2px_10px_-4px_rgba(15,23,42,0.12)] sm:min-h-[9rem]${compactHover} ${
          active ? detailStripActiveBorder : detailStripIdleBorder
        }`
      : `min-h-[9.25rem] border shadow-[0_10px_28px_-14px_rgba(15,23,42,0.18)] backdrop-blur-sm sm:min-h-[9.25rem] ${card.surface}${compactHover}`;

  const activeRing =
    isDetailStripCompact
      ? ""
      : card.id === "registered-installation-pending" ||
          card.id === "open-installation-delivered-pending"
        ? "ring-2 ring-amber-500/75 ring-offset-2 ring-offset-amber-50/60"
        : card.id === "registered-installation-completed" ||
            card.id === "open-installation-completed"
          ? "ring-2 ring-emerald-500/75 ring-offset-2 ring-offset-emerald-50/60"
          : card.id === "open-installation-delivery-pending"
            ? "ring-2 ring-sky-500/75 ring-offset-2 ring-offset-sky-50/60"
            : card.id === "open-installation-planned"
              ? "ring-2 ring-violet-500/75 ring-offset-2 ring-offset-violet-50/60"
              : card.id === "open-installation-overdue-delayed"
                ? "ring-2 ring-rose-500/75 ring-offset-2 ring-offset-rose-50/60"
                : card.id === "open-installation-feedback-collected" ||
                    card.id === "open-installation-no-feedback"
                  ? "ring-2 ring-rose-500/75 ring-offset-2 ring-offset-rose-50/60"
                  : card.id === "aw-expired" || card.id === "aa-expired"
                    ? "ring-2 ring-red-500/75 ring-offset-2 ring-offset-red-50/60"
                    : "ring-2 ring-violet-500/75 ring-offset-2 ring-offset-violet-50/60";
  const className = `group relative block overflow-hidden rounded-lg ${shell} ${active ? activeRing : ""} ${outerClassName}`;

  const inner = (
    <>
      {isDetailStripCompact ? (
        <div
          className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${detailStripTint}`}
          aria-hidden
        />
      ) : null}
      {!isDetailStripCompact ? (
        <div
          className={`absolute rounded-full blur-3xl ${card.glow} ${isHub ? "-left-10 -top-10 h-28 w-28" : "-left-8 -top-8 h-24 w-24 blur-2xl"}`}
          aria-hidden
        />
      ) : null}
      {isHub ? (
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/90 via-white/40 to-transparent"
          aria-hidden
        />
      ) : null}

      {isHub ? (
        <div className={`relative z-10 flex min-h-[12.5rem] flex-col p-4 sm:p-5 pb-8`}>
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-start gap-3">
              <div
                className={`shrink-0 rounded-xl p-2.5 text-white shadow-lg shadow-black/10 ${card.iconSurface}`}
              >
                <Icon className="h-5 w-5" strokeWidth={2.25} aria-hidden />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-bold leading-snug text-slate-900 sm:text-lg">{title}</h2>
                <p className="mt-1 line-clamp-2 text-sm text-slate-500">{card.subtitle}</p>
              </div>
            </div>
            {!hubLinkCard && !waiting && hasNumber ? (
              <SummarySparkline color={card.chartColor} value={displayTotal} seed={seed} />
            ) : null}
          </div>

          {hubLinkCard ? (
            <div className="mt-auto" aria-hidden />
          ) : (
            <div className="mt-auto pt-5">
              <span className="text-4xl font-bold tabular-nums tracking-tight text-slate-900 sm:text-[2.65rem]">
                {waiting ? "…" : formatSbiNum(displayTotal)}
              </span>
              {showTrend ? (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {!waiting && (
                    <ChangePill
                      value={changePct}
                      invertTrend={invertTrend}
                      className="bg-white/95 shadow-sm"
                    />
                  )}
                  <span className="text-xs font-medium text-slate-400 sm:text-sm">
                    vs last month
                  </span>
                </div>
              ) : null}
            </div>
          )}
        </div>
      ) : isDetailStripCompact ? (
        <div className="relative z-10 flex min-h-[8.5rem] flex-col p-3.5 sm:min-h-[9rem] sm:p-4">
          <div className="flex min-w-0 items-start gap-2.5">
            <div
              className={`shrink-0 rounded-lg p-2 text-white shadow-sm ${card.iconSurface}`}
            >
              <Icon className="h-4 w-4 sm:h-[1.125rem] sm:w-[1.125rem]" strokeWidth={2.25} aria-hidden />
            </div>
            <h2 className="line-clamp-2 pt-0.5 text-sm font-bold leading-snug text-slate-900">
              {title}
            </h2>
          </div>
          <div className="mt-auto flex items-end justify-between gap-2 pt-3">
            <div className="min-w-0 flex-1 pr-1">
              <span className="block text-[1.65rem] font-bold leading-none tabular-nums tracking-tight text-slate-900 sm:text-[1.85rem]">
                {waiting ? "…" : formatSbiNum(displayTotal)}
              </span>
              {card.countCaption ? (
                <p className="mt-1.5 line-clamp-2 text-[11px] font-medium leading-snug text-slate-500">
                  <CountCaptionText text={card.countCaption} />
                </p>
              ) : null}
            </div>
            {!waiting && hasNumber ? (
              <div className="pointer-events-none shrink-0 self-end">
                <SummarySparkline
                  color={card.chartColor}
                  value={displayTotal}
                  seed={seed}
                  size="compact"
                />
              </div>
            ) : null}
          </div>
        </div>
      ) : (
        <>
          {!waiting && hasNumber ? (
            <div className="pointer-events-none absolute right-2 top-2.5 z-20 sm:right-3 sm:top-3">
              <SummarySparkline
                color={card.chartColor}
                value={displayTotal}
                seed={seed}
                size="compact"
              />
            </div>
          ) : null}
          <div className="relative z-10 flex min-h-[9.25rem] flex-col justify-between p-4 pb-9 sm:min-h-[9.75rem] sm:p-4 sm:pb-10">
            <div className="flex min-w-0 items-center gap-2.5 pr-[5.25rem]">
              <div
                className={`shrink-0 rounded-xl p-2 text-white shadow-md shadow-black/10 ${card.iconSurface}`}
              >
                <Icon className="h-[1.15rem] w-[1.15rem] sm:h-5 sm:w-5" strokeWidth={2.25} aria-hidden />
              </div>
              <h2 className="line-clamp-2 text-sm font-extrabold leading-snug text-slate-900">
                {title}
              </h2>
            </div>
            <div className="mt-2 min-w-0">
              <div className="flex flex-wrap items-end gap-2">
                <span className="text-[1.75rem] font-extrabold leading-none tabular-nums tracking-tight text-slate-900 sm:text-[2.125rem]">
                  {waiting ? "…" : formatSbiNum(displayTotal)}
                </span>
                {!waiting && showTrend ? (
                  <ChangePill
                    value={changePct}
                    invertTrend={invertTrend}
                    size="compact"
                    className="mb-0.5 bg-white/90"
                  />
                ) : null}
              </div>
              {card.countCaption ? (
                <p className="mt-1.5 line-clamp-2 text-xs font-semibold leading-snug text-slate-700">
                  <CountCaptionText text={card.countCaption} />
                </p>
              ) : null}
            </div>
          </div>
        </>
      )}

      {!isDetailStripCompact ? (
        <SbiCardWave color={card.chartColor} gradientId={`sbi-wave-${card.id}`} tall={isHub} />
      ) : null}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${className} w-full text-left`}
        aria-pressed={active}
      >
        {inner}
      </button>
    );
  }

  if (card.href) {
    return (
      <Link href={card.href} className={className} aria-current={active ? "page" : undefined}>
        {inner}
      </Link>
    );
  }

  return (
    <div className={className} role="group" aria-label={title}>
      {inner}
    </div>
  );
}
