"use client";

import TypeableDateFilterInput from "@/components/ui/TypeableDateFilterInput";
import { useState, useMemo, useTransition, useEffect, useRef } from "react";
import dayjs from "dayjs";
import {
  formatCrmDatetimeForISTDisplay,
  getCrmDateKeyIST,
  getCrmInstantMs,
} from "@/lib/timezone";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Eye,
  Pencil,
  UserPlus,
  MessageSquarePlus,
  Loader2,
  Star,
  Diamond,
} from "lucide-react";

/** Old option values sent `verygud` etc.; DB stores "Very Good", "Average", … */
const LEGACY_STATUS_SLUGS = {
  verygud: "Very Good",
  average: "Average",
  poor: "Poor",
  denied: "Denied",
};

const TAG_OPTIONS = [
  "Running Order",
  "Received Order",
  "Strong Follow-Up",
  "Cancel Order",
  "Repeat Order",
  "Repeat Order Running",
  "Payment Follow-Up",
  "Visiting Office",
  "Reseller",
  "Contractor",
  "Municipal",
  "Trucks Follow-Up",
  "Service Issues",
  "Online Demo",
  "Prime",
];

const CALL_STATUS_OPTIONS = [
  "New",
  "Not Contacted",
  "Ringing",
  "Not Response",
  "Switch Off",
  "Language Issue",
  "Wrong Number",
  "Not Reachable",
  "Contacted",
];

function normalizeStatusFromParams(raw) {
  if (!raw) return "";
  return LEGACY_STATUS_SLUGS[raw] ?? raw;
}

function getTagPillStyle(tag) {
  const k = String(tag || "").trim().toLowerCase();
  if (k.includes("strong follow")) {
    return { cls: "bg-amber-50 text-amber-800 border-amber-100", icon: "star" };
  }
  if (k.includes("contractor")) {
    return { cls: "bg-violet-50 text-violet-700 border-violet-100", icon: "diamond" };
  }
  if (k.includes("visiting") || k.includes("office") || k.includes("delhi")) {
    return { cls: "bg-blue-50 text-blue-700 border-blue-100", icon: "diamond" };
  }
  if (k.includes("running order")) {
    return { cls: "bg-orange-50 text-orange-700 border-orange-100", icon: "star" };
  }
  if (k.includes("received order") || k.includes("repeat order")) {
    return { cls: "bg-emerald-50 text-emerald-700 border-emerald-100", icon: "star" };
  }
  if (k.includes("cancel order")) {
    return { cls: "bg-rose-50 text-rose-700 border-rose-100", icon: "none" };
  }
  if (k.includes("municipal")) {
    return { cls: "bg-sky-50 text-sky-700 border-sky-100", icon: "diamond" };
  }
  if (k.includes("prime")) {
    return { cls: "bg-indigo-50 text-indigo-700 border-indigo-100", icon: "star" };
  }
  if (k.includes("reseller")) {
    return { cls: "bg-teal-50 text-teal-700 border-teal-100", icon: "diamond" };
  }
  return { cls: "bg-slate-100 text-slate-700 border-slate-200/70", icon: "none" };
}

function TagsCell({ tags, multiTag }) {
  const list = [
    ...new Set(
      [tags, multiTag]
        .flatMap((raw) =>
          String(raw || "")
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean)
        )
    ),
  ];

  if (list.length === 0) {
    return <span className="text-slate-400">—</span>;
  }

  return (
    <div className="flex flex-col items-start gap-1 max-w-[14rem]">
      {list.map((tag, idx) => {
        const style = getTagPillStyle(tag);
        return (
          <span
            key={`${tag}-${idx}`}
            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-bold leading-tight ${style.cls}`}
          >
            {style.icon === "star" && <Star className="h-3 w-3 fill-current shrink-0" />}
            {style.icon === "diamond" && <Diamond className="h-3 w-3 fill-current shrink-0" />}
            <span>{tag}</span>
          </span>
        );
      })}
    </div>
  );
}

function StatusBadge({ status }) {
  const s = String(status || "").trim();
  if (!s) return <span className="text-slate-400">—</span>;
  const low = s.toLowerCase();
  let cls = "bg-slate-100 text-slate-600";
  if (low === "very good") cls = "bg-emerald-50 text-emerald-700";
  else if (low === "average") cls = "bg-sky-50 text-slate-600";
  else if (low === "poor") cls = "bg-amber-50 text-amber-700";
  else if (low === "denied" || low === "invalid") cls = "bg-rose-50 text-rose-700";
  else if (low === "new") cls = "bg-indigo-50 text-indigo-700";

  return (
    <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold whitespace-nowrap ${cls}`}>
      {s}
    </span>
  );
}

function CallStatusBadge({ callStatus }) {
  const s = String(callStatus || "").trim();
  if (!s) return <span className="text-slate-400">—</span>;
  const low = s.toLowerCase();
  let cls = "bg-slate-100 text-slate-700";
  if (low === "contacted") cls = "bg-emerald-50 text-emerald-700";
  else if (low === "new") cls = "bg-indigo-50 text-indigo-700";
  else if (low === "ringing") cls = "bg-sky-50 text-sky-700";
  else if (low === "not response" || low === "not reachable" || low === "not contacted") {
    cls = "bg-amber-50 text-amber-700";
  } else if (low === "switch off" || low === "wrong number") {
    cls = "bg-rose-50 text-rose-700";
  } else if (low === "language issue") {
    cls = "bg-violet-50 text-violet-700";
  }

  return (
    <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold whitespace-nowrap ${cls}`}>
      {s}
    </span>
  );
}

function formatNextFollowupDisplay(value, isExactSales = false) {
  if (!value) return { text: "—", cls: "text-slate-400", title: "" };
  const now = new Date();
  const nowMs = now.getTime();
  const todayKey = getCrmDateKeyIST(now.toISOString());
  const rowKey = getCrmDateKeyIST(value);
  const timeText = formatCrmDatetimeForISTDisplay(value, "HH:mm") || "";
  const fullText = formatCrmDatetimeForISTDisplay(value, "DD MMM, HH:mm") || "—";
  const ms = getCrmInstantMs(value);

  if (isExactSales) {
    const rowYear = rowKey ? rowKey.slice(0, 4) : "";
    const nowYear = todayKey ? todayKey.slice(0, 4) : "";
    const displayText =
      rowYear && nowYear && rowYear !== nowYear
        ? formatCrmDatetimeForISTDisplay(value, "DD MMM YYYY, HH:mm") || fullText
        : fullText;

    if (todayKey && rowKey === todayKey) {
      return {
        text: `Today, ${timeText}`,
        cls: "font-bold text-yellow-600",
        title: "Current (today's follow-up)",
      };
    }
    if (rowKey && todayKey && rowKey < todayKey) {
      return {
        text: displayText,
        cls: "font-bold text-red-600",
        title: "Overdue follow-up",
      };
    }
    if (rowKey && todayKey && rowKey > todayKey) {
      return {
        text: displayText,
        cls: "font-bold text-blue-600",
        title: "Upcoming follow-up",
      };
    }
    return {
      text: displayText,
      cls: "font-bold text-blue-600",
      title: "Upcoming follow-up",
    };
  }

  if (todayKey && rowKey === todayKey) {
    return {
      text: `Today, ${timeText}`,
      cls: "font-semibold text-amber-700",
      title: "",
    };
  }
  if (ms && ms < nowMs) {
    return {
      text: fullText,
      cls: "font-semibold text-rose-700",
      title: "",
    };
  }
  return {
    text: fullText,
    cls: "font-semibold text-slate-800",
    title: "",
  };
}

function getIstDateRangeForPreset(preset) {
  const todayKey =
    getCrmDateKeyIST(new Date().toISOString()) || dayjs().format("YYYY-MM-DD");
  const base = dayjs(todayKey);
  if (preset === "today") {
    return { date_from: todayKey, date_to: todayKey };
  }
  if (preset === "this_week") {
    const day = base.day();
    const diffToMonday = day === 0 ? -6 : 1 - day;
    return {
      date_from: base.add(diffToMonday, "day").format("YYYY-MM-DD"),
      date_to: base.add(diffToMonday + 6, "day").format("YYYY-MM-DD"),
    };
  }
  if (preset === "this_month") {
    return {
      date_from: base.startOf("month").format("YYYY-MM-DD"),
      date_to: base.endOf("month").format("YYYY-MM-DD"),
    };
  }
  return { date_from: "", date_to: "" };
}

function detectDatePreset(dateFrom, dateTo) {
  if (!dateFrom && !dateTo) return "";
  for (const preset of ["today", "this_week", "this_month"]) {
    const range = getIstDateRangeForPreset(preset);
    if (dateFrom === range.date_from && dateTo === range.date_to) {
      return preset;
    }
  }
  return "custom";
}

function formatCampaignLabel(raw) {
  const s = String(raw || "").trim();
  if (!s) return "—";
  return s
    .replace(/_/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export default function CustomerTable({
  rows,
  searchParams,
  currentPage = 1,
  totalPages = 1,
  totalRecords = 0,
  pageSize = 50,
  userRole,
  states = [],
  campaigns = [],
  isSalesCumBackoffice = false,
  cardCounts = { notFollowed15d: 0, overdueFollowup: 0 },
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const isExactSales = String(userRole || "").trim().toUpperCase() === "SALES";
  const viewCustomerBase = isExactSales ? "sales-dashboard" : "user-dashboard";

  const [filters, setFilters] = useState({
    search: searchParams.search ?? "",
    date_from: searchParams.date_from ?? "",
    date_to: searchParams.date_to ?? "",
    status: normalizeStatusFromParams(searchParams.status ?? ""),
    call_status: searchParams.call_status ?? "",
    stage: searchParams.stage ?? "",
    state: searchParams.state ?? "",
    lead_campaign: searchParams.lead_campaign ?? "",
    tags: searchParams.tags ?? "",
  });
  const urlFilter = searchParams.filter ?? "";
  const isVeryGoodFollowupToday = urlFilter === "very_good_followup_today";
  const isNotFollowed15d = urlFilter === "not_followed_15d";
  const isOverdueFollowup = urlFilter === "overdue_followup";
  const [searchDraft, setSearchDraft] = useState(searchParams.search ?? "");
  const [datePreset, setDatePreset] = useState(() =>
    detectDatePreset(searchParams.date_from ?? "", searchParams.date_to ?? "")
  );

  const buildQueryString = (filterValues, page) => {
    const query = new URLSearchParams();
    Object.entries(filterValues).forEach(([k, v]) => {
      if (v !== "") query.set(k, v);
    });
    if (urlFilter) query.set("filter", urlFilter);
    if (page) query.set("page", String(page));
    return query.toString();
  };

  useEffect(() => {
    setFilters({
      search: searchParams.search ?? "",
      date_from: searchParams.date_from ?? "",
      date_to: searchParams.date_to ?? "",
      status: normalizeStatusFromParams(searchParams.status ?? ""),
      call_status: searchParams.call_status ?? "",
      stage: searchParams.stage ?? "",
      state: searchParams.state ?? "",
      lead_campaign: searchParams.lead_campaign ?? "",
      tags: searchParams.tags ?? "",
    });
    setSearchDraft(searchParams.search ?? "");
    setDatePreset(
      detectDatePreset(searchParams.date_from ?? "", searchParams.date_to ?? "")
    );
  }, [searchParams]);

  const toggleCardFilter = (targetFilter) => {
    const nextFilter = urlFilter === targetFilter ? "" : targetFilter;
    const query = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v !== "") query.set(k, v);
    });
    if (nextFilter) query.set("filter", nextFilter);
    query.set("page", "1");
    startTransition(() => {
      router.push(
        query.toString() ? `?${query.toString()}` : "/sales-dashboard/customers"
      );
    });
  };

  const resetFilters = () => {
    setFilters({
      search: "",
      date_from: "",
      date_to: "",
      status: "",
      call_status: "",
      stage: "",
      state: "",
      lead_campaign: "",
      tags: "",
    });
    setSearchDraft("");
    setDatePreset("");
    router.push(
      isVeryGoodFollowupToday
        ? `?filter=${urlFilter}`
        : "/sales-dashboard/customers"
    );
  };

  const runSearch = () => {
    const updated = { ...filters, search: searchDraft.trim() };
    setFilters(updated);
    startTransition(() => {
      router.push(`?${buildQueryString(updated, 1)}`);
    });
  };

  const update = (key, value) => {
    const updated = { ...filters, [key]: value };
    setFilters(updated);
    startTransition(() => {
      router.push(`?${buildQueryString(updated, 1)}`);
    });
  };

  const handleDatePresetChange = (preset) => {
    setDatePreset(preset);
    if (preset === "custom") return;
    const range = getIstDateRangeForPreset(preset);
    const updated = {
      ...filters,
      date_from: range.date_from,
      date_to: range.date_to,
    };
    setFilters(updated);
    startTransition(() => {
      router.push(`?${buildQueryString(updated, 1)}`);
    });
  };

  const handlePageChange = (newPage) => {
    startTransition(() => {
      router.push(`?${buildQueryString(filters, newPage)}`);
    });
  };

  const filtered = useMemo(() => rows, [rows]);

  const topScrollRef = useRef(null);
  const tableScrollRef = useRef(null);
  const tableRef = useRef(null);
  const theadRef = useRef(null);
  const syncingScrollRef = useRef(false);
  const [scrollDims, setScrollDims] = useState({
    scrollWidth: 0,
    clientWidth: 0,
    headerHeight: 48,
  });

  useEffect(() => {
    if (!isExactSales) return;
    const measure = () => {
      const wrap = tableScrollRef.current;
      const tbl = tableRef.current;
      const thead = theadRef.current;
      if (!wrap || !tbl) return;
      setScrollDims({
        scrollWidth: tbl.scrollWidth,
        clientWidth: wrap.clientWidth,
        headerHeight: thead ? thead.getBoundingClientRect().height : 48,
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (tableScrollRef.current) ro.observe(tableScrollRef.current);
    if (tableRef.current) ro.observe(tableRef.current);
    if (theadRef.current) ro.observe(theadRef.current);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [isExactSales, filtered]);

  const handleTopScroll = () => {
    if (syncingScrollRef.current) return;
    const top = topScrollRef.current;
    const wrap = tableScrollRef.current;
    if (!top || !wrap) return;
    if (wrap.scrollLeft !== top.scrollLeft) {
      syncingScrollRef.current = true;
      wrap.scrollLeft = top.scrollLeft;
      requestAnimationFrame(() => {
        syncingScrollRef.current = false;
      });
    }
  };

  const handleTableScroll = () => {
    if (syncingScrollRef.current) return;
    const top = topScrollRef.current;
    const wrap = tableScrollRef.current;
    if (!top || !wrap) return;
    if (top.scrollLeft !== wrap.scrollLeft) {
      syncingScrollRef.current = true;
      top.scrollLeft = wrap.scrollLeft;
      requestAnimationFrame(() => {
        syncingScrollRef.current = false;
      });
    }
  };

  const showTopScrollbar =
    isExactSales && scrollDims.scrollWidth > scrollDims.clientWidth + 1;

  return (
    <div className="font-plus-jakarta space-y-4">
      {/* Top KPI Summary Cards */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => toggleCardFilter("overdue_followup")}
          className={`flex items-center gap-4 rounded-2xl border bg-white px-5 py-4 text-left transition cursor-pointer ${
            isOverdueFollowup
              ? "border-rose-400 ring-2 ring-rose-100 shadow-sm"
              : "border-slate-200/90 hover:border-slate-300 shadow-xs"
          }`}
        >
          <span className="text-4xl font-extrabold leading-none tabular-nums text-rose-800">
            {cardCounts?.overdueFollowup ?? 0}
          </span>
          <div className="min-w-0">
            <p className="text-base font-bold text-slate-900 leading-tight">
              Overdue follow-ups
            </p>
            <p className="text-sm font-medium text-slate-500 mt-0.5">
              Next follow-up date has passed
            </p>
          </div>
        </button>

        {isExactSales && (
          <div className="flex flex-wrap items-end gap-2.5 rounded-2xl border border-slate-200/90 bg-white px-4 py-3 shadow-xs">
            <Link
              href="/sales-dashboard/add-customer"
              className="sales-theme-btn inline-flex h-10 items-center gap-1.5 rounded-lg px-4 text-sm font-bold shadow-xs transition cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="h-4 w-4 shrink-0" />
              Add Customer
            </Link>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-bold text-slate-700">
                Received Enquiry
              </label>
              <select
                value={datePreset}
                onChange={(e) => handleDatePresetChange(e.target.value)}
                aria-label="Received Enquiry Period"
                className="h-10 min-w-[155px] rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800 focus:border-slate-400 focus:outline-none cursor-pointer"
              >
                <option value="">All Time</option>
                <option value="today">Today</option>
                <option value="this_week">This Week</option>
                <option value="this_month">This Month</option>
                <option value="custom">Custom Range</option>
              </select>
            </div>

            {datePreset === "custom" && (
              <>
                <div className="flex flex-col gap-1 w-[155px]">
                  <label className="text-xs font-bold text-slate-700">From</label>
                  <TypeableDateFilterInput
                    value={filters.date_from}
                    onChange={(v) => update("date_from", v)}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 focus:border-slate-400 focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1 w-[155px]">
                  <label className="text-xs font-bold text-slate-700">To</label>
                  <TypeableDateFilterInput
                    value={filters.date_to}
                    onChange={(v) => update("date_to", v)}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 focus:border-slate-400 focus:outline-none"
                  />
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {isVeryGoodFollowupToday && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          Showing customers marked <strong>Very Good</strong> in today&apos;s follow-up.
          <button
            type="button"
            onClick={() => router.push("/sales-dashboard/customers")}
            className="ml-3 font-medium text-emerald-700 underline hover:text-emerald-900"
          >
            Clear filter
          </button>
        </div>
      )}

      {/* Sleek Filter Bar Card */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs space-y-2.5">
        <div className="flex flex-col lg:flex-row lg:items-end gap-2.5">
          <div className="flex-1 min-w-[200px]">
            <input
              type="text"
              placeholder="Search ID, name, product, tags..."
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  runSearch();
                }
              }}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-100"
            />
          </div>

          {!isExactSales && (
            <>
              <div className="flex flex-col gap-1 w-full sm:w-auto lg:w-[165px]">
                <label className="text-xs font-bold text-slate-700">
                  Received Enquiry From
                </label>
                <TypeableDateFilterInput
                  value={filters.date_from}
                  onChange={(v) => update("date_from", v)}
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 focus:border-slate-400 focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1 w-full sm:w-auto lg:w-[165px]">
                <label className="text-xs font-bold text-slate-700">
                  Received Enquiry To
                </label>
                <TypeableDateFilterInput
                  value={filters.date_to}
                  onChange={(v) => update("date_to", v)}
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 focus:border-slate-400 focus:outline-none"
                />
              </div>
            </>
          )}

          <select
            value={filters.status}
            onChange={(e) => update("status", e.target.value)}
            aria-label="Customer Status"
            className={`h-10 w-full sm:w-auto rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:border-slate-400 focus:outline-none ${
              isExactSales ? "lg:w-[160px]" : "lg:w-[130px]"
            }`}
          >
            <option value="">{isExactSales ? "Customer Status" : "All status"}</option>
            <option value="New">New</option>
            <option value="Very Good">Very Good</option>
            <option value="Average">Average</option>
            <option value="Poor">Poor</option>
            <option value="Denied">Denied</option>
            <option value="Invalid">Invalid</option>
            <option value="old_reassign">Old Reassign</option>
          </select>

          {!isExactSales && (
            <select
              value={filters.stage}
              onChange={(e) => update("stage", e.target.value)}
              aria-label="Stage"
              className="h-10 w-full sm:w-auto lg:w-[155px] rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:border-slate-400 focus:outline-none"
            >
              <option value="">All stages</option>
              <option value="New">New</option>
              <option value="Contacted">Contacted</option>
              <option value="Interested">Interested</option>
              <option value="Demo Scheduled">Demo Scheduled</option>
              <option value="Demo Completed">Demo Completed</option>
              <option value="Qualified">Qualified</option>
              <option value="Quotation Sent">Quotation Sent</option>
              <option value="Quotation Revised">Quotation Revised</option>
              <option value="Negotiation / Follow-up">Negotiation / Follow-up</option>
              <option value="Decision Pending">Decision Pending</option>
              {!isOverdueFollowup && (
                <>
                  <option value="Won (Order Received)">Won (Order Received)</option>
                  <option value="Lost">Lost</option>
                  <option value="Disqualified / Invalid Lead">Disqualified / Invalid Lead</option>
                </>
              )}
              <option value="Not Reachable">Not Reachable</option>
              <option value="Not Contacted">Not Contacted</option>
            </select>
          )}

          <select
            value={filters.state}
            onChange={(e) => update("state", e.target.value)}
            aria-label="State"
            className="h-10 w-full sm:w-auto lg:w-[130px] rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:border-slate-400 focus:outline-none"
          >
            <option value="">{isExactSales ? "State" : "All states"}</option>
            {states.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          {isExactSales && (
            <select
              value={filters.lead_campaign}
              onChange={(e) => update("lead_campaign", e.target.value)}
              aria-label="Campaign"
              className="h-10 w-full sm:w-auto lg:w-[145px] rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:border-slate-400 focus:outline-none"
            >
              <option value="">Campaign</option>
              {campaigns.map((camp) => (
                <option key={camp} value={camp}>
                  {formatCampaignLabel(camp)}
                </option>
              ))}
            </select>
          )}

          <select
            value={filters.tags}
            onChange={(e) => update("tags", e.target.value)}
            aria-label="Tags"
            className="h-10 w-full sm:w-auto lg:w-[135px] rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:border-slate-400 focus:outline-none"
          >
            <option value="">{isExactSales ? "Tags" : "All tags"}</option>
            {TAG_OPTIONS.map((tag) => (
              <option key={tag} value={tag}>
                {tag}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={runSearch}
            disabled={isPending}
            className="inline-flex h-10 w-full lg:w-auto shrink-0 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
          >
            {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Search
          </button>
        </div>

        <div>
          <button
            type="button"
            onClick={resetFilters}
            className="text-sm font-bold text-slate-600 hover:text-slate-900 transition cursor-pointer"
          >
            Reset
          </button>
        </div>
      </div>

      {/* Entry count */}
      <div className="text-sm font-semibold text-slate-600">
        Showing {filtered.length} {filtered.length === 1 ? "entry" : "entries"}
      </div>

      {/* Table Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        {/* Desktop Table */}
        <div
          ref={tableScrollRef}
          onScroll={isExactSales ? handleTableScroll : undefined}
          className="hidden lg:block overflow-auto max-h-[65vh]"
        >
          <table ref={tableRef} className="min-w-full text-[15px]">
            <thead
              ref={theadRef}
              className="bg-slate-50/95 sticky top-0 z-20 border-b border-slate-200/80 text-sm font-bold text-slate-700"
            >
              <tr>
                {isExactSales && (
                  <th className="px-4 py-3.5 text-left whitespace-nowrap">Customer ID</th>
                )}
                <th className="px-4 py-3.5 text-left whitespace-nowrap">Customer</th>
                {!isExactSales && (
                  <th className="px-4 py-3.5 text-left whitespace-nowrap">Received Enquiry</th>
                )}
                <th className="px-4 py-3.5 text-left">Product</th>
                {isSalesCumBackoffice && (
                  <th className="px-4 py-3.5 text-left whitespace-nowrap">Lead source</th>
                )}
                <th className="px-4 py-3.5 text-left">Tags</th>
                <th className="px-4 py-3.5 text-left whitespace-nowrap">State</th>
                {isExactSales && (
                  <th className="px-4 py-3.5 text-left whitespace-nowrap">Campaign</th>
                )}
                <th className="px-4 py-3.5 text-left whitespace-nowrap">Customer Status</th>
                {!isExactSales && (
                  <th className="px-4 py-3.5 text-left whitespace-nowrap">Stage</th>
                )}
                <th className="px-4 py-3.5 text-left whitespace-nowrap">Followed At</th>
                <th className="px-4 py-3.5 text-left whitespace-nowrap">Next follow-up</th>
                <th className="px-4 py-3.5 text-left whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {showTopScrollbar && (
                <tr>
                  <td
                    colSpan={10}
                    className="p-0 border-b border-slate-200/70 bg-slate-50/95"
                    style={{
                      position: "sticky",
                      top: scrollDims.headerHeight,
                      zIndex: 15,
                    }}
                  >
                    <div
                      ref={topScrollRef}
                      onScroll={handleTopScroll}
                      className="overflow-x-scroll overflow-y-hidden"
                      style={{
                        position: "sticky",
                        left: 0,
                        width: scrollDims.clientWidth || "100%",
                      }}
                      aria-label="Scroll table horizontally"
                    >
                      <div style={{ width: scrollDims.scrollWidth, height: 1 }} />
                    </div>
                  </td>
                </tr>
              )}
              {filtered.map((r) => {
                const nextDisp = formatNextFollowupDisplay(r.next_follow_date, isExactSales);
                return (
                  <tr key={r.customer_id} className="transition hover:bg-slate-50/70">
                    {isExactSales && (
                      <td className="px-4 py-3.5 align-middle whitespace-nowrap tabular-nums">
                        <div className="text-sm font-bold text-slate-900">
                          {r.customer_id}
                        </div>
                        <div className="mt-0.5 text-xs font-semibold text-sky-600">
                          {r.date_created
                            ? dayjs(r.date_created).format("DD MMM YYYY")
                            : "—"}
                        </div>
                      </td>
                    )}
                    <td className="px-4 py-3.5 align-middle">
                      <div className="text-base font-bold text-slate-900 leading-snug">
                        {r.first_name || "—"}
                      </div>
                      {isExactSales ? (
                        r.phone && String(r.phone).trim() ? (
                          <div className="mt-0.5 text-sm font-semibold text-slate-600 tabular-nums">
                            {r.phone}
                          </div>
                        ) : null
                      ) : (
                        <div className="mt-0.5 text-sm font-semibold text-slate-600 tabular-nums">
                          <span className="font-bold text-slate-800">#{r.customer_id}</span>
                          {r.phone && String(r.phone).trim() ? ` · ${r.phone}` : ""}
                        </div>
                      )}
                      {r.email && String(r.email).trim() ? (
                        <div className="text-xs font-medium text-slate-500">{r.email}</div>
                      ) : null}
                    </td>
                    {!isExactSales && (
                      <td className="px-4 py-3.5 align-middle whitespace-nowrap text-sm font-semibold text-slate-700 tabular-nums">
                        {r.date_created
                          ? dayjs(r.date_created).format("DD MMM, HH:mm")
                          : "—"}
                      </td>
                    )}
                    <td className="px-4 py-3.5 align-middle max-w-[230px] text-sm font-semibold text-slate-800 leading-snug">
                      {r.products_interest && String(r.products_interest).trim()
                        ? r.products_interest
                        : "—"}
                    </td>
                    {isSalesCumBackoffice && (
                      <td className="px-4 py-3.5 align-middle whitespace-nowrap text-sm font-semibold text-slate-700">
                        {r.lead_source || "—"}
                      </td>
                    )}
                    <td className="px-4 py-3.5 align-middle">
                      <TagsCell tags={r.tags} multiTag={r.multi_tag} />
                    </td>
                    <td className="px-4 py-3.5 align-middle whitespace-nowrap text-sm font-semibold text-slate-700">
                      {r.state && String(r.state).trim() ? r.state : "—"}
                    </td>
                    {isExactSales && (
                      <td className="px-4 py-3.5 align-middle whitespace-nowrap text-sm font-semibold text-slate-700">
                        {formatCampaignLabel(r.lead_campaign)}
                      </td>
                    )}
                    <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                      <StatusBadge status={r.status} />
                    </td>
                    {!isExactSales && (
                      <td className="px-4 py-3.5 align-middle whitespace-nowrap text-sm font-semibold text-slate-800">
                        {r.stage || "—"}
                      </td>
                    )}
                    <td className="px-4 py-3.5 align-middle whitespace-nowrap text-sm font-semibold text-slate-700 tabular-nums">
                      {r.followed_date
                        ? formatCrmDatetimeForISTDisplay(r.followed_date, "DD MMM, HH:mm")
                        : "—"}
                    </td>
                    <td className="px-4 py-3.5 align-middle text-sm font-bold tabular-nums">
                      <span className={`whitespace-nowrap ${nextDisp.cls}`} title={nextDisp.title || undefined}>
                        {nextDisp.text}
                      </span>
                      {isExactSales && String(r.latest_followup_notes || "").trim() ? (
                        <div
                          className="mt-1 max-w-[220px] whitespace-normal break-words text-xs font-medium leading-snug text-slate-600 line-clamp-2"
                          title={String(r.latest_followup_notes).trim()}
                        >
                          {String(r.latest_followup_notes).trim()}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        {isExactSales ? (
                          <>
                            <button
                              type="button"
                              title="Follow-up"
                              onClick={() =>
                                router.push(
                                  `/${viewCustomerBase}/view-customer/${r.customer_id}/follow-up`
                                )
                              }
                              className="grid h-8 w-8 place-items-center rounded-lg bg-slate-100 text-slate-800 transition hover:bg-slate-200 cursor-pointer"
                            >
                              <MessageSquarePlus className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              title="View"
                              onClick={() =>
                                router.push(
                                  `/${viewCustomerBase}/view-customer/${r.customer_id}`
                                )
                              }
                              className="grid h-8 w-8 place-items-center rounded-lg bg-slate-100 text-slate-700 transition hover:bg-slate-200 cursor-pointer"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              title="Assign"
                              onClick={() =>
                                router.push(
                                  `/${viewCustomerBase}/view-customer/${r.customer_id}/edit`
                                )
                              }
                              className="grid h-8 w-8 place-items-center rounded-lg bg-amber-50 text-amber-700 transition hover:bg-amber-100 cursor-pointer"
                            >
                              <UserPlus className="h-4 w-4" />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              title="View"
                              onClick={() =>
                                router.push(
                                  `/${viewCustomerBase}/view-customer/${r.customer_id}`
                                )
                              }
                              className="grid h-8 w-8 place-items-center rounded-lg bg-slate-100 text-slate-700 transition hover:bg-slate-200 cursor-pointer"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              title="Edit"
                              onClick={() =>
                                router.push(
                                  `/${viewCustomerBase}/view-customer/${r.customer_id}/edit`
                                )
                              }
                              className="grid h-8 w-8 place-items-center rounded-lg bg-amber-50 text-amber-700 transition hover:bg-amber-100 cursor-pointer"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              title="Follow-up"
                              onClick={() =>
                                router.push(
                                  `/${viewCustomerBase}/view-customer/${r.customer_id}/follow-up`
                                )
                              }
                              className="grid h-8 w-8 place-items-center rounded-lg bg-slate-100 text-slate-800 transition hover:bg-slate-200 cursor-pointer"
                            >
                              <MessageSquarePlus className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td
                    colSpan={isSalesCumBackoffice ? 11 : 10}
                    className="py-12 text-center text-sm text-slate-400"
                  >
                    No customers found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Card Layout */}
        <div className="lg:hidden divide-y divide-slate-100">
          {filtered.length === 0 && (
            <div className="py-10 text-center text-sm text-slate-400">
              No customers found.
            </div>
          )}
          {filtered.map((r) => {
            const nextDisp = formatNextFollowupDisplay(r.next_follow_date, isExactSales);
            return (
              <div key={r.customer_id} className="p-4 space-y-2.5 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900">
                      {r.first_name || "—"}
                    </div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      <span className="font-semibold text-slate-700">#{r.customer_id}</span>
                      {r.phone && String(r.phone).trim() ? ` · ${r.phone}` : ""}
                    </div>
                    {r.email && String(r.email).trim() ? (
                      <div className="text-xs text-slate-400">{r.email}</div>
                    ) : null}
                  </div>
                  <StatusBadge status={r.status} />
                </div>

                <div className="space-y-1 text-xs text-slate-600">
                  <div>
                    <span className="text-slate-400">Received Enquiry:</span>{" "}
                    {r.date_created
                      ? dayjs(r.date_created).format("DD MMM, HH:mm")
                      : "—"}
                  </div>
                  <div>
                    <span className="text-slate-400">Product:</span>{" "}
                    {r.products_interest && String(r.products_interest).trim()
                      ? r.products_interest
                      : "—"}
                  </div>
                  <div>
                    <span className="text-slate-400">State:</span>{" "}
                    {r.state && String(r.state).trim() ? r.state : "—"} ·{" "}
                    {isExactSales ? (
                      <>
                        <span className="text-slate-400">Campaign:</span>{" "}
                        {formatCampaignLabel(r.lead_campaign)}
                      </>
                    ) : (
                      <>
                        <span className="text-slate-400">Stage:</span>{" "}
                        {r.stage || "—"}
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-slate-400">Tags:</span>
                    <TagsCell tags={r.tags} multiTag={r.multi_tag} />
                  </div>
                  <div>
                    <span className="text-slate-400">Followed At:</span>{" "}
                    {r.followed_date
                      ? formatCrmDatetimeForISTDisplay(r.followed_date, "DD MMM, HH:mm")
                      : "—"}
                  </div>
                  <div>
                    <span className="text-slate-400">Next follow-up:</span>{" "}
                    <span className={nextDisp.cls} title={nextDisp.title || undefined}>
                      {nextDisp.text}
                    </span>
                    {isExactSales && String(r.latest_followup_notes || "").trim() ? (
                      <div className="mt-0.5 text-xs font-medium text-slate-600 break-words">
                        {String(r.latest_followup_notes).trim()}
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  {isExactSales ? (
                    <>
                      <button
                        type="button"
                        title="Follow-up"
                        onClick={() =>
                          router.push(
                            `/${viewCustomerBase}/view-customer/${r.customer_id}/follow-up`
                          )
                        }
                        className="grid h-8 w-8 place-items-center rounded-lg bg-slate-100 text-slate-800"
                      >
                        <MessageSquarePlus className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        title="View"
                        onClick={() =>
                          router.push(
                            `/${viewCustomerBase}/view-customer/${r.customer_id}`
                          )
                        }
                        className="grid h-8 w-8 place-items-center rounded-lg bg-slate-100 text-slate-700"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        title="Assign"
                        onClick={() =>
                          router.push(
                            `/${viewCustomerBase}/view-customer/${r.customer_id}/edit`
                          )
                        }
                        className="grid h-8 w-8 place-items-center rounded-lg bg-amber-50 text-amber-700"
                      >
                        <UserPlus className="h-4 w-4" />
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        title="View"
                        onClick={() =>
                          router.push(
                            `/${viewCustomerBase}/view-customer/${r.customer_id}`
                          )
                        }
                        className="grid h-8 w-8 place-items-center rounded-lg bg-slate-100 text-slate-700"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        title="Edit"
                        onClick={() =>
                          router.push(
                            `/${viewCustomerBase}/view-customer/${r.customer_id}/edit`
                          )
                        }
                        className="grid h-8 w-8 place-items-center rounded-lg bg-amber-50 text-amber-700"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        title="Follow-up"
                        onClick={() =>
                          router.push(
                            `/${viewCustomerBase}/view-customer/${r.customer_id}/follow-up`
                          )
                        }
                        className="grid h-8 w-8 place-items-center rounded-lg bg-slate-100 text-slate-800"
                      >
                        <MessageSquarePlus className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-white px-5 py-3.5 text-xs text-slate-500">
          <span>
            Showing{" "}
            {totalRecords === 0 ? 0 : (currentPage - 1) * pageSize + 1} to{" "}
            {Math.min(currentPage * pageSize, totalRecords)} of {totalRecords}{" "}
            customers
          </span>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handlePageChange(currentPage - 1)}
              disabled={currentPage === 1 || isPending}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              Previous
            </button>

            {currentPage > 3 && (
              <>
                <button
                  type="button"
                  onClick={() => handlePageChange(1)}
                  disabled={isPending}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  1
                </button>
                {currentPage > 4 && <span className="px-1 text-slate-400">...</span>}
              </>
            )}

            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter(
                (p) =>
                  p === currentPage ||
                  p === currentPage - 1 ||
                  p === currentPage + 1 ||
                  p === currentPage - 2 ||
                  p === currentPage + 2
              )
              .map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => handlePageChange(p)}
                  disabled={isPending}
                  className={`rounded-lg border px-3 py-1.5 font-medium cursor-pointer ${
                    p === currentPage
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {p}
                </button>
              ))}

            {currentPage < totalPages - 2 && (
              <>
                {currentPage < totalPages - 3 && (
                  <span className="px-1 text-slate-400">...</span>
                )}
                <button
                  type="button"
                  onClick={() => handlePageChange(totalPages)}
                  disabled={isPending}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {totalPages}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => handlePageChange(currentPage + 1)}
              disabled={currentPage === totalPages || isPending}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
