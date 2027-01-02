// app/reports/page.jsx
"use client";
import TypeableDateFilterInput from "@/components/ui/TypeableDateFilterInput";
import { useState, useEffect, useRef } from "react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import CustomerTable from "@/components/CustomerTable_user";
import CustomerCharts from "@/components/CustomerCharts";
import { useIsExactSalesFromLayout } from "@/components/layouts/SalesLayoutShell";
import { getCrmDateKeyIST } from "@/lib/timezone";
import dayjs from "dayjs";
import { RefreshCcw } from "lucide-react";
import { toast } from "react-hot-toast";

function getIstDateRangeForPreset(preset) {
  const todayKey =
    getCrmDateKeyIST(new Date().toISOString()) || dayjs().format("YYYY-MM-DD");
  const base = dayjs(todayKey);
  if (preset === "today") {
    return { startDate: todayKey, endDate: todayKey };
  }
  if (preset === "this_week") {
    const day = base.day();
    const diffToMonday = day === 0 ? -6 : 1 - day;
    return {
      startDate: base.add(diffToMonday, "day").format("YYYY-MM-DD"),
      endDate: base.add(diffToMonday + 6, "day").format("YYYY-MM-DD"),
    };
  }
  if (preset === "this_month") {
    return {
      startDate: base.startOf("month").format("YYYY-MM-DD"),
      endDate: base.endOf("month").format("YYYY-MM-DD"),
    };
  }
  return { startDate: "", endDate: "" };
}

function detectDatePreset(startDate, endDate) {
  if (!startDate && !endDate) return "";
  for (const preset of ["today", "this_week", "this_month"]) {
    const range = getIstDateRangeForPreset(preset);
    if (startDate === range.startDate && endDate === range.endDate) {
      return preset;
    }
  }
  return "custom";
}

const campaignList = [
  { value: "india_mart", label: "India Mart" },
  { value: "social_media", label: "Social Media" },
  { value: "google_ads", label: "Google Ads" },
  { value: "visit", label: "Visit" },
  { value: "website_visit", label: "Website Visit" },
  { value: "reference", label: "Reference" },
];
const statusList = ["Very Good", "Average", "Poor", "Denied", "Invalid"];
const callStatusList = [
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
const tagFilterList = [
  "Received Order",
  "Cancel Order",
  "Running Order",
  "Repeat Order",
  "Repeat Order Running",
  "Strong Follow-Up",
  "Payment Follow-Up",
  "Visiting Office",
  "Delhi Visiting",
  "Contractor",
  "Reseller",
  "Municipal",
  "Trucks Follow-Up",
  "Service Issues",
  "Online Demo",
  "Prime",
];

export default function ReportsPage() {
  const isExactSales = useIsExactSalesFromLayout();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const prevFetchSignatureRef = useRef("");
  const prevChartSignatureRef = useRef("");

  const [filters, setFilters] = useState({
    startDate: "",
    endDate: "",
    leadCampaign: "all",
    status: "all",
    callStatus: "all",
    tagFilter: "all",
    search: "",
    employeeName: "all",
  });
  const [datePreset, setDatePreset] = useState("");
  const [customers, setCustomers] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [chartStats, setChartStats] = useState({
    statusStats: [],
    campaignStats: [],
    stageStats: [],
    tagStats: [],
    reassignedCount: 0,
    reassignedWon: 0,
    reassignedLost: 0,
  });
  const [pagination, setPagination] = useState({
    total: 0,
    totalPages: 1,
    currentPage: 1,
    pageSize: 50,
  });

  // Use a single useEffect to handle all data fetching based on URL changes
  useEffect(() => {
    const fetchAllData = async () => {
      const signatureParams = new URLSearchParams(searchParams.toString());
      signatureParams.delete("search");
      signatureParams.delete("page");
      const signature = signatureParams.toString();
      const searchOnly =
        prevFetchSignatureRef.current === signature &&
        prevFetchSignatureRef.current !== "";
      prevFetchSignatureRef.current = signature;

      const chartParams = new URLSearchParams(searchParams.toString());
      chartParams.delete("search");
      chartParams.delete("page");
      chartParams.delete("cardFilter");
      chartParams.delete("tagOutcome");
      const chartSignature = `${isExactSales ? "S" : "O"}|${chartParams.toString()}`;
      const shouldFetchCharts = prevChartSignatureRef.current !== chartSignature;

      if (!searchOnly) {
        setIsLoading(true);
      }
      const params = new URLSearchParams(searchParams);
      if (isExactSales) {
        params.set("includeCallStatus", "1");
      }

      try {
        const res = await fetch(`/api/customers-data?${params.toString()}`);
        const data = await res.json();

        if (res.ok) {
          setEmployees(data.employees || []);
          setCustomers(data.customers || []);
          setPagination({
            total: data.total || 0,
            totalPages: data.totalPages || 1,
            currentPage: data.currentPage || 1,
            pageSize: data.pageSize || 50,
          });

          if (data.customers && data.customers.length === 0) {
            toast("No data found for the selected filters.");
          }

          if (shouldFetchCharts) {
            const chartRes = await fetch(
              `/api/customers-data?${chartParams.toString()}&mode=charts${
                isExactSales ? "&tagWonLost=1" : ""
              }`
            );
            const chartData = await chartRes.json();

            if (chartRes.ok) {
              prevChartSignatureRef.current = chartSignature;
              setChartStats({
                statusStats: chartData.statusStats || [],
                campaignStats: chartData.campaignStats || [],
                stageStats: chartData.stageStats || [],
                tagStats: chartData.tagStats || [],
                reassignedCount: Number(chartData.reassignedCount || 0),
                reassignedWon: Number(chartData.reassignedWon || 0),
                reassignedLost: Number(chartData.reassignedLost || 0),
              });
            } else {
              setChartStats({
                statusStats: [],
                campaignStats: [],
                stageStats: [],
                reassignedCount: 0,
                reassignedWon: 0,
                reassignedLost: 0,
              });
            }
          }
        } else {
          toast.error(data.error || "Failed to fetch data.");
          setCustomers([]);
          setPagination({
            total: 0,
            totalPages: 1,
            currentPage: 1,
            pageSize: 50,
          });
          setChartStats({
            statusStats: [],
            campaignStats: [],
            stageStats: [],
            reassignedCount: 0,
            reassignedWon: 0,
            reassignedLost: 0,
          });
        }
      } catch (error) {
        console.error("Failed to load lead reports:", error);
        toast.error("Something went wrong while loading lead reports.");
        setCustomers([]);
        setPagination({
          total: 0,
          totalPages: 1,
          currentPage: 1,
          pageSize: 50,
        });
        setChartStats({
          statusStats: [],
          campaignStats: [],
          stageStats: [],
          reassignedCount: 0,
          reassignedWon: 0,
          reassignedLost: 0,
        });
      } finally {
        setIsLoading(false);
      }
    };

    // Initialize filters from URL on page load
    const nextStart = searchParams.get("startDate") || "";
    const nextEnd = searchParams.get("endDate") || "";
    setFilters({
      startDate: nextStart,
      endDate: nextEnd,
      leadCampaign: searchParams.get("leadCampaign") || "all",
      status: searchParams.get("status") || "all",
      callStatus: searchParams.get("callStatus") || "all",
      tagFilter: searchParams.get("tagFilter") || "all",
      search: searchParams.get("search") || "",
      employeeName: searchParams.get("employeeName") || "all",
      stage: searchParams.get("stage") || "all",
    });
    setDatePreset(detectDatePreset(nextStart, nextEnd));

    fetchAllData();
  }, [searchParams, isExactSales]);

  const handleFilterChange = (e) => {
    const { name, value } = e.target;
    setFilters((prev) => ({ ...prev, [name]: value }));
  };

  const handleFetchData = () => {
    const newParams = new URLSearchParams();
    Object.keys(filters).forEach((key) => {
      if (filters[key] && filters[key] !== "all") {
        newParams.set(key, filters[key]);
      }
    });
    newParams.set("page", "1");
    router.push(`${pathname}?${newParams.toString()}`, { scroll: false });
  };

  const handleDatePresetChange = (preset) => {
    setDatePreset(preset);
    if (preset === "custom") return;
    const range = getIstDateRangeForPreset(preset);
    const nextFilters = {
      ...filters,
      startDate: range.startDate,
      endDate: range.endDate,
    };
    setFilters(nextFilters);
    const newParams = new URLSearchParams();
    Object.keys(nextFilters).forEach((key) => {
      if (nextFilters[key] && nextFilters[key] !== "all") {
        newParams.set(key, nextFilters[key]);
      }
    });
    newParams.set("page", "1");
    router.push(`${pathname}?${newParams.toString()}`, { scroll: false });
  };

  const handleReset = () => {
    setFilters({
      startDate: "",
      endDate: "",
      leadCampaign: "all",
      status: "all",
      callStatus: "all",
      tagFilter: "all",
      search: "",
      employeeName: "all",
      stage: "all",
    });
    setDatePreset("");
    setCustomers(null);
    setPagination({ total: 0, totalPages: 1, currentPage: 1, pageSize: 50 });
    router.push(pathname, { scroll: false });
    // toast.success("Filters have been reset.");
  };

  const activeCardFilter = searchParams.get("cardFilter") || "";
  const activeTagOutcome = searchParams.get("tagOutcome") || "";

  const handleCardSelect = (cardKey, outcome = "") => {
    const newParams = new URLSearchParams(searchParams.toString());
    if (!cardKey) {
      newParams.delete("cardFilter");
    } else {
      newParams.set("cardFilter", cardKey);
    }
    if (!outcome || (activeCardFilter === cardKey && activeTagOutcome === outcome)) {
      newParams.delete("tagOutcome");
    } else {
      newParams.set("tagOutcome", outcome);
    }
    newParams.set("page", "1");
    router.push(`${pathname}?${newParams.toString()}`, { scroll: false });
  };

  const CARD_LABELS = {
    "": "Total Leads",
    india_mart: "India Mart",
    manager_assigned: "Manager Assigned",
    reassigned: "Re-assigned Leads",
    marketing: "Marketing Leads",
  };

  const totalLeads = isExactSales
    ? (chartStats.campaignStats || []).reduce(
        (sum, row) => sum + Number(row.count || 0),
        0
      )
    : pagination.total || 0;
  const stageStats = chartStats.stageStats || [];

  const getStageCount = (label) => {
    const row = stageStats.find((s) => s.stage === label);
    return row ? Number(row.count || 0) : 0;
  };

  const getCampaignMetrics = (slug) => {
    const row = (chartStats.campaignStats || []).find(
      (c) => String(c.campaign || "").trim().toLowerCase() === slug.toLowerCase()
    );
    return {
      count: row ? Number(row.count || 0) : 0,
      won: row ? Number(row.won || 0) : 0,
      lost: row ? Number(row.lost || 0) : 0,
    };
  };

  const indiaMartMetrics = getCampaignMetrics("india_mart");
  const managerAssignedMetrics = getCampaignMetrics("manager_assigned");
  const reassignedMetrics = {
    count: Number(chartStats.reassignedCount || 0),
    won: Number(chartStats.reassignedWon || 0),
    lost: Number(chartStats.reassignedLost || 0),
  };
  const smMetrics = getCampaignMetrics("social_media");
  const gaMetrics = getCampaignMetrics("google_ads");
  const wvMetrics = getCampaignMetrics("website_visit");
  const marketingMetrics = {
    count: smMetrics.count + gaMetrics.count + wvMetrics.count,
    won: smMetrics.won + gaMetrics.won + wvMetrics.won,
    lost: smMetrics.lost + gaMetrics.lost + wvMetrics.lost,
  };

  const newLeads = getStageCount("New");
  const wonLeads = isExactSales
    ? (chartStats.campaignStats || []).reduce(
        (sum, row) => sum + Number(row.won || 0),
        0
      )
    : getStageCount("Won (Order Received)");
  const lostLeads = isExactSales
    ? (chartStats.campaignStats || []).reduce(
        (sum, row) => sum + Number(row.lost || 0),
        0
      )
    : getStageCount("Lost");
  const conversionRate =
    totalLeads > 0 ? ((wonLeads / totalLeads) * 100).toFixed(1) : "0.0";

  if (isExactSales) {
    const salesCards = [
      {
        key: "",
        title: "Total leads",
        count: totalLeads,
        won: wonLeads,
        lost: lostLeads,
        barColor: "var(--st-accent)",
        circleBg: "color-mix(in srgb, var(--st-accent) 16%, transparent)",
      },
      {
        key: "india_mart",
        title: "India Mart",
        count: indiaMartMetrics.count,
        won: indiaMartMetrics.won,
        lost: indiaMartMetrics.lost,
        barColor: "#10b981",
        circleBg: "rgba(16, 185, 129, 0.14)",
      },
      {
        key: "manager_assigned",
        title: "Manager assigned",
        count: managerAssignedMetrics.count,
        won: managerAssignedMetrics.won,
        lost: managerAssignedMetrics.lost,
        barColor: "#d97706",
        circleBg: "rgba(217, 119, 6, 0.14)",
      },
      {
        key: "reassigned",
        title: "Re-assigned leads",
        count: reassignedMetrics.count,
        won: reassignedMetrics.won,
        lost: reassignedMetrics.lost,
        barColor: "#0d9488",
        circleBg: "rgba(13, 148, 136, 0.14)",
      },
      {
        key: "marketing",
        title: "Marketing leads",
        count: marketingMetrics.count,
        won: marketingMetrics.won,
        lost: marketingMetrics.lost,
        barColor: "#db2777",
        circleBg: "rgba(219, 39, 119, 0.14)",
        sub: "Social Media + Google Ads + Website Visit",
      },
    ];

    return (
      <div className="font-plus-jakarta w-full max-w-[1600px] mx-auto p-2 sm:p-4 space-y-5">
        {/* Unified Themed Hero + Filters Card */}
        <section
          className="rounded-2xl border p-5 sm:p-6 shadow-xs space-y-4"
          style={{
            borderColor: "color-mix(in srgb, var(--st-accent) 20%, #e2e8f0)",
            background:
              "linear-gradient(135deg, color-mix(in srgb, var(--st-accent) 13%, #ffffff) 0%, color-mix(in srgb, var(--st-accent) 7%, #ffffff) 100%)",
          }}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              Lead Reports
            </h1>
            <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
              {datePreset === "custom" && (
                <>
                  <TypeableDateFilterInput
                    value={filters.startDate}
                    onChange={(v) =>
                      handleFilterChange({
                        target: { name: "startDate", value: v },
                      })
                    }
                    className="h-10 px-3 border border-slate-200 rounded-lg bg-white text-sm text-slate-800 shadow-xs focus:outline-none"
                  />
                  <span className="text-sm text-slate-500">to</span>
                  <TypeableDateFilterInput
                    value={filters.endDate}
                    onChange={(v) =>
                      handleFilterChange({
                        target: { name: "endDate", value: v },
                      })
                    }
                    className="h-10 px-3 border border-slate-200 rounded-lg bg-white text-sm text-slate-800 shadow-xs focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleFetchData}
                    disabled={isLoading}
                    className="sales-theme-btn h-10 px-4 rounded-lg text-sm font-semibold shadow-xs transition disabled:opacity-50 cursor-pointer"
                  >
                    Apply
                  </button>
                </>
              )}
              <select
                value={datePreset}
                onChange={(e) => handleDatePresetChange(e.target.value)}
                aria-label="Date Range"
                className="h-10 min-w-[140px] px-3.5 border border-slate-200 rounded-lg bg-white text-sm font-medium text-slate-800 shadow-xs focus:outline-none cursor-pointer"
              >
                <option value="">All Time</option>
                <option value="today">Today</option>
                <option value="this_week">This Week</option>
                <option value="this_month">Monthly</option>
                <option value="custom">Custom</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr_1fr_auto] gap-3 items-end">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                Search
              </label>
              <input
                type="text"
                name="search"
                value={filters.search}
                onChange={handleFilterChange}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleFetchData();
                }}
                placeholder="Search ID, name, company, phone, product, tag, state..."
                className="w-full h-10 px-3 border border-slate-200 rounded-lg bg-white text-sm text-slate-800 placeholder:text-slate-400 shadow-xs focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                Lead campaign
              </label>
              <select
                name="leadCampaign"
                value={filters.leadCampaign}
                onChange={handleFilterChange}
                className="w-full h-10 px-3 border border-slate-200 rounded-lg bg-white text-sm text-slate-800 shadow-xs focus:outline-none cursor-pointer"
              >
                <option value="all">All</option>
                {campaignList.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                Customer status
              </label>
              <select
                name="status"
                value={filters.status}
                onChange={handleFilterChange}
                className="w-full h-10 px-3 border border-slate-200 rounded-lg bg-white text-sm text-slate-800 shadow-xs focus:outline-none cursor-pointer"
              >
                <option value="all">All</option>
                {statusList.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                Call status
              </label>
              <select
                name="callStatus"
                value={filters.callStatus}
                onChange={handleFilterChange}
                className="w-full h-10 px-3 border border-slate-200 rounded-lg bg-white text-sm text-slate-800 shadow-xs focus:outline-none cursor-pointer"
              >
                <option value="all">All</option>
                {callStatusList.map((cs) => (
                  <option key={cs} value={cs}>
                    {cs}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                Tag
              </label>
              <select
                name="tagFilter"
                value={filters.tagFilter}
                onChange={handleFilterChange}
                className="w-full h-10 px-3 border border-slate-200 rounded-lg bg-white text-sm text-slate-800 shadow-xs focus:outline-none cursor-pointer"
              >
                <option value="all">All</option>
                {tagFilterList.map((tag) => (
                  <option key={tag} value={tag}>
                    {tag}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleFetchData}
                disabled={isLoading}
                className="sales-theme-btn h-10 px-5 rounded-lg text-sm font-bold shadow-xs transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
              >
                {isLoading ? "Fetching..." : "Fetch data"}
              </button>
              <button
                type="button"
                onClick={handleReset}
                title="Reset filters"
                className="h-10 w-10 rounded-lg border border-slate-200 bg-white text-slate-700 flex items-center justify-center shadow-xs hover:bg-slate-50 transition cursor-pointer shrink-0"
              >
                <RefreshCcw size={16} />
              </button>
            </div>
          </div>
        </section>

        {/* 5 Clickable KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {salesCards.map((card) => {
            const isSelected = activeCardFilter === card.key;
            const isWonSelected = isSelected && activeTagOutcome === "won";
            const isLostSelected = isSelected && activeTagOutcome === "lost";
            const winRate =
              card.count > 0
                ? ((card.won / card.count) * 100).toFixed(1)
                : "0.0";
            const wonPct =
              card.count > 0 ? Math.min(100, (card.won / card.count) * 100) : 0;
            const lostPct =
              card.count > 0
                ? Math.min(100 - wonPct, (card.lost / card.count) * 100)
                : 0;

            return (
              <div
                key={card.title}
                role="button"
                tabIndex={0}
                onClick={() => handleCardSelect(card.key, "")}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleCardSelect(card.key, "");
                  }
                }}
                aria-pressed={isSelected}
                style={
                  isSelected
                    ? {
                        background:
                          "linear-gradient(135deg, color-mix(in srgb, var(--st-accent) 13%, #ffffff) 0%, color-mix(in srgb, var(--st-accent) 8%, #ffffff) 100%)",
                        borderColor:
                          "color-mix(in srgb, var(--st-accent) 28%, #cbd5e1)",
                      }
                    : undefined
                }
                className={`rounded-2xl border p-4 sm:p-5 flex flex-col text-left transition cursor-pointer select-none ${
                  isSelected
                    ? "text-slate-900 shadow-sm"
                    : "bg-white border-slate-200/80 text-slate-900 shadow-xs hover:shadow-md hover:border-slate-300"
                }`}
              >
                {/* Top row: colored dot + title & right Win rate */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: card.barColor }}
                    />
                    <span className="text-xs font-bold text-slate-900 truncate">
                      {card.title}
                    </span>
                  </div>
                  <span
                    className={`text-[11px] font-bold whitespace-nowrap shrink-0 ${
                      isSelected
                        ? "rounded-full bg-white px-2.5 py-0.5 text-slate-800 shadow-xs"
                        : "text-slate-700"
                    }`}
                  >
                    Win rate {winRate}%
                  </span>
                </div>

                {/* Big Count */}
                <div className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums leading-none">
                  {card.count}
                </div>

                {/* Dual-color progress bar */}
                <div className="mt-3.5 h-1.5 w-full rounded-full overflow-hidden flex bg-slate-200/80">
                  {wonPct > 0 && (
                    <span
                      className="h-full bg-emerald-500"
                      style={{ width: `${Math.max(wonPct, card.won > 0 ? 3 : 0)}%` }}
                    />
                  )}
                  {lostPct > 0 && (
                    <span
                      className="h-full bg-rose-400"
                      style={{ width: `${Math.max(lostPct, card.lost > 0 ? 3 : 0)}%` }}
                    />
                  )}
                </div>

                {/* Compact inline clickable Won / Lost pills */}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCardSelect(card.key, "won");
                    }}
                    className={`rounded-md px-2.5 py-1 text-xs font-bold tabular-nums transition cursor-pointer whitespace-nowrap ${
                      isWonSelected
                        ? "bg-emerald-600 text-white"
                        : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                    }`}
                  >
                    Won {card.won}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCardSelect(card.key, "lost");
                    }}
                    className={`rounded-md px-2.5 py-1 text-xs font-bold tabular-nums transition cursor-pointer whitespace-nowrap ${
                      isLostSelected
                        ? "bg-rose-600 text-white"
                        : "bg-rose-50 text-rose-700 hover:bg-rose-100"
                    }`}
                  >
                    Lost {card.lost}
                  </button>
                </div>

                {card.sub && (
                  <span className="mt-2 text-[11px] leading-snug text-slate-500">
                    {card.sub}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* Horizontal Donut Chart Card */}
        {customers && customers.length > 0 && (
          <div className="bg-white rounded-2xl p-6 shadow-xs border border-slate-200/80">
            <CustomerCharts
              customers={customers}
              statusStats={chartStats.statusStats}
              campaignStats={chartStats.campaignStats}
              stageStats={chartStats.stageStats}
              tagStats={chartStats.tagStats}
              hideStatusChart
            />
          </div>
        )}

        {/* Unified Customer List Card */}
        <div className="bg-white rounded-2xl shadow-xs border border-slate-200/80 overflow-hidden p-5 sm:p-6">
          <CustomerTable
            customers={customers}
            isLoading={isLoading}
            showCallStatus
            hideStage
            compactCustomerColumn
            hideServiceSource
            showSalesLeadColumns
            salesThemeView
            headerTitle={
              <>
                <h3 className="text-lg font-bold text-slate-900">
                  Customer list
                </h3>
                <span className="text-xs font-medium text-slate-500">
                  {pagination.total} records
                </span>
                {(activeCardFilter || activeTagOutcome) && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                    {CARD_LABELS[activeCardFilter] || "Total leads"}
                    {activeTagOutcome
                      ? ` · ${activeTagOutcome === "won" ? "Won" : "Lost"}`
                      : ""}
                    <button
                      type="button"
                      onClick={() => handleCardSelect("", "")}
                      className="ml-0.5 text-slate-500 hover:text-slate-800 cursor-pointer"
                      title="Clear card filter"
                    >
                      ×
                    </button>
                  </span>
                )}
              </>
            }
          />
          {pagination.totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between text-sm text-slate-600">
              <span>
                Page {pagination.currentPage} of {pagination.totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    if (pagination.currentPage > 1) {
                      const params = new URLSearchParams(searchParams);
                      params.set("page", String(pagination.currentPage - 1));
                      router.push(`${pathname}?${params.toString()}`, {
                        scroll: false,
                      });
                    }
                  }}
                  disabled={pagination.currentPage === 1 || isLoading}
                  className="px-3 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  Previous
                </button>
                <button
                  onClick={() => {
                    if (pagination.currentPage < pagination.totalPages) {
                      const params = new URLSearchParams(searchParams);
                      params.set("page", String(pagination.currentPage + 1));
                      router.push(`${pathname}?${params.toString()}`, {
                        scroll: false,
                      });
                    }
                  }}
                  disabled={
                    pagination.currentPage === pagination.totalPages ||
                    isLoading
                  }
                  className="px-3 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-2 pb-3">
        <h1 className="text-3xl font-bold text-gray-800">Lead Reports</h1>
        {isExactSales && (
          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            {datePreset === "custom" && (
              <>
                <TypeableDateFilterInput
                  value={filters.startDate}
                  onChange={(v) =>
                    handleFilterChange({ target: { name: "startDate", value: v } })
                  }
                  className="h-10 px-3 border border-gray-300 rounded-lg bg-white text-sm focus:ring-blue-500 focus:border-blue-500"
                />
                <span className="text-sm text-gray-500">to</span>
                <TypeableDateFilterInput
                  value={filters.endDate}
                  onChange={(v) =>
                    handleFilterChange({ target: { name: "endDate", value: v } })
                  }
                  className="h-10 px-3 border border-gray-300 rounded-lg bg-white text-sm focus:ring-blue-500 focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={handleFetchData}
                  disabled={isLoading}
                  className="sales-theme-btn h-10 px-4 rounded-lg text-sm font-semibold transition disabled:opacity-50 cursor-pointer"
                >
                  Apply
                </button>
              </>
            )}
            <select
              value={datePreset}
              onChange={(e) => handleDatePresetChange(e.target.value)}
              aria-label="Date Range"
              className="h-10 min-w-[155px] px-3.5 border border-gray-300 rounded-lg bg-white text-sm font-semibold text-gray-800 focus:ring-blue-500 focus:border-blue-500 cursor-pointer"
            >
              <option value="">All Time</option>
              <option value="today">Today</option>
              <option value="this_week">This Week</option>
              <option value="this_month">Monthly</option>
              <option value="custom">Custom</option>
            </select>
          </div>
        )}
      </div>

      {/* 📊 Filters and Fetch Button */}
      <div
        className={`bg-gray-50 rounded-xl p-6 shadow-md border border-gray-100 grid grid-cols-1 md:grid-cols-2 ${
          isExactSales ? "lg:grid-cols-5" : "lg:grid-cols-6"
        } gap-6 items-end`}
      >
        {!isExactSales && (
          <>
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1">
                Date From
              </label>
              <TypeableDateFilterInput value={filters.startDate} onChange={(v) => handleFilterChange({ target: { name: "startDate", value: v } })} className="w-full px-4 py-2 border rounded-lg focus:ring-blue-500 focus:border-blue-500"/>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1">
                Date To
              </label>
              <TypeableDateFilterInput value={filters.endDate} onChange={(v) => handleFilterChange({ target: { name: "endDate", value: v } })} className="w-full px-4 py-2 border rounded-lg focus:ring-blue-500 focus:border-blue-500"/>
            </div>
          </>
        )}
        <div>
          <label className="text-sm font-medium text-gray-700 block mb-1">
            Lead Campaign
          </label>
          <select
            name="leadCampaign"
            value={filters.leadCampaign}
            onChange={handleFilterChange}
            className="w-full px-4 py-2 border rounded-lg focus:ring-blue-500 focus:border-blue-500"
          >
            <option value="all">All</option>
            {campaignList.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        {!isExactSales && (
          <div>
            <label className="text-sm font-medium text-gray-700 block mb-1">
              Stage
            </label>
            <select
              name="stage"
              value={filters.stage}
              onChange={handleFilterChange}
              className="w-full px-4 py-2 border rounded-lg focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="all">All Stages</option>
              <option value="New">New</option>
              <option value="Contacted">Contacted</option>
              <option value="Interested">Interested</option>
              <option value="Demo Scheduled">Demo Scheduled</option>
              <option value="Demo Completed">Demo Completed</option>
              <option value="Qualified">Qualified</option>
              <option value="Quotation Sent">Quotation Sent</option>
              <option value="Quotation Revised">Quotation Revised</option>
              <option value="Negotiation / Follow-up">
                Negotiation / Follow-up
              </option>
              <option value="Decision Pending">Decision Pending</option>
              <option value="Won (Order Received)">Won (Order Received)</option>
              <option value="Lost">Lost</option>
              <option value="Disqualified / Invalid Lead">
                Disqualified / Invalid Lead
              </option>
            </select>
          </div>
        )}
        <div>
          <label className="text-sm font-medium text-gray-700 block mb-1">
            Status
          </label>
          <select
            name="status"
            value={filters.status}
            onChange={handleFilterChange}
            className="w-full px-4 py-2 border rounded-lg focus:ring-blue-500 focus:border-blue-500"
          >
            <option value="all">All</option>
            {statusList.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        {isExactSales && (
          <div>
            <label className="text-sm font-medium text-gray-700 block mb-1">
              Call Status
            </label>
            <select
              name="callStatus"
              value={filters.callStatus}
              onChange={handleFilterChange}
              className="w-full px-4 py-2 border rounded-lg focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="all">All</option>
              {callStatusList.map((cs) => (
                <option key={cs} value={cs}>
                  {cs}
                </option>
              ))}
            </select>
          </div>
        )}
        <div>
          <label className="text-sm font-medium text-gray-700 block mb-1">
            Employee Name
          </label>
          <select
            name="employeeName"
            value={filters.employeeName}
            onChange={handleFilterChange}
            className="w-full px-4 py-2 border rounded-lg focus:ring-blue-500 focus:border-blue-500"
          >
            <option value="all">All</option>
            {employees.map((emp) => (
              <option key={emp} value={emp}>
                {emp}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-2 lg:col-span-1 flex gap-2">
          <button
            onClick={handleFetchData}
            disabled={isLoading}
            className="flex-1 px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? "Fetching..." : "Fetch Data"}
          </button>
          <button
            onClick={handleReset}
            className="p-2 bg-gray-400 text-white rounded-lg hover:bg-gray-500 transition duration-200"
          >
            <RefreshCcw size={20} />
          </button>
        </div>
      </div>

      {isExactSales ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {[
            {
              key: "",
              title: "Total Leads",
              count: totalLeads,
              won: wonLeads,
              lost: lostLeads,
              countClass: "text-gray-900",
            },
            {
              key: "india_mart",
              title: "India Mart",
              count: indiaMartMetrics.count,
              won: indiaMartMetrics.won,
              lost: indiaMartMetrics.lost,
              countClass: "text-emerald-600",
            },
            {
              key: "manager_assigned",
              title: "Manager Assigned",
              count: managerAssignedMetrics.count,
              won: managerAssignedMetrics.won,
              lost: managerAssignedMetrics.lost,
              countClass: "text-amber-600",
            },
            {
              key: "reassigned",
              title: "Re-assigned Leads",
              count: reassignedMetrics.count,
              won: reassignedMetrics.won,
              lost: reassignedMetrics.lost,
              countClass: "text-teal-600",
            },
            {
              key: "marketing",
              title: "Marketing Leads",
              count: marketingMetrics.count,
              won: marketingMetrics.won,
              lost: marketingMetrics.lost,
              countClass: "text-pink-600",
              sub: "Social Media + Google Ads + Website Visit",
            },
          ].map((card) => {
            const isSelected = activeCardFilter === card.key;
            const isWonSelected = isSelected && activeTagOutcome === "won";
            const isLostSelected = isSelected && activeTagOutcome === "lost";
  return (
              <div
                key={card.title}
                role="button"
                tabIndex={0}
                onClick={() => handleCardSelect(card.key, "")}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleCardSelect(card.key, "");
                  }
                }}
                aria-pressed={isSelected}
                style={
                  isSelected
                    ? {
                        borderColor: "var(--st-accent)",
                        backgroundColor:
                          "color-mix(in srgb, var(--st-accent) 9%, #ffffff)",
                      }
                    : undefined
                }
                className={`rounded-xl shadow-sm border p-4 flex flex-col gap-1 text-left transition cursor-pointer select-none ${
                  isSelected
                    ? "ring-1 ring-[var(--st-accent)] shadow-md"
                    : "bg-white border-gray-200 hover:border-gray-300 hover:shadow-md"
                }`}
              >
                <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">
                  {card.title}
                </span>
                <span className={`text-2xl font-bold ${card.countClass}`}>
                  {card.count}
                </span>
                <div className="mt-1 flex items-center gap-2 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCardSelect(card.key, "won");
                    }}
                    className={`rounded px-1.5 py-0.5 transition cursor-pointer ${
                      isWonSelected
                        ? "bg-emerald-600 text-white"
                        : "text-emerald-600 hover:bg-emerald-50"
                    }`}
                  >
                    Won: {card.won}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCardSelect(card.key, "lost");
                    }}
                    className={`rounded px-1.5 py-0.5 transition cursor-pointer ${
                      isLostSelected
                        ? "bg-rose-600 text-white"
                        : "text-rose-600 hover:bg-rose-50"
                    }`}
                  >
                    Lost: {card.lost}
                  </button>
                </div>
                {card.sub && (
                  <span className="text-[11px] text-gray-400">{card.sub}</span>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 flex flex-col gap-1">
            <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">
              Total Leads
            </span>
            <span className="text-2xl font-bold text-gray-900">{totalLeads}</span>
          </div>
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 flex flex-col gap-1">
            <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">
              New Leads
            </span>
            <span className="text-2xl font-bold text-blue-600">{newLeads}</span>
          </div>
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 flex flex-col gap-1">
            <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">
              Won
            </span>
            <span className="text-2xl font-bold text-emerald-600">
              {wonLeads}
            </span>
          </div>
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 flex flex-col gap-1">
            <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">
              Lost
            </span>
            <span className="text-2xl font-bold text-rose-600">{lostLeads}</span>
          </div>
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 flex flex-col gap-1">
            <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">
              Conversion Rate
            </span>
            <span className="text-2xl font-bold text-indigo-600">
              {conversionRate}%
            </span>
          </div>
        </div>
      )}

      {/* 📈 Charts Section */}
      {customers && customers.length > 0 && (
        <div className="bg-white rounded-xl p-6 shadow-md border border-gray-200">
          <CustomerCharts
            customers={customers}
            statusStats={chartStats.statusStats}
            campaignStats={chartStats.campaignStats}
            stageStats={chartStats.stageStats}
            hideStatusChart={isExactSales}
          />
        </div>
      )}

      {/* 📋 Table Section */}
      <div className="bg-white rounded-xl shadow-md border border-gray-200 overflow-hidden">
        <div className="p-6">
          <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xl font-bold text-gray-800">Customer List</h3>
              {isExactSales && (activeCardFilter || activeTagOutcome) && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700">
                  {CARD_LABELS[activeCardFilter] || "Total Leads"}
                  {activeTagOutcome
                    ? ` · ${activeTagOutcome === "won" ? "Won" : "Lost"}`
                    : ""}
                  <button
                    type="button"
                    onClick={() => handleCardSelect("", "")}
                    className="ml-0.5 text-slate-500 hover:text-slate-800 cursor-pointer"
                    title="Clear card filter"
                  >
                    ×
                  </button>
                </span>
              )}
            </div>
            <span className="text-gray-600 font-semibold">
              Total Records: {pagination.total}
            </span>
          </div>
          <CustomerTable
            customers={customers}
            isLoading={isLoading}
            showCallStatus={isExactSales}
            hideStage={isExactSales}
            compactCustomerColumn={isExactSales}
            hideServiceSource={isExactSales}
            showSalesLeadColumns={isExactSales}
          />
          {pagination.totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between text-sm text-gray-600">
              <span>
                Page {pagination.currentPage} of {pagination.totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    if (pagination.currentPage > 1) {
                      const params = new URLSearchParams(searchParams);
                      params.set("page", String(pagination.currentPage - 1));
                      router.push(`${pathname}?${params.toString()}`, {
                        scroll: false,
                      });
                    }
                  }}
                  disabled={pagination.currentPage === 1 || isLoading}
                  className="px-3 py-1 rounded border bg-gray-50 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Previous
                </button>
                <button
                  onClick={() => {
                    if (pagination.currentPage < pagination.totalPages) {
                      const params = new URLSearchParams(searchParams);
                      params.set("page", String(pagination.currentPage + 1));
                      router.push(`${pathname}?${params.toString()}`, {
                        scroll: false,
                      });
                    }
                  }}
                  disabled={
                    pagination.currentPage === pagination.totalPages ||
                    isLoading
                  }
                  className="px-3 py-1 rounded border bg-gray-50 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
