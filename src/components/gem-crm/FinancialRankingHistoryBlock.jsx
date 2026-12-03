"use client";

import { Award } from "lucide-react";
import {
  formatFinancialInr,
  labelOurPosition,
} from "@/lib/gemBidFinancialRanking";

export default function FinancialRankingHistoryBlock({ ranking }) {
  if (!ranking) return null;

  return (
    <div className="border-t border-indigo-100 bg-indigo-50/40 px-4 py-3">
      <div className="mb-2 flex items-center gap-2">
        <Award className="h-4 w-4 text-indigo-600" aria-hidden />
        <p className="text-xs font-bold uppercase tracking-wide text-indigo-900">
          Financial completed — ranking
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-indigo-100 bg-white px-3 py-2 text-sm">
          <p className="text-xs text-slate-500">Our position</p>
          <p className="font-semibold text-slate-900">{labelOurPosition(ranking.our_position)}</p>
          <p className="mt-1 text-xs text-slate-500">Our price (without GST)</p>
          <p className="font-semibold text-emerald-700">
            {formatFinancialInr(ranking.our_price)}
          </p>
        </div>
        <div className="space-y-2 sm:col-span-1">
          {(["l1", "l2", "l3"]).map((rank) => (
            <div
              key={rank}
              className="rounded-lg border border-amber-100 bg-white px-3 py-2 text-sm"
            >
              <p className="text-xs font-bold uppercase text-amber-800">{rank}</p>
              <p className="font-medium text-slate-900">{ranking[rank]?.name || "—"}</p>
              <p className="text-xs text-slate-500">
                Price (without GST):{" "}
                <span className="font-semibold text-slate-800">
                  {formatFinancialInr(ranking[rank]?.price)}
                </span>
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}