"use client";

import { useState, useEffect, useRef } from "react";

export function emptyL1ProductLine() {
  return {
    productCode: "",
    imageUrl: "",
    name: "",
    hsn: "",
    specification: "",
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

function priceFieldTitle(item) {
  const gem = parseFloat(item?.gem_price) || 0;
  const lastNeg = parseFloat(item?.gem_last_negotiation_price) || 0;
  const floor = minL1UnitPrice(item);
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

export default function L1LinkProductsTable({
  items,
  setItems,
  customerId,
  onTotalsChange,
  readOnly = false,
}) {
  const lines = coerceProductLines(items);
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
      } else if (floor > 0 && num < floor) {
        updated[index][field] = floor;
      } else {
        updated[index][field] = num;
      }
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
          specification: item.specification || "",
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
      <p className="text-sm font-medium text-slate-800">Products</p>
      <div className="w-full overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm [-webkit-overflow-scrolling:touch]">
        <table className="w-full min-w-[1320px] table-fixed border-collapse text-sm">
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
              <th className={`${thClass} text-center`}>#</th>
              <th className={thClass}>Image</th>
              <th className={thClass}>Name</th>
              <th className={thClass}>Code</th>
              <th className={thClass}>HSN</th>
              <th className={thClass}>Specification</th>
              <th className={`${thClass} text-right`}>Qty</th>
              <th className={`${thClass} text-center`}>Unit</th>
              <th className={`${thClass} text-right`}>Price/Unit</th>
              <th className={`${thClass} text-center`}>GST %</th>
              <th className={`${thClass} text-right`}>Taxable</th>
              <th className={`${thClass} text-right`}>GST Amt</th>
              <th className={`${thClass} text-center`} />
            </tr>
          </thead>
          <tbody>
            {rows.map((item, idx) => {
              const taxable = (item.quantity || 0) * effectiveUnitPrice(item);
              const gstAmt = taxable * ((item.gst || 0) / 100);
              const enteredPrice = parseFloat(item.price);
              const hasEnteredPrice =
                Number.isFinite(enteredPrice) && enteredPrice > 0;
              const gemRef = parseFloat(item.gem_price) || 0;
              const lastNeg = parseFloat(item.gem_last_negotiation_price) || 0;
              const floor = minL1UnitPrice(item);
              return (
                <tr key={idx} className="border-t border-slate-200 hover:bg-slate-50/60">
                  <td className={`${cellClass} text-center text-slate-500`}>{idx + 1}</td>
                  <td className={cellClass}>
                    <ProductThumb src={item.imageUrl} alt={item.name} />
                  </td>
                  <td className={cellClass}>
                    <span className="block whitespace-normal break-words leading-snug" title={item.name || ""}>
                      {item.name || "—"}
                    </span>
                  </td>
                  <td className={cellClass}>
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
                        className={inputClass}
                        placeholder="Search…"
                      />
                      {activeRowIndex === idx && productSuggestions.length > 0 ? (
                        <ul className="absolute z-20 mt-1 max-h-48 w-64 overflow-y-auto rounded-md border border-slate-200 bg-white text-xs shadow-lg">
                          {productSuggestions.map((p, i) => (
                            <li key={`${p.item_code}-${i}`}>
                              <button
                                type="button"
                                className="w-full px-2 py-2 text-left hover:bg-sky-50"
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
                  <td className={`${cellClass} font-mono text-[11px] text-slate-600`}>
                    {item.hsn || "—"}
                  </td>
                  <td className={`${cellClass} align-top`}>
                    <textarea
                      readOnly={readOnly}
                      value={item.specification ?? ""}
                      onChange={(e) => handleChange(idx, "specification", e.target.value)}
                      rows={3}
                      className={`${inputClass} min-h-[4.5rem] resize-y leading-snug`}
                    />
                  </td>
                  <td className={cellClass}>
                    <input
                      type="number"
                      readOnly={readOnly}
                      min="0"
                      step="1"
                      value={item.quantity ?? 1}
                      onChange={(e) => handleChange(idx, "quantity", e.target.value)}
                      className={`${inputClass} text-right tabular-nums`}
                    />
                  </td>
                  <td className={`${cellClass} text-center text-slate-600`}>
                    {item.unit || "—"}
                  </td>
                  <td className={`${cellClass} min-w-[9.25rem] align-top`}>
                    <input
                      type="number"
                      readOnly={readOnly}
                      min={floor > 0 ? floor : 0}
                      step="0.01"
                      value={hasEnteredPrice ? item.price : ""}
                      placeholder={priceUnitPlaceholder(item)}
                      onChange={(e) => handleChange(idx, "price", e.target.value)}
                      onBlur={(e) => handleChange(idx, "price", e.target.value)}
                      className={`${inputClass} text-right font-medium tabular-nums placeholder:font-normal placeholder:text-slate-400`}
                      title={priceFieldTitle(item)}
                    />
                    {(gemRef > 0 || lastNeg > 0) && (
                      <p className="mt-1 space-y-0.5 text-[10px] leading-snug text-slate-500">
                        {gemRef > 0 ? (
                          <span className="block">
                            GEM: ₹{formatMoney(gemRef)}
                          </span>
                        ) : null}
                        {lastNeg > 0 ? (
                          <span className="block">
                            Last neg.: ₹{formatMoney(lastNeg)}
                            {floor === lastNeg ? " (minimum)" : ""}
                          </span>
                        ) : null}
                      </p>
                    )}
                    {!readOnly && (gemRef > 0 || lastNeg > 0) ? (
                      <div className="mt-1 flex flex-col gap-0.5">
                        {gemRef > 0 ? (
                          <button
                            type="button"
                            className="text-left text-xs font-medium text-sky-700 hover:text-sky-900 hover:underline"
                            onClick={() =>
                              handleChange(
                                idx,
                                "price",
                                String(
                                  floor > 0 && gemRef < floor ? floor : gemRef,
                                ),
                              )
                            }
                          >
                            Use GEM ₹{formatMoney(gemRef)}
                          </button>
                        ) : null}
                        {lastNeg > 0 ? (
                          <button
                            type="button"
                            className="text-left text-xs font-medium text-violet-700 hover:text-violet-900 hover:underline"
                            onClick={() =>
                              handleChange(idx, "price", String(lastNeg))
                            }
                          >
                            Use last neg. ₹{formatMoney(lastNeg)}
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </td>
                  <td className={cellClass}>
                    <input
                      type="number"
                      readOnly={readOnly}
                      min="0"
                      step="0.5"
                      value={item.gst ?? 18}
                      onChange={(e) => handleChange(idx, "gst", e.target.value)}
                      className={`${inputClass} text-center tabular-nums`}
                    />
                  </td>
                  <td className={`${cellClass} text-right font-medium tabular-nums whitespace-nowrap`}>
                    ₹{formatMoney(taxable)}
                  </td>
                  <td className={`${cellClass} text-right tabular-nums whitespace-nowrap text-slate-600`}>
                    ₹{formatMoney(gstAmt)}
                  </td>
                  <td className={`${cellClass} text-center`}>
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
            <tr className="border-t-2 border-slate-300 bg-slate-100 text-xs font-semibold text-slate-800">
              <td className={`${cellClass} text-right`} colSpan={6}>
                Total
              </td>
              <td className={`${cellClass} text-right tabular-nums`}>{totals.totalQty}</td>
              <td className={cellClass} colSpan={3} />
              <td className={`${cellClass} text-right tabular-nums`}>₹{formatMoney(totals.totalTaxable)}</td>
              <td className={`${cellClass} text-right tabular-nums`}>₹{formatMoney(totals.totalGst)}</td>
              <td className={cellClass} />
            </tr>
          </tbody>
        </table>
        <p className="border-t border-slate-200 bg-slate-50 px-3 py-2 text-right text-xs font-semibold text-slate-800">
          Grand total (incl. GST):{" "}
          <span className="tabular-nums text-slate-900">₹{formatMoney(grandTotal)}</span>
        </p>
      </div>
      {readOnly ? null : (
        <button
          type="button"
          onClick={addRow}
          className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
        >
          + Add product
        </button>
      )}
    </div>
  );
}