/** Default when a bid is created from GEM Support → Submissions (until first follow-up changes it). */
export const DEFAULT_BID_SUBMIT_STATUS = "submitted";

/** Bid Submit Status — set from GEM bid follow-up modal. */
export const BID_SUBMIT_STATUS_OPTIONS = [
  { value: "submitted", label: "Submitted" },
  { value: "under_evaluation", label: "Under evaluation" },
  { value: "technical_pending", label: "Technical pending" },
  { value: "technical_completed", label: "Technical completed" },
  { value: "technical_qualified", label: "Technical qualified" },
  { value: "technical_disqualified", label: "Technical disqualified" },
  { value: "financial_pending", label: "Financial pending" },
  { value: "financial_completed", label: "Financial completed" },
  { value: "l1", label: "L1" },
  { value: "l2", label: "L2" },
  { value: "l3", label: "L3" },
  { value: "ra_pending", label: "RA pending" },
  { value: "ra_completed", label: "RA completed" },
  { value: "l1_from_ra", label: "L1 from RA" },
  { value: "order_confirmed", label: "Order confirmed" },
  { value: "order_lost", label: "Order lost" },
  { value: "bid_cancelled", label: "Bid cancelled" },
  { value: "rejected", label: "Rejected" },
];

export const BID_SUBMIT_STATUS_VALUES = BID_SUBMIT_STATUS_OPTIONS.map((o) => o.value);

const LABEL_BY_VALUE = Object.fromEntries(
  BID_SUBMIT_STATUS_OPTIONS.map((o) => [o.value, o.label]),
);

export function normalizeBidSubmitStatus(value) {
  const s = String(value || "").trim().toLowerCase();
  return BID_SUBMIT_STATUS_VALUES.includes(s) ? s : null;
}

export function labelBidSubmitStatus(value) {
  const key = normalizeBidSubmitStatus(value);
  if (!key) return "";
  return LABEL_BY_VALUE[key] || "";
}

export const BID_SUBMIT_STATUS_TAG_STYLE =
  "border-indigo-200 bg-indigo-50 text-indigo-900";

/** Pipeline ends — no further statuses or next follow-up. */
export const BID_SUBMIT_TERMINAL_STATUSES = [
  "technical_disqualified",
  "order_lost",
  "bid_cancelled",
  "rejected",
];

const TERMINAL_SET = new Set(BID_SUBMIT_TERMINAL_STATUSES);

export function closesBidSubmitPipeline(status) {
  const key = normalizeBidSubmitStatus(status);
  return Boolean(key && TERMINAL_SET.has(key));
}

function optionIndex(value) {
  const key = normalizeBidSubmitStatus(value);
  if (!key) return -1;
  return BID_SUBMIT_STATUS_OPTIONS.findIndex((o) => o.value === key);
}

/** Caps forward statuses after a terminal selection (saved or in form). */
export function getBidSubmitPipelineCapIndex(initialStatus, currentStatus) {
  let cap = BID_SUBMIT_STATUS_OPTIONS.length - 1;
  for (const raw of [initialStatus, currentStatus]) {
    const key = normalizeBidSubmitStatus(raw);
    if (!key || !TERMINAL_SET.has(key)) continue;
    const idx = optionIndex(key);
    if (idx >= 0) cap = Math.min(cap, idx);
  }
  return cap;
}

export function bidSubmitStatusOptionsForForm(initialStatus, currentStatus) {
  const cap = getBidSubmitPipelineCapIndex(initialStatus, currentStatus);
  return BID_SUBMIT_STATUS_OPTIONS.slice(0, cap + 1);
}

export function isBidSubmitPipelineClosed(initialStatus, currentStatus) {
  return (
    closesBidSubmitPipeline(currentStatus) || closesBidSubmitPipeline(initialStatus)
  );
}