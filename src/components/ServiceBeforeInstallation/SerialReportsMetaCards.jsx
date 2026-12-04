"use client";

import { Hash, Layers, Package, User } from "lucide-react";
import { formatSbiNum, SbiCardWave } from "@/components/ServiceBeforeInstallation/ServiceBeforeInstallationKpiCard";

const META_CARD_DEFS = [
  {
    key: "serial",
    title: "Serial number",
    subtitle: "This machine",
    surface: "border-indigo-200/70 bg-gradient-to-br from-indigo-100 via-violet-50 to-white",
    iconSurface: "bg-gradient-to-br from-indigo-500 to-violet-600",
    glow: "bg-indigo-400/30",
    chartColor: "#6366f1",
    waveId: "sr-wave-serial",
    Icon: Hash,
  },
  {
    key: "model",
    title: "Model",
    subtitle: "Product / model",
    surface: "border-sky-200/70 bg-gradient-to-br from-sky-100 via-blue-50 to-white",
    iconSurface: "bg-gradient-to-br from-sky-500 to-blue-600",
    glow: "bg-sky-400/30",
    chartColor: "#0ea5e9",
    waveId: "sr-wave-model",
    Icon: Package,
  },
  {
    key: "customer",
    title: "Customer",
    subtitle: "Registered company",
    surface: "border-emerald-200/70 bg-gradient-to-br from-emerald-100 via-green-50 to-white",
    iconSurface: "bg-gradient-to-br from-emerald-500 to-teal-600",
    glow: "bg-emerald-400/30",
    chartColor: "#10b981",
    waveId: "sr-wave-customer",
    Icon: User,
  },
  {
    key: "count",
    title: "Complaints shown",
    subtitle: "Excluding pending",
    surface: "border-amber-200/70 bg-gradient-to-br from-amber-100 via-yellow-50 to-white",
    iconSurface: "bg-gradient-to-br from-amber-500 to-orange-600",
    glow: "bg-amber-400/30",
    chartColor: "#eab308",
    waveId: "sr-wave-count",
    Icon: Layers,
    numeric: true,
  },
];

function SerialReportMetaCard({ def, value, loading }) {
  const { Icon } = def;
  const isNumeric = Boolean(def.numeric);
  const text = String(value ?? "").trim();
  const showWaiting = loading || (!isNumeric && !text);
  const numericVal = isNumeric ? Number(value) || 0 : null;

  return (
    <div
      className={`group relative min-h-[9.25rem] overflow-hidden rounded-lg border shadow-[0_10px_28px_-14px_rgba(15,23,42,0.18)] backdrop-blur-sm sm:min-h-[9.75rem] ${def.surface}`}
      role="group"
      aria-label={def.title}
    >
      <div
        className={`absolute -left-8 -top-8 h-24 w-24 rounded-full blur-2xl ${def.glow}`}
        aria-hidden
      />
      <div className="relative z-10 flex min-h-[9.25rem] flex-col justify-between p-4 pb-9 sm:min-h-[9.75rem] sm:p-4 sm:pb-10">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className={`shrink-0 rounded-xl p-2 text-white shadow-md shadow-black/10 ${def.iconSurface}`}
          >
            <Icon className="h-[1.15rem] w-[1.15rem] sm:h-5 sm:w-5" strokeWidth={2.25} aria-hidden />
          </div>
          <div className="min-w-0">
            <h2 className="line-clamp-2 text-sm font-extrabold leading-snug text-slate-900">
              {def.title}
            </h2>
            <p className="mt-0.5 line-clamp-2 text-[11px] font-medium leading-snug text-slate-500 sm:text-xs">
              {def.subtitle}
            </p>
          </div>
        </div>
        <div className="mt-2 min-w-0">
          {isNumeric ? (
            <span className="text-[1.75rem] font-extrabold leading-none tabular-nums tracking-tight text-slate-900 sm:text-[2.125rem]">
              {showWaiting ? "…" : formatSbiNum(numericVal)}
            </span>
          ) : (
            <p className="line-clamp-3 break-words text-base font-extrabold leading-snug text-slate-900 sm:text-lg">
              {showWaiting ? "…" : text || "—"}
            </p>
          )}
        </div>
      </div>
      <SbiCardWave color={def.chartColor} gradientId={def.waveId} />
    </div>
  );
}

export default function SerialReportsMetaCards({
  serialNumber,
  modelLine,
  customerName,
  count,
  loading = false,
}) {
  const values = {
    serial: serialNumber,
    model: modelLine,
    customer: customerName,
    count,
  };

  return (
    <div className="mb-5 flex w-full min-w-0 flex-row flex-nowrap items-stretch gap-3 overflow-x-auto pb-1">
      {META_CARD_DEFS.map((def) => (
        <div key={def.key} className="min-w-[14rem] flex-1 basis-0 shrink-0 sm:min-w-0 sm:shrink">
          <SerialReportMetaCard
            def={def}
            value={values[def.key]}
            loading={loading}
          />
        </div>
      ))}
    </div>
  );
}