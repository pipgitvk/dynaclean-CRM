"use client";

import { useCallback, useEffect, useState } from "react";
import { ClipboardList, History, X } from "lucide-react";
import toast from "react-hot-toast";
import { formatFollowedAtDisplay } from "@/lib/enrichSbiLastFollowup";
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

function ModalShell({ title, subtitle, onClose, children }) {
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
      <div
        className="flex max-h-[min(90vh,640px)] w-full max-w-lg flex-col overflow-hidden rounded-xl bg-white shadow-xl"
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
  const defaultFollowed = toLocalDT(new Date(nowIST.getTime() - 60 * 1000));
  const [action, setAction] = useState("");
  const [notes, setNotes] = useState("");
  const [nextFollowup, setNextFollowup] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!action.trim() && !notes.trim()) {
      toast.error("Action or notes required");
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
          next_followup_date: nextFollowup || null,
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
          <label className={labelClass}>Follow-up action</label>
          <input
            type="text"
            className={inputClass}
            value={action}
            onChange={(e) => setAction(e.target.value)}
            placeholder="e.g. Call, Message, Site visit"
          />
        </div>
        <div>
          <label className={labelClass}>Notes</label>
          <textarea
            rows={3}
            className={inputClass}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Summary of conversation"
          />
        </div>
        <div>
          <label className={labelClass}>Next follow-up</label>
          <input
            type="datetime-local"
            className={inputClass}
            value={nextFollowup}
            min={defaultFollowed}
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

  return (
    <ModalShell
      title="Follow-up history"
      subtitle={`Customer ${target.customer_id}${target.customer_name ? ` · ${target.customer_name}` : ""}`}
      onClose={onClose}
    >
      {loading ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-slate-500">No follow-ups recorded yet for this customer.</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => {
            const at = formatFollowedAtDisplay(row.last_followup_at || row.created_at);
            const next = formatFollowedAtDisplay(row.next_followup_date);
            return (
              <li
                key={row.id}
                className="rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-3 text-sm"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-bold tabular-nums text-amber-700">{at || "—"}</span>
                  {row.added_by ? (
                    <span className="text-xs font-medium text-slate-500">by {row.added_by}</span>
                  ) : null}
                </div>
                {row.last_followup_action ? (
                  <p className="mt-1 font-semibold text-slate-900">{row.last_followup_action}</p>
                ) : null}
                {row.notes ? (
                  <p className="mt-1 whitespace-pre-wrap text-slate-700">{row.notes}</p>
                ) : null}
                {next ? (
                  <p className="mt-2 text-xs font-medium text-cyan-800">
                    Next follow-up: <span className="tabular-nums">{next}</span>
                  </p>
                ) : null}
                {row.serial_number ? (
                  <p className="mt-1 font-mono text-[11px] text-slate-500">{row.serial_number}</p>
                ) : null}
              </li>
            );
          })}
        </ul>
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