"use client";

import { Layers } from "lucide-react";
import { formatSbiNum } from "@/components/ServiceBeforeInstallation/ServiceBeforeInstallationKpiCard";

function SummaryField({ label, value, loading = false, numeric = false, note = "" }) {
  const text = loading
    ? "…"
    : numeric
      ? formatSbiNum(Number(value) || 0)
      : String(value || "").trim() || "—";

  return (
    <div className="min-w-0 border-t border-slate-200/70 px-4 py-3.5">
      <dt className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500">
        {label}
      </dt>
      <dd
        className={`mt-1 break-words font-bold leading-snug text-slate-900 ${
          numeric ? "text-2xl tabular-nums" : "text-sm"
        }`}
      >
        {text}
      </dd>
      {note ? <p className="mt-1 text-[11px] font-medium text-slate-500">{note}</p> : null}
    </div>
  );
}

export default function SerialReportsMetaCards({
  serialNumber,
  modelLine,
  customerName,
  customerAddress,
  deliveryAddress,
  count,
  loading = false,
}) {
  return (
    <section
      className="mb-5 overflow-hidden rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-50 via-white to-sky-50 shadow-sm"
      aria-label="Serial and service summary"
    >
      <div className="flex items-center gap-3 border-b border-violet-100 bg-white/70 px-4 py-3.5">
        <div className="rounded-xl bg-violet-100 p-2 text-violet-700">
          <Layers className="h-5 w-5" aria-hidden />
        </div>
        <div>
          <h2 className="text-sm font-extrabold text-slate-900">Machine &amp; service summary</h2>
          <p className="mt-0.5 text-xs font-medium text-slate-500">
            Customer, delivery, and completed service records
          </p>
        </div>
      </div>
      <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
        <SummaryField label="Company name" value={customerName} loading={loading} />
        <SummaryField label="Customer address" value={customerAddress} loading={loading} />
        <SummaryField label="Delivery address" value={deliveryAddress} loading={loading} />
        <SummaryField label="Serial number" value={serialNumber} loading={loading} />
        <SummaryField label="Model name" value={modelLine} loading={loading} />
        <SummaryField
          label="Completed records"
          value={count}
          loading={loading}
          numeric
          note="Complaints and installations"
        />
      </dl>
    </section>
  );
}
