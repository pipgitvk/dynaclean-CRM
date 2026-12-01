"use client";

import {
  WORKFLOW_BID_STATUSES,
  WORKFLOW_BID_STATUS_LABELS,
  WORKFLOW_BID_STATUS_TAG_STYLES,
} from "@/lib/gemSupportBidStatus";

export default function BidWorkflowStatusTags({ value = "", onChange, disabled = false }) {
  return (
    <div className="md:col-span-2">
      <p className="mb-2 text-sm font-medium text-gray-700">Pipeline status (tags)</p>
      <div className="flex flex-wrap gap-2">
        {WORKFLOW_BID_STATUSES.map((key) => {
          const active = value === key;
          const style = WORKFLOW_BID_STATUS_TAG_STYLES[key] || "border-slate-200 bg-slate-50 text-slate-700";
          return (
            <button
              key={key}
              type="button"
              disabled={disabled}
              onClick={() => onChange?.(key)}
              className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold transition-all ${
                active
                  ? `ring-2 ring-blue-400 ring-offset-1 ${style}`
                  : `${style} opacity-80 hover:opacity-100`
              } disabled:cursor-not-allowed disabled:opacity-40`}
            >
              {WORKFLOW_BID_STATUS_LABELS[key]}
            </button>
          );
        })}
      </div>
    </div>
  );
}