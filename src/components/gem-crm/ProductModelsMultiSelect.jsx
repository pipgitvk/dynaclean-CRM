"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";

function formatProductLabel(product) {
  const code = String(product?.item_code || "").trim();
  const name = String(product?.item_name || "").trim();
  if (!code) return name || "";
  return name ? `${code} — ${name}` : code;
}

/**
 * Add multiple products (item codes) via search.
 */
export default function ProductModelsMultiSelect({
  value = [],
  onChange,
  label = "Product models",
  required = false,
}) {
  const codes = Array.isArray(value) ? value : [];
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [labels, setLabels] = useState({});
  const debounceRef = useRef(null);
  const wrapRef = useRef(null);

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

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (codes.length === 0) return;
      const updates = {};
      for (const code of codes) {
        if (!code) continue;
        try {
          const res = await fetch(`/api/products/search?q=${encodeURIComponent(code)}`, {
            credentials: "include",
          });
          const data = await res.json();
          if (cancelled) return;
          const list = Array.isArray(data) ? data : [];
          const match = list.find((p) => String(p.item_code || "").trim() === code) || list[0];
          updates[code] = match ? formatProductLabel(match) : code;
        } catch {
          updates[code] = code;
        }
      }
      if (!cancelled && Object.keys(updates).length) {
        setLabels((prev) => ({ ...prev, ...updates }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [codes]);

  const handleInput = (e) => {
    const next = e.target.value;
    setQuery(next);
    setOpen(true);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => fetchSuggestions(next), 280);
  };

  const addProduct = (product) => {
    const code = String(product.item_code || "").trim();
    if (!code) return;
    if (codes.includes(code)) {
      setQuery("");
      setOpen(false);
      setSuggestions([]);
      return;
    }
    const display = formatProductLabel(product);
    setLabels((prev) => ({ ...prev, [code]: display }));
    onChange?.([...codes, code]);
    setQuery("");
    setOpen(false);
    setSuggestions([]);
  };

  const removeCode = (code) => {
    onChange?.(codes.filter((c) => c !== code));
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
      <label className="mb-1 block text-sm font-medium text-slate-700">
        {label}
        {required ? " *" : ""}
      </label>

      {codes.length > 0 ? (
        <ul className="mb-2 flex flex-wrap gap-2">
          {codes.map((code) => (
            <li
              key={code}
              className="inline-flex max-w-full items-center gap-1 rounded-full border border-sky-200 bg-sky-50 py-1 pl-3 pr-1 text-xs font-medium text-sky-900"
            >
              <span className="truncate" title={labels[code] || code}>
                {labels[code] || code}
              </span>
              <button
                type="button"
                onClick={() => removeCode(code)}
                className="rounded-full p-0.5 hover:bg-sky-200"
                aria-label={`Remove ${code}`}
              >
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
          aria-hidden
        />
        <input
          type="text"
          value={query}
          autoComplete="off"
          placeholder="Search to add product (code or name)…"
          onChange={handleInput}
          onFocus={() => {
            setOpen(true);
            if (query.trim().length >= 2) fetchSuggestions(query);
          }}
          className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
        />
      </div>
      <p className="mt-1 text-xs text-slate-500">
        Add multiple products. Each selection saves the product item code.
      </p>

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
            suggestions.map((product) => {
              const code = String(product.item_code || "").trim();
              const already = codes.includes(code);
              return (
                <li key={`${product.id ?? code}-${product.item_name}`}>
                  <button
                    type="button"
                    disabled={already}
                    className={`w-full border-b border-slate-100 px-3 py-2 text-left last:border-b-0 ${
                      already ? "cursor-not-allowed bg-slate-50 opacity-60" : "hover:bg-sky-50"
                    }`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => addProduct(product)}
                  >
                    <div className="font-medium text-slate-900">
                      {product.item_code}
                      {already ? <span className="ml-2 text-xs text-slate-500">(added)</span> : null}
                    </div>
                    {product.item_name ? (
                      <div className="text-xs text-slate-500">{product.item_name}</div>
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