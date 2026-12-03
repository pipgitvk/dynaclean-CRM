"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Loader2, X, CalendarDays, Building2, User, Phone, Mail, Paperclip } from "lucide-react";
import toast from "react-hot-toast";
import GemBidFollowupSection from "@/components/gem-crm/GemBidFollowupSection";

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

export default function GemBidFollowupModal({ bidId, onClose, onSaved }) {
  const [loading, setLoading] = useState(true);
  const [row, setRow] = useState(null);
  const [footerSaving, setFooterSaving] = useState(false);
  const sectionRef = useRef(null);

  const load = useCallback(async () => {
    if (!bidId) return;
    try {
      setLoading(true);
      const res = await fetch(`/api/gem-crm/support/bids/${bidId}/followup`, {
        credentials: "include",
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "Not found");
      setRow(json.data);
    } catch (e) {
      toast.error(e.message || "Failed to load");
      setRow(null);
    } finally {
      setLoading(false);
    }
  }, [bidId]);

  useEffect(() => {
    load();
  }, [load]);

  if (!bidId) return null;

  const d = row?.department || {};
  const title = row?.display_bid_no || `#${bidId}`;

  const hasDeptInfo =
    d.customer_id || d.company || d.client_name || d.contact || d.email;

  const handleFooterSave = async () => {
    const save = sectionRef.current?.save;
    if (!save) return;
    setFooterSaving(true);
    try {
      await save();
    } finally {
      setFooterSaving(false);
    }
  };

  const DeptRow = ({ icon: Icon, label, value, isLink = false }) => {
    if (value === null || value === undefined || value === "") return null;
    return (
      <div className="flex items-start gap-3 py-1">
        <span className="flex items-center justify-center w-6 h-6 rounded-md bg-amber-50 text-amber-600 shrink-0 mt-0.5">
          <Icon className="w-3.5 h-3.5" />
        </span>
        <div className="text-sm text-gray-800 min-w-0">
          <span className="font-medium text-gray-900">{label}:</span>{" "}
          {isLink ? (
            <Link
              href={isLink}
              className="font-semibold text-violet-700 hover:underline"
            >
              {value}
            </Link>
          ) : (
            <span className="text-gray-700">{value}</span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4" role="dialog" aria-modal>
      <button
        type="button"
        className="absolute inset-0 bg-slate-900/50"
        aria-label="Close"
        onClick={onClose}
      />
      <div className="relative flex max-h-[min(92vh,780px)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-amber-100 bg-white shadow-xl">
        {/* Header with golden wave */}
        <div className="relative shrink-0">
          <GoldenWave />
          <div className="relative flex items-start justify-between gap-3 px-5 py-4">
            <div className="flex items-start gap-3 min-w-0">
              <span className="flex items-center justify-center w-12 h-12 rounded-full bg-gradient-to-br from-amber-400 to-orange-500 text-white shrink-0 shadow-md">
                <CalendarDays className="w-6 h-6" />
              </span>
              <div className="min-w-0">
                <h2 className="text-xl font-bold text-gray-900">Bid follow-up</h2>
                <p className="mt-0.5 truncate text-sm text-gray-600 font-medium" title={title}>
                  {title}
                </p>
                {row?.bid_title ? (
                  <p className="mt-0.5 line-clamp-1 text-xs text-gray-500">{row.bid_title}</p>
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

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-9 w-9 animate-spin text-amber-500" />
            </div>
          ) : !row ? (
            <p className="py-12 text-center text-sm text-slate-500">Bid not found.</p>
          ) : (
            <div className="space-y-4">
              {/* Department card */}
              <div className="rounded-xl border border-amber-100 bg-white shadow-sm overflow-hidden">
                <div className="flex items-center gap-2 px-4 py-3 bg-gradient-to-r from-amber-50 to-orange-50 border-b border-amber-100">
                  <span className="flex items-center justify-center w-7 h-7 rounded-lg bg-amber-100 text-amber-700">
                    <Building2 className="w-4 h-4" />
                  </span>
                  <h3 className="text-sm font-bold text-gray-800">Department</h3>
                </div>
                <div className="p-4">
                  {d.customer_id ? (
                    <Link
                      href={`/admin-dashboard/view-customer/${d.customer_id}`}
                      className="inline-block mb-2 px-3 py-1 rounded-full bg-violet-50 border border-violet-200 text-violet-700 text-sm font-semibold hover:bg-violet-100"
                    >
                      Customer #{d.customer_id}
                    </Link>
                  ) : null}
                  <div className="mt-1">
                    <DeptRow icon={Building2} label="Company" value={d.company} />
                    <DeptRow icon={User} label="Client" value={d.client_name} />
                    <DeptRow icon={Phone} label="Contact" value={d.contact} />
                    <DeptRow icon={Mail} label="Mail" value={d.email} />
                  </div>
                  {!hasDeptInfo ? (
                    <p className="text-sm text-gray-400">—</p>
                  ) : null}
                </div>
              </div>

              {/* Follow-up section */}
              <GemBidFollowupSection
                ref={sectionRef}
                bidId={bidId}
                embedded
                hideActionButtons
                showHistoryWhenEmbedded
                bidFinancialRow={row}
                scheduledNextFollowup={row.next_followup_date}
                initialBidSubmitStatus={row.bid_submit_status}
                initialFinancialBid={row}
                onCallStatusSaved={(cs) => setRow((r) => (r ? { ...r, call_status: cs } : r))}
                onBidSubmitStatusSaved={(status) =>
                  setRow((r) => (r ? { ...r, bid_submit_status: status } : r))
                }
                onNextFollowupSaved={(next) =>
                  setRow((r) => (r ? { ...r, next_followup_date: next } : r))
                }
                onSaved={() => {
                  onSaved?.();
                  load();
                }}
              />
            </div>
          )}
        </div>

        {/* Footer buttons */}
        {!loading && row ? (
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
              onClick={handleFooterSave}
              disabled={footerSaving}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:from-amber-600 hover:to-orange-600 transition-colors disabled:opacity-50"
            >
              {footerSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Paperclip className="w-4 h-4" />
              )}
              Save follow-up
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
