"use client";

import {
  labelPaymentStatus,
  PAYMENT_STATUSES,
  paymentStatusNeedsExpectedDate,
  paymentStatusNeedsPartialAmount,
  normalizePaymentStatus,
  computeRemainingAfterPartialPayment,
  paymentRemainingFromMeta,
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

function formatInr(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

export default function GemPaymentFollowupStatusFields({
  row,
  updateField,
  variant,
  orderValue = 0,
}) {
  const mockup = variant === "mockup";
  if (!row) return null;
  const status = normalizePaymentStatus(row.payment_status);
  const showAmount = paymentStatusNeedsPartialAmount(status);
  const showExpectedDate = paymentStatusNeedsExpectedDate(status);
  const currentRemaining =
    row.payment_remaining_amount != null
      ? Number(row.payment_remaining_amount)
      : paymentRemainingFromMeta(row);
  const paidEntry = row.payment_paid_entry;
  const preview =
    showAmount && paidEntry !== "" && paidEntry != null
      ? computeRemainingAfterPartialPayment(orderValue, currentRemaining, paidEntry)
      : null;

  const dateValue = row.payment_expected_date
    ? String(row.payment_expected_date).slice(0, 10)
    : "";

  const selectClass = mockup
    ? mockupControlClass
    : "w-full rounded-lg border border-slate-200 px-3 py-2 text-sm";

  const paymentSelectValue = mockup && status === "pending" ? "" : status;

  return (
    <div className="space-y-4">
      <Field label="Payment status" required={mockup} mockup={mockup}>
        <select
          value={paymentSelectValue}
          onChange={(e) =>
            updateField("payment_status", e.target.value ? e.target.value : "pending")
          }
          className={`${selectClass} ${mockup && !paymentSelectValue ? "text-slate-500" : ""}`}
        >
          {mockup ? <option value="">Select</option> : null}
          {PAYMENT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {labelPaymentStatus(s)}
            </option>
          ))}
        </select>
      </Field>

      {showAmount ? (
        <>
          {currentRemaining != null ? (
            <p className="text-sm text-slate-600">
              Current remaining balance:{" "}
              <span className="font-semibold text-slate-900">{formatInr(currentRemaining)}</span>
            </p>
          ) : orderValue > 0 ? (
            <p className="text-sm text-slate-600">
              Order value: <span className="font-semibold text-slate-900">{formatInr(orderValue)}</span>
            </p>
          ) : null}
          <Field label="Partial paid amount (₹)" mockup={mockup}>
            <input
              type="number"
              min="0"
              step="0.01"
              value={paidEntry ?? ""}
              onChange={(e) =>
                updateField(
                  "payment_paid_entry",
                  e.target.value === "" ? null : e.target.value,
                )
              }
              placeholder="Amount received this time"
              className={
                mockup ? selectClass : "w-full max-w-xs rounded-lg border border-slate-200 px-3 py-2 text-sm"
              }
            />
          </Field>
          {preview?.ok ? (
            <p className="text-sm font-medium text-lime-800">
              Remaining after save: {formatInr(preview.remaining)}
            </p>
          ) : preview?.error ? (
            <p className="text-sm text-rose-600">{preview.error}</p>
          ) : null}
        </>
      ) : null}

      {showExpectedDate ? (
        <Field label="Expected payment date" mockup={mockup}>
          <input
            type="date"
            value={dateValue}
            onChange={(e) => updateField("payment_expected_date", e.target.value || null)}
            className={mockup ? selectClass : "w-full max-w-xs rounded-lg border border-slate-200 px-3 py-2 text-sm"}
          />
        </Field>
      ) : null}
    </div>
  );
}