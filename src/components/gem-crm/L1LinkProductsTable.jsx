"use client";

import { useState, useEffect, useRef } from "react";

/** Keep catalog default text; user may only append (GEM L1). */
export function clampSpecificationToBase(base, value, previous = "") {
  const b = String(base ?? "");
  const v = String(value ?? "");
  if (!b) return v;
  if (v.startsWith(b)) return v;
  if (v.length < b.length) return b;
  const prev = String(previous ?? "");
  if (prev.startsWith(b)) return prev;
  return b;
}

export function emptyL1ProductLine() {
  return {
    productCode: "",
    imageUrl: "",
    name: "",
    hsn: "",
    specification: "",
    baseSpecification: "",
    unit: "",
    quantity: 1,
    price: 0,
    gem_price: 0,
    gem_last_negotiation_price: 0,
    gst: 18,
  };
}

/** L1 line default: GEM list price first, then last negotiation. */
function defaultL1LinePrice(item) {
  const gem = parseFloat(item?.gem_price) || 0;
  const lastNeg = parseFloat(item?.gem_last_negotiation_price) || 0;
  if (gem > 0) return gem;
  if (lastNeg > 0) return lastNeg;
  return 0;
}

/** Minimum allowed unit price — not below last negotiation (else GEM). */
function minL1UnitPrice(item) {
  const lastNeg = parseFloat(item?.gem_last_negotiation_price) || 0;
  const gem = parseFloat(item?.gem_price) || 0;
  if (lastNeg > 0) return lastNeg;
  if (gem > 0) return gem;
  return 0;
}

function initialL1LinePrice(item) {
  const preferred = defaultL1LinePrice(item);
  const floor = minL1UnitPrice(item);
  if (floor > 0 && preferred > 0 && preferred < floor) return floor;
  if (preferred > 0) return preferred;
  return floor;
}

function effectiveUnitPrice(item) {
  const entered = parseFloat(item?.price);
  if (Number.isFinite(entered) && entered > 0) return entered;
  return defaultL1LinePrice(item);
}

function priceUnitPlaceholder(item) {
  const gem = parseFloat(item?.gem_price) || 0;
  const lastNeg = parseFloat(item?.gem_last_negotiation_price) || 0;
  if (gem > 0 && lastNeg > 0) {
    return `GEM ${formatMoney(gem)} · min ${formatMoney(lastNeg)}`;
  }
  if (gem > 0) return `GEM ${formatMoney(gem)}`;
  if (lastNeg > 0) return `Min last neg. ${formatMoney(lastNeg)}`;
  return "Price";
}

function priceFieldTitle(item, lastNegotiationOnly = false) {
  const gem = parseFloat(item?.gem_price) || 0;
  const lastNeg = parseFloat(item?.gem_last_negotiation_price) || 0;
  const floor = lastNegotiationOnly ? lastNeg : minL1UnitPrice(item);
  const parts = ["L1 price per unit"];
  if (gem > 0) parts.push(`GEM: ₹${formatMoney(gem)}`);
  if (lastNeg > 0) parts.push(`Last neg.: ₹${formatMoney(lastNeg)}`);
  if (floor > 0) parts.push(`Cannot be below ₹${formatMoney(floor)}`);
  return parts.join(" · ");
}

function formatMoney(value) {
  return Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

const inputClass =
  "box-border w-full min-w-0 rounded border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 shadow-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500";
const cellClass = "border border-slate-200 px-2.5 py-2.5 align-middle text-xs text-slate-800";
const thClass =
  "border border-slate-200 bg-slate-100 px-2.5 py-2.5 text-left text-xs font-semibold text-slate-700";

function ProductThumb({ src, alt }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <span
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-slate-100 text-[10px] text-slate-400 ring-1 ring-slate-200"
        aria-hidden
      >
        —
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- product URLs vary; onError fallback required
    <img
      src={src}
      alt={alt || ""}
      width={44}
      height={44}
      className="h-11 w-11 shrink-0 rounded-md object-cover ring-1 ring-slate-200"
      onError={() => setFailed(true)}
    />
  );
}

function coerceProductLines(items) {
  if (Array.isArray(items)) return items;
  if (items == null) return [];
  return [];
}

export function computeL1ProductTotals(items) {
  return coerceProductLines(items).reduce(
    (acc, item) => {
      const taxable = (Number(item.quantity) || 0) * effectiveUnitPrice(item);
      const gstAmt = taxable * ((Number(item.gst) || 0) / 100);
      acc.totalQty += Number(item.quantity) || 0;
      acc.totalTaxable += taxable;
      acc.totalGst += gstAmt;
      acc.grandTotal += taxable + gstAmt;
      return acc;
    },
    { totalQty: 0, totalTaxable: 0, totalGst: 0, grandTotal: 0 },
  );
}

function applySetItems(setItems, next) {
  if (typeof setItems !== "function") return;
  if (typeof next === "function") {
    setItems((prev) => next(coerceProductLines(prev)));
    return;
  }
  setItems(coerceProductLines(next));
}

export function findPricesBelowLastNegotiation(items) {
  return coerceProductLines(items).filter((item) => {
    const floor = parseFloat(item?.gem_last_negotiation_price) || 0;
    const price = parseFloat(item?.price);
    return floor > 0 && (!Number.isFinite(price) || price + 0.000001 < floor);
  });
}

export default function L1LinkProductsTable({
  items,
  setItems,
  customerId,
  onTotalsChange,
  readOnly = false,
  variant = "default",
  deferMinimumPriceValidation = false,
  /** When true, default catalog specification cannot be removed — only text after it. */
  specificationPrefixLocked = false,
}) {
  const lines = coerceProductLines(items);
  const isViolet = variant === "violet";
  const isAmber = variant === "amber";
  const tableCellClass = isViolet
    ? "border border-violet-100 px-2.5 py-2.5 align-middle text-xs text-slate-800"
    : isAmber
      ? "border border-amber-100 px-2.5 py-2.5 align-middle text-xs text-slate-800"
      : cellClass;
  const tableHeaderClass = isViolet
    ? "border border-violet-200 bg-violet-100/80 px-2.5 py-2.5 text-left text-xs font-semibold text-violet-950"
    : isAmber
      ? "border border-amber-200 bg-amber-50 px-2.5 py-2.5 text-left text-xs font-semibold text-slate-800"
      : thClass;
  const productInputClass = isViolet
    ? "box-border w-full min-w-0 rounded-md border border-violet-200 bg-white px-2 py-1.5 text-xs text-slate-900 shadow-sm focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-100"
    : isAmber
      ? "box-border w-full min-w-0 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 shadow-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-100"
      : inputClass;
  const [productSuggestions, setProductSuggestions] = useState([]);
  const [activeRowIndex, setActiveRowIndex] = useState(null);
  const lastTotalsKey = useRef("");
  useEffect(() => {
    const t = computeL1ProductTotals(lines);
    const key = `${t.totalQty}|${t.grandTotal.toFixed(2)}`;
    if (lastTotalsKey.current === key) return;
    lastTotalsKey.current = key;
    onTotalsChange?.(t);
  }, [lines, onTotalsChange]);

  const handleChange = (index, field, value) => {
    if (readOnly) return;
    const updated = [...lines];
    if (field === "quantity" || field === "gst") {
      updated[index][field] = parseFloat(value) || 0;
    } else if (field === "price") {
      const num = parseFloat(value);
      const floor = minL1UnitPrice(updated[index]);
      if (!Number.isFinite(num) || num <= 0) {
        updated[index][field] = 0;
      } else if (!deferMinimumPriceValidation && floor > 0 && num < floor) {
        updated[index][field] = floor;
      } else {
        updated[index][field] = num;
      }
    } else if (field === "specification" && specificationPrefixLocked) {
      const base = updated[index].baseSpecification ?? "";
      updated[index][field] = clampSpecificationToBase(
        base,
        value,
        lines[index]?.specification,
      );
    } else {
      updated[index][field] = value;
    }
    applySetItems(setItems, updated);
  };

  const fetchProductDetails = async (code, index, isSuggestion = false) => {
    try {
      const customerParam = customerId
        ? `&customerId=${encodeURIComponent(customerId)}`
        : "";
      const res = await fetch(
        `/api/get-product-details?code=${encodeURIComponent(code)}&mode=${isSuggestion ? "suggestion" : "full"}&source=product${customerParam}`,
      );
      const data = await res.json();
      if (!res.ok || !Array.isArray(data) || data.length === 0) {
        if (isSuggestion) setProductSuggestions([]);
        return;
      }

      if (isSuggestion) {
        const filtered = data.filter((row) => (row.source || "product") === "product");
        setProductSuggestions(filtered);
        setActiveRowIndex(index);
        return;
      }

      const item = data[0];
      const resolvedCode = item.item_code || code;
      const catalogSpec = String(item.specification || "");
      const gemPrice = parseFloat(item.gem_price) || 0;
      const gemLastNeg = parseFloat(item.gem_last_negotiation_price) || 0;
      const linePrice = initialL1LinePrice({
        gem_price: gemPrice,
        gem_last_negotiation_price: gemLastNeg,
      });

      applySetItems(setItems, (prev) => {
        const updated = [...prev];
        const prevRow = updated[index] || {};
        const previousCode = String(prevRow.productCode || "").trim();
        const codeChanged = previousCode !== resolvedCode;
        const prevPrice = parseFloat(prevRow.price) || 0;
        const keepManualPrice = !codeChanged && prevPrice > 0;

        updated[index] = {
          ...prevRow,
          productCode: resolvedCode,
          name: item.item_name || "",
          hsn: item.hsn_sac || "",
          specification: catalogSpec,
          baseSpecification: catalogSpec,
          unit: item.unit || "Nos",
          price: keepManualPrice ? prevRow.price : linePrice,
          gem_price: gemPrice,
          gem_last_negotiation_price: gemLastNeg,
          gst: parseFloat(item.gst_rate) || 18,
          imageUrl: item.image_path || "",
        };
        return updated;
      });
      setProductSuggestions([]);
      setActiveRowIndex(null);
    } catch (err) {
      console.error("[L1LinkProductsTable]", err);
    }
  };

  const addRow = () => {
    applySetItems(setItems, [...lines, emptyL1ProductLine()]);
  };

  const removeRow = (index) => {
    if (lines.length <= 1) {
      applySetItems(setItems, [emptyL1ProductLine()]);
      return;
    }
    applySetItems(
      setItems,
      lines.filter((_, i) => i !== index),
    );
  };

  const rows = lines.length ? lines : [emptyL1ProductLine()];
  const totals = computeL1ProductTotals(rows);

  const grandTotal = totals.totalTaxable + totals.totalGst;

  return (
    <div className="space-y-3">
      <div className={`mb-3 flex items-center justify-between gap-3 ${isAmber ? "rounded-xl border border-amber-100 bg-[#fffbea] px-3 py-2.5" : ""}`}>
        <div>
          <p className={`text-sm font-bold ${isAmber ? "text-slate-800" : "text-slate-900"}`}>Products</p>
          <p className="mt-0.5 text-xs text-slate-500">
            {isAmber
              ? "Search the CRM product catalog. Price defaults to GEM price; last negotiation is the minimum."
              : "Add products and review quantity, unit price and GST."}
          </p>
        </div>
        {readOnly || !isAmber ? null : (
          <button
            type="button"
            onClick={addRow}
            className="shrink-0 rounded-lg bg-amber-500 px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-amber-600"
          >
            + Add product
          </button>
        )}
      </div>
      <div className={`w-full overflow-x-auto rounded-xl border bg-white shadow-sm [-webkit-overflow-scrolling:touch] ${isViolet ? "border-violet-200" : isAmber ? "border-amber-200" : "border-slate-200"}`}>
        <table className={`w-full table-fixed border-collapse text-sm ${isViolet || isAmber ? "min-w-[1120px]" : "min-w-[1320px]"}`}>
          <colgroup>
            <col style={{ width: 40 }} />
            <col style={{ width: 56 }} />
            <col style={{ width: "12%" }} />
            <col style={{ width: 108 }} />
            <col style={{ width: 92 }} />
            <col style={{ width: 220 }} />
            <col style={{ width: 72 }} />
            <col style={{ width: 56 }} />
            <col style={{ width: 148 }} />
            <col style={{ width: 72 }} />
            <col style={{ width: 108 }} />
            <col style={{ width: 108 }} />
            <col style={{ width: 76 }} />
          </colgroup>
          <thead>
            <tr>
              <th className={`${tableHeaderClass} text-center`}>#</th>
              <th className={tableHeaderClass}>Image</th>
              <th className={tableHeaderClass}>Name</th>
              <th className={tableHeaderClass}>Code</th>
              <th className={tableHeaderClass}>HSN</th>
              <th className={tableHeaderClass}>Specification</th>
              <th className={`${tableHeaderClass} text-right`}>Qty</th>
              <th className={`${tableHeaderClass} text-center`}>Unit</th>
              <th className={`${tableHeaderClass} text-right`}>Price/Unit</th>
              <th className={`${tableHeaderClass} text-center`}>GST %</th>
              <th className={`${tableHeaderClass} text-right`}>Taxable</th>
              <th className={`${tableHeaderClass} text-right`}>GST Amt</th>
              <th className={`${tableHeaderClass} text-center`} />
            </tr>
          </thead>
          <tbody>
            {rows.map((item, idx) => {
              const taxable = (item.quantity || 0) * effectiveUnitPrice(item);
              const gstAmt = taxable * ((item.gst || 0) / 100);
              const enteredPrice = parseFloat(item.price);
              const hasEnteredPrice =
                Number.isFinite(enteredPrice) && enteredPrice > 0;
              const floor = minL1UnitPrice(item);
              return (
                <tr key={idx} className="border-t border-slate-200 hover:bg-slate-50/60">
                  <td className={`${tableCellClass} text-center text-slate-500`}>{idx + 1}</td>
                  <td className={tableCellClass}>
                    <ProductThumb src={item.imageUrl} alt={item.name} />
                  </td>
                  <td className={tableCellClass}>
                    <span className="block whitespace-normal break-words leading-snug" title={item.name || ""}>
                      {item.name || "—"}
                    </span>
                  </td>
                  <td className={tableCellClass}>
                    <div className="relative w-full">
                      <input
                        type="text"
                        readOnly={readOnly}
                        value={item.productCode || ""}
                        onChange={(e) => {
                          handleChange(idx, "productCode", e.target.value);
                          if (e.target.value.trim().length >= 2) {
                            fetchProductDetails(e.target.value, idx, true);
                          } else {
                            setProductSuggestions([]);
                          }
                        }}
                        onBlur={() => {
                          const code = String(item.productCode || "").trim();
                          if (code.length >= 2) fetchProductDetails(code, idx, false);
                        }}
                        className={productInputClass}
                        placeholder="Search…"
                      />
                      {activeRowIndex === idx && productSuggestions.length > 0 ? (
                        <ul className="absolute z-20 mt-1 max-h-48 w-64 overflow-y-auto rounded-md border border-slate-200 bg-white text-xs shadow-lg">
                          {productSuggestions.map((p, i) => (
                            <li key={`${p.item_code}-${i}`}>
                              <button
                                type="button"
                                className={`w-full px-2 py-2 text-left ${isAmber ? "hover:bg-amber-50" : "hover:bg-sky-50"}`}
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => {
                                  handleChange(idx, "productCode", p.item_code);
                                  fetchProductDetails(p.item_code, idx, false);
                                }}
                              >
                                <span className="font-semibold text-slate-900">{p.item_code}</span>
                                {p.item_name ? (
                                  <span className="text-slate-600"> — {p.item_name}</span>
                                ) : null}
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  </td>
                  <td className={`${tableCellClass} font-mono text-[11px] text-slate-600`}>
                    {item.hsn || "—"}
                  </td>
                  <td className={`${tableCellClass} align-top`}>
                    <textarea
                      readOnly={readOnly}
                      value={item.specification ?? ""}
                      onChange={(e) => handleChange(idx, "specification", e.target.value)}
                      rows={3}
                      title={
                        specificationPrefixLocked && item.baseSpecification
                          ? "Default specification cannot be removed; you can add text at the end."
                          : undefined
                      }
                      className={`${productInputClass} min-h-[4.5rem] resize-y leading-snug`}
                    />
                  </td>
                  <td className={tableCellClass}>
                    <input
                      type="number"
                      readOnly={readOnly}
                      min="0"
                      step="1"
                      value={item.quantity ?? 1}
                      onChange={(e) => handleChange(idx, "quantity", e.target.value)}
                      className={`${productInputClass} text-right tabular-nums`}
                    />
                  </td>
                  <td className={`${tableCellClass} text-center text-slate-600`}>
                    {item.unit || "—"}
                  </td>
                  <td className={`${tableCellClass} min-w-[9.25rem] align-top`}>
                    <input
                      type="number"
                      readOnly={readOnly}
                        min={deferMinimumPriceValidation ? 0 : floor > 0 ? floor : 0}
                      step="0.01"
                      value={hasEnteredPrice ? item.price : ""}
                      placeholder={priceUnitPlaceholder(item)}
                      onChange={(e) => handleChange(idx, "price", e.target.value)}
                      onBlur={(e) => handleChange(idx, "price", e.target.value)}
                      className={`${productInputClass} text-right font-medium tabular-nums placeholder:font-normal placeholder:text-slate-400`}
                      title={priceFieldTitle(item, deferMinimumPriceValidation)}
                    />
                  </td>
                  <td className={tableCellClass}>
                    <input
                      type="number"
                      readOnly={readOnly}
                      min="0"
                      step="0.5"
                      value={item.gst ?? 18}
                      onChange={(e) => handleChange(idx, "gst", e.target.value)}
                      className={`${productInputClass} text-center tabular-nums`}
                    />
                  </td>
                  <td className={`${tableCellClass} text-right font-medium tabular-nums whitespace-nowrap`}>
                    ₹{formatMoney(taxable)}
                  </td>
                  <td className={`${tableCellClass} text-right tabular-nums whitespace-nowrap text-slate-600`}>
                    ₹{formatMoney(gstAmt)}
                  </td>
                  <td className={`${tableCellClass} text-center`}>
                    {readOnly ? null : (
                      <button
                        type="button"
                        onClick={() => removeRow(idx)}
                        className="rounded px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50"
                      >
                        Remove
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
            <tr className={`border-t-2 text-xs font-semibold ${isViolet ? "border-violet-200 bg-violet-50 text-violet-950" : isAmber ? "border-amber-200 bg-amber-50 text-slate-900" : "border-slate-300 bg-slate-100 text-slate-800"}`}>
              <td className={`${tableCellClass} text-right`} colSpan={6}>
                Total
              </td>
              <td className={`${tableCellClass} text-right tabular-nums`}>{totals.totalQty}</td>
              <td className={tableCellClass} colSpan={3} />
              <td className={`${tableCellClass} text-right tabular-nums`}>₹{formatMoney(totals.totalTaxable)}</td>
              <td className={`${tableCellClass} text-right tabular-nums`}>₹{formatMoney(totals.totalGst)}</td>
              <td className={tableCellClass} />
            </tr>
          </tbody>
        </table>
        <p className={`border-t px-3 py-2 text-right text-xs font-semibold ${isViolet ? "border-violet-100 bg-violet-50/70 text-violet-950" : isAmber ? "border-amber-100 bg-amber-50/70 text-slate-900" : "border-slate-200 bg-slate-50 text-slate-800"}`}>
          Grand total (incl. GST):{" "}
          <span className="tabular-nums text-slate-900">₹{formatMoney(grandTotal)}</span>
        </p>
      </div>
      {readOnly || isAmber ? null : (
        <button
          type="button"
          onClick={addRow}
          className={`rounded-lg px-4 py-2 text-sm font-semibold text-white shadow-sm transition ${isViolet ? "bg-gradient-to-r from-violet-600 to-indigo-700 hover:from-violet-700 hover:to-indigo-800" : isAmber ? "bg-amber-500 hover:bg-amber-600" : "bg-emerald-600 hover:bg-emerald-700"}`}
        >
          + Add product
        </button>
      )}
    </div>
  );
}
