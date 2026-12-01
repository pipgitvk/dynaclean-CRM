"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import {
  BID_FOLLOWUP_CALL_STATUSES,
  formatBidFollowedDisplay,
  formatBidNextFollowupDisplay,
  isNextFollowupBeforeFollowed,
  labelBidFollowupCallStatus,
  nowDatetimeLocal,
} from "@/lib/gemBidFollowups";

export default function GemBidFollowupSection({
  bidId,
  scheduledNextFollowup,
  onCallStatusSaved,
  onNextFollowupSaved,
}) {
  const [followups, setFollowups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState("");
  const [callStatus, setCallStatus] = useState("");
  const [nextFollowupDate, setNextFollowupDate] = useState("");
  const [followedDate, setFollowedDate] = useState(() => nowDatetimeLocal());

  const load = useCallback(async () => {
    if (!bidId) return;
    try {
      setLoading(true);
      const res = await fetch(`/api/gem-crm/support/bids/${bidId}/followups`, {
        credentials: "include",
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to load");
      setFollowups(json.data || []);
    } catch (e) {
      toast.error(e.message || "Failed to load follow-ups");
      setFollowups([]);
    } finally {
      setLoading(false);
    }
  }, [bidId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const tick = () => setFollowedDate(nowDatetimeLocal());
    tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, []);

  const handleNextFollowupChange = (value) => {
    if (value && followedDate && isNextFollowupBeforeFollowed(value, followedDate)) {
      toast.error("Next follow-up cannot be earlier than followed date");
      return;
    }
    setNextFollowupDate(value);
  };

  const saveFollowup = async () => {
    const trimmed = note.trim();
    if (!trimmed) {
      toast.error("Follow-up note is required");
      return;
    }
    const followedAtSave = nowDatetimeLocal();
    setFollowedDate(followedAtSave);
    if (
      nextFollowupDate &&
      isNextFollowupBeforeFollowed(nextFollowupDate, followedAtSave)
    ) {
      toast.error("Next follow-up cannot be earlier than followed date");
      return;
    }
    try {
      setSaving(true);
      const res = await fetch(`/api/gem-crm/support/bids/${bidId}/followups`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          note: trimmed,
          call_status: callStatus || null,
          followed_date: followedAtSave,
          ...(nextFollowupDate ? { next_followup_date: nextFollowupDate } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to save");
      setFollowups(json.data || []);
      setNote("");
      setCallStatus("");
      setNextFollowupDate("");
      setFollowedDate(nowDatetimeLocal());
      if (callStatus) onCallStatusSaved?.(callStatus);
      if (json.next_followup_date !== undefined) {
        onNextFollowupSaved?.(json.next_followup_date);
      }
      toast.success("Follow-up saved");
    } catch (e) {
      toast.error(e.message || "Failed to save follow-up");
    } finally {
      setSaving(false);
    }
  };

  if (!bidId) return null;

  return (
    <section
      id="bid-followups"
      className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
    >
      <h2 className="text-lg font-semibold text-gray-900">Follow-up</h2>
      <p className="mt-1 text-sm text-slate-500">Saved to bid follow-up history.</p>
      {scheduledNextFollowup ? (
        <p className="mt-2 text-sm text-slate-700">
          <span className="font-medium text-slate-500">Scheduled next follow-up: </span>
          {formatBidNextFollowupDisplay(scheduledNextFollowup)}
        </p>
      ) : null}

      <div className="mt-4 space-y-3 rounded-lg border border-slate-100 bg-slate-50/80 p-4">
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Note</label>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            placeholder="Follow-up details…"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[11rem] flex-1 sm:max-w-[14rem]">
            <label className="mb-1 block text-sm font-medium text-gray-700">Followed date</label>
            <input
              type="datetime-local"
              value={followedDate}
              readOnly
              className="w-full cursor-default rounded-lg border border-gray-200 bg-slate-100 px-3 py-2 text-sm text-slate-700"
              title="Auto-set to current date & time when you save"
            />
          </div>
          <div className="min-w-[11rem] flex-1 sm:max-w-[14rem]">
            <label className="mb-1 block text-sm font-medium text-gray-700">Next follow-up</label>
            <input
              type="datetime-local"
              value={nextFollowupDate}
              min={followedDate || undefined}
              onChange={(e) => handleNextFollowupChange(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="min-w-[10rem]">
            <label className="mb-1 block text-sm font-medium text-gray-700">Call type (optional)</label>
            <select
              value={callStatus}
              onChange={(e) => setCallStatus(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            >
              <option value="">—</option>
              {BID_FOLLOWUP_CALL_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {labelBidFollowupCallStatus(s)}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={saveFollowup}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Save follow-up
          </button>
        </div>
      </div>

      <h3 className="mb-3 mt-6 text-base font-semibold text-gray-900">Follow-up history</h3>
      {loading ? (
        <div className="flex justify-center py-6">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
        </div>
      ) : followups.length === 0 ? (
        <p className="text-sm text-slate-500">No history yet.</p>
      ) : (
        <ul className="space-y-3">
          {followups.map((f) => (
            <li
              key={f.followup_id}
              className="rounded-lg border border-slate-100 bg-white p-3 text-sm shadow-sm"
            >
              <p className="whitespace-pre-wrap text-slate-800">{f.note}</p>
              <p className="mt-2 text-xs text-slate-500">
                Followed:{" "}
                {formatBidFollowedDisplay(f.followed_date || f.created_at)} ·{" "}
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
    </section>
  );
}