import {
  normalizePaymentStatus,
  paymentRemainingFromMeta,
  resolvePartialPaidRemainingForSave,
} from "@/lib/gemPaymentFollowups";

/** Shared PATCH handling: partial_paid_amount = payment this time; DB stores remaining. */
export function parsePartialPaidPatchBody(body, { orderValue, meta, paymentStatusAfter }) {
  const ps = normalizePaymentStatus(paymentStatusAfter ?? body.payment_status);
  if (ps !== "partial_paid") {
    return { partialPaidEntry: null, remainingToStore: null, error: null };
  }

  const entry =
    body.partial_paid_amount !== undefined
      ? body.partial_paid_amount
      : body.payment_partial_amount;
  if (entry === undefined || entry === null || entry === "") {
    return { partialPaidEntry: null, remainingToStore: null, error: "Enter partial paid amount" };
  }

  const currentRemaining = paymentRemainingFromMeta(meta);
  const resolved = resolvePartialPaidRemainingForSave({
    orderValue,
    currentRemaining,
    partialPaidAmount: entry,
    paymentStatus: ps,
  });
  if (resolved.error) {
    return { partialPaidEntry: null, remainingToStore: null, error: resolved.error };
  }
  return { partialPaidEntry: entry, remainingToStore: resolved.remaining, error: null };
}

export function metaRemainingFields(meta) {
  const payment_remaining_amount = paymentRemainingFromMeta(meta);
  return {
    payment_remaining_amount,
    payment_partial_amount: payment_remaining_amount,
  };
}