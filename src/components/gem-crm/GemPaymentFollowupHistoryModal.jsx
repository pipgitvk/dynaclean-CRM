"use client";

import { X } from "lucide-react";
import {
  followupRowCallType,
  labelPaymentFollowupCallType,
  labelPaymentStatus,
  normalizePaymentStatus,
} from "@/lib/gemPaymentFollowups";

function fmtDate(v) {
  if (!v) return "—";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN");
}

function fmtDateTime(v) {
  if (!v) return "—";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" });
}

function formatInr(value) {
  if (value == null || value === "") return "—";
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  return `₹${n.toLocaleString("en-IN")}`;
}

const thClass =
  "whitespace-nowrap px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-500";
const tdClass = "px-3 py-2.5 align-top text-sm text-slate-800";

export default function GemPaymentFollowupHistoryModal({
  title = "Follow-up history",
  subtitle,
  followupCount,
  followups = [],
  paymentStatus,
  onClose,
}) {
  const count = followupCount ?? followups.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-followup-history-title"
    >
      <button
        type="button"
        className="absolute inset-0 bg-slate-900/50"
        aria-label="Close"
        onClick={onClose}
      />
      <div className="relative flex max-h-[min(85vh,720px)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="min-w-0">
            <h2
              id="payment-followup-history-title"
              className="bg-gradient-to-r from-violet-600 to-fuchsia-500 bg-clip-text text-xl font-extrabold tracking-tight text-transparent"
            >
              {title}
            </h2>
            {subtitle ? (
              <p className="mt-1 truncate text-[13px] font-medium text-slate-500">{subtitle}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-auto px-5 py-4">
          {count === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/80 py-10 text-center">
              <p className="text-sm font-medium text-slate-500">No follow-up history yet.</p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-violet-200/80">
              <table className="min-w-full divide-y divide-slate-200 text-left">
                <thead className="bg-violet-50/80">
                  <tr>
                    <th className={thClass}>Followed date</th>
                    <th className={thClass}>Next follow-up</th>
                    <th className={thClass}>Call</th>
                    <th className={thClass}>Payment status</th>
                    <th className={thClass}>Received</th>
                    <th className={thClass}>Remaining</th>
                    <th className={`${thClass} min-w-[10rem]`}>Notes</th>
                    <th className={thClass}>Added by</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {followups.map((f) => (
                    <tr key={f.followup_id} className="hover:bg-violet-50/30">
                      <td className={`${tdClass} font-semibold text-violet-700`}>
                        {fmtDate(f.created_at)}
                      </td>
                      <td className={`${tdClass} font-semibold text-pink-600`}>
                        {fmtDate(f.next_followup_date)}
                      </td>
                      <td className={`${tdClass} font-medium text-emerald-700`}>
                        {labelPaymentFollowupCallType(followupRowCallType(f))}
                      </td>
                      <td className={`${tdClass} font-medium text-orange-600`}>
                        {labelPaymentStatus(
                          normalizePaymentStatus(f.payment_status || paymentStatus),
                        )}
                      </td>
                      <td className={`${tdClass} font-semibold tabular-nums text-emerald-700`}>
                        {formatInr(f.partial_paid_received)}
                      </td>
                      <td className={`${tdClass} font-semibold tabular-nums text-lime-800`}>
                        {formatInr(f.payment_remaining)}
                      </td>
                      <td className={tdClass}>
                        <span className="block max-w-xs whitespace-pre-wrap rounded-md bg-amber-50 px-2 py-1 text-sm ring-1 ring-amber-200/80">
                          {f.note || "—"}
                        </span>
                      </td>
                      <td className={`${tdClass} text-xs text-slate-600`}>
                        <span className="font-semibold text-slate-700">{f.created_by || "—"}</span>
                        <span className="mt-0.5 block text-slate-400">{fmtDateTime(f.created_at)}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="border-t border-slate-100 px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl border border-violet-200 bg-violet-50 py-2.5 text-sm font-semibold text-violet-700 transition hover:bg-violet-100"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}