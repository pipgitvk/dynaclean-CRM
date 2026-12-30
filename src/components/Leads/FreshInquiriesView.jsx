"use client";

import { useCallback, useState } from "react";
import { Clock, PhoneOff } from "lucide-react";
import InquiryListPage from "./InquiryListPage";

const TAB_CONFIG = {
  all: {
    apiUrl: "/api/leads/upcoming-summary?type=fresh",
    title: "Fresh Inquiries",
    subtitle: "Status: New",
    badgeClass: "bg-violet-100 text-violet-700",
    showCallStatus: false,
  },
  not_followed_12h: {
    apiUrl: "/api/leads/upcoming-summary?type=fresh_not_followed_12h",
    title: "Not Followed Up (12+ hrs)",
    subtitle: "Fresh inquiries with no follow-up for 12+ hours",
    badgeClass: "bg-amber-100 text-amber-800",
    showCallStatus: false,
  },
  not_connected: {
    apiUrl: "/api/leads/upcoming-summary?type=not_connected",
    title: "Not Connected",
    subtitle:
      "Not Contacted, Ringing, Not Response, Switch Off, Language Issue, Wrong Number, Not Reachable",
    badgeClass: "bg-rose-100 text-rose-700",
    showCallStatus: true,
  },
};

export default function FreshInquiriesView() {
  const [activeTab, setActiveTab] = useState("all");
  const [counts, setCounts] = useState({
    notFollowed12h: 0,
    notConnected: 0,
  });

  const handleDataLoaded = useCallback((data) => {
    if (data?.counts) {
      setCounts({
        notFollowed12h: Number(data.counts.notFollowed12h || 0),
        notConnected: Number(data.counts.notConnected || 0),
      });
    }
  }, []);

  const toggleTab = (tab) => {
    setActiveTab((prev) => (prev === tab ? "all" : tab));
  };

  const config = TAB_CONFIG[activeTab] || TAB_CONFIG.all;

  const cards = (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <button
        type="button"
        onClick={() => toggleTab("not_followed_12h")}
        className={`flex items-center gap-4 rounded-xl border p-4 text-left shadow-sm transition hover:shadow-md ${
          activeTab === "not_followed_12h"
            ? "border-amber-500 bg-amber-50 ring-2 ring-amber-200"
            : "border-amber-200 bg-amber-50/50 hover:border-amber-400"
        }`}
      >
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-sm">
          <Clock className="h-6 w-6" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-700">
            Not Followed Up (12+ hrs)
          </p>
          <p className="text-3xl font-bold leading-tight text-amber-800 tabular-nums">
            {counts.notFollowed12h}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Jinka follow-up nahi hua hai
          </p>
        </div>
      </button>

      <button
        type="button"
        onClick={() => toggleTab("not_connected")}
        className={`flex items-center gap-4 rounded-xl border p-4 text-left shadow-sm transition hover:shadow-md ${
          activeTab === "not_connected"
            ? "border-rose-500 bg-rose-50 ring-2 ring-rose-200"
            : "border-rose-200 bg-rose-50/50 hover:border-rose-400"
        }`}
      >
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-rose-500 text-white shadow-sm">
          <PhoneOff className="h-6 w-6" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-700">Not Connected</p>
          <p className="text-3xl font-bold leading-tight text-rose-700 tabular-nums">
            {counts.notConnected}
          </p>
          <p className="mt-0.5 truncate text-xs text-slate-500">
            Not Contacted, Ringing, Not Response, Switch Off, Language Issue,
            Wrong Number, Not Reachable
          </p>
        </div>
      </button>
    </div>
  );

  return (
    <InquiryListPage
      apiUrl={config.apiUrl}
      title={config.title}
      subtitle={config.subtitle}
      badgeClass={config.badgeClass}
      backHref="/sales-dashboard"
      topContent={cards}
      showCallStatus={config.showCallStatus}
      variant="fresh"
      onDataLoaded={handleDataLoaded}
    />
  );
}
