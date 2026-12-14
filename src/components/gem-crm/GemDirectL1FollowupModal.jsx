"use client";

import { useEffect, useState } from "react";
import { Loader2, X, MessageSquarePlus, CalendarDays } from "lucide-react";
import toast from "react-hot-toast";
import {
  DIRECT_L1_CALL_STATUSES,
  DIRECT_L1_STATUSES,
  labelDirectCallStatus,
  labelDirectL1Status,
} from "@/lib/gemDirectL1Links";
import GemNeworderPaymentSummary from "@/components/gem-crm/GemNeworderPaymentSummary";
import GemNeworderOrderIdField from "@/components/gem-crm/GemNeworderOrderIdField";

function GoldenWave() {
  return (
    <svg
      className="absolute top-0 right-0 h-28 w-full pointer-events-none"
      viewBox="0 0 1440 120"
      preserveAspectRatio="none"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M0,40 C320,120 640,0 960,40 C1120,60 1280,100 1440,30 L1440,0 L0,0 Z"
        fill="url(#goldWave)"
        opacity="0.35"
      />
      <path
        d="M0,60 C360,130 720,10 1080,60 C1200,76 1320,110 1440,50 L1440,0 L0,0 Z"
        fill="url(#goldWave2)"
        opacity="0.25"
      />
      <defs>
        <linearGradient id="goldWave" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="50%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#f59e0b" />
        </linearGradient>
        <linearGradient id="goldWave2" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#fef3c7" />
          <stop offset="100%" stopColor="#fcd34d" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export default function GemDirectL1FollowupModal({ link, onClose, onSaved }) {
  const [note, setNote] = useState("");
  const [callStatus, setCallStatus] = useState("");
  const [status, setStatus] = useState(link?.status || "pending");
  const [gemOrderId, setGemOrderId] = useState(() => String(link?.order_id ?? "").trim());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setNote("");
    setCallStatus("");
    setStatus(link?.status || "pending");
    setGemOrderId(String(link?.order_id ?? "").trim());
  }, [link?.id, link?.status, link?.order_id]);

  if (!link) return null;

  const statusWon = String(status).toLowerCase() === "won";
  const title = link.direct_l1_id || `#${link.id}`;
  const subtitle = link.dept_company || link.gem_customer_company_name || "";

  const handleSave = async () => {
    const trimmed = note.trim();
    if (!trimmed) {
      toast.error("Follow-up note is required");
      return;
    }
    const orderIdForSave = gemOrderId.trim();
    if (statusWon && !orderIdForSave) {
      toast.error("Order ID is required when status is Won");
      return;
    }
    try {
      setSaving(true);
      const res = await fetch(`/api/gem-crm/support/direct-l1-links/${link.id}/followups`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          note: trimmed,
          call_status: callStatus || null,
          status,
          ...(statusWon ? { order_id: orderIdForSave } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to add follow-up");
      toast.success("Follow-up added");
      onSaved?.();
      onClose?.();
    } catch (e) {
      toast.error(e.message || "Failed to add follow-up");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4" role="dialog" aria-modal>
      <button
        type="button"
        className="absolute inset-0 bg-slate-900/50"
        aria-label="Close"
        onClick={onClose}
      />
      <div className="relative flex max-h-[min(92vh,720px)] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-amber-100 bg-white shadow-xl">
        <div className="relative shrink-0">
          <GoldenWave />
          <div className="relative flex items-start justify-between gap-3 px-5 py-4">
            <div className="flex items-start gap-3 min-w-0">
              <span className="flex items-center justify-center w-12 h-12 rounded-full bg-gradient-to-br from-amber-400 to-orange-500 text-white shrink-0 shadow-md">
                <MessageSquarePlus className="w-6 h-6" />
              </span>
              <div className="min-w-0">
                <h2 className="text-xl font-bold text-gray-900">Add Follow-up</h2>
                <p className="mt-0.5 truncate text-sm text-gray-600 font-medium" title={title}>
                  {title}
                </p>
                {subtitle ? (
                  <p className="mt-0.5 line-clamp-1 text-xs text-gray-500">{subtitle}</p>
                ) : null}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex items-center justify-center w-9 h-9 rounded-full border border-gray-200 bg-white/80 text-gray-500 hover:bg-gray-50 hover:text-gray-800 shrink-0 transition-colors"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5">
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
              >
                {DIRECT_L1_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {labelDirectL1Status(s)}
                  </option>
                ))}
              </select>
            </div>

            {statusWon ? (
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Order ID <span className="text-rose-500">*</span>
                </label>
                <GemNeworderOrderIdField
                  value={gemOrderId}
                  onChange={setGemOrderId}
                  required
                  helperText="Required when Won. Search New Order — only saved CRM orders can be linked. Payment loads automatically."
                />
                <div className="mt-3">
                  <GemNeworderPaymentSummary orderId={gemOrderId} />
                </div>
              </div>
            ) : null}

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                Call status
              </label>
              <div className="flex flex-wrap gap-2">
                {DIRECT_L1_CALL_STATUSES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setCallStatus((prev) => (prev === s ? "" : s))}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition ${
                      callStatus === s
                        ? "border-amber-400 bg-amber-100 text-amber-800"
                        : "border-slate-200 bg-white text-slate-600 hover:border-amber-300 hover:bg-amber-50"
                    }`}
                  >
                    <CalendarDays className="h-3.5 w-3.5" aria-hidden />
                    {labelDirectCallStatus(s)}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                Follow-up note <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={5}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Write what was discussed with the customer…"
                className="w-full resize-none rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
              />
            </div>
          </div>
        </div>

        <div className="shrink-0 flex justify-end gap-3 px-5 py-4 border-t border-amber-100 bg-gradient-to-r from-amber-50/40 to-orange-50/40">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-5 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
          >
            <X className="w-4 h-4" />
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:from-amber-600 hover:to-orange-600 transition-colors disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <MessageSquarePlus className="w-4 h-4" />
            )}
            Save follow-up
          </button>
        </div>
      </div>
    </div>
  );
}