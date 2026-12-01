"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";

function formatProductLabel(product) {
  const code = String(product?.item_code || "").trim();
  const name = String(product?.item_name || "").trim();
  if (!code) return name || "";
  return name ? `${code} — ${name}` : code;
}

/** Left icon needs pl-9; custom inputClassName often overrides default padding. */
function withSearchInputPadding(className) {
  const base = String(className || "").trim();
  if (/\bpl-(9|10|11|12)\b/.test(base)) return base;
  if (/\bpl-\S+/.test(base)) return base.replace(/\bpl-\S+\b/, "pl-9");
  return `${base} pl-9`.trim();
}

/**
 * Search products_list by item code / name (min 2 chars) and set model to item_code.
 */
export default function ProductModelSearchSelect({
  value,
  onChange,
  onProductPick,
  label = "Product model",
  required = false,
  hint,
  inputClassName = "w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500",
  labelClassName = "mb-1 block text-sm font-medium text-slate-700",
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const debounceRef = useRef(null);
  const wrapRef = useRef(null);

  useEffect(() => {
    const code = String(value || "").trim();
    if (!code) {
      setQuery("");
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/products/search?q=${encodeURIComponent(code)}`, {
          credentials: "include",
        });
        const data = await res.json();
        if (cancelled) return;
        const list = Array.isArray(data) ? data : [];
        const match =
          list.find((p) => String(p.item_code || "").trim() === code) || list[0];
        setQuery(match ? formatProductLabel(match) : code);
      } catch {
        if (!cancelled) setQuery(code);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [value]);

  const fetchSuggestions = useCallback(async (q) => {
    const term = q.trim();
    if (term.length < 2) {
      setSuggestions([]);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/products/search?q=${encodeURIComponent(term)}`, {
        credentials: "include",
      });
      const data = await res.json();
      setSuggestions(Array.isArray(data) ? data : []);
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
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => fetchSuggestions(next), 280);
  };

  const pick = (product) => {
    const code = String(product.item_code || "").trim();
    const display = formatProductLabel(product);
    setQuery(display);
    onChange?.(code);
    onProductPick?.(product);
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

  const showPanel = open && (loading || suggestions.length > 0 || query.trim().length >= 2);

  return (
    <div ref={wrapRef} className="relative">
      <label className={labelClassName}>
        {label}
        {required ? " *" : ""}
      </label>
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
          aria-hidden
        />
        <input
          type="text"
          value={query}
          required={required}
          autoComplete="off"
          placeholder="Search product by code or name…"
          onChange={handleInput}
          onFocus={() => {
            setOpen(true);
            if (query.trim().length >= 2) fetchSuggestions(query);
          }}
          className={withSearchInputPadding(inputClassName)}
        />
      </div>
      {hint !== null ? (
        <p className="mt-1 text-xs text-slate-500">
          {hint !== undefined ? (
            hint
          ) : (
            <>
              Type at least 2 characters — saves product <strong>item code</strong> as model.
            </>
          )}
        </p>
      ) : null}

      {showPanel ? (
        <ul
          className="absolute z-[60] mt-1 max-h-52 w-full overflow-auto rounded-md border border-slate-200 bg-white shadow-lg text-sm"
          role="listbox"
        >
          {loading ? (
            <li className="px-3 py-2 text-slate-500">Searching products…</li>
          ) : suggestions.length === 0 ? (
            <li className="px-3 py-2 text-slate-500">No products found.</li>
          ) : (
            suggestions.map((product) => (
              <li key={`${product.id ?? product.item_code}-${product.item_name}`}>
                <button
                  type="button"
                  className="w-full border-b border-slate-100 px-3 py-2 text-left last:border-b-0 hover:bg-sky-50"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(product)}
                >
                  <div className="font-medium text-slate-900">{product.item_code}</div>
                  {product.item_name ? (
                    <div className="text-xs text-slate-500">{product.item_name}</div>
                  ) : null}
                </button>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}