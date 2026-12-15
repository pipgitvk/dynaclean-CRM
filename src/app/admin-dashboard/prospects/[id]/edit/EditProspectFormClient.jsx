"use client";

import TypeableDateFilterInput from "@/components/ui/TypeableDateFilterInput";
import { useMemo, useState } from "react";
import { updateProspect } from "../../actions";
import ProspectFieldsHistoryPanel from "@/components/prospects/ProspectFieldsHistoryPanel";
import { getTodayYmdIST } from "@/lib/prospectCommitmentRules";

function setQtyStrFromInput(raw, setQtyStr) {
  if (raw === "") {
    setQtyStr("");
    return;
  }
  if (/^\d+$/.test(raw)) setQtyStr(raw);
}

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

/**
 * @param {object} row - prospect row from DB (amount/qty as from server)
 */
export default function EditProspectFormClient({
  prospectId,
  row,
  inputClass,
  fieldsHistory = [],
  commitmentDates = [],
}) {
  const amountNum = Number(row.amount);

  const [qtyStr, setQtyStr] = useState(() => {
    const q = parseInt(String(row.qty ?? "").trim(), 10);
    return Number.isFinite(q) && q >= 1 ? String(q) : "1";
  });

  const [amountInput, setAmountInput] = useState(() =>
    Number.isFinite(amountNum) ? String(amountNum) : "0",
  );

  const [commitmentStr, setCommitmentStr] = useState(() =>
    toDateInputValue(row.commitment_date),
  );

  const minCommitmentYmd = useMemo(() => getTodayYmdIST(), []);

  return (
    <form action={updateProspect} className="space-y-4">
      <input type="hidden" name="prospect_id" value={prospectId} />
      <input type="hidden" name="customer_id" value={row.customer_id} />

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
        <label
          htmlFor="model"
          className="mb-1 block text-sm font-medium text-slate-700"
        >
          Model
        </label>
        <input
          id="model"
          name="model"
          required
          readOnly
          defaultValue={row.model ?? ""}
          className={`${inputClass} cursor-default bg-slate-50 text-slate-800`}
        />
      </div>

      <div>
        <label
          htmlFor="qty"
          className="mb-1 block text-sm font-medium text-slate-700"
        >
          Qty
        </label>
        <input
          id="qty"
          name="qty"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          required
          value={qtyStr}
          onChange={(e) => setQtyStrFromInput(e.target.value, setQtyStr)}
          className={inputClass}
        />
      </div>

      <div>
        <label
          htmlFor="amount"
          className="mb-1 block text-sm font-medium text-slate-700"
        >
          Total amount
        </label>
        <input
          id="amount"
          name="amount"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          required
          value={amountInput}
          onChange={(e) => setAmountInput(e.target.value)}
          className={inputClass}
        />
      </div>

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
          defaultValue={row.notes ?? ""}
          placeholder="Optional"
          className={`${inputClass} min-h-[88px] resize-y py-2`}
        />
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
