"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Package } from "lucide-react";

const defaultInputClass =
  "w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm font-medium text-slate-800 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-100";

function formatInr(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function PreviewRow({ label, value }) {
  if (!value) return null;
  return (
    <div>
      <span className="text-xs text-slate-500">{label}</span>
      <p className="text-sm font-semibold text-slate-900">{value}</p>
    </div>
  );
}

export default function GemNeworderOrderIdField({
  value,
  onChange,
  required,
  placeholder = "Paste CRM Order ID from New Order",
  helperText = "Paste the full order ID — no search list. Details appear after the order is found in New Order.",
  inputClassName = defaultInputClass,
  disabled = false,
}) {
  const [query, setQuery] = useState(() => String(value || "").trim());
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const debounceRef = useRef(null);
  const lastLookupRef = useRef("");

  useEffect(() => {
    setQuery(String(value || "").trim());
  }, [value]);

  const runLookup = async (orderIdRaw) => {
    const key = String(orderIdRaw || "").trim();
    if (!key) {
      setPreview(null);
      setNotFound(false);
      lastLookupRef.current = "";
      return;
    }
    if (key === lastLookupRef.current && preview) return;
    setLoading(true);
    setNotFound(false);
    try {
      const res = await fetch(
        `/api/gem-crm/support/neworder-payment?order_id=${encodeURIComponent(key)}`,
        { credentials: "include" },
      );
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        lastLookupRef.current = key;
        setPreview(json.data);
        setNotFound(false);
      } else {
        lastLookupRef.current = key;
        setPreview(null);
        setNotFound(true);
      }
    } catch {
      setPreview(null);
      setNotFound(true);
    } finally {
      setLoading(false);
    }
  };

  const handleInput = (e) => {
    const next = e.target.value;
    setQuery(next);
    onChange?.(next);
    const trimmed = next.trim();
    if (!trimmed) {
      setPreview(null);
      setNotFound(false);
      lastLookupRef.current = "";
      return;
    }
    if (trimmed !== lastLookupRef.current) {
      setPreview(null);
      setNotFound(false);
    }
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => runLookup(trimmed), 700);
  };

  const handleBlur = () => {
    const trimmed = query.trim();
    if (trimmed && trimmed !== lastLookupRef.current) {
      runLookup(trimmed);
    }
  };

  useEffect(
    () => () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    },
    [],
  );

  useEffect(() => {
    const trimmed = String(value || "").trim();
    if (trimmed && !preview && !loading && trimmed !== lastLookupRef.current) {
      runLookup(trimmed);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- initial load when value prefilled
  }, [value]);

  return (
    <div>
      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-amber-500">
          <Package className="h-4 w-4" aria-hidden />
        </span>
        <input
          type="text"
          value={query}
          disabled={disabled}
          autoComplete="off"
          spellCheck={false}
          placeholder={placeholder}
          onChange={handleInput}
          onBlur={handleBlur}
          onPaste={(e) => {
            if (debounceRef.current) clearTimeout(debounceRef.current);
            const el = e.currentTarget;
            debounceRef.current = setTimeout(() => {
              runLookup(String(el.value || "").trim());
            }, 150);
          }}
          className={inputClassName}
        />
      </div>
      {helperText ? <p className="mt-1 text-xs text-slate-500">{helperText}</p> : null}
      {required ? null : null}

      {loading ? (
        <div className="mt-3 flex items-center gap-2 text-sm text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" aria-hidden />
          Checking order…
        </div>
      ) : null}

      {!loading && notFound && query.trim() ? (
        <p className="mt-3 text-sm text-rose-600">No order found in New Order for this ID.</p>
      ) : null}

      {!loading && preview ? (
        <div className="mt-3 space-y-3 rounded-xl border border-emerald-100 bg-emerald-50/40 px-3.5 py-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800/80">
            Order details
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            <PreviewRow label="Company" value={preview.company_name} />
            <PreviewRow label="Client" value={preview.client_name} />
            <PreviewRow label="Sales person" value={preview.sales_person_name} />
            {preview.order_payment_status_label ? (
              <PreviewRow label="Payment status" value={preview.order_payment_status_label} />
            ) : null}
            {preview.order_payment_amount != null && preview.order_payment_amount > 0 ? (
              <PreviewRow label="Amount paid" value={formatInr(preview.order_payment_amount)} />
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}