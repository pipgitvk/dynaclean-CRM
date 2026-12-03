"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { getGemCrmBasePath } from "@/lib/gemCrmBasePath";

function bidGemNo(bid) {
  const gem = String(bid?.gem_bid_no || "").trim();
  if (gem) return gem;
  return String(bid?.bid_number || "").trim() || null;
}

function suggestionPrimary(bid) {
  const orderId = String(bid?.order_id || "").trim();
  if (orderId) return orderId;
  return bidGemNo(bid) || `Bid #${bid.bid_id}`;
}

/** Value stored as GEM Order ID on L1 when bid is linked. */
export function gemOrderIdFromBid(bid) {
  const orderId = String(bid?.order_id || "").trim();
  if (orderId) return orderId;
  const gem = bidGemNo(bid);
  if (gem) return gem;
  return null;
}

/**
 * Search bids by GEM Order ID (order_id), bid number, GEM BID-no — links bid on L1 save.
 */
export default function GemBidSearchField({
  label = "GEM Order ID",
  bidId = "",
  gemBidNo = "",
  gemOrderId = "",
  onBidIdChange,
  onBidSelect,
  onGemOrderIdChange,
  readOnly = false,
  displayMode = "order",
  placeholder = "Search order ID, bid number, GEM BID-no…",
  className = "sm:max-w-md",
  labelClassName = "mb-1 block text-sm font-medium text-slate-700",
  inputClassName = "w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500",
  suggestionClassName = "hover:bg-sky-50",
}) {
  const gemCrmBase = getGemCrmBasePath(usePathname());
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [query, setQuery] = useState("");
  const debounceRef = useRef(null);
  const wrapRef = useRef(null);
  const isTypingRef = useRef(false);

  useEffect(() => {
    if (isTypingRef.current) return;
    const display =
      displayMode === "bid"
        ? String(gemBidNo || "").trim() || (bidId ? `#${bidId}` : "")
        : String(gemOrderId || "").trim() ||
          String(gemBidNo || "").trim() ||
          (bidId ? `#${bidId}` : "");
    setQuery(display);
  }, [displayMode, gemOrderId, gemBidNo, bidId]);

  const fetchSuggestions = useCallback(async (q) => {
    const term = String(q || "").trim();
    if (!term) {
      setSuggestions([]);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(
        `/api/gem-crm/support/bids/search?q=${encodeURIComponent(term)}&limit=12`,
        { credentials: "include" },
      );
      const json = await res.json();
      const list = json?.success && Array.isArray(json.data) ? json.data : [];
      setSuggestions(list);
    } catch {
      setSuggestions([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleInput = (e) => {
    if (readOnly) return;
    isTypingRef.current = true;
    const next = e.target.value;
    setQuery(next);
    onBidIdChange?.("");
    onBidSelect?.(null);
    if (displayMode !== "bid") onGemOrderIdChange?.(next.trim() || null);
    setOpen(true);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => fetchSuggestions(next), 280);
  };

  const pick = (bid) => {
    isTypingRef.current = false;
    const id = bid?.bid_id != null ? String(bid.bid_id) : "";
    const stored = gemOrderIdFromBid(bid);
    setQuery(
      displayMode === "bid"
        ? bidGemNo(bid) || `Bid #${id}`
        : stored || suggestionPrimary(bid),
    );
    onBidIdChange?.(id);
    if (displayMode !== "bid") onGemOrderIdChange?.(stored);
    onBidSelect?.(bid);
    setOpen(false);
    setSuggestions([]);
  };

  const clear = () => {
    isTypingRef.current = false;
    setQuery("");
    onBidIdChange?.("");
    onBidSelect?.(null);
    onGemOrderIdChange?.(null);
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

  if (readOnly) {
    const readOnlyValue =
      displayMode === "bid" ? gemBidNo || (bidId ? `#${bidId}` : "") : gemOrderId;
    if (!readOnlyValue && !gemBidNo && !bidId) {
      return (
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">{label}</label>
          <p className="text-sm text-slate-500">—</p>
        </div>
      );
    }
    return (
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">{label}</label>
        <p className="text-sm font-medium text-slate-900">{readOnlyValue || "—"}</p>
        {bidId ? (
          <Link
            href={`${gemCrmBase}/bids/${bidId}`}
            className="mt-1 inline-block text-xs font-medium text-sky-700 underline"
          >
            Open bid #{bidId}
          </Link>
        ) : null}
      </div>
    );
  }

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      <label className={labelClassName}>{label}</label>
      <div className="flex gap-2">
        <input
          type="text"
          value={query}
          autoComplete="off"
          placeholder={placeholder}
          onChange={handleInput}
          onFocus={() => {
            setOpen(true);
            if (query.trim()) fetchSuggestions(query);
          }}
          className={inputClassName}
        />
        {query ? (
          <button
            type="button"
            onClick={clear}
            className="shrink-0 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            Clear
          </button>
        ) : null}
      </div>
      <p className="mt-1 text-xs text-slate-500">
        {displayMode === "bid"
          ? "Search by bid number or GEM BID-no — selecting it fills customer and product details."
          : "Search by order ID, bid number or GEM BID-no — bid link saves automatically."}
      </p>

      {open && (loading || suggestions.length > 0) && (
        <ul
          className="absolute z-[60] mt-1 w-full max-h-52 overflow-auto rounded-md border border-slate-200 bg-white shadow-lg text-sm"
          role="listbox"
        >
          {loading ? (
            <li className="px-3 py-2 text-slate-500">Searching…</li>
          ) : suggestions.length === 0 ? (
            <li className="px-3 py-2 text-slate-500">No bids found</li>
          ) : (
            suggestions.map((bid) => {
              const orderId = String(bid.order_id || "").trim();
              const gemNo = bidGemNo(bid);
              return (
                <li key={bid.bid_id}>
                  <button
                    type="button"
                    className={`w-full px-3 py-2 text-left ${suggestionClassName}`}
                    onClick={() => pick(bid)}
                  >
                    <span className="font-semibold text-slate-900">
                      {displayMode === "bid"
                        ? gemNo || `Bid #${bid.bid_id}`
                        : orderId
                          ? `Order: ${orderId}`
                          : suggestionPrimary(bid)}
                    </span>
                    {displayMode !== "bid" && gemNo ? (
                      <span className="ml-2 text-xs text-slate-500">GEM BID: {gemNo}</span>
                    ) : null}
                    {displayMode !== "bid" && bid.bid_number && gemNo && bid.bid_number !== gemNo ? (
                      <span className="ml-1 text-xs text-slate-400">({bid.bid_number})</span>
                    ) : null}
                    {bid.bid_title ? (
                      <span className="mt-0.5 block truncate text-xs text-slate-600">{bid.bid_title}</span>
                    ) : null}
                  </button>
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
