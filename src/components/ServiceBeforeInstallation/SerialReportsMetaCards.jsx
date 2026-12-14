"use client";

import { Layers } from "lucide-react";
import { formatSbiNum } from "@/components/ServiceBeforeInstallation/ServiceBeforeInstallationKpiCard";

function formatInrAmount(amount) {
  const n = Number(amount) || 0;
  return `₹${n.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function SummaryField({ label, value, loading = false, numeric = false, note = "", after = null }) {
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
        {!loading && after ? <div className="mt-2">{after}</div> : null}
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
  expenseTotals = { count: 0, amount: 0 },
  loading = false,
}) {
  const expenseCount = Number(expenseTotals?.count) || 0;
  const expenseAmount = Number(expenseTotals?.amount) || 0;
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
          after={
            expenseCount > 0 ? (
              <p className="text-sm font-bold leading-snug text-orange-900">
                <span className="text-[10px] font-extrabold uppercase tracking-wide text-orange-700">
                  Expense total
                </span>
                <span className="mt-0.5 block text-lg tabular-nums">
                  {formatInrAmount(expenseAmount)}
                </span>
                <span className="text-[11px] font-semibold text-orange-800/90">
                  {formatSbiNum(expenseCount)} expense{expenseCount === 1 ? "" : "s"} linked
                </span>
              </p>
            ) : (
              <p className="text-[11px] font-semibold text-slate-500">Expense total ₹0.00</p>
            )
          }
        />
      </dl>
    </section>
  );
}
