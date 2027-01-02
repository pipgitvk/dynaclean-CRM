"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import {
  filterCustomerPaymentBehaviorOrders,
  sortCustomerPaymentBehaviorOrders,
} from "@/lib/filterCustomerPaymentBehaviorOrders";
import ManualFilterSearchButton, {
  MANUAL_FILTER_HINT,
} from "@/components/ui/ManualFilterSearchButton";
import PaymentBehaviorBadge from "@/components/reports/PaymentBehaviorBadge";
import { getPaymentBehaviorLabel } from "@/lib/customerPaymentBehaviorLabels";
import TypeableDateFilterInput from "@/components/ui/TypeableDateFilterInput";
import {
  buildCustomerPaymentBehaviorReportUrl,
  getDefaultCustomerPaymentBehaviorDateRange,
} from "@/lib/customerPaymentBehaviorReportFetch";
import dayjs from "dayjs";
import { Download, Search, Calendar, DollarSign, AlertTriangle, ChevronLeft, ChevronRight, ArrowUp, ArrowDown, PhoneCall, History, X, Loader2 } from "lucide-react";

export default function CustomerPaymentBehaviorReport() {
    const defaultRange = getDefaultCustomerPaymentBehaviorDateRange();
    const [from, setFrom] = useState(defaultRange.from);
    const [to, setTo] = useState(defaultRange.to);
    const [filterEmployee, setFilterEmployee] = useState("");
    const [employeeOptions, setEmployeeOptions] = useState([]);
    const [orders, setOrders] = useState([]);
    const [paginatedOrders, setPaginatedOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState("");
    const [appliedSearchQuery, setAppliedSearchQuery] = useState("");
    const [userRole, setUserRole] = useState("");
    const [summary, setSummary] = useState({});
    const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
    const [filterStatus, setFilterStatus] = useState('all');
    const [appliedFilterStatus, setAppliedFilterStatus] = useState('all');
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 20;
    const [followupModalOpen, setFollowupModalOpen] = useState(false);
    const [historyModalOpen, setHistoryModalOpen] = useState(false);
    const [selectedOrder, setSelectedOrder] = useState(null);

    const fetchReport = async (opts = {}) => {
        try {
            setLoading(true);
            const url = buildCustomerPaymentBehaviorReportUrl({
                from: opts.from ?? from,
                to: opts.to ?? to,
                employee: opts.employee ?? filterEmployee,
            });
            const res = await fetch(url);
            const data = await res.json();

            if (data.success) {
                setOrders(data.orders || []);
                setUserRole(data.userRole || "");
                setSummary(data.summary || {});
                setEmployeeOptions(Array.isArray(data.employees) ? data.employees : []);
            } else {
                alert(data.error || "Failed to fetch report");
            }
        } catch (error) {
            console.error("Error fetching report:", error);
            alert("Failed to fetch customer payment behavior report");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchReport();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handleApplySearch = useCallback(() => {
        setAppliedSearchQuery(searchQuery);
        setAppliedFilterStatus(filterStatus);
        setCurrentPage(1);
        fetchReport({ from, to, employee: filterEmployee });
    }, [searchQuery, filterStatus, from, to, filterEmployee]);

    const filteredOrders = useMemo(() => {
        const filtered = filterCustomerPaymentBehaviorOrders(orders, {
            searchQuery: appliedSearchQuery,
            filterStatus: appliedFilterStatus,
        });
        return sortCustomerPaymentBehaviorOrders(filtered, sortConfig);
    }, [orders, appliedSearchQuery, appliedFilterStatus, sortConfig]);

    useEffect(() => {
        const startIndex = (currentPage - 1) * itemsPerPage;
        const endIndex = startIndex + itemsPerPage;
        setPaginatedOrders(filteredOrders.slice(startIndex, endIndex));
    }, [filteredOrders, currentPage]);

    const totalPages = Math.ceil(filteredOrders.length / itemsPerPage);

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

    const getPaymentBehaviorBadge = (behavior) => (
        <PaymentBehaviorBadge behavior={behavior} />
    );

    const exportToCSV = () => {
        const headers = [
            "Order ID", "Customer Name", "Company", "Contact", "Employee",
            "Total Amount", "Paid Amount", "Remaining Amount",
            "Due Date", "Payment Date", "Days Overdue", "Payment Behavior"
        ];

        const csvData = filteredOrders.map(order => [
            order.order_id,
            order.client_name,
            order.company_name,
            order.contact,
            order.created_by,
            order.total_amount.toFixed(2),
            order.paid_amount.toFixed(2),
            order.remaining_amount.toFixed(2),
            order.due_date ? dayjs(order.due_date).format("DD-MM-YYYY") : "N/A",
            order.payment_date ? dayjs(order.payment_date).format("DD-MM-YYYY") : "N/A",
            order.days_overdue,
            getPaymentBehaviorLabel(order.payment_behavior)
        ]);

        const csvContent = [
            headers.join(","),
            ...csvData.map(row => row.map(cell => `"${cell}"`).join(","))
        ].join("\n");

        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = `customer-payment-behavior-${dayjs().format("YYYY-MM-DD")}.csv`;
        link.click();
    };

    const MobileCard = ({ order }) => (
        <div className="bg-white border border-gray-200 rounded-lg p-4 mb-3 shadow-sm hover:shadow-md transition-shadow">
            <div className="flex justify-between items-start mb-3">
                <div>
                    <Link
                        href={`/sales-dashboard/order/${encodeURIComponent(order.order_id)}`}
                        className="font-bold text-blue-700 hover:text-blue-900 hover:underline text-lg inline-block"
                    >
                        {order.order_id}
                    </Link>
                    {order.quote_number && (
                        <div className="mt-0.5">
                            <Link
                                href={`/sales-dashboard/quotations/${encodeURIComponent(order.quote_number)}`}
                                className="text-xs font-medium text-blue-600 hover:text-blue-800 hover:underline"
                            >
                                {order.quote_number}
                            </Link>
                        </div>
                    )}
                    <p className="text-sm text-gray-600">{order.client_name}</p>
                    <p className="text-xs text-gray-500">{order.company_name}</p>
                </div>
                <div>
                    {getPaymentBehaviorBadge(order.payment_behavior)}
                </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                    <p className="text-gray-500 text-xs">Contact</p>
                    <p className="font-medium text-gray-800">{order.contact}</p>
                </div>
                <div>
                    <p className="text-gray-500 text-xs">Employee</p>
                    <p className="font-medium text-gray-800">{order.created_by}</p>
                </div>
                <div>
                    <p className="text-gray-500 text-xs">Total Amount</p>
                    <p className="font-bold text-gray-800">₹{order.total_amount.toFixed(2)}</p>
                </div>
                <div>
                    <p className="text-gray-500 text-xs">Paid Amount</p>
                    <p className="font-bold text-green-600">₹{order.paid_amount.toFixed(2)}</p>
                </div>
                <div>
                    <p className="text-gray-500 text-xs">Remaining</p>
                    <p className="font-bold text-red-600">₹{order.remaining_amount.toFixed(2)}</p>
                </div>
                <div>
                    <p className="text-gray-500 text-xs">Days Overdue</p>
                    <p className="font-bold text-red-600">{order.days_overdue > 0 ? order.days_overdue : '-'}</p>
                </div>
                <div>
                    <p className="text-gray-500 text-xs">Due Date</p>
                    <p className="font-medium text-gray-800">
                        {order.due_date ? dayjs(order.due_date).format("DD-MM-YYYY") : "N/A"}
                    </p>
                </div>
                <div>
                    <p className="text-gray-500 text-xs">Payment Date</p>
                    <p className="font-medium text-gray-800">
                        {order.payment_date ? dayjs(order.payment_date).format("DD-MM-YYYY") : "N/A"}
                    </p>
                </div>
            </div>
            <div className="mt-3 pt-3 border-t border-gray-100 flex items-center gap-2">
                <button
                    type="button"
                    onClick={() => {
                        setSelectedOrder(order);
                        setFollowupModalOpen(true);
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                >
                    <PhoneCall size={14} />
                    Followup
                </button>
                <button
                    type="button"
                    onClick={() => {
                        setSelectedOrder(order);
                        setHistoryModalOpen(true);
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md bg-gray-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-gray-800 cursor-pointer"
                >
                    <History size={14} />
                    History
                </button>
            </div>
        </div>
    );

    return (
        <div className="w-full max-w-full p-3 md:p-6 overflow-hidden">
            <div className="mb-4 md:mb-6">
                <h1 className="text-2xl md:text-3xl font-bold text-gray-800 mb-2">Customer Payment Behavior Analysis</h1>
                <p className="text-sm md:text-base text-gray-600">
                    Track customer payment patterns and identify late or missing payments
                    {userRole === "SALES" && " (Your orders only)"}
                </p>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 mb-4 md:mb-6">
                <div className="bg-white rounded-lg shadow p-3 md:p-4 border-l-4 border-blue-500">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-xs md:text-sm text-gray-600">Total Orders</p>
                            <p className="text-xl md:text-2xl font-bold text-gray-800">{summary.total_orders || 0}</p>
                        </div>
                        <div className="bg-blue-100 p-2 md:p-3 rounded-full">
                            <Calendar className="text-blue-600" size={20} />
                        </div>
                    </div>
                </div>

                <div className="bg-white rounded-lg shadow p-3 md:p-4 border-l-4 border-red-500">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-xs md:text-sm text-gray-600">Overdue</p>
                            <p className="text-lg md:text-2xl font-bold text-red-600">₹{(summary.total_overdue_amount || 0).toFixed(0)}</p>
                        </div>
                        <div className="bg-red-100 p-2 md:p-3 rounded-full">
                            <DollarSign className="text-red-600" size={20} />
                        </div>
                    </div>
                </div>

                <div className="bg-white rounded-lg shadow p-3 md:p-4 border-l-4 border-yellow-500">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-xs md:text-sm text-gray-600">Overdue Cleared</p>
                            <p className="text-xl md:text-2xl font-bold text-yellow-600">{summary.late_payments_count || 0}</p>
                        </div>
                        <div className="bg-yellow-100 p-2 md:p-3 rounded-full">
                            <AlertTriangle className="text-yellow-600" size={20} />
                        </div>
                    </div>
                </div>

                <div className="bg-white rounded-lg shadow p-3 md:p-4 border-l-4 border-orange-500">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-xs md:text-sm text-gray-600">Overdue (count)</p>
                            <p className="text-xl md:text-2xl font-bold text-orange-600">{summary.missing_payments_count || 0}</p>
                        </div>
                        <div className="bg-orange-100 p-2 md:p-3 rounded-full">
                            <AlertTriangle className="text-orange-600" size={20} />
                        </div>
                    </div>
                </div>
            </div>

            {/* Filters and Actions */}
            <div className="bg-white rounded-lg shadow p-3 md:p-4 mb-4 space-y-2">
                <div className="flex flex-wrap lg:flex-nowrap items-end gap-2.5">
                    <div className="min-w-[130px] flex-1 lg:flex-none lg:w-36">
                        <label className="text-xs font-medium text-gray-600 block mb-1">From date</label>
                        <TypeableDateFilterInput
                            value={from}
                            onChange={setFrom}
                            className="w-full h-10 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                    </div>
                    <div className="min-w-[130px] flex-1 lg:flex-none lg:w-36">
                        <label className="text-xs font-medium text-gray-600 block mb-1">To date</label>
                        <TypeableDateFilterInput
                            value={to}
                            onChange={setTo}
                            className="w-full h-10 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                    </div>
                    {String(userRole).toUpperCase() !== "SALES" && (
                        <div className="min-w-[140px] flex-1 lg:flex-none lg:w-44">
                            <label className="text-xs font-medium text-gray-600 block mb-1">Employee</label>
                            <select
                                value={filterEmployee}
                                onChange={(e) => setFilterEmployee(e.target.value)}
                                className="w-full h-10 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                            >
                                <option value="">All employees</option>
                                {employeeOptions.map((name) => (
                                    <option key={name} value={name}>
                                        {name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}
                    <div className="relative flex-1 min-w-[200px]">
                        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={16} />
                        <input
                            type="text"
                            placeholder="Search orders..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                    e.preventDefault();
                                    handleApplySearch();
                                }
                            }}
                            className="w-full h-10 pl-9 pr-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                    </div>

                    <select
                        value={filterStatus}
                        onChange={(e) => setFilterStatus(e.target.value)}
                        className="h-10 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white shrink-0"
                    >
                        <option value="all">All Status</option>
                        <option value="pending">Payment Awaited</option>
                        <option value="on_time">On Time Paid</option>
                        <option value="missing">Overdue</option>
                        <option value="late">Overdue Cleared</option>
                    </select>

                    <div className="flex gap-2 items-center shrink-0">
                        <ManualFilterSearchButton onClick={handleApplySearch} />

                        <button
                            onClick={exportToCSV}
                            className="flex items-center gap-2 h-10 bg-green-600 hover:bg-green-700 text-white px-3 md:px-4 rounded-lg transition-colors text-sm whitespace-nowrap"
                        >
                            <Download size={16} />
                            <span className="hidden md:inline">Export CSV</span>
                        </button>
                    </div>
                </div>
                <p className="text-xs text-gray-500">{MANUAL_FILTER_HINT}</p>
            </div>

            {/* Mobile Card View */}
            <div className="block md:hidden">
                {loading ? (
                    <div className="space-y-3">
                        {Array.from({ length: 5 }).map((_, idx) => (
                            <div key={idx} className="bg-white border border-gray-200 rounded-lg p-4 animate-pulse">
                                <div className="h-4 bg-gray-300 rounded w-32 mb-2"></div>
                                <div className="h-3 bg-gray-300 rounded w-48 mb-4"></div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="h-10 bg-gray-300 rounded"></div>
                                    <div className="h-10 bg-gray-300 rounded"></div>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : paginatedOrders.length > 0 ? (
                    <div>
                        {paginatedOrders.map((order, index) => (
                            <MobileCard key={index} order={order} />
                        ))}
                    </div>
                ) : (
                    <div className="bg-white rounded-lg shadow p-8 text-center text-gray-500">
                        No orders found
                    </div>
                )}
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block bg-white rounded-lg shadow overflow-hidden">
                <div className="overflow-x-auto" style={{ maxHeight: 'calc(100vh - 420px)', minHeight: '600px' }}>
                    <table className="w-full text-sm">
                        <thead className="bg-gray-800 text-white sticky top-0 z-10">
                            <tr>
                                <th
                                    className="px-4 py-3 text-left font-semibold cursor-pointer hover:bg-gray-700 transition-colors"
                                    onClick={() => handleSort('order_id')}
                                >
                                    Order ID <SortIcon columnKey="order_id" />
                                </th>
                                <th
                                    className="px-4 py-3 text-left font-semibold cursor-pointer hover:bg-gray-700 transition-colors"
                                    onClick={() => handleSort('client_name')}
                                >
                                    Customer <SortIcon columnKey="client_name" />
                                </th>
                                <th
                                    className="px-4 py-3 text-left font-semibold cursor-pointer hover:bg-gray-700 transition-colors"
                                    onClick={() => handleSort('contact')}
                                >
                                    Contact <SortIcon columnKey="contact" />
                                </th>
                                <th
                                    className="px-4 py-3 text-left font-semibold cursor-pointer hover:bg-gray-700 transition-colors"
                                    onClick={() => handleSort('created_by')}
                                >
                                    Employee <SortIcon columnKey="created_by" />
                                </th>
                                <th
                                    className="px-4 py-3 text-right font-semibold cursor-pointer hover:bg-gray-700 transition-colors"
                                    onClick={() => handleSort('total_amount')}
                                >
                                    Total <SortIcon columnKey="total_amount" />
                                </th>
                                <th
                                    className="px-4 py-3 text-right font-semibold cursor-pointer hover:bg-gray-700 transition-colors"
                                    onClick={() => handleSort('paid_amount')}
                                >
                                    Paid <SortIcon columnKey="paid_amount" />
                                </th>
                                <th
                                    className="px-4 py-3 text-right font-semibold cursor-pointer hover:bg-gray-700 transition-colors"
                                    onClick={() => handleSort('remaining_amount')}
                                >
                                    Remaining <SortIcon columnKey="remaining_amount" />
                                </th>
                                <th
                                    className="px-4 py-3 text-center font-semibold cursor-pointer hover:bg-gray-700 transition-colors"
                                    onClick={() => handleSort('due_date')}
                                >
                                    Due Date <SortIcon columnKey="due_date" />
                                </th>
                                <th
                                    className="px-4 py-3 text-center font-semibold cursor-pointer hover:bg-gray-700 transition-colors"
                                    onClick={() => handleSort('payment_date')}
                                >
                                    Payment Date <SortIcon columnKey="payment_date" />
                                </th>
                                <th
                                    className="px-4 py-3 text-center font-semibold cursor-pointer hover:bg-gray-700 transition-colors"
                                    onClick={() => handleSort('days_overdue')}
                                >
                                    Days <SortIcon columnKey="days_overdue" />
                                </th>
                                <th className="px-4 py-3 text-center font-semibold">
                                    Status
                                </th>
                                <th className="px-4 py-3 text-center font-semibold">
                                    Actions
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                            {loading ? (
                                Array.from({ length: 10 }).map((_, idx) => (
                                    <tr key={idx} className="animate-pulse">
                                        {Array.from({ length: 12 }).map((_, cellIdx) => (
                                            <td key={cellIdx} className="px-4 py-3">
                                                <div className="h-4 bg-gray-300 rounded"></div>
                                            </td>
                                        ))}
                                    </tr>
                                ))
                            ) : paginatedOrders.length > 0 ? (
                                paginatedOrders.map((order, index) => (
                                    <tr key={index} className="hover:bg-gray-50 transition-colors">
                                        <td className="px-4 py-3 font-medium whitespace-nowrap">
                                            <div>
                                                <Link
                                                    href={`/sales-dashboard/order/${encodeURIComponent(order.order_id)}`}
                                                    className="font-semibold text-blue-700 hover:text-blue-900 hover:underline"
                                                >
                                                    {order.order_id}
                                                </Link>
                                            </div>
                                            {order.quote_number && (
                                                <Link
                                                    href={`/sales-dashboard/quotations/${encodeURIComponent(order.quote_number)}`}
                                                    className="text-[11px] font-medium text-blue-600 hover:text-blue-800 hover:underline mt-0.5 inline-block"
                                                    title="View Quotation"
                                                >
                                                    {order.quote_number}
                                                </Link>
                                            )}
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="text-xs">
                                                <div className="font-semibold text-gray-800">{order.client_name}</div>
                                                <div className="text-gray-600">{order.company_name}</div>
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 text-gray-700">{order.contact}</td>
                                        <td className="px-4 py-3 text-gray-700">{order.created_by}</td>
                                        <td className="px-4 py-3 text-right font-medium text-gray-800">
                                            ₹{order.total_amount.toFixed(2)}
                                        </td>
                                        <td className="px-4 py-3 text-right text-green-600">
                                            ₹{order.paid_amount.toFixed(2)}
                                        </td>
                                        <td className="px-4 py-3 text-right font-semibold text-red-600">
                                            ₹{order.remaining_amount.toFixed(2)}
                                        </td>
                                        <td className="px-4 py-3 text-center text-gray-700">
                                            {order.due_date ? dayjs(order.due_date).format("DD-MM-YYYY") : "N/A"}
                                        </td>
                                        <td className="px-4 py-3 text-center text-gray-700">
                                            {order.payment_date ? dayjs(order.payment_date).format("DD-MM-YYYY") : "N/A"}
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            {order.days_overdue > 0 ? (
                                                <span className="text-red-600 font-semibold">{order.days_overdue}</span>
                                            ) : (
                                                <span className="text-gray-500">-</span>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            {getPaymentBehaviorBadge(order.payment_behavior)}
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="flex items-center justify-center gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setSelectedOrder(order);
                                                        setFollowupModalOpen(true);
                                                    }}
                                                    title="Followup"
                                                    aria-label="Followup"
                                                    className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-blue-600 text-white hover:bg-blue-700 transition cursor-pointer"
                                                >
                                                    <PhoneCall size={15} />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setSelectedOrder(order);
                                                        setHistoryModalOpen(true);
                                                    }}
                                                    title="History"
                                                    aria-label="History"
                                                    className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-gray-700 text-white hover:bg-gray-800 transition cursor-pointer"
                                                >
                                                    <History size={15} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan={12} className="px-6 py-8 text-center text-gray-500">
                                        No orders found
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Pagination */}
            {filteredOrders.length > 0 && (
                <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3 md:p-4 rounded-lg shadow">
                    <div className="text-sm text-gray-600">
                        Showing {((currentPage - 1) * itemsPerPage) + 1} to {Math.min(currentPage * itemsPerPage, filteredOrders.length)} of {filteredOrders.length} entries
                    </div>
                    <div className="flex gap-2">
                        <button
                            onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                            disabled={currentPage === 1}
                            className="px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1 text-sm"
                        >
                            <ChevronLeft size={16} />
                            <span className="hidden sm:inline">Previous</span>
                        </button>

                        <div className="flex gap-1">
                            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                                let pageNum;
                                if (totalPages <= 5) {
                                    pageNum = i + 1;
                                } else if (currentPage <= 3) {
                                    pageNum = i + 1;
                                } else if (currentPage >= totalPages - 2) {
                                    pageNum = totalPages - 4 + i;
                                } else {
                                    pageNum = currentPage - 2 + i;
                                }

                                return (
                                    <button
                                        key={pageNum}
                                        onClick={() => setCurrentPage(pageNum)}
                                        className={`px-3 py-2 border rounded-lg text-sm ${currentPage === pageNum
                                            ? 'bg-blue-600 text-white border-blue-600'
                                            : 'border-gray-300 hover:bg-gray-50'
                                            }`}
                                    >
                                        {pageNum}
                                    </button>
                                );
                            })}
                        </div>

                        <button
                            onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                            disabled={currentPage === totalPages}
                            className="px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1 text-sm"
                        >
                            <span className="hidden sm:inline">Next</span>
                            <ChevronRight size={16} />
                        </button>
                    </div>
                </div>
            )}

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
                        className="rounded-md p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-700 cursor-pointer"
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
                        className="rounded-md bg-gray-200 px-4 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-300 cursor-pointer"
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
                        className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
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
                        className="rounded-md p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-700 cursor-pointer"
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
                        className="rounded-md bg-gray-200 px-4 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-300 cursor-pointer"
                    >
                        Close
                    </button>
                </div>
            </div>
        </div>
    );
}
