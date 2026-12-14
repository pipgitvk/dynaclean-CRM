"use client";

import TypeableDateFilterInput from "@/components/ui/TypeableDateFilterInput";
import { useMemo, useState } from "react";
import { updateProspect } from "../../actions";
import { getTodayYmdIST } from "@/lib/prospectCommitmentRules";
import { formatCrmDateOnly } from "@/lib/crmDateFormat";
import { PROSPECT_LIFECYCLE } from "@/lib/prospectLifecycle";

function toDateInputValue(v) {
  if (v == null || v === "") return "";
  const s = String(v);
  if (s.length >= 10) return s.slice(0, 10);
  try {
    const d = new Date(s);
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  } catch {
    /* ignore */
  }
  return "";
}

export default function EditProspectFormClient({
  prospectId,
  row,
  inputClass,
  hasOrder = false,
}) {
  const [commitmentStr, setCommitmentStr] = useState(() =>
    toDateInputValue(row.commitment_date),
  );
  const [lifecycle, setLifecycle] = useState(() => {
    if (hasOrder) return PROSPECT_LIFECYCLE.completed;
    const s = String(row.lifecycle_status ?? "").toLowerCase();
    if (s === PROSPECT_LIFECYCLE.cancelled) return PROSPECT_LIFECYCLE.cancelled;
    return PROSPECT_LIFECYCLE.pending;
  });

  const minCommitmentYmd = useMemo(() => getTodayYmdIST(), []);

  const historyDates = useMemo(() => {
    const list = Array.isArray(row.commitment_dates) ? row.commitment_dates : [];
    return [...list].filter(Boolean).sort();
  }, [row.commitment_dates]);

  return (
    <form action={updateProspect} className="space-y-4">
      <input type="hidden" name="prospect_id" value={prospectId} />

      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">
          Customer ID
        </label>
        <input
          type="text"
          readOnly
          value={row.customer_id}
          className={`${inputClass} cursor-default bg-slate-50 text-slate-800`}
        />
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">
          Model
        </label>
        <input
          type="text"
          readOnly
          value={row.model ?? ""}
          className={`${inputClass} cursor-default bg-slate-50 text-slate-800`}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Qty
          </label>
          <input
            type="text"
            readOnly
            value={row.qty ?? ""}
            className={`${inputClass} cursor-default bg-slate-50 text-slate-800`}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Total amount
          </label>
          <input
            type="text"
            readOnly
            value={row.amount ?? ""}
            className={`${inputClass} cursor-default bg-slate-50 text-slate-800`}
          />
        </div>
      </div>

      {historyDates.length > 0 ? (
        <div className="rounded-[10px] border border-slate-200 bg-slate-50 px-3 py-2">
          <p className="text-xs font-medium text-slate-600">
            Commitment dates (history)
          </p>
          <ul className="mt-1 flex flex-wrap gap-1.5">
            {historyDates.map((d) => (
              <li
                key={d}
                className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs text-slate-800"
              >
                {formatCrmDateOnly(new Date(`${d}T12:00:00`))}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div>
        <label
          htmlFor="commitment_date"
          className="mb-1 block text-sm font-medium text-slate-700"
        >
          Commitment date
        </label>
        <input type="hidden" name="commitment_date" value={commitmentStr} />
        <TypeableDateFilterInput
          value={commitmentStr}
          onChange={setCommitmentStr}
          id="commitment_date"
          min={minCommitmentYmd}
          className={inputClass}
        />
      </div>

      <div>
        <label
          htmlFor="notes"
          className="mb-1 block text-sm font-medium text-slate-700"
        >
          Notes
        </label>
        <textarea
          id="notes"
          name="notes"
          rows={3}
          maxLength={4000}
          defaultValue={row.notes ?? ""}
          placeholder="Optional"
          className={`${inputClass} min-h-[88px] resize-y py-2`}
        />
      </div>

      <div>
        <label
          htmlFor="lifecycle_status"
          className="mb-1 block text-sm font-medium text-slate-700"
        >
          Status
        </label>
        {hasOrder ? (
          <>
            <input type="hidden" name="lifecycle_status" value="completed" />
            <p className="text-sm text-green-700">
              Completed — order received for this quotation.
            </p>
          </>
        ) : (
          <select
            id="lifecycle_status"
            name="lifecycle_status"
            value={lifecycle}
            onChange={(e) => setLifecycle(e.target.value)}
            className={inputClass}
          >
            <option value={PROSPECT_LIFECYCLE.pending}>Pending</option>
            <option value={PROSPECT_LIFECYCLE.cancelled}>Cancelled</option>
          </select>
        )}
      </div>

      <button
        type="submit"
        className="mt-2 w-full rounded-[10px] bg-slate-900 py-3 text-sm font-medium text-white transition hover:bg-slate-800"
      >
        Save changes
      </button>
    </form>
  );
}