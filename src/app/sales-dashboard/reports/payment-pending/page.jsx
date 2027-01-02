"use client";

import TypeableDateFilterInput from "@/components/ui/TypeableDateFilterInput";
import { useState, useEffect, useMemo, useCallback } from "react";
import {
  filterPaymentPendingOrders,
  sortPaymentPendingOrders,
} from "@/lib/filterPaymentPendingOrders";
import PaymentPendingStatsBar from "@/components/reports/PaymentPendingStatsBar";
import ManualFilterSearchButton, {
  MANUAL_FILTER_HINT,
} from "@/components/ui/ManualFilterSearchButton";
import Link from "next/link";
import dayjs from "dayjs";
import { Download, Search, Calendar, DollarSign, ArrowUp, ArrowDown, Trash2, X, PhoneCall, History, Loader2 } from "lucide-react";

export default function PaymentPendingReport() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [appliedSearchQuery, setAppliedSearchQuery] = useState("");
  const [userRole, setUserRole] = useState("");
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
  const [deletingAll, setDeletingAll] = useState(false);
  const [totalOrdersCardClicks, setTotalOrdersCardClicks] = useState(0);
  
  const [dueDateFrom, setDueDateFrom] = useState("");
  const [appliedDueDateFrom, setAppliedDueDateFrom] = useState("");
  const [dueDateTo, setDueDateTo] = useState("");
  const [appliedDueDateTo, setAppliedDueDateTo] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [appliedStatusFilter, setAppliedStatusFilter] = useState("all");
  const [followupModalOpen, setFollowupModalOpen] = useState(false);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);

  useEffect(() => {
    fetchReport();
  }, []);

  const fetchReport = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/reports/payment-pending");
      const data = await res.json();
      
      if (data.success) {
        setOrders(data.orders || []);
        setUserRole(data.userRole || "");
      } else {
        alert(data.error || "Failed to fetch report");
      }
    } catch (error) {
      console.error("Error fetching report:", error);
      alert("Failed to fetch payment pending report");
    } finally {
      setLoading(false);
    }
  };

  const handleApplySearch = useCallback(() => {
    setAppliedSearchQuery(searchQuery);
    setAppliedDueDateFrom(dueDateFrom);
    setAppliedDueDateTo(dueDateTo);
    setAppliedStatusFilter(statusFilter);
  }, [searchQuery, dueDateFrom, dueDateTo, statusFilter]);

  const filteredOrders = useMemo(() => {
    const filtered = filterPaymentPendingOrders(orders, {
      searchQuery: appliedSearchQuery,
      dueDateFrom: appliedDueDateFrom,
      dueDateTo: appliedDueDateTo,
      statusFilter: appliedStatusFilter,
    });
    return sortPaymentPendingOrders(filtered, sortConfig);
  }, [
    orders,
    appliedSearchQuery,
    appliedDueDateFrom,
    appliedDueDateTo,
    appliedStatusFilter,
    sortConfig,
  ]);

  const handleSort = (key) => {
    setSortConfig(prev => ({
      key,
      direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc'
    }));
  };

  const SortIcon = ({ columnKey }) => {
    if (sortConfig.key !== columnKey) return null;
    return sortConfig.direction === 'asc' ? 
      <ArrowUp size={14} className="inline ml-1" /> : 
      <ArrowDown size={14} className="inline ml-1" />;
  };

  const exportToCSV = () => {
    const headers = ["Order ID", "Customer Name", "Company", "Contact", "Employee", "Total Amount", "Paid Amount", "Remaining Amount", "Due Date", "Tag", "Next Followup", "Last Remark"];
    const csvData = filteredOrders.map(order => [
      order.order_id,
      order.client_name,
      order.company_name,
      order.contact,
      order.created_by,
      order.total_amount.toFixed(2),
      order.paid_amount.toFixed(2),
      order.remaining_amount.toFixed(2),
      dayjs(order.due_date).format("DD-MM-YYYY"),
      order.latest_deduction || "",
      order.next_followup_date ? dayjs(order.next_followup_date).format("DD-MM-YYYY hh:mm A") : "",
      order.latest_remark || ""
    ]);

    const csvContent = [
      headers.join(","),
      ...csvData.map(row => row.map(cell => `"${cell}"`).join(","))
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `payment-pending-${dayjs().format("YYYY-MM-DD")}.csv`;
    link.click();
  };

  const handleDeleteAllData = async () => {
    const confirmed = window.confirm(
      "Delete all database data? This action cannot be undone."
    );
    if (!confirmed) return;

    const confirmText = window.prompt('Type "DELETE ALL" to confirm full database deletion.');
    if (confirmText !== "DELETE ALL") {
      alert("Delete cancelled. Confirmation text did not match.");
      return;
    }

    try {
      setDeletingAll(true);
      const res = await fetch("/api/admin/nuke-database", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ confirmText }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to delete data");
      }

      alert("All data deleted successfully.");
      setOrders([]);
    } catch (error) {
      console.error("Error deleting all data:", error);
      alert(error.message || "Failed to delete all data");
    } finally {
      setDeletingAll(false);
    }
  };

  const handleTotalOrdersCardClick = () => {
    setTotalOrdersCardClicks((clicks) => Math.min(clicks + 1, 8));
  };

  const summaryStats = useMemo(() => {
    let totalAmount = 0;
    let totalPaid = 0;
    let totalRemaining = 0;
    for (const o of filteredOrders) {
      totalAmount += Number(o.total_amount || 0);
      totalPaid += Number(o.paid_amount || 0);
      totalRemaining += Number(o.remaining_amount || 0);
    }
    return {
      count: filteredOrders.length,
      totalAmount,
      totalPaid,
      totalRemaining,
    };
  }, [filteredOrders]);

  const formatInr = (val) =>
    `₹${Number(val || 0).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const SkeletonRow = () => (
    <tr className="animate-pulse">
      <td className="px-4 py-4 border-b border-slate-100"><div className="h-4 bg-slate-200/80 rounded w-24"></div></td>
      <td className="px-4 py-4 border-b border-slate-100"><div className="h-4 bg-slate-200/80 rounded w-36"></div></td>
      <td className="px-4 py-4 border-b border-slate-100"><div className="h-4 bg-slate-200/80 rounded w-24"></div></td>
      <td className="px-4 py-4 border-b border-slate-100"><div className="h-4 bg-slate-200/80 rounded w-24"></div></td>
      <td className="px-4 py-4 border-b border-slate-100"><div className="h-4 bg-slate-200/80 rounded w-20 ml-auto"></div></td>
      <td className="px-4 py-4 border-b border-slate-100"><div className="h-4 bg-slate-200/80 rounded w-16 ml-auto"></div></td>
      <td className="px-4 py-4 border-b border-slate-100"><div className="h-4 bg-slate-200/80 rounded w-16 ml-auto"></div></td>
      <td className="px-4 py-4 border-b border-slate-100"><div className="h-6 bg-slate-200/80 rounded-full w-24 mx-auto"></div></td>
      <td className="px-4 py-4 border-b border-slate-100"><div className="h-4 bg-slate-200/80 rounded w-12 mx-auto"></div></td>
      <td className="px-4 py-4 border-b border-slate-100"><div className="h-4 bg-slate-200/80 rounded w-28 mx-auto"></div></td>
      <td className="px-4 py-4 border-b border-slate-100"><div className="h-4 bg-slate-200/80 rounded w-24"></div></td>
      <td className="px-4 py-4 border-b border-slate-100"><div className="h-8 bg-slate-200/80 rounded-lg w-20 mx-auto"></div></td>
    </tr>
  );

  return (
    <div className="font-plus-jakarta w-full max-w-[1600px] mx-auto p-2 sm:p-4 space-y-5">
      {/* Themed Hero Header + 4 KPI Cards */}
      <section
        className="rounded-2xl border p-5 sm:p-6 shadow-xs space-y-5"
        style={{
          borderColor: "color-mix(in srgb, var(--st-accent) 20%, #e2e8f0)",
          background:
            "linear-gradient(135deg, color-mix(in srgb, var(--st-accent) 13%, #ffffff) 0%, color-mix(in srgb, var(--st-accent) 6%, #ffffff) 100%)",
        }}
      >
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Payment Pending Report
          </h1>
          <p className="mt-1 text-sm font-medium text-slate-600">
            Track orders with pending payments
            {userRole === "SALES" && " (your orders only)"}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={handleTotalOrdersCardClick}
            className="rounded-xl bg-white border border-slate-200/80 shadow-xs px-5 py-4 text-left border-l-4 transition hover:shadow-sm cursor-pointer"
            style={{ borderLeftColor: "var(--st-accent)" }}
          >
            <div className="text-xs font-semibold text-slate-600">
              Total orders
            </div>
            <div
              className="mt-1.5 text-3xl font-extrabold tracking-tight tabular-nums leading-tight"
              style={{ color: "var(--st-accent)" }}
            >
              {summaryStats.count}
            </div>
          </button>

          <div
            className="rounded-xl bg-white border border-slate-200/80 shadow-xs px-5 py-4 border-l-4"
            style={{ borderLeftColor: "#0f172a" }}
          >
            <div className="text-xs font-semibold text-slate-600">
              Order value
            </div>
            <div className="mt-1.5 text-2xl sm:text-[26px] font-extrabold tracking-tight tabular-nums leading-tight text-slate-900">
              {formatInr(summaryStats.totalAmount)}
            </div>
          </div>

          <div
            className="rounded-xl bg-white border border-slate-200/80 shadow-xs px-5 py-4 border-l-4"
            style={{ borderLeftColor: "#047857" }}
          >
            <div className="text-xs font-semibold text-slate-600">
              Received
            </div>
            <div className="mt-1.5 text-2xl sm:text-[26px] font-extrabold tracking-tight tabular-nums leading-tight text-emerald-700">
              {formatInr(summaryStats.totalPaid)}
            </div>
          </div>

          <div
            className="rounded-xl bg-white border border-slate-200/80 shadow-xs px-5 py-4 border-l-4"
            style={{ borderLeftColor: "#b91c1c" }}
          >
            <div className="text-xs font-semibold text-slate-600">
              Pending (remaining)
            </div>
            <div className="mt-1.5 text-2xl sm:text-[26px] font-extrabold tracking-tight tabular-nums leading-tight text-red-700">
              {formatInr(summaryStats.totalRemaining)}
            </div>
          </div>
        </div>
      </section>

      {/* Unified Filter + Table Card */}
      <section className="rounded-2xl border border-slate-200/80 bg-white shadow-xs overflow-hidden">
        {/* Filter Bar */}
        <div className="p-4 sm:p-5 border-b border-slate-100 space-y-2.5">
          <p className="text-xs font-medium text-slate-500">
            {MANUAL_FILTER_HINT}
          </p>
          <div className="flex flex-col lg:flex-row lg:items-end gap-3">
            <div className="flex-1 min-w-0">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Search
              </label>
              <input
                type="text"
                placeholder="Search..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleApplySearch();
                  }
                }}
                className="w-full h-10 px-3.5 border border-slate-200 rounded-lg bg-white text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-50"
              />
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-end gap-2.5">
              <div className="w-full sm:w-36">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  From
                </label>
                <TypeableDateFilterInput
                  value={dueDateFrom}
                  onChange={setDueDateFrom}
                  className="w-full h-10 px-3 border border-slate-200 rounded-lg bg-white text-sm text-slate-800 focus:outline-none"
                  title="From Date"
                />
              </div>

              <div className="w-full sm:w-36">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  To
                </label>
                <TypeableDateFilterInput
                  value={dueDateTo}
                  onChange={setDueDateTo}
                  className="w-full h-10 px-3 border border-slate-200 rounded-lg bg-white text-sm text-slate-800 focus:outline-none"
                  title="To Date"
                />
              </div>

              <div className="w-full sm:w-28">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Status
                </label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full h-10 px-3 border border-slate-200 rounded-lg bg-white text-sm text-slate-800 focus:outline-none cursor-pointer"
                >
                  <option value="all">All</option>
                  <option value="due">Overdue</option>
                  <option value="no-due">Not Due</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleApplySearch}
                  className="sales-theme-btn h-10 px-4 rounded-lg text-sm font-bold shadow-xs transition cursor-pointer whitespace-nowrap"
                >
                  Search
                </button>

                {(dueDateFrom || dueDateTo || statusFilter !== "all" || searchQuery) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDueDateFrom("");
                      setDueDateTo("");
                      setStatusFilter("all");
                      setSearchQuery("");
                      setAppliedDueDateFrom("");
                      setAppliedDueDateTo("");
                      setAppliedStatusFilter("all");
                      setAppliedSearchQuery("");
                    }}
                    title="Clear filters"
                    className="h-10 px-3 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 text-sm font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <X size={14} />
                    Clear
                  </button>
                )}

                <button
                  type="button"
                  onClick={exportToCSV}
                  className="h-10 px-3.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer whitespace-nowrap"
                >
                  <Download size={14} />
                  CSV
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto overflow-y-auto max-h-[calc(100vh-220px)]">
          <table className="w-full min-w-[1150px] text-sm">
            <thead className="bg-slate-50/90 text-slate-600 sticky top-0 z-10 text-xs font-semibold border-b border-slate-200/80">
              <tr>
                <th
                  className="px-4 py-3.5 text-left cursor-pointer hover:text-slate-900 transition-colors whitespace-nowrap"
                  onClick={() => handleSort("order_id")}
                >
                  Order ID <SortIcon columnKey="order_id" />
                </th>
                <th
                  className="px-4 py-3.5 text-left cursor-pointer hover:text-slate-900 transition-colors"
                  onClick={() => handleSort("client_name")}
                >
                  Customer <SortIcon columnKey="client_name" />
                </th>
                <th
                  className="px-4 py-3.5 text-left cursor-pointer hover:text-slate-900 transition-colors"
                  onClick={() => handleSort("contact")}
                >
                  Contact <SortIcon columnKey="contact" />
                </th>
                <th
                  className="px-4 py-3.5 text-left cursor-pointer hover:text-slate-900 transition-colors"
                  onClick={() => handleSort("created_by")}
                >
                  Employee <SortIcon columnKey="created_by" />
                </th>
                <th
                  className="px-4 py-3.5 text-right whitespace-nowrap cursor-pointer hover:text-slate-900 transition-colors"
                  onClick={() => handleSort("total_amount")}
                >
                  Total Amount <SortIcon columnKey="total_amount" />
                </th>
                <th
                  className="px-4 py-3.5 text-right whitespace-nowrap cursor-pointer hover:text-slate-900 transition-colors"
                  onClick={() => handleSort("paid_amount")}
                >
                  Paid <SortIcon columnKey="paid_amount" />
                </th>
                <th
                  className="px-4 py-3.5 text-right whitespace-nowrap cursor-pointer hover:text-slate-900 transition-colors"
                  onClick={() => handleSort("remaining_amount")}
                >
                  Remaining <SortIcon columnKey="remaining_amount" />
                </th>
                <th
                  className="px-4 py-3.5 text-center whitespace-nowrap cursor-pointer hover:text-slate-900 transition-colors"
                  onClick={() => handleSort("due_date")}
                >
                  Due Date <SortIcon columnKey="due_date" />
                </th>
                <th
                  className="px-4 py-3.5 text-center cursor-pointer hover:text-slate-900 transition-colors"
                  onClick={() => handleSort("latest_deduction")}
                >
                  Tag <SortIcon columnKey="latest_deduction" />
                </th>
                <th
                  className="px-4 py-3.5 text-center whitespace-nowrap cursor-pointer hover:text-slate-900 transition-colors"
                  onClick={() => handleSort("next_followup_date")}
                >
                  Next Followup <SortIcon columnKey="next_followup_date" />
                </th>
                <th
                  className="px-4 py-3.5 text-left cursor-pointer hover:text-slate-900 transition-colors"
                  onClick={() => handleSort("latest_remark")}
                >
                  Last Remark <SortIcon columnKey="latest_remark" />
                </th>
                <th className="px-4 py-3.5 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                Array.from({ length: 8 }).map((_, idx) => <SkeletonRow key={idx} />)
              ) : filteredOrders.length > 0 ? (
                filteredOrders.map((order, index) => {
                  const isOverdue = dayjs(order.due_date).isBefore(dayjs(), "day");
                  return (
                    <tr
                      key={order.order_id || index}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="px-4 py-4 align-middle whitespace-nowrap">
                        <div className="font-bold text-slate-900 text-xs sm:text-sm tabular-nums">
                          {order.order_id}
                        </div>
                        {order.quote_number && (
                          <Link
                            href={`/sales-dashboard/quotations/${encodeURIComponent(order.quote_number)}`}
                            style={{ color: "var(--st-accent)" }}
                            className="text-xs font-semibold underline underline-offset-2 hover:opacity-80 mt-0.5 inline-block"
                            title="View Quotation"
                          >
                            {order.quote_number}
                          </Link>
                        )}
                      </td>
                      <td className="px-4 py-4 align-middle max-w-[260px]">
                        <div className="font-bold text-slate-900 text-sm leading-snug">
                          {order.client_name}
                        </div>
                        {order.company_name && (
                          <div className="mt-0.5 text-xs text-slate-500 leading-snug break-words">
                            {order.company_name}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-4 align-middle text-slate-700 text-sm tabular-nums whitespace-nowrap">
                        {order.contact || "—"}
                      </td>
                      <td className="px-4 py-4 align-middle text-slate-700 text-sm whitespace-nowrap">
                        {order.created_by || "—"}
                      </td>
                      <td className="px-4 py-4 align-middle text-right font-medium tabular-nums whitespace-nowrap text-slate-800">
                        {formatInr(order.total_amount)}
                      </td>
                      <td className="px-4 py-4 align-middle text-right font-medium tabular-nums whitespace-nowrap text-emerald-700">
                        {formatInr(order.paid_amount)}
                      </td>
                      <td className="px-4 py-4 align-middle text-right font-bold tabular-nums whitespace-nowrap text-red-700">
                        {formatInr(order.remaining_amount)}
                      </td>
                      <td className="px-4 py-4 align-middle text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold tabular-nums ${
                            isOverdue
                              ? "bg-rose-50 text-rose-700 border border-rose-200/70"
                              : "bg-amber-50 text-amber-800 border border-amber-200/70"
                          }`}
                        >
                          {isOverdue && <span aria-hidden>⚠</span>}
                          {dayjs(order.due_date).format("DD-MM-YYYY")}
                        </span>
                      </td>
                      <td className="px-4 py-4 align-middle text-center">
                        {order.latest_deduction ? (
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                              order.latest_deduction === "LD"
                                ? "bg-blue-50 text-blue-700 border border-blue-200"
                                : order.latest_deduction === "SD"
                                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                  : order.latest_deduction === "TDS"
                                    ? "bg-purple-50 text-purple-700 border border-purple-200"
                                    : "bg-slate-100 text-slate-700 border border-slate-200"
                            }`}
                          >
                            {order.latest_deduction}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-4 align-middle text-center text-slate-700 text-xs sm:text-sm whitespace-nowrap tabular-nums">
                        {order.next_followup_date
                          ? dayjs(order.next_followup_date).format("DD-MM-YYYY hh:mm A")
                          : "—"}
                      </td>
                      <td className="px-4 py-4 align-middle text-sm text-slate-700 max-w-[200px]">
                        {order.latest_remark ? (
                          <div
                            className="line-clamp-2 hover:line-clamp-none cursor-help"
                            title={order.latest_remark}
                          >
                            {order.latest_remark}
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-4 align-middle">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedOrder(order);
                              setFollowupModalOpen(true);
                            }}
                            className="sales-theme-btn rounded-lg px-4 py-2 text-xs font-bold shadow-xs transition cursor-pointer whitespace-nowrap"
                          >
                            Followup
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedOrder(order);
                              setHistoryModalOpen(true);
                            }}
                            title="Followup History"
                            aria-label="Followup History"
                            className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition cursor-pointer"
                          >
                            <History size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td
                    colSpan={12}
                    className="px-6 py-10 text-center text-sm text-slate-500"
                  >
                    No pending payments found
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <FollowupModal
        open={followupModalOpen}
        onClose={() => {
          setFollowupModalOpen(false);
          setSelectedOrder(null);
        }}
        order={selectedOrder}
        onSaved={() => {
          setFollowupModalOpen(false);
          setSelectedOrder(null);
          fetchReport();
        }}
      />

      <HistoryModal
        open={historyModalOpen}
        onClose={() => {
          setHistoryModalOpen(false);
          setSelectedOrder(null);
        }}
        order={selectedOrder}
      />
    </div>
  );
}

function FollowupModal({ open, onClose, order, onSaved }) {
  const [followedDate, setFollowedDate] = useState("");
  const [communicationMode, setCommunicationMode] = useState("Call");
  const [nextFollowupDate, setNextFollowupDate] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFollowedDate(dayjs().format("YYYY-MM-DDTHH:mm"));
    setCommunicationMode("Call");
    setNextFollowupDate("");
    setNotes("");
  }, [open, order?.order_id]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-xl rounded-lg bg-white shadow-xl">
        <div className="flex items-center justify-between border-b px-5 py-4">
          <div>
            <div className="text-lg font-bold text-gray-900">Add Followup</div>
            <div className="text-xs text-gray-600">
              {order?.order_id ? `Order: ${order.order_id}` : ""}
              {order?.client_name ? ` | ${order.client_name}` : ""}
              {order?.company_name ? ` | ${order.company_name}` : ""}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-700"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-4 px-5 py-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="flex flex-col">
              <label className="mb-1 text-xs font-semibold text-gray-700">
                Followed Date
              </label>
              <input
                type="datetime-local"
                value={followedDate}
                readOnly
                className="rounded-lg border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="flex flex-col">
              <label className="mb-1 text-xs font-semibold text-gray-700">
                Communication Mode
              </label>
              <select
                value={communicationMode}
                onChange={(e) => setCommunicationMode(e.target.value)}
                className="rounded-lg border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="Call">Call</option>
                <option value="WhatsApp">WhatsApp</option>
                <option value="Email">Email</option>
                <option value="Visit">Visit</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="flex flex-col">
              <label className="mb-1 text-xs font-semibold text-gray-700">
                Next Followup Date
              </label>
              <input
                type="datetime-local"
                value={nextFollowupDate}
                onChange={(e) => setNextFollowupDate(e.target.value)}
                className="rounded-lg border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="flex flex-col">
              <label className="mb-1 text-xs font-semibold text-gray-700">
                Pending Amount
              </label>
              <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm font-semibold text-red-600">
                ₹{Number(order?.remaining_amount || 0).toFixed(2)}
              </div>
            </div>
          </div>

          <div className="flex flex-col">
            <label className="mb-1 text-xs font-semibold text-gray-700">Notes</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={4}
              className="resize-none rounded-lg border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Call details / customer response / payment plan..."
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-gray-200 px-4 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-300"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={async () => {
              if (!order?.order_id) return;
              if (!notes.trim()) {
                alert("Notes required");
                return;
              }
              try {
                setSubmitting(true);
                const res = await fetch("/api/reports/payment-pending/followups", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    order_id: order.order_id,
                    customer_id: order.customer_id || null,
                    client_name: order.client_name || null,
                    company_name: order.company_name || null,
                    contact: order.contact || null,
                    followed_date: followedDate || null,
                    communication_mode: communicationMode || null,
                    next_followup_date: nextFollowupDate || null,
                    notes: notes.trim(),
                  }),
                });

                const data = await res.json();
                if (!res.ok || !data?.success) {
                  throw new Error(data?.error || "Failed to save followup");
                }

                alert("Followup saved");
                onSaved?.();
              } catch (e) {
                alert(e?.message || "Failed to save followup");
              } finally {
                setSubmitting(false);
              }
            }}
            className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? <Loader2 size={16} className="animate-spin" /> : <PhoneCall size={16} />}
            Save
          </button>
        </div>
      </div>
    </div>
  );
}

function HistoryModal({ open, onClose, order }) {
  const [loading, setLoading] = useState(false);
  const [followups, setFollowups] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || !order?.order_id) return;
    let cancelled = false;

    async function run() {
      try {
        setError("");
        setLoading(true);
        const res = await fetch(
          `/api/reports/payment-pending/followups?order_id=${encodeURIComponent(order.order_id)}`,
        );
        const data = await res.json();
        if (!res.ok || !data?.success) {
          throw new Error(data?.error || "Failed to fetch history");
        }
        if (cancelled) return;
        setFollowups(data.followups || []);
      } catch (e) {
        if (cancelled) return;
        setError(e?.message || "Failed to fetch history");
        setFollowups([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    run();

    return () => {
      cancelled = true;
    };
  }, [open, order?.order_id]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-2xl rounded-lg bg-white shadow-xl">
        <div className="flex items-center justify-between border-b px-5 py-4">
          <div>
            <div className="text-lg font-bold text-gray-900">Followup History</div>
            <div className="text-xs text-gray-600">
              {order?.order_id ? `Order: ${order.order_id}` : ""}
              {order?.client_name ? ` | ${order.client_name}` : ""}
              {order?.company_name ? ` | ${order.company_name}` : ""}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-700"
          >
            <X size={18} />
          </button>
        </div>

        <div className="max-h-[70vh] overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-gray-700">
              <Loader2 size={18} className="animate-spin" />
              Loading...
            </div>
          ) : error ? (
            <div className="rounded-md bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
          ) : followups.length === 0 ? (
            <div className="rounded-md bg-gray-50 px-4 py-8 text-center text-sm text-gray-600">
              No followups yet
            </div>
          ) : (
            <div className="space-y-3">
              {followups.map((f) => (
                <div key={f.id} className="rounded-md border border-gray-200 p-4">
                  <div className="flex flex-col gap-1 md:flex-row md:items-center md:justify-between">
                    <div className="text-sm font-semibold text-gray-900">
                      {f.created_by || "Unknown"}
                    </div>
                    <div className="text-xs text-gray-600">
                      {f.created_at ? dayjs(f.created_at).format("DD-MM-YYYY hh:mm A") : ""}
                    </div>
                  </div>
                  <div className="mt-2 text-sm text-gray-800 whitespace-pre-wrap">{f.notes}</div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {f.followed_date && (
                      <div className="inline-flex items-center rounded-full bg-green-50 px-3 py-1 text-xs font-semibold text-green-800">
                        Followed: {dayjs(f.followed_date).format("DD-MM-YYYY hh:mm A")}
                      </div>
                    )}
                    {f.communication_mode && (
                      <div className="inline-flex items-center rounded-full bg-purple-50 px-3 py-1 text-xs font-semibold text-purple-800">
                        Mode: {String(f.communication_mode)}
                      </div>
                    )}
                    {f.next_followup_date && (
                      <div className="inline-flex items-center rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800">
                        Next: {dayjs(f.next_followup_date).format("DD-MM-YYYY hh:mm A")}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end border-t px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-gray-200 px-4 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-300"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
