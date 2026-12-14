"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Package } from "lucide-react";

const defaultInputClass =
  "w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm font-medium text-slate-800 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-100";

export default function GemNeworderOrderIdField({
  value,
  onChange,
  required,
  placeholder = "Search CRM order ID from New Order",
  helperText = "Only orders saved in New Order can be linked. Type to search, then pick a row.",
  inputClassName = defaultInputClass,
  disabled = false,
}) {
  const [query, setQuery] = useState(() => String(value || "").trim());
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const wrapRef = useRef(null);
  const debounceRef = useRef(null);

  useEffect(() => {
    setQuery(String(value || "").trim());
  }, [value]);

  const fetchSuggestions = useCallback(async (term) => {
    const q = term.trim();
    if (!q) {
      setSuggestions([]);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(
        `/api/gem-crm/support/neworder-orders/search?q=${encodeURIComponent(q)}&limit=15`,
        { credentials: "include" },
      );
      const json = await res.json();
      setSuggestions(res.ok && json.success ? json.data || [] : []);
    } catch {
      setSuggestions([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleInput = (e) => {
    const next = e.target.value;
    setQuery(next);
    onChange?.(next);
    setOpen(true);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => fetchSuggestions(next), 280);
  };

  const pick = (orderId) => {
    const id = String(orderId || "").trim();
    setQuery(id);
    onChange?.(id);
    setOpen(false);
    setSuggestions([]);
  };

  useEffect(() => {
    const onDoc = (e) => {
      if (!wrapRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  useEffect(
    () => () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    },
    [],
  );

  return (
    <div ref={wrapRef} className="relative">
      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-amber-500">
          <Package className="h-4 w-4" aria-hidden />
        </span>
        <input
          type="text"
          value={query}
          disabled={disabled}
          autoComplete="off"
          placeholder={placeholder}
          onChange={handleInput}
          onFocus={() => {
            setOpen(true);
            if (query.trim()) fetchSuggestions(query);
          }}
          className={inputClassName}
        />
      </div>
      {helperText ? <p className="mt-1 text-xs text-slate-500">{helperText}</p> : null}
      {required ? null : null}

      {open && !disabled && (loading || suggestions.length > 0 || query.trim()) ? (
        <ul
          className="absolute z-[70] mt-1 max-h-52 w-full overflow-auto rounded-md border border-slate-200 bg-white text-sm shadow-lg"
          role="listbox"
        >
          {loading ? (
            <li className="px-3 py-2 text-slate-500">Searching New Order…</li>
          ) : suggestions.length === 0 ? (
            <li className="px-3 py-2 text-slate-500">No matching order in New Order</li>
          ) : (
            suggestions.map((row) => {
              const oid = String(row.order_id || "").trim();
              return (
                <li key={oid}>
                  <button
                    type="button"
                    className="w-full px-3 py-2 text-left hover:bg-amber-50"
                    onClick={() => pick(oid)}
                  >
                    <span className="font-mono font-semibold text-slate-900">{oid}</span>
                    {row.company_name ? (
                      <span className="mt-0.5 block text-xs text-slate-500">{row.company_name}</span>
                    ) : null}
                  </button>
                </li>
              );
            })
          )}
        </ul>
      ) : null}
    </div>
  );
}