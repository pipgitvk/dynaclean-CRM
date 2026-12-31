// app/dashboard/page.jsx
"use client";
import TypeableDateFilterInput from "@/components/ui/TypeableDateFilterInput";
import { useState, useEffect, useCallback, useMemo } from "react";
import SummaryBox from "@/components/SummaryBox";
import GoodFollowupsTable from "@/components/GoodFollowupsTable";
import SalesTodayReportTabTable from "@/components/sales/SalesTodayReportTabTable";
import Modal from "@/components/ModalUser";
import { Search } from "lucide-react";
import { useIsExactSalesFromLayout } from "@/components/layouts/SalesLayoutShell";
import dayjs from "dayjs";
import weekday from "dayjs/plugin/weekday";
import weekOfYear from "dayjs/plugin/weekOfYear";
import { canViewAllEmployeeDailyReports } from "@/lib/dataScope";

dayjs.extend(weekday);
dayjs.extend(weekOfYear);

export default function DashboardPage() {
  const isExactSales = useIsExactSalesFromLayout();
  const [selectedEmployee, setSelectedEmployee] = useState("all");
  const [employees, setEmployees] = useState([]);
  const [currentUser, setCurrentUser] = useState(null); // { username, userRole }
  const [data, setData] = useState({
    followups: [],
    quotations: [],
    newOrders: [],
    demos: [],
    completedVisits: [],
    completedDemos: [],
  });
  const [isLoading, setIsLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalData, setModalData] = useState([]);
  const [modalTitle, setModalTitle] = useState("");
  const [dateRange, setDateRange] = useState("today");
  const [customFromDate, setCustomFromDate] = useState("");
  const [customToDate, setCustomToDate] = useState("");
  const [activeTab, setActiveTab] = useState("followed");
  const [salesCounts, setSalesCounts] = useState({
    followed: 0,
    demos: 0,
    visits: 0,
    quotations: 0,
    orders: 0,
  });
  const [salesCountsLoading, setSalesCountsLoading] = useState(false);
  const [salesTabData, setSalesTabData] = useState({});
  const [salesTabLoading, setSalesTabLoading] = useState(false);
  const [customFetchVersion, setCustomFetchVersion] = useState(0);

  const getDateBounds = useCallback(() => {
    const today = dayjs();
    switch (dateRange) {
      case "all":
        return { all: "1" };
      case "today":
        return {
          startDate: today.startOf("day").toISOString(),
          endDate: today.endOf("day").toISOString(),
        };
      case "this_week":
        return {
          startDate: today.startOf("week").toISOString(),
          endDate: today.endOf("week").toISOString(),
        };
      case "this_month":
        return {
          startDate: today.startOf("month").toISOString(),
          endDate: today.endOf("month").toISOString(),
        };
      case "custom":
        if (!customFromDate || !customToDate) return null;
        return {
          startDate: dayjs(customFromDate).startOf("day").toISOString(),
          endDate: dayjs(customToDate).endOf("day").toISOString(),
        };
      default:
        return {
          startDate: today.startOf("day").toISOString(),
          endDate: today.endOf("day").toISOString(),
        };
    }
  }, [dateRange, customFromDate, customToDate]);

  const rangeCachePrefix = `${dateRange}|${customFromDate}|${customToDate}|${customFetchVersion}`;

  const fetchSalesCounts = useCallback(async () => {
    if (!isExactSales) return;
    const bounds = getDateBounds();
    if (!bounds) return;
    setSalesCountsLoading(true);
    try {
      const params = new URLSearchParams(bounds);
      const res = await fetch(
        `/api/sales-dashboard/today-reports/counts?${params.toString()}`
      );
      if (res.ok) {
        const json = await res.json();
        if (json?.counts) {
          setSalesCounts(json.counts);
        }
      }
    } catch (e) {
      console.error("Failed to fetch sales report counts:", e);
    } finally {
      setSalesCountsLoading(false);
    }
  }, [isExactSales, getDateBounds]);

  const fetchSalesTab = useCallback(
    async (tabKey, force = false) => {
      if (!isExactSales) return;
      const bounds = getDateBounds();
      if (!bounds) return;
      const cacheKey = `${rangeCachePrefix}|${tabKey}`;
      if (!force && salesTabData[cacheKey]) return;

      setSalesTabLoading(true);
      try {
        const params = new URLSearchParams(bounds);
        const res = await fetch(
          `/api/sales-dashboard/today-reports/${tabKey}?${params.toString()}`
        );
        if (res.ok) {
          const json = await res.json();
          setSalesTabData((prev) => ({
            ...prev,
            [cacheKey]: Array.isArray(json?.items) ? json.items : [],
          }));
        } else {
          setSalesTabData((prev) => ({ ...prev, [cacheKey]: [] }));
        }
      } catch (e) {
        console.error(`Failed to fetch ${tabKey}:`, e);
        setSalesTabData((prev) => ({ ...prev, [cacheKey]: [] }));
      } finally {
        setSalesTabLoading(false);
      }
    },
    [isExactSales, getDateBounds, rangeCachePrefix, salesTabData]
  );

  const fetchData = useCallback(async () => {
    if (isExactSales) return;
    if (dateRange === "custom" && (!customFromDate || !customToDate)) {
      return;
    }
    setIsLoading(true);
    let startDate, endDate;

    const today = dayjs();
    switch (dateRange) {
      case "today":
        startDate = today.startOf("day").toISOString();
        endDate = today.endOf("day").toISOString();
        break;
      case "this_week":
        startDate = today.startOf("week").toISOString();
        endDate = today.endOf("week").toISOString();
        break;
      case "this_month":
        startDate = today.startOf("month").toISOString();
        endDate = today.endOf("month").toISOString();
        break;
      case "custom":
        startDate = dayjs(customFromDate).startOf("day").toISOString();
        endDate = dayjs(customToDate).endOf("day").toISOString();
        break;
      default:
        startDate = today.startOf("day").toISOString();
        endDate = today.endOf("day").toISOString();
    }

    try {
      const params = new URLSearchParams({
        employee: selectedEmployee,
        startDate,
        endDate,
      });
      const res = await fetch(`/api/dashboard-data?${params.toString()}`);
      if (!res.ok) {
        throw new Error("Failed to fetch dashboard data");
      }
      const fetchedData = await res.json();

      if (fetchedData.employees) {
        setEmployees(fetchedData.employees);
      } else {
        setEmployees([]);
      }

      setData({
        followups: fetchedData.followups || [],
        quotations: fetchedData.quotations || [],
        newOrders: fetchedData.newOrders || [],
        demos: fetchedData.demos || [],
        completedVisits: fetchedData.completedVisits || [],
        completedDemos: fetchedData.completedDemos || [],
      });
    } catch (error) {
      console.error("Error fetching data:", error);
      setEmployees([]);
      setData({
        followups: [],
        quotations: [],
        newOrders: [],
        demos: [],
        completedVisits: [],
        completedDemos: [],
      });
    } finally {
      setIsLoading(false);
    }
  }, [selectedEmployee, dateRange, customFromDate, customToDate]);

  // Load current user and, if needed, lock the employee filter to them
  useEffect(() => {
    async function loadCurrentUser() {
      try {
        const res = await fetch("/api/me");
        if (!res.ok) return;
        const me = await res.json();
        setCurrentUser(me);

        if (!canViewAllEmployeeDailyReports(me.userRole)) {
          // Same as employee daily report: own data only (incl. Global Module Access grants)
          setSelectedEmployee(me.username);
        }
      } catch (e) {
        console.error("Failed to load current user in today-reports", e);
      }
    }

    loadCurrentUser();
  }, []);

  useEffect(() => {
    if (isExactSales) {
      fetchSalesCounts();
    } else {
      fetchData();
    }
  }, [isExactSales, dateRange, customFetchVersion, fetchSalesCounts, fetchData]);

  useEffect(() => {
    if (!isExactSales) return;
    fetchSalesTab(activeTab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isExactSales, activeTab, rangeCachePrefix]);

  const handleBoxClick = (title, records) => {
    setModalTitle(title);
    setModalData(records);
    setIsModalOpen(true);
  };

  const formattedDate = dayjs().format("DD-MM-YYYY");

  const uniqueFollowups = useMemo(() => {
    const map = new Map();
    for (const row of data.followups || []) {
      const id = String(row.customer_id);
      const prev = map.get(id);
      if (
        !prev ||
        new Date(row.followed_date || 0).getTime() >
          new Date(prev.followed_date || 0).getTime()
      ) {
        map.set(id, row);
      }
    }
    return [...map.values()].sort(
      (a, b) =>
        new Date(b.followed_date || 0).getTime() -
        new Date(a.followed_date || 0).getTime()
    );
  }, [data.followups]);

  const uniqueFollowedClientsCount = uniqueFollowups.length;

  const tableData = {
    followedClients: uniqueFollowups.map((item) => ({
      "Customer ID": item.customer_id,
      Name: item.name,
      Phone: item.phone,
      Status: item.status || "—",
      "Followed Date": item.followed_date
        ? dayjs(item.followed_date).format("DD-MM-YYYY hh:mm A")
        : "—",
      Notes: item.notes || "—",
    })),
    quotations: data.quotations.map((item) => ({
      "Quote #": item.quote_number,
      "Customer ID": item.customer_id,
      Company: item.company_name,
      "Employee Name": item.emp_name,
      // "Ship To": item.ship_to,
      "Grand Total": item.grand_total,
    })),
    newOrders: data.newOrders.map((item) => ({
      "Order ID": item.order_id,
      "Client Name": item.client_name,
      Contact: item.contact,
      Company: item.company_name,
      "Created By": item.created_by,
    })),
    demos: data.demos.map((item) => ({
      "Customer Name": item.customer_name,
      Mobile: item.mobile,
      Company: item.company,
      "Demo Date": dayjs(item.demo_date_time).format("DD-MM-YYYY"),
      "Demo Date/Time": item.demo_date_time,
      Address: item.demo_address,
      Username: item.username,
      "Demo Status": item.demo_status,
      Machine1: item.machine1,
      Model1: item.model1,
      Machine2: item.machine2,
      Model2: item.model2,
      Machine3: item.machine3,
      Model3: item.model3,
    })),
    completedVisits: data.completedVisits.map((item) => ({
      "Customer ID": item.customer_id,
      Customer: item.customer_name,
      Contact: item.contact || "—",
      Location: item.location || "—",
      Model: item.model || "—",
      Status: item.visit_status || "—",
      "Visit Date": item.visit_date
        ? dayjs(item.visit_date).format("DD-MM-YYYY hh:mm A")
        : item.scheduled_date
          ? dayjs(item.scheduled_date).format("DD-MM-YYYY hh:mm A")
          : "—",
    })),
    completedDemos: data.completedDemos.map((item) => ({
      "Customer Name": item.customer_name,
      Mobile: item.mobile,
      Company: item.company,
      "Demo Date": item.demo_date_time
        ? dayjs(item.demo_date_time).format("DD-MM-YYYY hh:mm A")
        : "—",
      Address: item.demo_address,
      "Demo Status": item.demo_status,
      Model1: item.model1 || "—",
      Model2: item.model2 || "—",
      Model3: item.model3 || "—",
    })),
  };

  if (isExactSales) {
    const activeCacheKey = `${rangeCachePrefix}|${activeTab}`;
    const activeTabItems = salesTabData[activeCacheKey] || [];
    const isTabFetching = salesTabLoading && !(activeCacheKey in salesTabData);

    const funnelSteps = [
      {
        key: "followed",
        label: "No. of client followed",
        count: salesCounts.followed,
      },
      {
        key: "demos",
        label: "Online demos done",
        count: salesCounts.demos,
      },
      {
        key: "visits",
        label: "Visits completed",
        count: salesCounts.visits,
      },
      {
        key: "quotations",
        label: "Quotations",
        count: salesCounts.quotations,
      },
      {
        key: "orders",
        label: "Orders received",
        count: salesCounts.orders,
      },
    ];

    return (
      <div className="font-plus-jakarta w-full max-w-[1600px] mx-auto p-2 sm:p-4 space-y-5">
        {/* Themed Hero Journey Card */}
        <section
          className="rounded-2xl border p-6 sm:p-8 text-slate-900 shadow-sm"
          style={{
            borderColor: "color-mix(in srgb, var(--st-accent) 24%, #e2e8f0)",
            background:
              "linear-gradient(135deg, color-mix(in srgb, var(--st-accent) 16%, #ffffff) 0%, color-mix(in srgb, var(--st-accent) 8%, #ffffff) 100%)",
          }}
        >
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
                Daily Employee Dashboard
              </h1>
              <p className="mt-1 text-sm font-medium text-slate-600">
                Your sales journey, from follow-up to order
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {dateRange === "custom" && (
                <>
                  <TypeableDateFilterInput
                    value={customFromDate}
                    onChange={setCustomFromDate}
                    className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 shadow-xs focus:outline-none"
                  />
                  <span className="text-sm font-medium text-slate-600">to</span>
                  <TypeableDateFilterInput
                    value={customToDate}
                    onChange={setCustomToDate}
                    className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 shadow-xs focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (customFromDate && customToDate) {
                        setCustomFetchVersion((v) => v + 1);
                      }
                    }}
                    disabled={
                      salesCountsLoading || !customFromDate || !customToDate
                    }
                    className="sales-theme-btn h-10 rounded-lg px-4 text-sm font-bold shadow-xs transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {salesCountsLoading ? "Fetching..." : "Fetch"}
                  </button>
                </>
              )}
              <select
                value={dateRange}
                onChange={(e) => {
                  const next = e.target.value;
                  setDateRange(next);
                  if (next !== "custom") {
                    setCustomFetchVersion((v) => v + 1);
                  }
                }}
                aria-label="Date Range"
                className="h-10 min-w-[155px] rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-800 shadow-xs focus:outline-none cursor-pointer"
              >
                <option value="all">All</option>
                <option value="today">Today</option>
                <option value="this_week">This Week</option>
                <option value="this_month">This Month</option>
                <option value="custom">Custom Range</option>
              </select>
            </div>
          </div>

          {/* 5-Step Clickable Journey Funnel */}
          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {funnelSteps.map((step) => {
              const isSelected = activeTab === step.key;
              return (
                <button
                  key={step.key}
                  type="button"
                  onClick={() => setActiveTab(step.key)}
                  aria-pressed={isSelected}
                  style={
                    isSelected
                      ? {
                          backgroundColor:
                            "color-mix(in srgb, var(--st-accent) 88%, #0f172a)",
                          borderColor:
                            "color-mix(in srgb, var(--st-accent) 95%, #0f172a)",
                        }
                      : {
                          borderColor:
                            step.count > 0
                              ? "color-mix(in srgb, var(--st-accent) 40%, #cbd5e1)"
                              : "color-mix(in srgb, var(--st-accent) 18%, #cbd5e1)",
                        }
                  }
                  className={`group rounded-xl border p-5 text-left transition cursor-pointer focus:outline-none ${
                    isSelected
                      ? "text-white shadow-md"
                      : "bg-white/75 text-slate-900 shadow-xs hover:bg-white"
                  }`}
                >
                  <div
                    className={`text-4xl font-extrabold leading-none tracking-tight tabular-nums ${
                      isSelected ? "text-white" : "text-slate-900"
                    }`}
                  >
                    {salesCountsLoading ? (
                      <span
                        className={`inline-block h-9 w-12 animate-pulse rounded ${
                          isSelected ? "bg-white/25" : "bg-slate-200/80"
                        }`}
                      />
                    ) : (
                      step.count
                    )}
                  </div>
                  <div
                    className={`mt-2.5 text-sm font-semibold ${
                      isSelected ? "text-white/95" : "text-slate-700"
                    }`}
                  >
                    {step.label}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Active Tab Table (lazy-loaded via its own fast API) */}
        {activeTab === "followed" ? (
          <GoodFollowupsTable
            data={activeTabItems}
            isLoading={isTabFetching}
            salesView
          />
        ) : (
          <SalesTodayReportTabTable
            key={activeTab}
            tab={activeTab}
            items={activeTabItems}
            isLoading={isTabFetching}
          />
        )}
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4 sm:p-6 lg:p-8 space-y-8">
      <h1 className="text-3xl font-bold text-gray-800 border-b-2 pb-2">
        Daily Employee Dashboard
      </h1>

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Employee Select */}
        {!isExactSales && (
          <div className="flex-1">
            <label className="text-sm font-medium text-gray-700 block mb-1">
              Employee Name
            </label>
            <select
              name="employeeName"
              value={selectedEmployee}
              onChange={(e) => setSelectedEmployee(e.target.value)}
              className="w-full md:w-64 px-4 py-2 border rounded-lg focus:ring-blue-500 focus:border-blue-500"
              disabled={
                currentUser &&
                !canViewAllEmployeeDailyReports(currentUser.userRole)
              }
            >
              {(!currentUser ||
                canViewAllEmployeeDailyReports(currentUser.userRole)) && (
                <option value="all">All Employees</option>
              )}
              {employees &&
                employees.map((emp) => (
                  <option key={emp} value={emp}>
                    {emp}
                  </option>
                ))}
            </select>
          </div>
        )}

        {/* Date Range Filters */}
        {isExactSales ? (
          <div className="flex flex-col sm:flex-row sm:items-end gap-2.5 lg:ml-auto flex-wrap">
            {dateRange === "custom" && (
              <div className="flex flex-col sm:flex-row items-center gap-2">
                <TypeableDateFilterInput
                  value={customFromDate}
                  onChange={setCustomFromDate}
                  className="h-10 px-3 border border-gray-300 rounded-lg text-sm w-full sm:w-auto bg-white"
                />
                <span className="text-gray-500 hidden sm:block text-sm">to</span>
                <TypeableDateFilterInput
                  value={customToDate}
                  onChange={setCustomToDate}
                  className="h-10 px-3 border border-gray-300 rounded-lg text-sm w-full sm:w-auto bg-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (customFromDate && customToDate) {
                      fetchData();
                    }
                  }}
                  disabled={isLoading || !customFromDate || !customToDate}
                  className="h-10 px-4 rounded-lg text-sm font-medium bg-blue-600 text-white shadow hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isLoading ? "Fetching..." : "Fetch"}
                </button>
              </div>
            )}
            <div className="flex flex-col">
              <label className="text-sm font-medium text-gray-700 mb-1">
                Date Range
              </label>
              <select
                value={dateRange}
                onChange={(e) => setDateRange(e.target.value)}
                aria-label="Date Range"
                className="h-10 min-w-[160px] px-4 border border-gray-300 rounded-lg bg-white text-sm font-medium text-gray-800 focus:ring-blue-500 focus:border-blue-500 cursor-pointer"
              >
                <option value="today">Today</option>
                <option value="this_week">This Week</option>
                <option value="this_month">This Month</option>
                <option value="custom">Custom Range</option>
              </select>
            </div>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 flex-wrap">
            <div className="flex gap-2">
              <button
                onClick={() => setDateRange("today")}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${dateRange === "today"
                  ? "bg-blue-600 text-white shadow"
                  : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                  }`}
              >
                Today
              </button>
              <button
                onClick={() => setDateRange("this_week")}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${dateRange === "this_week"
                  ? "bg-blue-600 text-white shadow"
                  : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                  }`}
              >
                This Week
              </button>
              <button
                onClick={() => setDateRange("this_month")}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${dateRange === "this_month"
                  ? "bg-blue-600 text-white shadow"
                  : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                  }`}
              >
                This Month
              </button>
            </div>
            {/* Custom Date Picker */}
            <div className="flex flex-col sm:flex-row items-center gap-2">
              <TypeableDateFilterInput value={customFromDate} onChange={setCustomFromDate} className="px-3 py-2 border rounded-lg text-sm w-full sm:w-auto"/>
              <span className="text-gray-500 hidden sm:block">to</span>
              <TypeableDateFilterInput value={customToDate} onChange={setCustomToDate} className="px-3 py-2 border rounded-lg text-sm w-full sm:w-auto"/>
              <button
                onClick={() => {
                  if (customFromDate && customToDate) {
                    setDateRange("custom");
                  }
                }}
                disabled={isLoading}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${dateRange === "custom"
                  ? "bg-blue-600 text-white shadow"
                  : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                  } disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                {isLoading ? "Fetching..." : "fetch"}
              </button>
            </div>
          </div>
        )}
      </div>

      <hr className="border-gray-200" />

      {/* 📊 Summary Boxes */}
      {isExactSales ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <SummaryBox
            title="No. of Clients Followed"
            count={uniqueFollowedClientsCount}
            onClick={() =>
              handleBoxClick("Clients Followed", tableData.followedClients)
            }
            isLoading={isLoading}
          />
          <SummaryBox
            title="Quotations"
            count={data.quotations.length}
            onClick={() =>
              handleBoxClick("Quotations", tableData.quotations)
            }
            isLoading={isLoading}
          />
          <SummaryBox
            title="Order Received"
            count={data.newOrders.length}
            onClick={() =>
              handleBoxClick("Orders Received", tableData.newOrders)
            }
            isLoading={isLoading}
          />
          <SummaryBox
            title="Visiting Completed"
            count={data.completedVisits.length}
            onClick={() =>
              handleBoxClick("Visiting Completed", tableData.completedVisits)
            }
            isLoading={isLoading}
          />
          <SummaryBox
            title="Online Demo Completed"
            count={data.completedDemos.length}
            onClick={() =>
              handleBoxClick("Online Demo Completed", tableData.completedDemos)
            }
            isLoading={isLoading}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          <SummaryBox
            title="Quotations"
            count={data.quotations.length}
            onClick={() =>
              handleBoxClick("Today's Quotations", tableData.quotations)
            }
            isLoading={isLoading}
          />
          <SummaryBox
            title="New Orders"
            count={data.newOrders.length}
            onClick={() =>
              handleBoxClick("Today's New Orders", tableData.newOrders)
            }
            isLoading={isLoading}
          />
          <SummaryBox
            title="Demo Registrations"
            count={data.demos.length}
            onClick={() =>
              handleBoxClick("Today's Demo Registrations", tableData.demos)
            }
            isLoading={isLoading}
          />
        </div>
      )}

      <hr className="border-gray-200" />

      {/* 📋 Good Followups Table */}
      <div className="bg-white rounded-xl shadow-md border border-gray-200 overflow-hidden">
        <div className="p-6">
          <h3 className="text-xl font-bold text-gray-800 mb-4">Followups</h3>
          <GoodFollowupsTable
            data={data.followups}
            isLoading={isLoading}
            salesView={isExactSales}
          />
        </div>
      </div>

      {/* Reusable Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={modalTitle}
        data={modalData}
      />
    </div>
  );
}
