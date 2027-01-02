"use client";

import { useCallback, useState } from "react";
import { PhoneOff, Sparkles } from "lucide-react";
import InquiryListPage from "./InquiryListPage";

export default function FreshInquiriesView() {
  const [activeTab, setActiveTab] = useState("fresh");
  const [counts, setCounts] = useState({
    fresh: null,
    notContactedAll: null,
  });

  const handleDataLoaded = useCallback((data) => {
    if (data?.counts) {
      setCounts((prev) => ({
        fresh:
          data.counts.fresh !== undefined ? data.counts.fresh : prev.fresh,
        notContactedAll:
          data.counts.notContactedAll !== undefined
            ? data.counts.notContactedAll
            : prev.notContactedAll,
      }));
    }
  }, []);

  const isFresh = activeTab === "fresh";
  const apiUrl = isFresh
    ? "/api/leads/upcoming-summary?type=fresh"
    : "/api/leads/upcoming-summary?type=not_contacted_all";

  const cards = (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <button
        type="button"
        onClick={() => setActiveTab("fresh")}
        className="flex items-center gap-3.5 rounded-2xl border p-4 text-left shadow-xs transition hover:shadow-md cursor-pointer"
        style={
          isFresh
            ? {
                backgroundColor:
                  "color-mix(in srgb, var(--st-accent, #2563eb) 10%, #ffffff)",
                borderColor: "var(--st-accent, #2563eb)",
              }
            : {
                backgroundColor: "#ffffff",
                borderColor: "#e2e8f0",
              }
        }
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
          <Sparkles className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-slate-900">Fresh Inquiries</p>
          <p className="text-2xl font-extrabold tabular-nums text-emerald-700 leading-tight">
            {counts.fresh === null ? "…" : counts.fresh}
          </p>
          <p className="text-xs font-medium text-slate-500">Status: New</p>
        </div>
      </button>

      <button
        type="button"
        onClick={() => setActiveTab("not_contacted_all")}
        className="flex items-center gap-3.5 rounded-2xl border p-4 text-left shadow-xs transition hover:shadow-md cursor-pointer"
        style={
          !isFresh
            ? {
                backgroundColor:
                  "color-mix(in srgb, var(--st-accent, #2563eb) 10%, #ffffff)",
                borderColor: "var(--st-accent, #2563eb)",
              }
            : {
                backgroundColor: "#ffffff",
                borderColor: "#e2e8f0",
              }
        }
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white shadow-xs">
          <PhoneOff className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-slate-900">Not Contacted</p>
          <p className="text-2xl font-extrabold tabular-nums text-rose-700 leading-tight">
            {counts.notContactedAll === null ? "…" : counts.notContactedAll}
          </p>
          <p className="text-xs font-medium text-slate-500">
            All leads except Contacted
          </p>
        </div>
      </button>
    </div>
  );

  return (
    <InquiryListPage
      apiUrl={apiUrl}
      title={isFresh ? "Fresh Inquiries" : "Not Contacted"}
      subtitle={isFresh ? "Status: New" : "All leads except Contacted"}
      backHref="/sales-dashboard"
      topContent={cards}
      onDataLoaded={handleDataLoaded}
    />
  );
}
