"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";

function parseSelectedProducts(value) {
  if (Array.isArray(value)) {
    return value.map((v) => String(v || "").trim()).filter(Boolean);
  }
  return String(value || "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}

export default function SearchableProductField({
  value,
  onChange,
  required = false,
  multiple = false,
  valueKey = "name",
  placeholder = "Search and select product",
}) {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    let active = true;
    fetch("/api/products/list")
      .then((res) => {
        if (!res.ok) throw new Error("Failed to load products");
        return res.json();
      })
      .then((data) => {
        if (!active) return;
        const normalized = (Array.isArray(data) ? data : [])
          .map((item) => ({
            id: item.id,
            item_code: String(item.item_code ?? "").trim(),
            item_name: String(item.item_name ?? "").trim(),
            product_number: String(item.product_number ?? "").trim(),
          }))
          .filter((item) => item.item_name || item.item_code)
          .sort((a, b) => a.item_name.localeCompare(b.item_name));
        setProducts(normalized);
      })
      .catch(() => {
        if (active) setError("Could not load products list");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.item_name.toLowerCase().includes(q) ||
        p.item_code.toLowerCase().includes(q) ||
        p.product_number.toLowerCase().includes(q)
    );
  }, [products, query]);

  const selectedList = useMemo(
    () => (multiple ? parseSelectedProducts(value) : []),
    [multiple, value]
  );

  const selectedSet = useMemo(
    () => new Set(selectedList.map((s) => s.toLowerCase())),
    [selectedList]
  );

  const handleToggleProduct = (label) => {
    const key = label.toLowerCase();
    let next;
    if (selectedSet.has(key)) {
      next = selectedList.filter((item) => item.toLowerCase() !== key);
    } else {
      next = [...selectedList, label];
    }
    onChange(next.join(", "));
    setQuery("");
    inputRef.current?.focus();
  };

  const handleRemoveProduct = (label) => {
    const key = label.toLowerCase();
    const next = selectedList.filter((item) => item.toLowerCase() !== key);
    onChange(next.join(", "));
  };

  const inputValue = open && query !== "" ? query : value || "";

  if (multiple) {
    return (
      <div ref={containerRef} className="relative">
        <div
          onClick={() => {
            setOpen(true);
            inputRef.current?.focus();
          }}
          className={`flex min-h-[42px] w-full flex-wrap items-center gap-1.5 rounded-md border bg-white px-2 py-1.5 pr-14 cursor-text ${
            open ? "ring-2 ring-blue-500 border-blue-500" : "border-gray-300"
          }`}
        >
          {selectedList.map((item) => (
            <span
              key={item}
              className="inline-flex max-w-full items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-800 border border-blue-200"
            >
              <span className="truncate">{item}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleRemoveProduct(item);
                }}
                aria-label={`Remove ${item}`}
                className="shrink-0 rounded p-0.5 text-blue-500 hover:bg-blue-100 hover:text-blue-800 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
          <input
            ref={inputRef}
            type="text"
            value={query}
            autoComplete="off"
            placeholder={
              loading
                ? "Loading products..."
                : selectedList.length === 0
                  ? placeholder
                  : "Add more..."
            }
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              if (!open) setOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setOpen(false);
                setQuery("");
              } else if (
                e.key === "Backspace" &&
                !query &&
                selectedList.length > 0
              ) {
                handleRemoveProduct(selectedList[selectedList.length - 1]);
              }
            }}
            className="min-w-[120px] flex-1 bg-transparent py-0.5 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none"
          />
          <div className="absolute right-0 top-1/2 -translate-y-1/2 flex items-center pr-2 gap-0.5">
            {(selectedList.length > 0 || query) && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setQuery("");
                  onChange("");
                  inputRef.current?.focus();
                }}
                aria-label="Clear all products"
                className="p-1 text-gray-400 hover:text-gray-700 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setOpen((prev) => !prev);
              }}
              aria-label="Toggle product options"
              className="p-1 text-gray-400 hover:text-gray-700 rounded cursor-pointer"
            >
              <ChevronDown
                className={`w-4 h-4 transition-transform ${open ? "rotate-180" : ""}`}
              />
            </button>
          </div>
        </div>

        {open && (
          <div className="absolute z-30 mt-1 w-full bg-white border border-gray-200 rounded-md shadow-lg max-h-60 overflow-y-auto">
            <div className="sticky top-0 bg-gray-50 px-3 py-1.5 border-b border-gray-100 flex items-center justify-between gap-2 text-xs text-gray-500">
              <span className="flex items-center gap-2">
                <Search className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {loading
                    ? "Loading products..."
                    : error
                      ? error
                      : `${filtered.length} product${filtered.length === 1 ? "" : "s"} found`}
                </span>
              </span>
              {selectedList.length > 0 && (
                <span className="font-semibold text-blue-700">
                  {selectedList.length} selected
                </span>
              )}
            </div>
            {loading ? (
              <div className="px-3 py-2.5 text-sm text-gray-500">
                Loading products...
              </div>
            ) : error ? (
              <div className="px-3 py-2.5 text-sm text-red-600">{error}</div>
            ) : filtered.length === 0 ? (
              <div className="px-3 py-2.5 text-sm text-gray-500">
                No products found
              </div>
            ) : (
              <ul className="divide-y divide-gray-100">
                {filtered.map((p) => {
                  const label =
                    valueKey === "code"
                      ? p.item_code || p.item_name
                      : p.item_name || p.item_code;
                  const isSelected = selectedSet.has(label.toLowerCase());
                  return (
                    <li key={`${p.id}-${p.item_code}`}>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => handleToggleProduct(label)}
                        className={`w-full flex items-start gap-2.5 text-left px-3 py-2 hover:bg-blue-50 cursor-pointer ${
                          isSelected ? "bg-blue-50/70" : ""
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                            isSelected
                              ? "border-blue-600 bg-blue-600 text-white"
                              : "border-gray-300 bg-white"
                          }`}
                        >
                          {isSelected && <Check className="h-3 w-3" />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-gray-900 truncate">
                            {p.item_name || p.item_code}
                          </div>
                          {p.item_code && (
                            <div className="text-xs text-gray-500">
                              Code: {p.item_code}
                            </div>
                          )}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <input
          type="text"
          value={inputValue}
          required={required}
          autoComplete="off"
          placeholder={loading ? "Loading products..." : placeholder}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(e) => {
            const val = e.target.value;
            setQuery(val);
            onChange(val);
            if (!open) setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
              setQuery("");
            }
          }}
          className="w-full p-2 pr-14 border rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <div className="absolute inset-y-0 right-0 flex items-center pr-2 gap-0.5">
          {(value || query) && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                onChange("");
                setOpen(false);
              }}
              aria-label="Clear product"
              className="p-1 text-gray-400 hover:text-gray-700 rounded cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            aria-label="Toggle product options"
            className="p-1 text-gray-400 hover:text-gray-700 rounded cursor-pointer"
          >
            <ChevronDown
              className={`w-4 h-4 transition-transform ${open ? "rotate-180" : ""}`}
            />
          </button>
        </div>
      </div>

      {open && (
        <div className="absolute z-30 mt-1 w-full bg-white border border-gray-200 rounded-md shadow-lg max-h-60 overflow-y-auto">
          <div className="sticky top-0 bg-gray-50 px-3 py-1.5 border-b border-gray-100 flex items-center gap-2 text-xs text-gray-500">
            <Search className="w-3.5 h-3.5 shrink-0" />
            <span>
              {loading
                ? "Loading products..."
                : error
                  ? error
                  : `${filtered.length} product${filtered.length === 1 ? "" : "s"} found`}
            </span>
          </div>
          {loading ? (
            <div className="px-3 py-2.5 text-sm text-gray-500">
              Loading products...
            </div>
          ) : error ? (
            <div className="px-3 py-2.5 text-sm text-red-600">{error}</div>
          ) : filtered.length === 0 ? (
            <div className="px-3 py-2.5 text-sm text-gray-500">
              No products found
            </div>
          ) : (
            <ul className="divide-y divide-gray-100">
              {filtered.map((p) => (
                <li key={`${p.id}-${p.item_code}`}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      const nextVal =
                        valueKey === "code"
                          ? p.item_code || p.item_name
                          : p.item_name || p.item_code;
                      onChange(nextVal);
                      setQuery("");
                      setOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 hover:bg-blue-50 cursor-pointer ${
                      value ===
                      (valueKey === "code"
                        ? p.item_code || p.item_name
                        : p.item_name || p.item_code)
                        ? "bg-blue-50"
                        : ""
                    }`}
                  >
                    <div className="text-sm font-semibold text-gray-900 truncate">
                      {p.item_name || p.item_code}
                    </div>
                    {p.item_code && (
                      <div className="text-xs text-gray-500">
                        Code: {p.item_code}
                      </div>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
