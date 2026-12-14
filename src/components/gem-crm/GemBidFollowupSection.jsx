"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useState,
} from "react";
import { Loader2, CalendarDays, MessageSquare, Phone, User, ListChecks } from "lucide-react";
import toast from "react-hot-toast";
import {
  BID_FOLLOWUP_CALL_STATUSES,
  formatBidFollowedDisplay,
  formatBidNextFollowupDisplay,
  isNextFollowupBeforeFollowed,
  labelBidFollowupCallStatus,
  nowDatetimeLocal,
} from "@/lib/gemBidFollowups";
import {
  bidSubmitStatusOptionsForForm,
  closesBidSubmitPipeline,
  DEFAULT_BID_SUBMIT_STATUS,
  isBidSubmitPipelineClosed,
  labelBidSubmitStatus,
  normalizeBidSubmitStatus,
} from "@/lib/gemBidSubmitStatus";
import {
  financialRankingFromBidRow,
  financialRankingToFormInput,
  hasCompleteFinancialRanking,
  validateFinancialRankingForm,
} from "@/lib/gemBidFinancialRanking";
import GemBidFinancialRankingModal from "@/components/gem-crm/GemBidFinancialRankingModal";
import FinancialRankingHistoryBlock from "@/components/gem-crm/FinancialRankingHistoryBlock";
import { financialRankingForFollowupRow } from "@/lib/gemBidFinancialRanking";
import { BIDS_PAYMENT_FOLLOWUP_SUBMIT_STATUS } from "@/lib/gemBidsPaymentFollowup";
import GemNeworderOrderIdField from "@/components/gem-crm/GemNeworderOrderIdField";
import GemNeworderPaymentSummary from "@/components/gem-crm/GemNeworderPaymentSummary";

const MAX_NOTE = 500;

const inputCls =
  "w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none text-sm bg-white";

const labelCls = "block text-sm font-medium text-gray-700 mb-1";

function FieldIcon({ icon: Icon }) {
  return (
    <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-amber-500">
      <Icon className="w-4 h-4" />
    </span>
  );
}

function GemBidFollowupSection(
  {
    bidId,
    scheduledNextFollowup,
    onCallStatusSaved,
    onNextFollowupSaved,
    onBidSubmitStatusSaved,
    initialBidSubmitStatus = "",
    initialFinancialBid = null,
    bidFinancialRow = null,
    onSaved,
    embedded = false,
    hideActionButtons = false,
    showHistoryWhenEmbedded = false,
  },
  ref,
) {
  const [followups, setFollowups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState("");
  const [callStatus, setCallStatus] = useState("");
  const [bidSubmitStatus, setBidSubmitStatus] = useState(
    () =>
      normalizeBidSubmitStatus(initialBidSubmitStatus) ||
      DEFAULT_BID_SUBMIT_STATUS,
  );
  const [nextFollowupDate, setNextFollowupDate] = useState("");
  const [followedDate, setFollowedDate] = useState(() => nowDatetimeLocal());
  const [financialRanking, setFinancialRanking] = useState(null);
  const [financialModalOpen, setFinancialModalOpen] = useState(false);
  const [statusBeforeFinancial, setStatusBeforeFinancial] = useState("");
  const [crmOrderId, setCrmOrderId] = useState(() =>
    String(initialFinancialBid?.order_id ?? "").trim(),
  );

  useEffect(() => {
    const form = financialRankingFromBidRow(initialFinancialBid);
    if (hasCompleteFinancialRanking(form)) {
      const checked = validateFinancialRankingForm(form);
      if (checked.ok) setFinancialRanking(checked.data);
    } else {
      setFinancialRanking(null);
    }
  }, [initialFinancialBid, bidId]);

  useEffect(() => {
    setCrmOrderId(String(initialFinancialBid?.order_id ?? "").trim());
  }, [bidId, initialFinancialBid?.order_id]);

  const load = useCallback(async () => {
    if (!bidId) return;
    if (embedded && !showHistoryWhenEmbedded) return;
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
  }, [bidId, embedded, showHistoryWhenEmbedded]);

  useEffect(() => {
    if (embedded && !showHistoryWhenEmbedded) {
      setLoading(false);
      return;
    }
    load();
  }, [load, embedded, showHistoryWhenEmbedded]);

  useEffect(() => {
    const tick = () => setFollowedDate(nowDatetimeLocal());
    tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    setBidSubmitStatus(
      normalizeBidSubmitStatus(initialBidSubmitStatus) || DEFAULT_BID_SUBMIT_STATUS,
    );
  }, [initialBidSubmitStatus, bidId]);

  const bidSubmitStatusOptions = useMemo(
    () => bidSubmitStatusOptionsForForm(initialBidSubmitStatus, bidSubmitStatus),
    [initialBidSubmitStatus, bidSubmitStatus],
  );

  const pipelineClosed = isBidSubmitPipelineClosed(
    initialBidSubmitStatus,
    bidSubmitStatus,
  );

  useEffect(() => {
    if (!pipelineClosed) return;
    setNextFollowupDate("");
  }, [pipelineClosed]);

  useEffect(() => {
    const allowed = new Set(bidSubmitStatusOptions.map((o) => o.value));
    if (bidSubmitStatus && !allowed.has(bidSubmitStatus)) {
      setBidSubmitStatus(
        normalizeBidSubmitStatus(initialBidSubmitStatus) || DEFAULT_BID_SUBMIT_STATUS,
      );
    }
  }, [bidSubmitStatusOptions, bidSubmitStatus, initialBidSubmitStatus]);

  const handleBidSubmitStatusChange = (value) => {
    if (value === "financial_completed") {
      setStatusBeforeFinancial(bidSubmitStatus);
      setBidSubmitStatus(value);
      setFinancialModalOpen(true);
      return;
    }
    setBidSubmitStatus(value);
    if (closesBidSubmitPipeline(value)) {
      setNextFollowupDate("");
    }
  };

  const closeFinancialModal = () => {
    setFinancialModalOpen(false);
    if (!financialRanking) {
      setBidSubmitStatus(
        statusBeforeFinancial || normalizeBidSubmitStatus(initialBidSubmitStatus) || "",
      );
    }
  };

  const confirmFinancialModal = (data) => {
    setFinancialRanking(data);
    setFinancialModalOpen(false);
    toast.success("Financial ranking saved — continue with follow-up note");
  };

  const handleNextFollowupChange = (value) => {
    if (pipelineClosed) return;
    if (value && followedDate && isNextFollowupBeforeFollowed(value, followedDate)) {
      toast.error("Next follow-up cannot be earlier than followed date");
      return;
    }
    setNextFollowupDate(value);
  };

  const saveFollowup = useCallback(async () => {
    const trimmed = note.trim();
    if (!trimmed) {
      toast.error("Follow-up note is required");
      return;
    }
    const mode = String(callStatus || "").trim().toLowerCase();
    if (!mode || !BID_FOLLOWUP_CALL_STATUSES.includes(mode)) {
      toast.error("Communication mode is required");
      return;
    }
    const followedAtSave = nowDatetimeLocal();
    setFollowedDate(followedAtSave);
    const closed = isBidSubmitPipelineClosed(initialBidSubmitStatus, bidSubmitStatus);
    if (
      !closed &&
      nextFollowupDate &&
      isNextFollowupBeforeFollowed(nextFollowupDate, followedAtSave)
    ) {
      toast.error("Next follow-up cannot be earlier than followed date");
      return;
    }
    if (bidSubmitStatus === "financial_completed" && !financialRanking) {
      setFinancialModalOpen(true);
      toast.error("Complete our position and top 3 companies (L1–L3)");
      return;
    }
    if (bidSubmitStatus === BIDS_PAYMENT_FOLLOWUP_SUBMIT_STATUS && !crmOrderId.trim()) {
      toast.error("Order ID is required when status is Order confirmed");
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
          call_status: mode,
          bid_submit_status: bidSubmitStatus || null,
          followed_date: followedAtSave,
          ...(closed
            ? { next_followup_date: null }
            : nextFollowupDate
              ? { next_followup_date: nextFollowupDate }
              : {}),
          ...(bidSubmitStatus === "financial_completed" && financialRanking
            ? { financial_ranking: financialRanking }
            : {}),
          ...(bidSubmitStatus === BIDS_PAYMENT_FOLLOWUP_SUBMIT_STATUS
            ? { order_id: crmOrderId.trim() }
            : {}),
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
      onBidSubmitStatusSaved?.(bidSubmitStatus || null);
      if (json.next_followup_date !== undefined) {
        onNextFollowupSaved?.(json.next_followup_date);
      }
      if (embedded && showHistoryWhenEmbedded) {
        await load();
      }
      toast.success("Follow-up saved");
      onSaved?.();
    } catch (e) {
      toast.error(e.message || "Failed to save follow-up");
    } finally {
      setSaving(false);
    }
  }, [
    note,
    callStatus,
    bidSubmitStatus,
    nextFollowupDate,
    bidId,
    onCallStatusSaved,
    onBidSubmitStatusSaved,
    onNextFollowupSaved,
    onSaved,
    initialBidSubmitStatus,
    financialRanking,
    crmOrderId,
    embedded,
    showHistoryWhenEmbedded,
    load,
  ]);

  useImperativeHandle(ref, () => ({ save: saveFollowup, saving }), [saveFollowup, saving]);

  if (!bidId) return null;

  return (
    <section
      id="bid-followups"
      className={
        embedded
          ? "rounded-xl border border-amber-100 bg-white shadow-sm overflow-hidden"
          : "rounded-xl border border-amber-100 bg-white shadow-sm overflow-hidden"
      }
    >
      {/* Header */}
      <div className="flex items-center gap-2 px-4 py-3 bg-gradient-to-r from-amber-50 to-orange-50 border-b border-amber-100">
        <span className="flex items-center justify-center w-7 h-7 rounded-lg bg-amber-100 text-amber-700">
          <CalendarDays className="w-4 h-4" />
        </span>
        <h2 className="text-sm font-bold text-gray-800">Follow-up</h2>
      </div>

      <div className="p-4 space-y-4">
        {!embedded ? (
          <p className="text-sm text-slate-500">Saved to bid follow-up history.</p>
        ) : null}
        {scheduledNextFollowup && !pipelineClosed ? (
          <p className="text-sm text-slate-700">
            <span className="font-medium text-slate-500">Scheduled next follow-up: </span>
            {formatBidNextFollowupDisplay(scheduledNextFollowup)}
          </p>
        ) : null}

        {/* Fields row */}
        <div
          className={`grid grid-cols-1 gap-4 ${pipelineClosed ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}
        >
          <div>
            <label className={labelCls}>Followed date <span className="text-red-500">*</span></label>
            <div className="relative">
              <FieldIcon icon={CalendarDays} />
              <input
                type="datetime-local"
                value={followedDate}
                readOnly
                className={`${inputCls} cursor-default pl-9 bg-gray-50`}
                title="Auto-set to current date & time when you save"
              />
            </div>
          </div>

          {!pipelineClosed ? (
            <div>
              <label className={labelCls}>
                Next follow-up <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <FieldIcon icon={CalendarDays} />
                <input
                  type="datetime-local"
                  value={nextFollowupDate}
                  min={followedDate || undefined}
                  onChange={(e) => handleNextFollowupChange(e.target.value)}
                  className={`${inputCls} pl-9`}
                />
              </div>
            </div>
          ) : null}

          <div>
            <label className={labelCls}>
              Communication mode <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <FieldIcon icon={MessageSquare} />
              <select
                value={callStatus}
                onChange={(e) => setCallStatus(e.target.value)}
                required
                className={`${inputCls} pl-9`}
              >
                <option value="">Select mode</option>
                {BID_FOLLOWUP_CALL_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {labelBidFollowupCallStatus(s)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div>
          <label className={labelCls}>Bid Submit Status</label>
          <div className="relative">
            <FieldIcon icon={ListChecks} />
            <select
              value={bidSubmitStatus}
              onChange={(e) => handleBidSubmitStatusChange(e.target.value)}
              className={`${inputCls} pl-9`}
            >
              <option value="">— Select —</option>
              {bidSubmitStatusOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          {pipelineClosed ? (
            <p className="text-xs text-slate-500">
              This bid is closed for follow-up scheduling. Only statuses up to the current
              outcome are available.
            </p>
          ) : null}
        </div>

        {bidSubmitStatus === BIDS_PAYMENT_FOLLOWUP_SUBMIT_STATUS ? (
          <div className="space-y-3 rounded-xl border border-emerald-100 bg-emerald-50/30 p-3">
            <label className={labelCls}>
              Order ID (New Order) <span className="text-red-500">*</span>
            </label>
            <GemNeworderOrderIdField
              value={crmOrderId}
              onChange={setCrmOrderId}
              inputClassName={`${inputCls} pl-9`}
              helperText="Required for Order confirmed. Bid will appear in payment follow-up; payment loads from this CRM order."
            />
            <GemNeworderPaymentSummary orderId={crmOrderId} />
          </div>
        ) : null}

        {/* Note */}
        <div>
          <label className={labelCls}>Note</label>
          <div className="relative">
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value.slice(0, MAX_NOTE))}
              rows={4}
              placeholder="Enter follow-up details..."
              className={`${inputCls} resize-none pr-14`}
            />
            <span className="absolute bottom-2 right-3 text-xs text-gray-400">
              {note.length}/{MAX_NOTE}
            </span>
          </div>
        </div>

        {/* Inline save button (only when not hidden) */}
        {!hideActionButtons ? (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={saveFollowup}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:from-amber-600 hover:to-orange-600 transition-colors disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Save follow-up
            </button>
          </div>
        ) : null}
      </div>

      {/* History */}
      {!embedded || showHistoryWhenEmbedded ? (
        <div className="px-4 pb-4">
          <h3 className="mb-4 mt-2 text-base font-semibold text-gray-900">Follow-up history</h3>
          {loading ? (
            <div className="flex justify-center py-6">
              <Loader2 className="h-8 w-8 animate-spin text-amber-500" />
            </div>
          ) : followups.length === 0 ? (
            <p className="text-sm text-slate-500">No history yet.</p>
          ) : (
            <div className="relative">
              <div className="absolute left-[22px] top-3 bottom-3 w-0.5 bg-amber-200/60" />
              <ul className="space-y-5">
                {followups.map((f) => {
                  const followed = formatBidFollowedDisplay(f.followed_date || f.created_at);
                  const next = f.next_followup_date
                    ? formatBidNextFollowupDisplay(f.next_followup_date)
                    : null;
                  const callLabel = labelBidFollowupCallStatus(f.call_status);
                  const submitLabel = labelBidSubmitStatus(f.bid_submit_status);
                  const by = f.created_by || "—";
                  const financialRanking = financialRankingForFollowupRow(
                    f,
                    bidFinancialRow || initialFinancialBid,
                  );
                  return (
                    <li key={f.followup_id} className="relative flex gap-4">
                      <span className="relative z-10 flex items-center justify-center w-11 h-11 rounded-full bg-amber-400 text-white shadow-md border-4 border-white shrink-0">
                        <Phone className="w-5 h-5" />
                      </span>
                      <div className="flex-1 rounded-xl border border-amber-100 bg-amber-50/30 shadow-sm overflow-hidden">
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 px-4 py-3">
                          <div className="flex items-center gap-2 min-w-0">
                            <CalendarDays className="w-4 h-4 text-amber-500 shrink-0" />
                            <div className="min-w-0">
                              <p className="text-xs text-gray-500 leading-tight">Followed:</p>
                              <p className="text-sm font-semibold text-gray-800 truncate">{followed}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 min-w-0">
                            <Phone className="w-4 h-4 text-amber-500 shrink-0" />
                            <div className="min-w-0">
                              <p className="text-xs text-gray-500 leading-tight">Call Type:</p>
                              <span className="inline-block mt-0.5 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold capitalize">
                                {callLabel || "—"}
                              </span>
                            </div>
                          </div>
                          {submitLabel ? (
                            <div className="flex items-center gap-2 min-w-0 md:col-span-2">
                              <ListChecks className="w-4 h-4 text-indigo-500 shrink-0" />
                              <div className="min-w-0">
                                <p className="text-xs text-gray-500 leading-tight">Bid Submit Status:</p>
                                <span className="inline-block mt-0.5 px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-900 text-xs font-semibold">
                                  {submitLabel}
                                </span>
                              </div>
                            </div>
                          ) : null}
                          {next ? (
                            <div className="flex items-center gap-2 min-w-0">
                              <CalendarDays className="w-4 h-4 text-amber-500 shrink-0" />
                              <div className="min-w-0">
                                <p className="text-xs text-gray-500 leading-tight">Next Follow-up:</p>
                                <p className="text-sm font-semibold text-gray-800 truncate">{next}</p>
                              </div>
                            </div>
                          ) : <div />}
                        </div>
                        <div className="flex flex-col gap-3 border-t border-amber-100 px-4 py-3 sm:flex-row sm:items-start sm:gap-6">
                          <div className="flex shrink-0 items-center gap-2 min-w-0">
                            <User className="w-4 h-4 text-amber-500 shrink-0" />
                            <div className="min-w-0">
                              <p className="text-xs text-gray-500 leading-tight">By:</p>
                              <span className="inline-block mt-0.5 px-2.5 py-0.5 rounded-full bg-violet-100 text-violet-700 text-xs font-semibold">
                                {by}
                              </span>
                            </div>
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Note</p>
                            <p className="mt-1 whitespace-pre-wrap text-sm font-medium leading-relaxed text-gray-900">
                              {String(f.note || "").trim() || "—"}
                            </p>
                          </div>
                        </div>
                        <FinancialRankingHistoryBlock ranking={financialRanking} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      ) : null}

      <GemBidFinancialRankingModal
        open={financialModalOpen}
        initialValues={
          financialRanking
            ? financialRankingToFormInput(financialRanking)
            : financialRankingFromBidRow(initialFinancialBid)
        }
        onClose={closeFinancialModal}
        onConfirm={confirmFinancialModal}
      />
    </section>
  );
}

export default forwardRef(GemBidFollowupSection);
