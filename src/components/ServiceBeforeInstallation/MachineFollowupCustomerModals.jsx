"use client";

import { useCallback, useEffect, useState } from "react";
import { ClipboardList, History, X } from "lucide-react";
import toast from "react-hot-toast";
import { formatFollowedAtDisplay } from "@/lib/enrichSbiLastFollowup";
import { MACHINE_FOLLOWUP_ACTION_OPTIONS } from "@/lib/machineFollowupFormConstants";
import { toLocalDT, getISTNow } from "@/components/service/MachineFollowupModals";

export function machineFollowupCustomerTarget(row) {
  return {
    customer_id: Number(row?.customer_id) || 0,
    machine_id: row?.id ?? row?.machine_id ?? null,
    serial_number: String(row?.serial_number || "").trim(),
    customer_name: String(row?.customer_name || "").trim(),
    model: String(row?.model || "").trim(),
  };
}

function ModalShell({ title, subtitle, onClose, children, wide = false }) {
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
      <div
        className={`flex max-h-[min(90vh,640px)] w-full flex-col overflow-hidden rounded-xl bg-white shadow-xl ${wide ? "max-w-5xl" : "max-w-lg"}`}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
            {subtitle ? (
              <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

function MachineFollowupFormModal({ target, onClose, onSaved }) {
  const nowIST = getISTNow();
  const minNextFollowup = toLocalDT(new Date(nowIST.getTime() - 60 * 1000));
  const followedAtLabel = formatFollowedAtDisplay(nowIST) || minNextFollowup;
  const [action, setAction] = useState("");
  const [notes, setNotes] = useState("");
  const [nextFollowup, setNextFollowup] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!action.trim()) {
      toast.error("Select a follow-up action");
      return;
    }
    if (!notes.trim()) {
      toast.error("Notes are required");
      return;
    }
    if (!nextFollowup.trim()) {
      toast.error("Next follow-up date is required");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/service-before-installation/machine-followup/records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_id: target.customer_id,
          machine_id: target.machine_id,
          serial_number: target.serial_number,
          last_followup_action: action.trim(),
          notes: notes.trim(),
          next_followup_date: nextFollowup.trim(),
        }),
      });
      const data = await res.json();
      if (!data.success) {
        toast.error(data.error || "Could not save follow-up");
        return;
      }
      toast.success("Follow-up saved");
      onSaved?.();
      onClose();
    } catch {
      toast.error("Could not save follow-up");
    } finally {
      setSubmitting(false);
    }
  };

  const labelClass =
    "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500";
  const inputClass =
    "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20";

  return (
    <ModalShell
      title="Machine follow-up"
      subtitle={`Customer ${target.customer_id}${target.customer_name ? ` · ${target.customer_name}` : ""}`}
      onClose={onClose}
    >
      <form className="space-y-4" onSubmit={handleSubmit}>
        <div className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-600">
          {target.serial_number ? (
            <span>
              Representative serial:{" "}
              <strong className="font-mono text-slate-900">{target.serial_number}</strong>
            </span>
          ) : null}
          {target.model ? (
            <span className={target.serial_number ? " ml-2" : ""}>
              Model: <strong>{target.model}</strong>
            </span>
          ) : null}
        </div>
        <div>
          <label className={labelClass}>
            Followed date
          </label>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold tabular-nums text-amber-800">
            {followedAtLabel}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            Recorded in India time when you save this follow-up.
          </p>
        </div>
        <div>
          <label className={labelClass} htmlFor="mf-followup-action">
            Follow-up action <span className="text-red-600">*</span>
          </label>
          <select
            id="mf-followup-action"
            className={inputClass}
            value={action}
            required
            onChange={(e) => setAction(e.target.value)}
          >
            <option value="">Select…</option>
            {MACHINE_FOLLOWUP_ACTION_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelClass} htmlFor="mf-followup-notes">
            Notes <span className="text-red-600">*</span>
          </label>
          <textarea
            id="mf-followup-notes"
            rows={3}
            required
            className={inputClass}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Summary of conversation"
          />
        </div>
        <div>
          <label className={labelClass} htmlFor="mf-next-followup">
            Next follow-up <span className="text-red-600">*</span>
          </label>
          <input
            id="mf-next-followup"
            type="datetime-local"
            required
            className={inputClass}
            value={nextFollowup}
            min={minNextFollowup}
            onChange={(e) => setNextFollowup(e.target.value)}
          />
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-700 disabled:opacity-60"
          >
            {submitting ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

function MachineFollowupHistoryModal({ target, onClose }) {
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/service-before-installation/machine-followup/records?customer_id=${encodeURIComponent(target.customer_id)}`,
          { cache: "no-store" },
        );
        const data = await res.json();
        if (!cancelled && data.success) {
          setRows(Array.isArray(data.data) ? data.data : []);
        }
      } catch {
        if (!cancelled) toast.error("Could not load history");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [target.customer_id]);

  const thClass =
    "whitespace-nowrap px-2.5 py-2.5 text-left text-[10px] font-extrabold uppercase tracking-wide text-slate-900";
  const tdClass = "px-2.5 py-2.5 align-top text-sm text-slate-800";

  return (
    <ModalShell
      wide
      title="Follow-up history"
      subtitle={`Customer ${target.customer_id}${target.customer_name ? ` · ${target.customer_name}` : ""}`}
      onClose={onClose}
    >
      {loading ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-slate-500">No follow-ups recorded yet for this customer.</p>
      ) : (
        <div className="-mx-1 overflow-x-auto">
          <table className="min-w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200">
                <th className={thClass}>
                  <div className="rounded-lg bg-amber-100 px-2 py-2">Followed date</div>
                </th>
                <th className={thClass}>
                  <div className="rounded-lg bg-violet-100 px-2 py-2">Action</div>
                </th>
                <th className={`${thClass} min-w-[10rem]`}>
                  <div className="rounded-lg bg-slate-100 px-2 py-2">Notes</div>
                </th>
                <th className={thClass}>
                  <div className="rounded-lg bg-cyan-100 px-2 py-2">Next follow-up</div>
                </th>
                <th className={thClass}>
                  <div className="rounded-lg bg-teal-100 px-2 py-2">By</div>
                </th>
                <th className={thClass}>
                  <div className="rounded-lg bg-pink-100 px-2 py-2">Serial</div>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, idx) => {
                const at = formatFollowedAtDisplay(row.last_followup_at || row.created_at);
                const next = formatFollowedAtDisplay(row.next_followup_date);
                const action = String(row.last_followup_action || "").trim() || "—";
                const notes = String(row.notes || "").trim() || "—";
                const by = String(row.added_by || "").trim() || "—";
                const serial = String(row.serial_number || "").trim() || "—";
                const stripe = idx % 2 === 0 ? "bg-white" : "bg-slate-50/80";
                return (
                  <tr key={row.id} className={`border-b border-slate-100 ${stripe}`}>
                    <td className={`${tdClass} font-bold tabular-nums text-amber-800`}>
                      {at || "—"}
                    </td>
                    <td className={`${tdClass} font-semibold text-slate-900`}>{action}</td>
                    <td className={`${tdClass} max-w-xs whitespace-pre-wrap text-slate-700`}>
                      {notes}
                    </td>
                    <td className={`${tdClass} font-medium tabular-nums text-cyan-900`}>
                      {next || "—"}
                    </td>
                    <td className={`${tdClass} text-slate-600`}>{by}</td>
                    <td className={`${tdClass} font-mono text-xs text-slate-600`}>{serial}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </ModalShell>
  );
}

export function useMachineFollowupCustomerModals({ onSaved } = {}) {
  const [followTarget, setFollowTarget] = useState(null);
  const [historyTarget, setHistoryTarget] = useState(null);

  const openFollowUp = useCallback((row) => {
    const target = machineFollowupCustomerTarget(row);
    if (!target.customer_id) {
      toast.error("No customer ID on this row");
      return;
    }
    setFollowTarget(target);
  }, []);

  const openHistory = useCallback((row) => {
    const target = machineFollowupCustomerTarget(row);
    if (!target.customer_id) {
      toast.error("No customer ID on this row");
      return;
    }
    setHistoryTarget(target);
  }, []);

  const modals = (
    <>
      {followTarget ? (
        <MachineFollowupFormModal
          target={followTarget}
          onClose={() => setFollowTarget(null)}
          onSaved={onSaved}
        />
      ) : null}
      {historyTarget ? (
        <MachineFollowupHistoryModal
          target={historyTarget}
          onClose={() => setHistoryTarget(null)}
        />
      ) : null}
    </>
  );

  return { openFollowUp, openHistory, modals };
}

export function MachineFollowupActionButtons({ row, onFollowUp, onHistory, className = "" }) {
  return (
    <div className={`inline-flex flex-wrap gap-2 ${className}`}>
      <button
        type="button"
        title="Follow up"
        className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-green-300 text-slate-900 shadow-[0_4px_10px_-4px_rgba(15,23,42,0.35)] transition hover:-translate-y-0.5 hover:bg-green-400"
        onClick={() => onFollowUp?.(row)}
      >
        <ClipboardList className="h-4 w-4" />
      </button>
      <button
        type="button"
        title="Follow-up history"
        className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-purple-300 text-slate-900 shadow-[0_4px_10px_-4px_rgba(15,23,42,0.35)] transition hover:-translate-y-0.5 hover:bg-purple-400"
        onClick={() => onHistory?.(row)}
      >
        <History className="h-4 w-4" />
      </button>
    </div>
  );
}