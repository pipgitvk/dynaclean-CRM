"use client";

import { X } from "lucide-react";
import {
  formatBidFollowedDisplay,
  formatBidNextFollowupDisplay,
  labelBidFollowupCallStatus,
} from "@/lib/gemBidFollowups";

export default function BidFollowupHistoryModal({ row, onClose }) {
  if (!row) return null;
  const count = row.followup_count || 0;
  const list = row.followups || [];
  const title = row.bid_number?.trim() || row.gem_bid_no?.trim() || `#${row.bid_id}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal>
      <button type="button" className="absolute inset-0 bg-slate-900/50" aria-label="Close" onClick={onClose} />
      <div className="relative flex max-h-[min(85vh,640px)] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Follow-up history</h2>
            <p className="mt-0.5 text-sm text-slate-500">{title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {count === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No follow-up history yet.</p>
          ) : (
            <ul className="space-y-3">
              {list.map((f) => (
                <li key={f.followup_id} className="rounded-lg border border-slate-100 bg-slate-50 p-3 text-sm">
                  <p className="whitespace-pre-wrap text-slate-800">{f.note}</p>
                  <p className="mt-2 text-xs text-slate-500">
                    Followed: {formatBidFollowedDisplay(f.followed_date || f.created_at)} ·{" "}
                    {labelBidFollowupCallStatus(f.call_status)}
                    {f.next_followup_date
                      ? ` · Next: ${formatBidNextFollowupDisplay(f.next_followup_date)}`
                      : ""}{" "}
                    · {f.created_by || "—"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="border-t border-slate-200 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-lg border border-slate-200 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}