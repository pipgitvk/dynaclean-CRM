"use client";

import { useCallback, useEffect, useState } from "react";
import { X, Clock, Phone, User, CalendarDays, Loader2, MessageSquare } from "lucide-react";
import { labelDirectCallStatus } from "@/lib/gemDirectL1Links";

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

function formatDateTime(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function MetaItem({ icon: Icon, label, value, badge = false }) {
  return (
    <div className="flex items-center gap-2 min-w-0">
      <Icon className="w-4 h-4 text-amber-500 shrink-0" />
      <div className="min-w-0">
        <p className="text-xs text-gray-500 leading-tight">{label}</p>
        {badge ? (
          <span className="inline-block mt-0.5 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold">
            {value}
          </span>
        ) : (
          <p className="text-sm font-semibold text-gray-800 truncate">{value}</p>
        )}
      </div>
    </div>
  );
}

export default function GemDirectL1FollowupHistoryModal({ link, onClose }) {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!link?.id) return;
    try {
      setLoading(true);
      const res = await fetch(`/api/gem-crm/support/direct-l1-links/${link.id}`, {
        credentials: "include",
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Failed to load");
      setList(json.data?.followups || []);
    } catch {
      setList([]);
    } finally {
      setLoading(false);
    }
  }, [link]);

  useEffect(() => {
    load();
  }, [load]);

  if (!link) return null;

  const title = link.direct_l1_id || `#${link.id}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4" role="dialog" aria-modal>
      <button
        type="button"
        className="absolute inset-0 bg-slate-900/50"
        aria-label="Close"
        onClick={onClose}
      />
      <div className="relative flex max-h-[min(88vh,720px)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-amber-100 bg-white shadow-xl">
        {/* Header */}
        <div className="relative shrink-0">
          <GoldenWave />
          <div className="relative flex items-start justify-between gap-3 px-5 py-4">
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex items-center justify-center w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-300 to-orange-400 text-white shrink-0 shadow-md">
                <Clock className="w-6 h-6" />
              </span>
              <div className="min-w-0">
                <h2 className="text-xl font-bold text-gray-900">Follow-up History</h2>
                <p className="mt-0.5 truncate text-sm text-gray-500 font-medium" title={title}>
                  {title}
                </p>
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

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5">
          {loading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-9 w-9 animate-spin text-amber-500" />
            </div>
          ) : list.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">No follow-up history yet.</p>
          ) : (
            <div className="relative">
              {/* vertical connector line */}
              <div className="absolute left-[22px] top-3 bottom-3 w-0.5 bg-amber-200/60" />
              <ul className="space-y-5">
                {list.map((f) => (
                  <li key={f.followup_id} className="relative flex gap-4">
                    {/* timeline icon */}
                    <span className="relative z-10 flex items-center justify-center w-11 h-11 rounded-full bg-amber-400 text-white shadow-md border-4 border-white shrink-0">
                      <Phone className="w-5 h-5" />
                    </span>

                    {/* card */}
                    <div className="flex-1 rounded-xl border border-amber-100 bg-amber-50/30 shadow-sm overflow-hidden">
                      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 px-4 py-3">
                        <MetaItem
                          icon={CalendarDays}
                          label="Followed:"
                          value={formatDateTime(f.created_at)}
                        />
                        <MetaItem
                          icon={Phone}
                          label="Call Type:"
                          value={labelDirectCallStatus(f.call_status)}
                          badge
                        />
                        <MetaItem icon={User} label="By:" value={f.created_by || "—"} badge />
                      </div>
                      <div className="flex items-start gap-2 border-t border-amber-100 bg-white/60 px-4 py-3">
                        <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                            Note
                          </p>
                          <p className="mt-1 whitespace-pre-wrap text-sm font-medium leading-relaxed text-slate-900">
                            {String(f.note || "").trim() || "—"}
                          </p>
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 flex justify-center px-5 py-4 border-t border-amber-100 bg-gradient-to-r from-amber-50/40 to-orange-50/40">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-2 rounded-xl border-2 border-amber-400 px-8 py-2.5 text-sm font-bold text-amber-700 hover:bg-amber-50 transition-colors"
          >
            <X className="w-4 h-4" />
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
