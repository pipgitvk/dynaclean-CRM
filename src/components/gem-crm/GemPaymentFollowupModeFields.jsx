"use client";

import { Loader2, Phone } from "lucide-react";
import {
  labelPaymentFollowupCallType,
  PAYMENT_FOLLOWUP_CALL_TYPES,
} from "@/lib/gemPaymentFollowups";

const mockupControlClass =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400/25";

function Field({ label, children, required, mockup }) {
  return (
    <div>
      <label
        className={
          mockup
            ? "mb-1.5 block text-sm font-normal text-slate-400"
            : "mb-1.5 block text-sm font-medium text-slate-700"
        }
      >
        {label}
        {required ? <span className="text-rose-500"> *</span> : null}
      </label>
      {children}
    </div>
  );
}

export default function GemPaymentFollowupModeFields({
  callType = "",
  onCallTypeChange,
  note = "",
  onNoteChange,
  nextFollowupDate = "",
  onNextFollowupDateChange,
  onSave,
  saving = false,
  variant,
}) {
  const mockup = variant === "mockup";
  const inputClass = mockup
    ? mockupControlClass
    : "w-full max-w-xs rounded-lg border border-slate-200 px-3 py-2 text-sm";

  return (
    <div
      className={`space-y-4 ${
        mockup ? "mt-6 border-t border-dashed border-slate-200 pt-6" : "mt-6 border-t border-slate-100 pt-6"
      }`}
    >
      <h3 className="flex items-center gap-2.5 text-base font-bold tracking-tight text-slate-900">
        {mockup ? (
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-rose-100 text-rose-500">
            <Phone className="h-4 w-4" aria-hidden />
          </span>
        ) : null}
        Follow-up mode
      </h3>

      {mockup ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Call type" required mockup>
            <select
              value={callType}
              onChange={(e) => onCallTypeChange(e.target.value)}
              className={`${inputClass} ${!callType ? "text-slate-500" : ""}`}
            >
              <option value="">Select</option>
              {PAYMENT_FOLLOWUP_CALL_TYPES.map((t) => (
                <option key={t} value={t}>
                  {labelPaymentFollowupCallType(t)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Next follow-up date" required mockup>
            <input
              type="date"
              value={nextFollowupDate}
              onChange={(e) => onNextFollowupDateChange(e.target.value)}
              className={inputClass}
            />
          </Field>
        </div>
      ) : (
        <>
          <Field label="Call type">
            <select
              value={callType}
              onChange={(e) => onCallTypeChange(e.target.value)}
              className={inputClass}
            >
              <option value="">Select</option>
              {PAYMENT_FOLLOWUP_CALL_TYPES.map((t) => (
                <option key={t} value={t}>
                  {labelPaymentFollowupCallType(t)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Next follow-up date">
            <input
              type="date"
              value={nextFollowupDate}
              onChange={(e) => onNextFollowupDateChange(e.target.value)}
              className={inputClass}
            />
          </Field>
        </>
      )}

      <Field label="Note" mockup={mockup}>
        <textarea
          value={note}
          onChange={(e) => onNoteChange(e.target.value)}
          rows={3}
          placeholder="Payment reminder, client response, PO status…"
          className={
            mockup
              ? `${mockupControlClass} min-h-[88px] resize-y`
              : "w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
          }
        />
      </Field>

      <button
        type="button"
        onClick={onSave}
        disabled={saving}
        className="inline-flex items-center gap-2 rounded-xl bg-[#43a077] px-6 py-2.5 text-sm font-bold text-white shadow-md shadow-emerald-700/20 hover:bg-[#3a8f69] disabled:opacity-60"
      >
        {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
        Save follow-up
      </button>
    </div>
  );
}