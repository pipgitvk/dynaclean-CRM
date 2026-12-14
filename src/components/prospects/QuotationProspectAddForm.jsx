"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

/**
 * Add prospect from a quotation: Quotation ID → Customer ID + line items from quotation_items.
 * @param {React.ComponentType} BulkProspectRowClient — dashboard-specific bulk row (admin or sales).
 */
export default function QuotationProspectAddForm({
  BulkProspectRowClient,
  inputClass,
  amountReadOnly = false,
  createProspectsBulk,
  initialQuoteNumber = "",
  initialPrefill = null,
  manualEntryHref = "/admin-dashboard/prospects/add-manual",
}) {
  if (!BulkProspectRowClient) {
    throw new Error("QuotationProspectAddForm requires BulkProspectRowClient");
  }
  const [quoteInput, setQuoteInput] = useState(
    () => String(initialQuoteNumber ?? "").trim(),
  );
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [prefill, setPrefill] = useState(initialPrefill);

  const quoteAmount = useMemo(() => {
    if (!prefill?.lines?.length) return prefill?.grand_total ?? 0;
    return prefill.lines.reduce(
      (a, row) => a + (Number(row.total_price) || 0),
      0,
    );
  }, [prefill]);

  const fetchPrefill = useCallback(async (rawQuote) => {
    const qn = String(rawQuote ?? "").trim();
    if (!qn) {
      setPrefill(null);
      setLoadError(null);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch(
        `/api/prospects/quotation-prefill?quote_number=${encodeURIComponent(qn)}`,
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        const err = data.error;
        if (err === "not_found") {
          setLoadError("Quotation not found.");
        } else if (err === "not_allowed") {
          setLoadError("You cannot use this customer’s quotation.");
        } else {
          setLoadError("Could not load quotation.");
        }
        setPrefill(null);
        return;
      }
      setPrefill({
        customer_id: data.customer_id,
        customer_name: data.customer_name ?? null,
        quote_number: data.quote_number,
        grand_total: data.grand_total,
        lines: Array.isArray(data.lines) ? data.lines : [],
      });
      setQuoteInput(String(data.quote_number ?? qn));
    } catch {
      setLoadError("Could not load quotation.");
      setPrefill(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialPrefill?.customer_id && initialPrefill?.quote_number) {
      setPrefill(initialPrefill);
      setQuoteInput(String(initialPrefill.quote_number));
      return;
    }
    const q = String(initialQuoteNumber ?? "").trim();
    if (q) void fetchPrefill(q);
  }, [initialQuoteNumber, initialPrefill, fetchPrefill]);

  function onQuoteBlur() {
    void fetchPrefill(quoteInput);
  }

  return (
    <div className="space-y-4">
      <div>
        <label
          htmlFor="quotation_id"
          className="mb-1 block text-sm font-medium text-slate-700"
        >
          Quotation ID
        </label>
        <div className="flex gap-2">
          <input
            id="quotation_id"
            type="text"
            value={quoteInput}
            onChange={(e) => setQuoteInput(e.target.value)}
            onBlur={onQuoteBlur}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void fetchPrefill(quoteInput);
              }
            }}
            placeholder="Enter quotation number"
            autoComplete="off"
            className={inputClass}
          />
          <button
            type="button"
            onClick={() => void fetchPrefill(quoteInput)}
            disabled={loading || !String(quoteInput).trim()}
            className="shrink-0 rounded-[10px] border border-slate-200 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
          >
            {loading ? "…" : "Load"}
          </button>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Customer ID, model, qty, and amount come from this quotation.
        </p>
      </div>

      {loadError ? (
        <div className="rounded-[10px] border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {loadError}
        </div>
      ) : null}

      {prefill?.customer_id ? (
        <form action={createProspectsBulk} className="space-y-4">
          <input type="hidden" name="customer_count" value={1} />
          <input
            type="hidden"
            name="prospects_quote_number"
            value={prefill.quote_number ?? ""}
          />
          <BulkProspectRowClient
            i={0}
            customerId={prefill.customer_id}
            customerName={prefill.customer_name}
            initialQuoteAmount={quoteAmount}
            initialQuotationLines={
              prefill.lines?.length ? prefill.lines : null
            }
            orderLocked={false}
            orderCtx={null}
            prefillQuoteNumber={prefill.quote_number}
            inputClass={inputClass}
            amountReadOnly={amountReadOnly}
          />
          {prefill.lines?.length ? null : (
            <p className="text-sm text-amber-800">
              This quotation has no line items. Add items on the quotation first,
              or use manual entry.
            </p>
          )}
          <button
            type="submit"
            disabled={!prefill.lines?.length}
            className="w-full rounded-[10px] bg-slate-900 py-3 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto sm:min-w-[200px]"
          >
            Save prospect
          </button>
        </form>
      ) : null}
    </div>
  );
}