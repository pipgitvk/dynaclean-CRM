"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

function formatInr(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

export default function GemNeworderPaymentSummary({ orderId }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  const key = String(orderId || "").trim();

  useEffect(() => {
    if (!key) {
      setData(null);
      return undefined;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/gem-crm/support/neworder-payment?order_id=${encodeURIComponent(key)}`,
          { credentials: "include" },
        );
        const json = await res.json();
        if (!cancelled && res.ok && json.success) {
          setData(json.data || null);
        } else if (!cancelled) {
          setData(null);
        }
      } catch {
        if (!cancelled) setData(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [key]);

  if (!key) return null;

  return (
    <div className="rounded-xl border border-emerald-100 bg-emerald-50/40 px-3.5 py-3">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-emerald-800/80">
        New order payment
      </p>
      {loading ? (
        <div className="flex items-center gap-2 text-sm text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" aria-hidden />
          Loading…
        </div>
      ) : data ? (
        <div className="grid gap-2 sm:grid-cols-2 text-sm">
          <div>
            <span className="text-slate-500">Status</span>
            <p className="font-semibold text-slate-900">
              {data.order_payment_status_label || "—"}
            </p>
          </div>
          <div>
            <span className="text-slate-500">Amount paid</span>
            <p className="font-semibold text-emerald-800">
              {data.order_payment_amount != null && data.order_payment_amount > 0
                ? formatInr(data.order_payment_amount)
                : "—"}
            </p>
          </div>
        </div>
      ) : (
        <p className="text-sm text-slate-500">No matching new order for this ID.</p>
      )}
    </div>
  );
}