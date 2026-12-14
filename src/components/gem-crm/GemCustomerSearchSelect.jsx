"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Search, X } from "lucide-react";

function customerLabel(customer) {
  const code = String(customer?.customer_code || "").trim();
  const person = String(customer?.person_name || "").trim();
  if (code && person) return `${code} — ${person}`;
  return code || person;
}

/** Left icon needs pl-9; custom inputClassName often overrides default padding. */
function withSearchInputPadding(className) {
  const base = String(className || "").trim();
  if (/\bpl-(9|10|11|12)\b/.test(base)) return base;
  if (/\bpl-\S+/.test(base)) return base.replace(/\bpl-\S+\b/, "pl-9");
  return `${base} pl-9`.trim();
}

/**
 * Searchable picker for the dedicated `gem_customers` table.
 * Used by the GEM Support bid "Department Information" step.
 */
export default function GemCustomerSearchSelect({
  label = "Search Customer",
  selected = null,
  onSelect,
  onClear,
  required = false,
  placeholder = "Search by GEM ID, company, person, contact…",
  inputClassName = "w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400",
  labelClassName = "mb-1 block text-xs font-semibold text-slate-600",
  iconClassName = "text-amber-500",
  suggestionClassName = "hover:bg-amber-50",
  hint,
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const debounceRef = useRef(null);
  const wrapRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const selectedLabelRef = useRef("");
  const [menuRect, setMenuRect] = useState(null);

  useEffect(() => {
    if (selected) {
      const label = customerLabel(selected);
      selectedLabelRef.current = label;
      setQuery(label);
    } else if (selectedLabelRef.current) {
      // Selection cleared — only wipe the box if it still shows that label.
      setQuery((q) => (q === selectedLabelRef.current ? "" : q));
      selectedLabelRef.current = "";
    }
  }, [selected]);

  const fetchSuggestions = useCallback(async (q) => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/gem-crm/support/customers/search?q=${encodeURIComponent(q)}`,
        { credentials: "include" },
      );
      const json = await res.json();
      setSuggestions(json?.success && Array.isArray(json.data) ? json.data : []);
    } catch {
      setSuggestions([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleInput = (e) => {
    const next = e.target.value;
    setQuery(next);
    setOpen(true);
    // Any manual edit invalidates the current selection.
    if (selected) onClear?.();
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => fetchSuggestions(next.trim()), 280);
  };

  const pick = (customer) => {
    setQuery(customerLabel(customer));
    onSelect?.(customer);
    setOpen(false);
    setSuggestions([]);
  };

  const clear = () => {
    setQuery("");
    setSuggestions([]);
    onClear?.();
  };

  const showPanel =
    open && (loading || suggestions.length > 0 || query.trim().length > 0);

  const updateMenuPosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setMenuRect({
      left: rect.left,
      top: rect.bottom + 4,
      width: Math.max(rect.width, 220),
    });
  }, []);

  useLayoutEffect(() => {
    if (!showPanel) {
      setMenuRect(null);
      return;
    }
    updateMenuPosition();
    const onReflow = () => updateMenuPosition();
    window.addEventListener("resize", onReflow);
    window.addEventListener("scroll", onReflow, true);
    return () => {
      window.removeEventListener("resize", onReflow);
      window.removeEventListener("scroll", onReflow, true);
    };
  }, [showPanel, suggestions.length, loading, query, updateMenuPosition]);

  useEffect(() => {
    const onDoc = (e) => {
      const target = e.target;
      if (wrapRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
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

  const suggestionList = showPanel ? (
    <ul
      ref={menuRef}
      className="max-h-52 overflow-auto rounded-lg border border-slate-200 bg-white text-sm shadow-xl ring-1 ring-black/5"
      style={
        menuRect
          ? {
              position: "fixed",
              left: menuRect.left,
              top: menuRect.top,
              width: menuRect.width,
              zIndex: 10050,
            }
          : { display: "none" }
      }
      role="listbox"
    >
      {loading ? (
        <li className="px-3 py-2.5 text-slate-500">Searching customers…</li>
      ) : suggestions.length === 0 ? (
        <li className="px-3 py-2.5 text-slate-500">No customers found.</li>
      ) : (
        suggestions.map((customer) => (
          <li key={customer.gem_customer_id}>
            <button
              type="button"
              className={`w-full border-b border-slate-100 px-3 py-2.5 text-left last:border-b-0 ${suggestionClassName}`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(customer)}
            >
              <div className="font-medium text-slate-900">
                {customer.customer_code}
                {customer.person_name ? ` — ${customer.person_name}` : ""}
              </div>
              <div className="mt-0.5 text-xs text-slate-500">
                {customer.company_name ? `${customer.company_name} · ` : ""}
                {customer.contact || "—"}
              </div>
            </button>
          </li>
        ))
      )}
    </ul>
  ) : null;

  return (
    <div ref={wrapRef} className="relative z-0">
      <label className={labelClassName}>
        {label}
        {required ? " *" : ""}
      </label>
      <div ref={triggerRef} className="relative">
        <Search
          className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${iconClassName}`}
          aria-hidden
        />
        <input
          type="text"
          value={query}
          required={required}
          autoComplete="off"
          placeholder={placeholder}
          onChange={handleInput}
          onFocus={() => {
            setOpen(true);
            fetchSuggestions(query.trim());
          }}
          className={`${withSearchInputPadding(inputClassName)} ${query ? "pr-9" : ""}`}
        />
        {query ? (
          <button
            type="button"
            onClick={clear}
            className="absolute right-2 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            aria-label="Clear"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>
      {hint !== null ? (
        <p className="mt-1 text-xs text-slate-500">
          {hint !== undefined ? (
            hint
          ) : (
            <>
              Pick an existing customer to auto-fill. Not found? Fill the fields
              manually — a new customer will be created on submit.
            </>
          )}
        </p>
      ) : null}

      {typeof document !== "undefined" && suggestionList
        ? createPortal(suggestionList, document.body)
        : null}
    </div>
  );
}
