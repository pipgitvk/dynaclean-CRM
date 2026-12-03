"use client";

import { useEffect, useState } from "react";
import { Award, Loader2, X } from "lucide-react";
import toast from "react-hot-toast";
import {
  FINANCIAL_OUR_POSITION_OPTIONS,
  emptyFinancialRankingForm,
  validateFinancialRankingForm,
} from "@/lib/gemBidFinancialRanking";

const inputCls =
  "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/30";

export default function GemBidFinancialRankingModal({
  open,
  initialValues,
  onClose,
  onConfirm,
  saving = false,
}) {
  const [form, setForm] = useState(emptyFinancialRankingForm);

  useEffect(() => {
    if (!open) return;
    setForm(initialValues ? { ...emptyFinancialRankingForm(), ...initialValues } : emptyFinancialRankingForm());
  }, [open, initialValues]);

  if (!open) return null;

  const setTier = (key, field, value) => {
    setForm((prev) => ({
      ...prev,
      [key]: { ...prev[key], [field]: value },
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const result = validateFinancialRankingForm(form);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    onConfirm?.(result.data);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4" role="dialog" aria-modal>
      <button type="button" className="absolute inset-0 bg-slate-900/55" aria-label="Close" onClick={onClose} />
      <form
        onSubmit={handleSubmit}
        className="relative z-10 flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-amber-100 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-amber-100 bg-gradient-to-r from-amber-50 to-orange-50 px-5 py-4">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow">
              <Award className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-lg font-bold text-gray-900">Financial completed</h3>
              <p className="mt-0.5 text-sm text-gray-600">Our position & top 3 bidders (L1–L3)</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-gray-200 bg-white p-2 text-gray-500 hover:bg-gray-50"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Our position <span className="text-red-500">*</span>
            </label>
            <select
              value={form.our_position}
              onChange={(e) => setForm((p) => ({ ...p, our_position: e.target.value }))}
              className={inputCls}
              required
            >
              <option value="">— Select L1 to L10 —</option>
              {FINANCIAL_OUR_POSITION_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <label className="mb-0.5 mt-3 block text-xs font-medium text-gray-600">
              Our price (without GST) ₹
            </label>
            <input
              type="text"
              inputMode="decimal"
              placeholder="Amount without GST"
              value={form.our_price}
              onChange={(e) => setForm((p) => ({ ...p, our_price: e.target.value }))}
              className={inputCls}
            />
          </div>

          <div className="space-y-3">
            <p className="text-sm font-semibold text-gray-800">Top 3 companies</p>
            {(["l1", "l2", "l3"]).map((rank) => (
              <div
                key={rank}
                className="rounded-xl border border-amber-100 bg-amber-50/40 p-3 space-y-2"
              >
                <p className="text-xs font-bold uppercase tracking-wide text-amber-800">
                  {rank.toUpperCase()}
                </p>
                <input
                  type="text"
                  placeholder="Company name"
                  value={form[rank].name}
                  onChange={(e) => setTier(rank, "name", e.target.value)}
                  className={inputCls}
                />
                <label className="mb-0.5 block text-xs font-medium text-gray-600">
                  Price (without GST) ₹
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="Amount without GST"
                  value={form[rank].price}
                  onChange={(e) => setTier(rank, "price", e.target.value)}
                  className={inputCls}
                />
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-amber-100 bg-gray-50/80 px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:from-amber-600 hover:to-orange-600 disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Save details
          </button>
        </div>
      </form>
    </div>
  );
}