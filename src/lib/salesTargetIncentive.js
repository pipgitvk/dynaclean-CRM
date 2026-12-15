/** Monitor-target incentive: 98% of target threshold, 0.50% of order amount (ex-GST). */

export const TARGET_INCENTIVE_THRESHOLD_RATIO = 0.98;
/** 0.50% expressed as multiplier on order amount */
export const TARGET_INCENTIVE_RATE = 0.005;

export const QUOTATION_LINE_AMOUNT_WITHOUT_GST_SQL =
  "COALESCE(qi.total_taxable_amt, qi.taxable_price, qi.price_per_unit * qi.quantity, 0)";

/** Orders counted for incentive — not cancelled (GST-excluded line totals). */
export const NEWORDER_NOT_CANCELLED_FOR_INCENTIVE_SQL = `
  AND (no.is_cancelled = 0 OR no.is_cancelled IS NULL)`;

export function computeSalesTargetIncentive(targetAmount, orderAmountWithoutGst) {
  const target = Number(targetAmount) || 0;
  const orders = Number(orderAmountWithoutGst) || 0;
  const threshold_98 = target * TARGET_INCENTIVE_THRESHOLD_RATIO;

  if (target <= 0 || orders <= threshold_98) {
    return {
      eligible: false,
      threshold_98,
      order_amount_without_gst: orders,
      incentive_amount: 0,
    };
  }

  return {
    eligible: true,
    threshold_98,
    order_amount_without_gst: orders,
    incentive_amount: orders * TARGET_INCENTIVE_RATE,
  };
}

export function formatInrWhole(n) {
  const x = Number(n);
  if (!Number.isFinite(x)) return "—";
  return `₹${Math.round(x).toLocaleString("en-IN")}`;
}

export function formatAmountInr(n) {
  const x = Number(n);
  if (!Number.isFinite(x)) return "—";
  return Math.round(x).toLocaleString("en-IN");
}

/** Human-readable incentive steps from target-completion API payload. */
export function buildIncentiveCalculationLines(completion) {
  if (!completion) return null;

  const target = Number(completion.target) || 0;
  const orders = Number(completion.order_amount_without_gst) || 0;
  const threshold =
    Number(completion.incentive_threshold_98) ||
    target * TARGET_INCENTIVE_THRESHOLD_RATIO;
  const eligible = Boolean(completion.incentive_eligible);
  const incentive = Number(completion.incentive_amount) || 0;

  const lines = [
    {
      label: "1. Target given",
      value: formatInrWhole(target),
    },
    {
      label: "2. 98% of target",
      value: `${formatInrWhole(threshold)} (98 × ${formatAmountInr(target)} / 100)`,
    },
    {
      label: "3. Order amount w/o GST (not cancelled)",
      value: formatInrWhole(orders),
    },
    {
      label: "4. Order amount > 98% of target?",
      value: eligible
        ? `Yes (${formatAmountInr(orders)} > ${formatAmountInr(threshold)})`
        : `No (${formatAmountInr(orders)} ≤ ${formatAmountInr(threshold)})`,
      emphasis: eligible ? "ok" : "muted",
    },
  ];

  if (eligible) {
    lines.push({
      label: "5. Incentive",
      value: `${formatAmountInr(orders)} × 0.50 / 100 = ${formatInrWhole(incentive)}`,
      emphasis: "ok",
    });
  } else {
    lines.push({
      label: "5. Incentive",
      value: completion.incentive_label || "Incentive not eligible",
      emphasis: "muted",
    });
  }

  return { lines, eligible, incentive };
}