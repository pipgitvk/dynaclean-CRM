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

function InfoBox({ label, value, valueClassName = "text-slate-900" }) {
  return (
    <div className="rounded-lg border border-violet-200/80 bg-white px-3 py-2">
      <p className="text-xs font-medium text-slate-400">{label}</p>
      <p className={`mt-0.5 text-[15px] font-bold leading-snug ${valueClassName}`}>{value}</p>
    </div>
  );
}

export default function GemPaymentFollowupHistoryModal({
  title = "Follow-up history",
  subtitle,
  followupCount,
  followups = [],
  paymentStatus,
  onClose,
}) {
  const count = followupCount ?? followups.length;
  const paymentLabel = labelPaymentStatus(normalizePaymentStatus(paymentStatus));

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
      <div className="relative flex max-h-[min(85vh,640px)] w-full max-w-[30rem] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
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

        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
          {count === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/80 py-10 text-center">
              <p className="text-sm font-medium text-slate-500">No follow-up history yet.</p>
            </div>
          ) : (
            followups.map((f) => (
              <div
                key={f.followup_id}
                className="rounded-xl border border-violet-200/80 bg-white p-3"
              >
                <div className="border-l-4 border-violet-500 pl-3">
                  <div className="grid grid-cols-2 gap-2.5">
                    <InfoBox
                      label="Followed date"
                      value={fmtDate(f.created_at)}
                      valueClassName="text-violet-600"
                    />
                    <InfoBox
                      label="Next followed date"
                      value={fmtDate(f.next_followup_date)}
                      valueClassName="text-pink-600"
                    />
                    <InfoBox
                      label="Call status"
                      value={labelPaymentFollowupCallType(followupRowCallType(f))}
                      valueClassName="text-emerald-600"
                    />
                    <InfoBox
                      label="Payment status"
                      value={paymentLabel}
                      valueClassName="text-orange-500"
                    />
                  </div>

                  <p className="mt-3 text-xs font-medium text-slate-400">Notes</p>
                  <div className="mt-1 rounded-lg bg-amber-50 px-3 py-2 text-sm font-medium text-slate-800 ring-1 ring-amber-200/80">
                    {f.note || "—"}
                  </div>

                  <p className="mt-3 text-xs font-medium text-slate-400">
                    Added by <span className="font-semibold text-slate-500">{f.created_by || "—"}</span>{" "}
                    - {fmtDateTime(f.created_at)}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="px-5 pb-5">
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
