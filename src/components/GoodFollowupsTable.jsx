// components/GoodFollowupsTable.jsx
import dayjs from "dayjs";
import Link from "next/link";
import { Diamond, Search, Star } from "lucide-react";
import { useState, useMemo, useCallback } from "react";
import {
  formatCrmDatetimeForISTDisplay,
  getCrmDateKeyIST,
} from "@/lib/timezone";
import ManualFilterSearchButton, {
  MANUAL_FILTER_HINT,
} from "@/components/ui/ManualFilterSearchButton";

function formatCampaignLabel(raw) {
  const s = String(raw || "").trim();
  if (!s) return "—";
  return s.replace(/_/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase());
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
      [tags, multiTag].flatMap((raw) =>
        String(raw || "")
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)
      )
    ),
  ];
  if (list.length === 0) return <span className="text-slate-400">—</span>;
  return (
    <div className="flex flex-col items-start gap-1 max-w-[14rem]">
      {list.map((tag, idx) => {
        const style = getTagPillStyle(tag);
        return (
          <span
            key={`${tag}-${idx}`}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-bold leading-tight ${style.cls}`}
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
  let textCls = "text-slate-700";
  let dotCls = "bg-slate-400";
  if (low === "contacted") {
    textCls = "text-emerald-700";
    dotCls = "bg-emerald-500";
  } else if (low === "new") {
    textCls = "text-indigo-700";
    dotCls = "bg-indigo-500";
  } else if (low === "ringing") {
    textCls = "text-sky-700";
    dotCls = "bg-sky-500";
  } else if (
    low === "not response" ||
    low === "not reachable" ||
    low === "not contacted"
  ) {
    textCls = "text-amber-700";
    dotCls = "bg-amber-500";
  } else if (low === "switch off" || low === "wrong number") {
    textCls = "text-rose-700";
    dotCls = "bg-rose-500";
  } else if (low === "language issue") {
    textCls = "text-violet-700";
    dotCls = "bg-violet-500";
  }
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-bold whitespace-nowrap ${textCls}`}>
      <span className={`h-2 w-2 rounded-full shrink-0 ${dotCls}`} />
      {s}
    </span>
  );
}

function formatNextFollowupDisplay(value) {
  if (!value) return { text: "—", cls: "text-slate-400" };
  const todayKey = getCrmDateKeyIST(new Date().toISOString());
  const rowKey = getCrmDateKeyIST(value);
  const timeText = formatCrmDatetimeForISTDisplay(value, "HH:mm") || "";
  const fullText = formatCrmDatetimeForISTDisplay(value, "DD MMM, HH:mm") || "—";
  const rowYear = rowKey ? rowKey.slice(0, 4) : "";
  const nowYear = todayKey ? todayKey.slice(0, 4) : "";
  const displayText =
    rowYear && nowYear && rowYear !== nowYear
      ? formatCrmDatetimeForISTDisplay(value, "DD MMM YYYY, HH:mm") || fullText
      : fullText;

  if (todayKey && rowKey === todayKey) {
    return { text: `Today, ${timeText}`, cls: "font-bold text-yellow-600" };
  }
  if (rowKey && todayKey && rowKey < todayKey) {
    return { text: displayText, cls: "font-bold text-red-600" };
  }
  return { text: displayText, cls: "font-bold text-blue-600" };
}

const SkeletonRows = () => (
  <>
    {[...Array(3)].map((_, i) => (
      <tr key={i} className="animate-pulse">
        <td className="px-3 py-4">
          <div className="h-4 bg-gray-200 rounded w-8"></div>
        </td>
        <td className="px-3 py-4">
          <div className="h-4 bg-gray-200 rounded w-20"></div>
        </td>
        <td className="px-3 py-4">
          <div className="h-4 bg-gray-200 rounded w-24"></div>
        </td>
        <td className="px-3 py-4">
          <div className="h-4 bg-gray-200 rounded w-28"></div>
        </td>
        <td className="px-3 py-4">
          <div className="h-4 bg-gray-200 rounded w-20"></div>
        </td>
        <td className="px-3 py-4">
          <div className="h-4 bg-gray-200 rounded w-full"></div>
        </td>
        <td className="px-3 py-4">
          <div className="h-4 bg-gray-200 rounded w-20"></div>
        </td>
        <td className="px-3 py-4">
          <div className="h-4 bg-gray-200 rounded w-20"></div>
        </td>
      </tr>
    ))}
  </>
);

/** DB stores old_reassign when super-admin reassigns; also accept old_reassigned / spaced variants. */
function normalizeFollowupStatus(s) {
  if (s == null || s === "") return "";
  return String(s).trim().toLowerCase().replace(/\s+/g, "_");
}

function isOldReassignedFollowupStatus(status) {
  const n = normalizeFollowupStatus(status);
  return n === "old_reassign" || n === "old_reassigned";
}

export default function GoodFollowupsTable({ data, isLoading, salesView = false }) {
  const [searchQuery, setSearchQuery] = useState("");
  const [appliedSearchQuery, setAppliedSearchQuery] = useState("");
  const [stageFilter, setStageFilter] = useState("");
  const [appliedStageFilter, setAppliedStageFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [appliedStatusFilter, setAppliedStatusFilter] = useState("");
  const [callStatusFilter, setCallStatusFilter] = useState("");
  const [appliedCallStatusFilter, setAppliedCallStatusFilter] = useState("");
  const [stateFilter, setStateFilter] = useState("");
  const [appliedStateFilter, setAppliedStateFilter] = useState("");
  const [modelFilter, setModelFilter] = useState("");
  const [appliedModelFilter, setAppliedModelFilter] = useState("");

  const handleApplySearch = useCallback(() => {
    setAppliedSearchQuery(searchQuery);
    setAppliedStageFilter(stageFilter);
    setAppliedStatusFilter(statusFilter);
    setAppliedCallStatusFilter(callStatusFilter);
    setAppliedStateFilter(stateFilter);
    setAppliedModelFilter(modelFilter);
  }, [
    searchQuery,
    stageFilter,
    statusFilter,
    callStatusFilter,
    stateFilter,
    modelFilter,
  ]);

  const handleResetSalesFilters = useCallback(() => {
    setSearchQuery("");
    setAppliedSearchQuery("");
    setStateFilter("");
    setAppliedStateFilter("");
    setModelFilter("");
    setAppliedModelFilter("");
    setStatusFilter("");
    setAppliedStatusFilter("");
    setCallStatusFilter("");
    setAppliedCallStatusFilter("");
  }, []);

  const callStatusOptions = useMemo(
    () =>
      Array.from(
        new Set(
          (data || [])
            .map((item) => String(item.call_status || "").trim())
            .filter(Boolean)
        )
      ).sort(),
    [data]
  );

  const stateOptions = useMemo(
    () =>
      Array.from(
        new Set(
          (data || [])
            .map((item) => String(item.state || "").trim())
            .filter(Boolean)
        )
      ).sort((a, b) => a.localeCompare(b)),
    [data]
  );

  const modelOptions = useMemo(
    () =>
      Array.from(
        new Set(
          (data || [])
            .flatMap((item) =>
              String(item.products_interest || "")
                .split(",")
                .map((m) => m.trim())
                .filter(Boolean)
            )
        )
      ).sort((a, b) => a.localeCompare(b)),
    [data]
  );

  const stages = Array.from(
    new Set(data?.map((item) => item.stage).filter(Boolean))
  );
  const statuses = ["NEW", "Very Good", "Average", "Poor", "Denied", "Invalid"];

  const filteredData = useMemo(() => {
    if (!data) return [];
    const lowercasedQuery = appliedSearchQuery.trim().toLowerCase();

    return data.filter((item) => {
      const matchesSearch =
        !lowercasedQuery ||
        Object.values(item).some(
          (value) =>
            value && value.toString().toLowerCase().includes(lowercasedQuery)
        ) ||
        formatCampaignLabel(item.lead_campaign)
          .toLowerCase()
          .includes(lowercasedQuery) ||
        (item.date_created &&
          dayjs(item.date_created)
            .format("DD MMM YYYY")
            .toLowerCase()
            .includes(lowercasedQuery)) ||
        (item.followed_date &&
          String(
            formatCrmDatetimeForISTDisplay(item.followed_date, "DD MMM, HH:mm") ||
              ""
          )
            .toLowerCase()
            .includes(lowercasedQuery));

      const matchesStage =
        salesView ||
        appliedStageFilter === "" ||
        item.stage?.toLowerCase() === appliedStageFilter.toLowerCase();

      const matchesStatus =
        appliedStatusFilter === "" ||
        (appliedStatusFilter === "old_reassigned"
          ? isOldReassignedFollowupStatus(item.status)
          : item.status?.toLowerCase() === appliedStatusFilter.toLowerCase());

      const matchesCallStatus =
        !salesView ||
        appliedCallStatusFilter === "" ||
        String(item.call_status || "").trim().toLowerCase() ===
          appliedCallStatusFilter.toLowerCase();

      const matchesState =
        !salesView ||
        appliedStateFilter === "" ||
        String(item.state || "").trim().toLowerCase() ===
          appliedStateFilter.toLowerCase();

      const matchesModel =
        !salesView ||
        appliedModelFilter === "" ||
        String(item.products_interest || "")
          .split(",")
          .map((m) => m.trim().toLowerCase())
          .includes(appliedModelFilter.toLowerCase());

      return (
        matchesSearch &&
        matchesStage &&
        matchesStatus &&
        matchesCallStatus &&
        matchesState &&
        matchesModel
      );
    });
  }, [
    data,
    appliedSearchQuery,
    appliedStageFilter,
    appliedStatusFilter,
    appliedCallStatusFilter,
    appliedStateFilter,
    appliedModelFilter,
    salesView,
  ]);


  if (isLoading) {
    if (salesView) {
      return (
        <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-6 py-4 border-b border-slate-100">
            <div className="flex items-baseline gap-2">
              <h2 className="text-lg font-extrabold text-slate-900">Follow-ups</h2>
              <span className="text-xs font-medium text-slate-400">Loading...</span>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <tbody className="divide-y divide-slate-100">
                <SkeletonRows />
              </tbody>
            </table>
          </div>
        </div>
      );
    }
    return (
      <div className="overflow-x-auto">
        <table className="min-w-full table-auto text-sm">
          <thead className="bg-gray-50 text-gray-600">
            <tr>
              <th className="px-3 py-3 font-semibold text-left">Customer ID</th>
              <th className="px-3 py-3 font-semibold text-left">Name</th>
              <th className="px-3 py-3 font-semibold text-left">Phone</th>
              <th className="px-3 py-3 font-semibold text-left">Source</th>
              <th className="px-3 py-3 font-semibold text-left">Stage</th>
              <th className="px-3 py-3 font-semibold text-left">Status</th>
              <th className="px-3 py-3 font-semibold text-left">Notes</th>
              <th className="px-3 py-3 font-semibold text-left">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            <SkeletonRows />
          </tbody>
        </table>
      </div>
    );
  }

  const rowCount = filteredData.length;

  if (salesView) {
    return (
      <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
        {/* Header & Inline Filters */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-6 py-4 border-b border-slate-100">
          <div className="flex items-baseline gap-2">
            <h2 className="text-lg font-extrabold text-slate-900">Follow-ups</h2>
            <span className="text-xs font-medium text-slate-500">
              {rowCount} {rowCount === 1 ? "result" : "results"}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              placeholder="Search anything in table..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-10 w-full sm:w-[215px] rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none"
            />
            <select
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
              aria-label="State"
              className="h-10 w-full sm:w-auto min-w-[125px] max-w-[170px] rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 focus:border-slate-400 focus:outline-none cursor-pointer"
            >
              <option value="">State</option>
              {stateOptions.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            <select
              value={modelFilter}
              onChange={(e) => setModelFilter(e.target.value)}
              aria-label="Model"
              className="h-10 w-full sm:w-auto min-w-[130px] max-w-[190px] rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 focus:border-slate-400 focus:outline-none cursor-pointer"
            >
              <option value="">Model</option>
              {modelOptions.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Customer status"
              className="h-10 w-full sm:w-auto min-w-[150px] rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 focus:border-slate-400 focus:outline-none cursor-pointer"
            >
              <option value="">Customer status</option>
              <option value="old_reassigned">Old Reassigned</option>
              {statuses.map((status, idx) => (
                <option key={idx} value={status}>
                  {status}
                </option>
              ))}
            </select>
            <select
              value={callStatusFilter}
              onChange={(e) => setCallStatusFilter(e.target.value)}
              aria-label="Call status"
              className="h-10 w-full sm:w-auto min-w-[130px] rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 focus:border-slate-400 focus:outline-none cursor-pointer"
            >
              <option value="">Call status</option>
              {callStatusOptions.map((cs) => (
                <option key={cs} value={cs}>
                  {cs}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleApplySearch}
              className="sales-theme-btn h-10 rounded-lg px-5 text-sm font-semibold transition cursor-pointer"
            >
              Search
            </button>
            {(searchQuery ||
              stateFilter ||
              modelFilter ||
              statusFilter ||
              callStatusFilter ||
              appliedSearchQuery ||
              appliedStateFilter ||
              appliedModelFilter ||
              appliedStatusFilter ||
              appliedCallStatusFilter) && (
              <button
                type="button"
                onClick={handleResetSalesFilters}
                className="h-10 rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="border-b border-slate-100 text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-6 py-3.5 text-left whitespace-nowrap">Customer</th>
                <th className="px-4 py-3.5 text-left">Product</th>
                <th className="px-4 py-3.5 text-left">Tag</th>
                <th className="px-4 py-3.5 text-left whitespace-nowrap">State</th>
                <th className="px-4 py-3.5 text-left whitespace-nowrap">Campaign</th>
                <th className="px-4 py-3.5 text-left whitespace-nowrap">Customer status</th>
                <th className="px-4 py-3.5 text-left whitespace-nowrap">Call status</th>
                <th className="px-6 py-3.5 text-left whitespace-nowrap">Followed at</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredData.length > 0 ? (
                filteredData.map((f, i) => (
                  <tr
                    key={`${f.customer_id}-${i}`}
                    className="align-top transition hover:bg-slate-50/70"
                  >
                    <td className="px-6 py-4">
                      <Link
                        href={`/sales-dashboard/view-customer/${f.customer_id}`}
                        className="font-bold text-slate-900 hover:underline leading-snug block"
                      >
                        {f.name || "—"}
                      </Link>
                      {f.phone && String(f.phone).trim() ? (
                        <div className="mt-0.5 text-xs font-medium text-slate-600 tabular-nums">
                          {f.phone}
                        </div>
                      ) : null}
                      {f.email && String(f.email).trim() ? (
                        <div className="text-xs text-slate-500 break-words">
                          {f.email}
                        </div>
                      ) : null}
                      <div className="mt-0.5 text-[11px] font-medium text-sky-600 tabular-nums">
                        ID {f.customer_id}
                        {f.date_created
                          ? `, ${dayjs(f.date_created).format("DD MMM YYYY")}`
                          : ""}
                      </div>
                    </td>
                    <td className="px-4 py-4 max-w-[230px] text-sm text-slate-800 leading-snug">
                      {f.products_interest && String(f.products_interest).trim()
                        ? f.products_interest
                        : "—"}
                    </td>
                    <td className="px-4 py-4">
                      <TagsCell tags={f.tags} multiTag={f.multi_tag} />
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-slate-700">
                      {f.state && String(f.state).trim() ? f.state : "—"}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-slate-700">
                      {formatCampaignLabel(f.lead_campaign)}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm font-medium text-slate-800">
                      {f.status || "—"}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <CallStatusBadge callStatus={f.call_status} />
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-700 tabular-nums">
                      {f.followed_date
                        ? formatCrmDatetimeForISTDisplay(f.followed_date, "DD MMM, HH:mm")
                        : "—"}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} className="px-6 py-10 text-center text-sm text-slate-400">
                    No follow-ups found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden divide-y divide-slate-100">
          {filteredData.length > 0 ? (
            filteredData.map((f, i) => (
              <div key={`${f.customer_id}-${i}`} className="p-4 space-y-2 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link
                      href={`/sales-dashboard/view-customer/${f.customer_id}`}
                      className="font-bold text-slate-900 hover:underline"
                    >
                      {f.name || "—"}
                    </Link>
                    {f.phone && (
                      <div className="text-xs text-slate-600 tabular-nums">{f.phone}</div>
                    )}
                    {f.email && (
                      <div className="text-xs text-slate-500 break-words">{f.email}</div>
                    )}
                    <div className="text-[11px] font-medium text-sky-600 tabular-nums">
                      ID {f.customer_id}
                      {f.date_created
                        ? `, ${dayjs(f.date_created).format("DD MMM YYYY")}`
                        : ""}
                    </div>
                  </div>
                  <CallStatusBadge callStatus={f.call_status} />
                </div>
                <div className="text-xs text-slate-600 space-y-1">
                  <div>
                    <span className="text-slate-400">Product:</span>{" "}
                    {f.products_interest || "—"}
                  </div>
                  <div>
                    <span className="text-slate-400">State:</span>{" "}
                    {f.state || "—"} ·{" "}
                    <span className="text-slate-400">Campaign:</span>{" "}
                    {formatCampaignLabel(f.lead_campaign)}
                  </div>
                  <div>
                    <span className="text-slate-400">Customer status:</span>{" "}
                    {f.status || "—"} ·{" "}
                    <span className="text-slate-400">Followed at:</span>{" "}
                    {f.followed_date
                      ? formatCrmDatetimeForISTDisplay(f.followed_date, "DD MMM, HH:mm")
                      : "—"}
                  </div>
                  <div className="pt-1">
                    <TagsCell tags={f.tags} multiTag={f.multi_tag} />
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className="p-8 text-center text-sm text-slate-400">
              No follow-ups found.
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(100vh-200px)]">
      <div className="space-y-4 p-4 bg-white sticky top-0 z-10 rounded-lg shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          {/* Search Bar */}
          <div className="relative w-full sm:max-w-sm">
            <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
              <Search size={20} className="text-gray-400" />
            </div>
            <input
              type="text"
              placeholder="Search followups..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleApplySearch();
                }
              }}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500 transition duration-200"
            />
          </div>

          {/* Stage Filter / Call Status Filter */}
          {salesView ? (
            <div className="w-full sm:max-w-[200px]">
              <select
                value={callStatusFilter}
                onChange={(e) => setCallStatusFilter(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="">Call Status</option>
                {callStatusOptions.map((cs) => (
                  <option key={cs} value={cs}>
                    {cs}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="w-full sm:max-w-[200px]">
              <select
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
              >
                <option value="">All Stages</option>

                {stages.map((stage, idx) => (
                  <option key={idx} value={stage}>
                    {stage}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Status Filter */}
          <div className="w-full sm:max-w-[200px]">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="">{salesView ? "Customer Status" : "All Status"}</option>
              <option value="old_reassigned">Old Reassigned</option>
              {statuses.map((status, idx) => (
                <option key={idx} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </div>

          <ManualFilterSearchButton onClick={handleApplySearch} />

          {/* Dynamic Row Count */}
          <div className="text-sm font-medium text-gray-600">
            Showing <span className="font-bold text-blue-600">{rowCount}</span>{" "}
            result{rowCount !== 1 ? "s" : ""}
          </div>
        </div>
        <p className="text-xs text-gray-500">{MANUAL_FILTER_HINT}</p>
      </div>

      <div className="flex-1 overflow-y-auto mt-4 rounded-lg shadow-sm">
        {/* Desktop/Tablet Table View */}
        <div className="hidden md:block overflow-x-auto">
          {salesView ? (
            <table className="min-w-full text-sm bg-white rounded-lg">
              <thead className="bg-slate-50 text-slate-700 sticky top-0 border-b border-slate-200">
                <tr>
                  <th className="px-3 py-3 font-bold text-left whitespace-nowrap">Customer ID</th>
                  <th className="px-3 py-3 font-bold text-left whitespace-nowrap">Customer</th>
                  <th className="px-3 py-3 font-bold text-left">Product</th>
                  <th className="px-3 py-3 font-bold text-left">Tags</th>
                  <th className="px-3 py-3 font-bold text-left whitespace-nowrap">State</th>
                  <th className="px-3 py-3 font-bold text-left whitespace-nowrap">Campaign</th>
                  <th className="px-3 py-3 font-bold text-left whitespace-nowrap">Customer Status</th>
                  <th className="px-3 py-3 font-bold text-left whitespace-nowrap">Call Status</th>
                  <th className="px-3 py-3 font-bold text-left whitespace-nowrap">Followed At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredData.length > 0 ? (
                  filteredData.map((f, i) => {
                    const nextDisp = formatNextFollowupDisplay(f.next_followup_date);
                    const noteText = String(f.notes || "").trim();
                    return (
                      <tr key={`${f.customer_id}-${i}`} className="hover:bg-slate-50/70 align-top">
                        <td className="px-3 py-3 whitespace-nowrap tabular-nums">
                          <Link
                            href={`/sales-dashboard/view-customer/${f.customer_id}`}
                            className="font-bold text-slate-900 hover:underline block"
                          >
                            {f.customer_id}
                          </Link>
                          <div className="mt-0.5 text-xs font-semibold text-sky-600">
                            {f.date_created
                              ? dayjs(f.date_created).format("DD MMM YYYY")
                              : "—"}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-bold text-slate-900 leading-snug">
                            {f.name || "—"}
                          </div>
                          {f.phone && String(f.phone).trim() ? (
                            <div className="mt-0.5 text-xs font-semibold text-slate-600 tabular-nums">
                              {f.phone}
                            </div>
                          ) : null}
                          {f.email && String(f.email).trim() ? (
                            <div className="text-xs text-slate-500 break-words">
                              {f.email}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-3 py-3 max-w-[210px] text-xs font-semibold text-slate-800 leading-snug">
                          {f.products_interest && String(f.products_interest).trim()
                            ? f.products_interest
                            : "—"}
                        </td>
                        <td className="px-3 py-3">
                          <TagsCell tags={f.tags} multiTag={f.multi_tag} />
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap text-xs font-semibold text-slate-700">
                          {f.state && String(f.state).trim() ? f.state : "—"}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap text-xs font-semibold text-slate-700">
                          {formatCampaignLabel(f.lead_campaign)}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <StatusBadge status={f.status} />
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <CallStatusBadge callStatus={f.call_status} />
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap text-xs font-semibold text-slate-700 tabular-nums">
                          {f.followed_date
                            ? formatCrmDatetimeForISTDisplay(f.followed_date, "DD MMM, HH:mm")
                            : "—"}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={9} className="px-6 py-6 text-center text-gray-500">
                      No followups found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          ) : (
            <table className="min-w-full table-auto text-sm bg-white rounded-lg overflow-hidden">
              <thead className="bg-gray-50 text-gray-600 sticky top-0">
                <tr>
                  <th className="px-3 py-3 font-semibold text-left">
                    Customer ID
                  </th>
                  <th className="px-3 py-3 font-semibold text-left">Name</th>
                  <th className="px-3 py-3 font-semibold text-left">Phone</th>
                  <th className="px-3 py-3 font-semibold text-left">Source</th>
                  <th className="px-3 py-3 font-semibold text-left">Stage</th>
                  <th className="px-3 py-3 font-semibold text-left">Status</th>
                  <th className="px-3 py-3 font-semibold text-left">Notes</th>
                  <th className="px-3 py-3 font-semibold text-left">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {filteredData.length > 0 ? (
                  filteredData.map((f, i) => (
                    <tr
                      key={i}
                      className="hover:bg-gray-50 text-left transition-colors duration-150"
                    >
                      <td className="px-3 py-3">{f.customer_id}</td>
                      <td className="px-3 py-3">{f.name}</td>
                      <td className="px-3 py-3">{f.phone}</td>
                      <td className="px-3 py-3">{f.lead_source}</td>
                      <td className="px-3 py-3">{f.stage}</td>
                      <td className="px-3 py-3">{f.status || "-"}</td>
                      <td className="px-3 py-3">{f.notes}</td>
                      <td className="px-3 py-3">
                        {dayjs(f.followed_date).format("DD-MM-YYYY")}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan="8"
                      className="px-6 py-4 text-center text-gray-500"
                    >
                      No followups found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* Mobile Card View */}
        <div className="md:hidden space-y-4 p-4">
          {filteredData.length > 0 ? (
            filteredData.map((f, i) => (
              <div
                key={i}
                className="bg-white p-4 rounded-lg shadow-sm border border-gray-200 space-y-2"
              >
                <div className="flex items-center justify-between text-sm font-medium text-gray-800">
                  <span>Customer ID:</span>
                  <span className="font-bold">{f.customer_id}</span>
                </div>
                <div className="flex items-center justify-between text-sm text-gray-600">
                  <span>Name:</span>
                  <span className="text-right">{f.name}</span>
                </div>
                <div className="flex items-center justify-between text-sm text-gray-600">
                  <span>Phone:</span>
                  <span className="text-right">{f.phone}</span>
                </div>
                <div className="flex items-center justify-between text-sm text-gray-600">
                  <span>Source:</span>
                  <span className="text-right">{f.lead_source}</span>
                </div>
                <div className="flex items-center justify-between text-sm text-gray-600">
                  <span>Stage:</span>
                  <span className="text-right">{f.stage}</span>
                </div>
                <div className="flex items-center justify-between text-sm text-gray-600">
                  <span>Status:</span>
                  <span className="text-right">{f.status || "-"}</span>
                </div>
                <div className="text-sm text-gray-600">
                  <span className="font-medium">Notes:</span>
                  <p className="mt-1 text-gray-800">{f.notes}</p>
                </div>
                <div className="flex items-center justify-between text-sm text-gray-600">
                  <span>Date:</span>
                  <span className="text-right">
                    {dayjs(f.followed_date).format("DD-MM-YYYY")}
                  </span>
                </div>
              </div>
            ))
          ) : (
            <div className="bg-white p-6 rounded-lg shadow-sm text-center text-gray-500 border border-gray-200">
              No good followups found.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
