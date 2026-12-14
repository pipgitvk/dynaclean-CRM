"use client";

import { useMemo, useState } from "react";
import { createProspectsBulk } from "../actions";
import { getTodayYmdIST } from "@/lib/prospectCommitmentRules";
import QuotationProspectAddForm from "@/components/prospects/QuotationProspectAddForm";
import BulkProspectRowClient from "./BulkProspectRowClient";

function roundMoney(n) {
  return Math.round(Number(n) * 100) / 100;
}

/** Digits-only qty string → number for math (empty → 0). */
function parseQtyNum(qtyStr) {
  if (qtyStr === "" || qtyStr == null) return 0;
  const n = parseInt(String(qtyStr), 10);
  return Number.isNaN(n) ? 0 : Math.max(0, n);
}

function setQtyStrFromInput(raw, setQtyStr) {
  if (raw === "") {
    setQtyStr("");
    return;
  }
  if (/^\d+$/.test(raw)) setQtyStr(raw);
}

/** Order context but amount from quotation — unit price scales with qty. */
function ProspectOrderQuotationForm({ orderLock, inputClass }) {
  const minCommitmentYmd = useMemo(() => getTodayYmdIST(), []);
  const qUnit =
    Number.isFinite(Number(orderLock.readonlyAmount)) &&
    orderLock.readonlyAmount != null
      ? Number(orderLock.readonlyAmount)
      : 0;
  const [oqQtyStr, setOqQtyStr] = useState("");
  const oqNum = parseQtyNum(oqQtyStr);
  const oqLine = roundMoney(qUnit * oqNum);

  return (
    <form action={createProspectsBulk} className="space-y-4">
      <input type="hidden" name="customer_count" value={1} />
      <input type="hidden" name={`customer_id_0`} value={orderLock.customer_id} />
      <input type="hidden" name={`line_count_0`} value={1} />
      <input type="hidden" name={`qty_0_0`} value={oqNum} />
      <input type="hidden" name={`amount_0_0`} value={oqLine} />
      {orderLock.order_id ? (
        <input
          type="hidden"
          name={`order_id_0`}
          value={String(orderLock.order_id)}
        />
      ) : null}
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">
          Customer ID
        </label>
        <input
          type="text"
          readOnly
          value={orderLock.customer_id}
          className={`${inputClass} bg-slate-50 text-slate-800`}
        />
      </div>
      <div>
        <label
          htmlFor="model"
          className="mb-1 block text-sm font-medium text-slate-700"
        >
          Model
        </label>
        <input id="model" name={`model_0_0`} required className={inputClass} />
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
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="0"
          value={oqQtyStr}
          onChange={(e) => setQtyStrFromInput(e.target.value, setOqQtyStr)}
          className={inputClass}
        />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">
          Total amount
        </label>
        <input
          type="text"
          readOnly
          value={oqLine.toFixed(2)}
          className={`${inputClass} bg-slate-50 text-slate-800`}
        />
      </div>
      <div>
        <label
          htmlFor="commitment_date"
          className="mb-1 block text-sm font-medium text-slate-700"
        >
          Commitment date
        </label>
        <input
          id="commitment_date"
          name="commitment_date_0"
          type="date"
          min={minCommitmentYmd}
          className={inputClass}
        />
      </div>
      <div>
        <label
          htmlFor="oq-notes"
          className="mb-1 block text-sm font-medium text-slate-700"
        >
          Notes
        </label>
        <textarea
          id="oq-notes"
          name="notes_0"
          rows={3}
          maxLength={4000}
          placeholder="Optional — visible to admin and sales on the list"
          className={`${inputClass} min-h-[88px] resize-y py-2`}
        />
      </div>
      <button
        type="submit"
        className="mt-2 w-full rounded-[10px] bg-slate-900 py-3 text-sm font-medium text-white transition hover:bg-slate-800"
      >
        Save prospect
      </button>
    </form>
  );
}

/**
 * @param {object|null} orderLock - When set: customer_id + amount from order / quotation.
 * @param {{ customer_id: string, readonlyAmount: number, amountSource: 'order'|'quotation', order_id: string }} orderLock
 * @param {boolean} amountReadOnly - Sales: amount is quotation×qty only (no manual edit).
 */
export default function SingleProspectFormClient({
  inputClass,
  orderLock,
  amountReadOnly = false,
  prefillQuoteNumber,
  initialPrefill = null,
}) {
  if (orderLock?.customer_id) {
    const isOrderTotal = orderLock.amountSource === "order";

    if (isOrderTotal) {
      return <ProspectOrderTotalForm orderLock={orderLock} inputClass={inputClass} />;
    }

    return (
      <ProspectOrderQuotationForm orderLock={orderLock} inputClass={inputClass} />
    );
  }

  return (
    <QuotationProspectAddForm
      BulkProspectRowClient={BulkProspectRowClient}
      inputClass={inputClass}
      amountReadOnly={amountReadOnly}
      createProspectsBulk={createProspectsBulk}
      initialQuoteNumber={prefillQuoteNumber ?? ""}
      initialPrefill={initialPrefill}
      manualEntryHref="/admin-dashboard/prospects/add-manual"
    />
  );
}

function ProspectOrderTotalForm({ orderLock, inputClass }) {
  const minCommitmentYmd = useMemo(() => getTodayYmdIST(), []);
  const fixedTotal = Number(orderLock.readonlyAmount) || 0;
  const [qtyStr, setQtyStr] = useState("");
  const qtyNum = parseQtyNum(qtyStr);

  return (
    <form action={createProspectsBulk} className="space-y-4">
      <input type="hidden" name="customer_count" value={1} />
      <input type="hidden" name={`customer_id_0`} value={orderLock.customer_id} />
      <input type="hidden" name={`line_count_0`} value={1} />
      <input type="hidden" name={`qty_0_0`} value={qtyNum} />
      <input type="hidden" name={`amount_0_0`} value={fixedTotal} />
      {orderLock.order_id ? (
        <input
          type="hidden"
          name={`order_id_0`}
          value={String(orderLock.order_id)}
        />
      ) : null}
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">
          Customer ID
        </label>
        <input
          type="text"
          readOnly
          value={orderLock.customer_id}
          className={`${inputClass} bg-slate-50 text-slate-800`}
        />
      </div>
      <div>
        <label
          htmlFor="model"
          className="mb-1 block text-sm font-medium text-slate-700"
        >
          Model
        </label>
        <input id="model" name={`model_0_0`} required className={inputClass} />
      </div>
      <div>
        <label
          htmlFor="order-lock-qty"
          className="mb-1 block text-sm font-medium text-slate-700"
        >
          Qty
        </label>
        <input
          id="order-lock-qty"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="0"
          value={qtyStr}
          onChange={(e) => setQtyStrFromInput(e.target.value, setQtyStr)}
          className={inputClass}
        />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">
          Total amount
        </label>
        <input
          type="text"
          readOnly
          value={fixedTotal.toFixed(2)}
          className={`${inputClass} bg-slate-50 text-slate-800`}
        />
      </div>
      <div>
        <label
          htmlFor="commitment_date"
          className="mb-1 block text-sm font-medium text-slate-700"
        >
          Commitment date
        </label>
        <input
          id="commitment_date"
          name="commitment_date_0"
          type="date"
          min={minCommitmentYmd}
          className={inputClass}
        />
      </div>
      <div>
        <label
          htmlFor="ot-notes"
          className="mb-1 block text-sm font-medium text-slate-700"
        >
          Notes
        </label>
        <textarea
          id="ot-notes"
          name="notes_0"
          rows={3}
          maxLength={4000}
          placeholder="Optional"
          className={`${inputClass} min-h-[88px] resize-y py-2`}
        />
      </div>
      <button
        type="submit"
        className="mt-2 w-full rounded-[10px] bg-slate-900 py-3 text-sm font-medium text-white transition hover:bg-slate-800"
      >
        Save prospect
      </button>
    </form>
  );
}