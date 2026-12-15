"use client";

import {
  SUPPORT_BID_STATUS_LABELS,
  WORKFLOW_BID_STATUS_LABELS,
  WORKFLOW_BID_STATUS_TAG_STYLES,
  bidStatusToSupportForm,
  workflowStatusFromDb,
} from "@/lib/gemSupportBidStatus";
import {
  BID_SUBMIT_STATUS_TAG_STYLE,
  labelBidSubmitStatus,
  normalizeBidSubmitStatus,
} from "@/lib/gemBidSubmitStatus";

const OUTCOME_TAG_STYLES = {
  pending: "border-amber-200 bg-amber-50 text-amber-900",
  won: "border-emerald-200 bg-emerald-50 text-emerald-900",
  lost: "border-rose-200 bg-rose-50 text-rose-900",
};

export function BidOutcomeStatusCell({ bidStatus }) {
  const outcome = bidStatusToSupportForm(bidStatus);

  return (
    <span
      className={`inline-flex w-fit rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
        OUTCOME_TAG_STYLES[outcome] || OUTCOME_TAG_STYLES.pending
      }`}
    >
      {SUPPORT_BID_STATUS_LABELS[outcome]}
    </span>
  );
}

export function BidPipelineTagCell({ bidStatus, bidSubmitStatus }) {
  const submitKey = normalizeBidSubmitStatus(bidSubmitStatus);
  const submitLabel = labelBidSubmitStatus(bidSubmitStatus);
  if (submitLabel) {
    const submitStyle =
      submitKey === "rejected"
        ? "border-rose-200 bg-rose-50 text-rose-900"
        : BID_SUBMIT_STATUS_TAG_STYLE;
    return (
      <span
        className={`inline-flex w-fit rounded-full border px-2.5 py-0.5 text-xs font-semibold ${submitStyle}`}
      >
        {submitLabel}
      </span>
    );
  }

  const pipeline = workflowStatusFromDb(bidStatus);
  if (!pipeline) {
    return <span className="text-slate-400">—</span>;
  }

  return (
    <span
      className={`inline-flex w-fit rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
        WORKFLOW_BID_STATUS_TAG_STYLES[pipeline] ||
        "border-slate-200 bg-slate-50 text-slate-700"
      }`}
    >
      {WORKFLOW_BID_STATUS_LABELS[pipeline] || pipeline}
    </span>
  );
}