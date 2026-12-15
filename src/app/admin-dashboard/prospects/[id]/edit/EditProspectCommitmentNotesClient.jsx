"use client";

import TypeableDateFilterInput from "@/components/ui/TypeableDateFilterInput";
import { useMemo, useState } from "react";
import { updateProspectCommitmentNotes } from "../../actions";
import { getTodayYmdIST } from "@/lib/prospectCommitmentRules";
import ProspectFieldsHistoryPanel from "@/components/prospects/ProspectFieldsHistoryPanel";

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

export default function EditProspectCommitmentNotesClient({
  prospectId,
  row,
  inputClass,
  fieldsHistory = [],
  commitmentDates = [],
}) {
  const [commitmentStr, setCommitmentStr] = useState(() =>
    toDateInputValue(row.commitment_date),
  );
  const [notes, setNotes] = useState(() => row.notes ?? "");
  const minCommitmentYmd = useMemo(() => getTodayYmdIST(), []);

  return (
    <form action={updateProspectCommitmentNotes} className="space-y-4">
      <input type="hidden" name="prospect_id" value={prospectId} />

      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="font-medium text-slate-600">Customer ID</dt>
          <dd className="mt-1 text-slate-900">{row.customer_id}</dd>
        </div>
        <div>
          <dt className="font-medium text-slate-600">Model</dt>
          <dd className="mt-1 text-slate-900">{row.model}</dd>
        </div>
        <div>
          <dt className="font-medium text-slate-600">Qty</dt>
          <dd className="mt-1 text-slate-900">{row.qty}</dd>
        </div>
        <div>
          <dt className="font-medium text-slate-600">Total amount</dt>
          <dd className="mt-1 text-slate-900">{row.amount}</dd>
        </div>
      </dl>

      <ProspectFieldsHistoryPanel
        fieldsHistory={fieldsHistory}
        commitmentDates={commitmentDates}
      />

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
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Optional"
          className={`${inputClass} min-h-[88px] resize-y py-2`}
        />
      </div>

      <button
        type="submit"
        className="mt-2 w-full rounded-[10px] bg-slate-900 py-3 text-sm font-medium text-white transition hover:bg-slate-800"
      >
        Save commitment &amp; notes
      </button>
    </form>
  );
}