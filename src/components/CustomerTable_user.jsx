// components/CustomerTable.jsx
"use client";

import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import { Search, Download } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { toast } from "react-hot-toast";

dayjs.extend(utc);

const SkeletonRows = () => (
  <>
    {[...Array(5)].map((_, i) => (
      <tr key={i} className="animate-pulse border-b border-gray-200">
        <td className="px-3 py-4">
          <div className="h-4 bg-gray-200 rounded w-8"></div>
        </td>
        <td className="px-3 py-4">
          <div className="h-4 bg-gray-200 rounded w-16"></div>
        </td>
        <td className="px-3 py-4">
          <div className="h-4 bg-gray-200 rounded w-full"></div>
        </td>
        <td className="px-3 py-4">
          <div className="h-4 bg-gray-200 rounded w-2/3"></div>
        </td>
        <td className="px-3 py-4">
          <div className="h-4 bg-gray-200 rounded w-3/4"></div>
        </td>
        <td className="px-3 py-4">
          <div className="h-4 bg-gray-200 rounded w-1/2"></div>
        </td>
        <td className="px-3 py-4">
          <div className="h-4 bg-gray-200 rounded w-full"></div>
        </td>
        <td className="px-3 py-4">
          <div className="h-4 bg-gray-200 rounded w-1/2"></div>
        </td>
        <td className="px-3 py-4">
          <div className="h-4 bg-gray-200 rounded w-1/3"></div>
        </td>
      </tr>
    ))}
  </>
);

const SkeletonCards = () => (
  <>
    {[...Array(3)].map((_, i) => (
      <div
        key={i}
        className="bg-gray-100 border rounded-xl shadow-sm p-4 space-y-2 animate-pulse"
      >
        <div className="h-6 bg-gray-200 w-3/4 rounded"></div>
        <div className="h-4 bg-gray-200 w-1/2 rounded"></div>
        <div className="h-4 bg-gray-200 w-2/3 rounded"></div>
      </div>
    ))}
  </>
);

function renderCallStatusBadge(callStatus) {
  const s = String(callStatus || "").trim();
  if (!s) return <span className="text-gray-400">—</span>;
  const low = s.toLowerCase();
  let cls = "bg-slate-100 text-slate-700";
  if (low === "contacted") cls = "bg-emerald-50 text-emerald-700";
  else if (low === "not contacted" || low === "not response" || low === "wrong number")
    cls = "bg-rose-50 text-rose-700";
  else if (low === "ringing" || low === "switch off" || low === "not reachable")
    cls = "bg-amber-50 text-amber-700";
  else if (low === "new") cls = "bg-indigo-50 text-indigo-700";
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${cls}`}>
      {s}
    </span>
  );
}

function formatCampaignLabel(raw) {
  const s = String(raw || "").trim();
  if (!s) return "—";
  const map = {
    india_mart: "India Mart",
    social_media: "Social Media",
    google_ads: "Google Ads",
    website_visit: "Website Visit",
    visit: "Visit",
    reference: "Reference",
    manager_assigned: "Manager Assigned",
    direct_call: "Direct Call",
  };
  return (
    map[s.toLowerCase()] ||
    s
      .replace(/_/g, " ")
      .replace(/\b\w/g, (ch) => ch.toUpperCase())
  );
}

function renderCallStatusDot(callStatus) {
  const s = String(callStatus || "").trim();
  if (!s) return <span className="text-slate-400">—</span>;
  const low = s.toLowerCase();
  let dot = "bg-slate-400";
  let text = "text-slate-700";
  if (low === "contacted") {
    dot = "bg-emerald-600";
    text = "text-emerald-700";
  } else if (
    low === "not contacted" ||
    low === "not response" ||
    low === "wrong number"
  ) {
    dot = "bg-rose-500";
    text = "text-rose-700";
  } else if (
    low === "ringing" ||
    low === "switch off" ||
    low === "not reachable"
  ) {
    dot = "bg-amber-500";
    text = "text-amber-700";
  } else if (low === "new") {
    dot = "bg-indigo-500";
    text = "text-indigo-700";
  }
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${text}`}>
      <span className={`h-2 w-2 rounded-full shrink-0 ${dot}`} />
      <span>{s}</span>
    </span>
  );
}

function renderSalesTags(tags, multiTag, softPill = false) {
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
    <div className="flex flex-col items-start gap-1 max-w-[180px]">
      {list.map((tag, idx) => {
        const k = tag.toLowerCase();
        let cls = softPill
          ? "bg-blue-50 text-blue-700 border-blue-100"
          : "bg-slate-100 text-slate-700 border-slate-200";
        if (k.includes("received order") || k.includes("order received") || k.includes("order-reciev") || k.includes("order-receiv")) {
          cls = "bg-emerald-50 text-emerald-700 border-emerald-200";
        } else if (k.includes("cancel order")) {
          cls = "bg-rose-50 text-rose-700 border-rose-200";
        } else if (k.includes("prime")) {
          cls = "bg-yellow-100 text-yellow-900 border-yellow-300";
        } else if (k.includes("strong follow")) {
          cls = softPill
            ? "bg-sky-50 text-slate-700 border-sky-100"
            : "bg-amber-50 text-amber-800 border-amber-200";
        } else if (k.includes("running order")) {
          cls = "bg-orange-50 text-orange-700 border-orange-200";
        }
        return (
          <span
            key={`${tag}-${idx}`}
            className={`inline-flex items-center border px-2.5 py-0.5 text-[11px] font-semibold leading-tight whitespace-nowrap ${
              softPill ? "rounded-full" : "rounded"
            } ${cls}`}
          >
            {tag}
          </span>
        );
      })}
    </div>
  );
}

export default function CustomerTable({
  customers,
  isLoading,
  showCallStatus = false,
  hideStage = false,
  compactCustomerColumn = false,
  hideServiceSource = false,
  showSalesLeadColumns = false,
  salesThemeView = false,
  headerTitle = null,
}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [searchQuery, setSearchQuery] = useState("");
  const [sortConfig, setSortConfig] = useState({ key: null, direction: "asc" });
  const searchDebounceRef = useRef(null);

  // Read search query from URL on initial load / external navigation
  useEffect(() => {
    const queryFromUrl = searchParams.get("search") || "";
    setSearchQuery(queryFromUrl);
  }, [searchParams]);

  const syncSearchToUrl = useCallback(
    (newQuery) => {
      const newParams = new URLSearchParams(searchParams.toString());
      if (newQuery.trim()) {
        newParams.set("search", newQuery.trim());
      } else {
        newParams.delete("search");
      }
      newParams.set("page", "1");
      router.replace(`?${newParams.toString()}`, { scroll: false });
    },
    [router, searchParams],
  );

  useEffect(() => {
    return () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    };
  }, []);

  // Use useMemo for efficient filtering based on customers and searchQuery
  const filteredCustomers = useMemo(() => {
    if (!customers) return [];

    const lowercasedQuery = searchQuery.toLowerCase();
    let result = customers.filter((customer) =>
      Object.values(customer).some(
        (value) =>
          value && value.toString().toLowerCase().includes(lowercasedQuery)
      )
    );

    if (sortConfig.key) {
      result.sort((a, b) => {
        const aVal = a[sortConfig.key] ?? "";
        const bVal = b[sortConfig.key] ?? "";
        if (aVal < bVal) {
          return sortConfig.direction === "asc" ? -1 : 1;
        }
        if (aVal > bVal) {
          return sortConfig.direction === "asc" ? 1 : -1;
        }
        return 0;
      });
    }

    return result;
  }, [searchQuery, customers, sortConfig]);

  const handleSearchChange = (e) => {
    const newQuery = e.target.value;
    setSearchQuery(newQuery);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      syncSearchToUrl(newQuery);
    }, 350);
  };

  const downloadPDF = () => {
    if (filteredCustomers.length === 0) {
      toast.error("No data to download.");
      return;
    }
    const doc = new jsPDF();
    const tableData = filteredCustomers.map((c, i) => [
      i + 1,
      c.customer_id ?? "",
      dayjs.utc(c.date_created).format("DD-MM-YYYY HH:mm"),
      c.lead_campaign,
      c.first_name,
      c.company,
      c.status,
      ...(showCallStatus ? [c.call_status || "-"] : []),
      ...(hideStage ? [] : [c.stage || "-"]),
      c.lead_source,
    ]);
    autoTable(doc, {
      head: [
        [
          "#",
          "Customer ID",
          "Date",
          "Campaign",
          "Name",
          "Company",
          "Status",
          ...(showCallStatus ? ["Call Status"] : []),
          ...(hideStage ? [] : ["Stage"]),
          "Source",
        ],
      ],
      body: tableData,
      styles: { fontSize: 8 },
      headStyles: { fillColor: "#e5e7eb", textColor: 0, fontStyle: "bold" },
    });
    doc.save("customers.pdf");
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-10 bg-gray-200 rounded-lg w-full max-w-sm mb-4"></div>
        <div className="hidden lg:block overflow-x-auto max-h-[500px] overflow-y-auto">
          <table className="min-w-full table-auto text-sm">
            <thead className="bg-gray-50 text-gray-600">
              <tr>
                <th className="px-3 py-3 font-semibold text-center">#</th>
                <th className="px-3 py-3 font-semibold text-left">Customer ID</th>
                <th className="px-3 py-3 font-semibold text-left">Date</th>
                <th className="px-3 py-3 font-semibold text-left">Campaign</th>
                <th className="px-3 py-3 font-semibold text-left">Name</th>
                <th className="px-3 py-3 font-semibold text-left">Company</th>
                <th className="px-3 py-3 font-semibold text-left">Status</th>
                <th className="px-3 py-3 font-semibold text-left">Source</th>
                <th className="px-3 py-3 font-semibold text-left">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              <SkeletonRows />
            </tbody>
          </table>
        </div>
        <div className="lg:hidden space-y-4">
          <SkeletonCards />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        {headerTitle ? (
          <div className="flex flex-wrap items-center gap-2.5">{headerTitle}</div>
        ) : null}
        <div
          className={`relative w-full md:max-w-xs ${
            headerTitle ? "md:ml-auto" : "md:max-w-sm"
          }`}
        >
          {!salesThemeView && (
            <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
              <Search size={20} className="text-gray-400" />
            </div>
          )}
          <input
            type="text"
            placeholder="Search table"
            value={searchQuery}
            onChange={handleSearchChange}
            className={
              salesThemeView
                ? "w-full h-10 rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[var(--st-accent)] focus:outline-none focus:ring-2 focus:ring-blue-50 transition"
                : "w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500 transition duration-200"
            }
          />
        </div>
        <button
          onClick={downloadPDF}
          className="flex items-center gap-2 bg-gray-200 text-gray-800 py-2 px-4 rounded-md shadow-sm hover:bg-gray-300 transition-colors hidden"
        >
          <Download className="w-4 h-4" /> Download PDF
        </button>
      </div>

      <div className="hidden lg:block overflow-x-auto max-h-[600px] overflow-y-auto">
        <table
          className={
            salesThemeView
              ? "min-w-full table-auto text-sm bg-white"
              : "min-w-full table-auto text-sm bg-white rounded-lg overflow-hidden shadow-sm"
          }
        >
          <thead
            className={
              salesThemeView
                ? "bg-slate-50/90 text-slate-600 sticky top-0 z-10 text-xs font-semibold border-y border-slate-200/80"
                : "bg-gray-50 text-gray-600 sticky top-0"
            }
          >
            <tr>
              <th className="px-3 py-3 font-semibold text-center">#</th>
              {compactCustomerColumn ? (
                <th className="px-3 py-3 font-semibold text-left">Customer</th>
              ) : (
                <th className="px-3 py-3 font-semibold text-left">Customer ID</th>
              )}
              <th className="px-3 py-3 font-semibold text-left">Date</th>
              <th className="px-3 py-3 font-semibold text-left">Campaign</th>
              {showSalesLeadColumns && (
                <>
                  <th className="px-3 py-3 font-semibold text-left">Product</th>
                  <th className="px-3 py-3 font-semibold text-left">Tag</th>
                  <th className="px-3 py-3 font-semibold text-left">State</th>
                </>
              )}
              {!compactCustomerColumn && (
                <>
                  <th className="px-3 py-3 font-semibold text-left">Name</th>
                  <th className="px-3 py-3 font-semibold text-left">Company</th>
                </>
              )}
              <th className="px-3 py-3 font-semibold text-left whitespace-nowrap">
                {showSalesLeadColumns ? "Customer Status" : "Status"}
              </th>
              {showCallStatus && (
                <th className="px-3 py-3 font-semibold text-left whitespace-nowrap">Call Status</th>
              )}
              {!hideStage && (
                <th className="px-3 py-3 font-semibold text-left">Stage</th>
              )}
              <th className="px-3 py-3 font-semibold text-left">Source</th>
              {!hideServiceSource && (
                <th className="px-3 py-3 font-semibold text-left">Service Source</th>
              )}
              <th className="px-3 py-3 font-semibold text-left">Actions</th>
            </tr>
          </thead>
          <tbody className={salesThemeView ? "divide-y divide-slate-100" : "divide-y divide-gray-200"}>
            {filteredCustomers.length > 0 ? (
              filteredCustomers.map((c, i) => (
                <tr
                  key={c.customer_id}
                  className={
                    salesThemeView
                      ? "hover:bg-slate-50/70 transition-colors duration-150"
                      : "hover:bg-gray-50 text-center transition-colors duration-150"
                  }
                >
                  <td className={salesThemeView ? "px-3 py-4 text-center text-slate-600 font-medium" : "px-3 py-3"}>{i + 1}</td>
                  {compactCustomerColumn ? (
                    <td className="px-3 py-3.5 text-left align-middle min-w-[220px] max-w-[260px]">
                      {salesThemeView ? (
                        <div className="space-y-0.5 leading-snug">
                          <div className="font-bold text-slate-900">
                            {c.first_name || "-"}
                          </div>
                          {c.company && String(c.company).trim() ? (
                            <div className="text-xs font-medium text-slate-700 break-words">
                              {String(c.company).trim()}
                            </div>
                          ) : null}
                          <div className="text-xs text-slate-700 tabular-nums">
                            {c.phone || "-"}
                          </div>
                          {c.email && String(c.email).trim() ? (
                            <div className="text-xs text-slate-500 break-all">
                              {String(c.email).trim()}
                            </div>
                          ) : null}
                          <div className="text-[11px] font-medium text-slate-400">
                            ID {c.customer_id ?? "-"}
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-0.5 leading-snug">
                          <div className="text-[11px] font-mono text-gray-500">
                            ID: {c.customer_id ?? "-"}
                          </div>
                          <div className="font-semibold text-gray-900">
                            {c.first_name || "-"}
                          </div>
                          {c.company && String(c.company).trim() ? (
                            <div className="text-xs font-medium text-gray-700 break-words">
                              {String(c.company).trim()}
                            </div>
                          ) : null}
                          <div className="text-xs text-blue-600 tabular-nums">
                            {c.phone || "-"}
                          </div>
                          {c.email && String(c.email).trim() ? (
                            <div className="text-xs text-gray-500 break-all">
                              {String(c.email).trim()}
                            </div>
                          ) : null}
                        </div>
                      )}
                    </td>
                  ) : (
                    <td className="px-3 py-3 text-left font-mono text-gray-700">
                      {c.customer_id ?? "-"}
                    </td>
                  )}
                  <td className="px-3 py-3.5 text-left whitespace-nowrap text-slate-700 text-xs font-medium">
                    {dayjs.utc(c.date_created).format("DD-MM-YYYY HH:mm")}
                  </td>
                  <td className="px-3 py-3.5 text-left text-slate-700 text-xs font-medium">
                    {salesThemeView ? formatCampaignLabel(c.lead_campaign) : c.lead_campaign}
                  </td>
                  {showSalesLeadColumns && (
                    <>
                      <td className="px-3 py-3.5 text-left text-xs text-slate-700 max-w-[160px] break-words">
                        {c.products_interest || "—"}
                      </td>
                      <td className="px-3 py-3.5 text-left">
                        {renderSalesTags(c.tags, c.multi_tag, salesThemeView)}
                      </td>
                      <td className="px-3 py-3.5 text-left text-xs text-slate-700 whitespace-nowrap">
                        {c.state || "—"}
                      </td>
                    </>
                  )}
                  {!compactCustomerColumn && (
                    <>
                      <td className="px-3 py-3 text-left">{c.first_name}</td>
                      <td className="px-3 py-3 text-left whitespace-normal break-words max-w-[200px]">
                        {c.company}
                      </td>
                    </>
                  )}
                  <td className="px-3 py-3.5 text-left text-xs font-medium text-slate-700">
                    {c.status || "—"}
                  </td>
                  {showCallStatus && (
                    <td className="px-3 py-3.5 text-left">
                      {salesThemeView
                        ? renderCallStatusDot(c.call_status)
                        : renderCallStatusBadge(c.call_status)}
                    </td>
                  )}
                  {!hideStage && (
                    <td className="px-3 py-3 text-left">
                      {c.stage ? (
                        <span className="inline-flex items-center rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700">
                          {c.stage}
                        </span>
                      ) : (
                        "-"
                      )}
                    </td>
                  )}
                  <td className="px-3 py-3.5 text-left text-xs font-medium text-slate-700">
                    {c.lead_source}
                  </td>
                  {!hideServiceSource && (
                    <td className="px-3 py-3 text-left">{c.service_lead_source || "-"}</td>
                  )}
                  <td className="px-3 py-3.5 text-left">
                    <Link
                      href={
                        salesThemeView
                          ? `/sales-dashboard/view-customer/${c.customer_id}`
                          : `/user-dashboard/view-customer/${c.customer_id}`
                      }
                      style={salesThemeView ? { color: "var(--st-accent)" } : undefined}
                      className={
                        salesThemeView
                          ? "font-semibold underline underline-offset-2 hover:opacity-80 text-xs"
                          : "text-blue-600 hover:underline"
                      }
                    >
                      Followups
                    </Link>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td
                  colSpan={
                    11 +
                    (showCallStatus ? 1 : 0) -
                    (hideStage ? 1 : 0) -
                    (compactCustomerColumn ? 2 : 0) -
                    (hideServiceSource ? 1 : 0) +
                    (showSalesLeadColumns ? 3 : 0)
                  }
                  className="px-6 py-4 text-center text-gray-500"
                >
                  No customers found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="lg:hidden space-y-4">
        {filteredCustomers.length > 0 ? (
          filteredCustomers.map((c, i) => (
            <div
              key={c.customer_id}
              className="bg-white border rounded-xl shadow-md p-4 space-y-2 text-sm"
            >
              <div className="flex justify-between items-center text-gray-500">
                <span className="text-xs font-medium">#{i + 1}</span>
                <span className="font-medium text-gray-800">
                  {dayjs.utc(c.date_created).format("DD-MM-YYYY HH:mm")}
                </span>
              </div>
              <div className="space-y-1">
                <div className="text-xs font-mono text-gray-600">
                  <strong>Customer ID:</strong> {c.customer_id ?? "-"}
                </div>
                <div className="font-semibold text-lg text-gray-900">
                  {c.first_name}
                </div>
                {compactCustomerColumn && (
                  <>
                    <div className="text-xs text-blue-600">
                      <strong>Phone:</strong> {c.phone || "-"}
                    </div>
                    {c.email && String(c.email).trim() ? (
                      <div className="text-xs text-gray-600 break-all">
                        <strong>Email:</strong> {String(c.email).trim()}
                      </div>
                    ) : null}
                  </>
                )}
                <div className="break-words whitespace-normal">
                  <strong>Company:</strong> {c.company}
                </div>
                <div>
                  <strong>Campaign:</strong> {c.lead_campaign}
                </div>
                {showSalesLeadColumns && (
                  <>
                    <div>
                      <strong>Product:</strong> {c.products_interest || "—"}
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      <strong>Tag:</strong> {renderSalesTags(c.tags, c.multi_tag)}
                    </div>
                    <div>
                      <strong>State:</strong> {c.state || "—"}
                    </div>
                  </>
                )}
                <div>
                  <strong>{showSalesLeadColumns ? "Customer Status:" : "Status:"}</strong> {c.status}
                </div>
                {showCallStatus && (
                  <div>
                    <strong>Call Status:</strong> {renderCallStatusBadge(c.call_status)}
                  </div>
                )}
                {!hideStage && (
                  <div>
                    <strong>Stage:</strong> {c.stage || "-"}
                  </div>
                )}
                <div>
                  <strong>Source:</strong> {c.lead_source}
                </div>
                <div>
                  <Link
                    href={`/user-dashboard/view-customer/${c.customer_id}`}
                    className="text-blue-600 hover:underline"
                  >
                    Followups
                  </Link>
                </div>
              </div>
            </div>
          ))
        ) : (
          <p className="text-center text-gray-500">No customers found.</p>
        )}
      </div>
    </div>
  );
}
