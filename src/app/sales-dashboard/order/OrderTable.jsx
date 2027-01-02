"use client";
import TypeableDateFilterInput from "@/components/ui/TypeableDateFilterInput";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  FileText,
  UploadCloud,
  FileCheck,
  ClipboardList,
  Search,
  CheckCircle,
  XCircle,
  MoreVertical,
  Truck,
  Pencil,
} from "lucide-react";
import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import dayjs from "dayjs";
import {
  buildOrderPaymentRows,
  sumOrderPaymentAmounts,
} from "@/lib/orderPaymentHistory";
import {
  OrderListSearchInput,
  OrderListSearchApplyButton,
} from "@/components/orders/OrderListSearchFilterControls";
import {
  getOrderTableDefaultDateFrom,
  getOrderTableDefaultDateTo,
} from "@/lib/orderTableDateDefaults";
import { deriveOrderListPaymentStatus } from "@/lib/paymentOrderStatus";
import AccountantReportActionLinks from "@/components/orders/AccountantReportActionLinks";
import ViewPaymentButton, {
  orderHasViewablePayment,
} from "@/components/orders/ViewPaymentButton";
import ReturnInitiateMenuItem from "@/components/orders/ReturnInitiateMenuItem";
import ViewCreditNoteMenuLink from "@/components/orders/ViewCreditNoteMenuLink";
import AccountantReturnViewMenuItems from "@/components/orders/AccountantReturnViewMenuItems";
import { isAccountantOnlyMenuRole } from "@/lib/roleKeyUtils";
import { isSalesRole } from "@/lib/isSalesRole";

import DeleteButton from "@/components/accounts/DeleteButton";
import {
  canEditRejectedOrder,
  orderEditPath,
} from "@/lib/orderRejectedResubmit";
import DispatchStatusPhotoStrip from "@/components/orders/DispatchStatusPhotoStrip";

// 👻 A sleek skeleton loader for a modern feel
const SkeletonLoader = () => (
  <div className="animate-pulse space-y-4">
    {/* Search bar and filter skeleton */}
    <div className="h-10 bg-gray-200 rounded-lg w-full mb-6"></div>

    {/* Desktop table skeleton */}
    <div className="hidden lg:block overflow-x-auto">
      <div className="bg-gray-200 h-12 rounded-t-lg"></div>
      <div className="border border-gray-200 rounded-b-lg p-4 space-y-2">
        {[...Array(5)].map((_, i) => (
          <div key={i} className="h-10 bg-gray-200 rounded-lg"></div>
        ))}
      </div>
    </div>

    {/* Mobile card skeleton */}
    <div className="lg:hidden space-y-4">
      {[...Array(3)].map((_, i) => (
        <div
          key={i}
          className="bg-gray-100 border rounded-xl shadow-sm p-4 space-y-2"
        >
          <div className="h-6 bg-gray-200 w-3/4 rounded"></div>
          <div className="h-4 bg-gray-200 w-1/2 rounded"></div>
          <div className="h-4 bg-gray-200 w-2/3 rounded"></div>
        </div>
      ))}
    </div>
  </div>
);

export default function OrderTable({
  orders: initialOrders,
  userRole,
  username = "",
  salesThemeView = false,
}) {
  const [orders, setOrders] = useState(initialOrders ?? []);
  useEffect(() => {
    setOrders(initialOrders ?? []);
  }, [initialOrders]);

  const onOrderPaymentSaved = useCallback((orderId, patch) => {
    setOrders((prev) =>
      prev.map((o) =>
        Number(o.order_id) === Number(orderId) ? { ...o, ...patch } : o,
      ),
    );
  }, []);

  const searchParams = useSearchParams();
  const [searchQuery, setSearchQuery] = useState("");
  const [appliedSearchQuery, setAppliedSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [appliedStatusFilter, setAppliedStatusFilter] = useState("");
  const [dateFrom, setDateFrom] = useState(() => getOrderTableDefaultDateFrom());
  const [appliedDateFrom, setAppliedDateFrom] = useState("");
  const [dateTo, setDateTo] = useState(() => getOrderTableDefaultDateTo());
  const [appliedDateTo, setAppliedDateTo] = useState("");
  const [createdByFilter, setCreatedByFilter] = useState("");
  const [appliedCreatedByFilter, setAppliedCreatedByFilter] = useState("");
  const [hasInvoiceFilter, setHasInvoiceFilter] = useState(false);
  const [appliedHasInvoiceFilter, setAppliedHasInvoiceFilter] = useState(false);

  const handleApplySearch = useCallback(() => {
    setAppliedSearchQuery(searchQuery);
    setAppliedStatusFilter(statusFilter);
    setAppliedDateFrom(dateFrom);
    setAppliedDateTo(dateTo);
    setAppliedCreatedByFilter(createdByFilter);
    setAppliedHasInvoiceFilter(hasInvoiceFilter);
  }, [
    searchQuery,
    statusFilter,
    dateFrom,
    dateTo,
    createdByFilter,
    hasInvoiceFilter,
  ]);
  const [openMenuId, setOpenMenuId] = useState(null); // State to track which menu is open
  // const canShowInstall = ["ADMIN", "SALES", "SERVICE"].includes(userRole);

  useEffect(() => {
    const from = searchParams.get("date_from");
    const to = searchParams.get("date_to");
    if (from) {
      setDateFrom(from);
      setAppliedDateFrom(from);
    }
    if (to) {
      setDateTo(to);
      setAppliedDateTo(to);
    }
    const hasInv = searchParams.get("has_invoice") === "1";
    setHasInvoiceFilter(hasInv);
    setAppliedHasInvoiceFilter(hasInv);
  }, [searchParams]);

  const toggleMenu = (id) => {
    setOpenMenuId(openMenuId === id ? null : id);
  };

  const getStatusText = (order) => {
    // Check for return status first (highest priority)
    if (order.is_returned === 1) {
      return {
        text: "Fully Returned",
        bg: "bg-red-100",
        textCol: "text-red-800",
        icon: <XCircle size={14} className="mr-1" />,
      };
    }
    if (order.is_returned === 2) {
      return {
        text: "Partially Returned",
        bg: "bg-orange-100",
        textCol: "text-orange-800",
        icon: <XCircle size={14} className="mr-1" />,
      };
    }
    if (order.approval_status === "rejected") {
      return {
        text: "Rejected",
        bg: "bg-red-100",
        textCol: "text-red-800",
        icon: <XCircle size={14} className="mr-1" />,
      };
    }
    if (order.is_cancelled) {
      return {
        text: "Canceled",
        bg: "bg-red-100",
        textCol: "text-red-800",
        icon: <XCircle size={14} className="mr-1" />,
      };
    }
    if (order.installation_status) {
      return {
        text: "Installed",
        bg: "bg-green-100",
        textCol: "text-green-800",
        icon: <CheckCircle size={14} className="mr-1" />,
      };
    }
    if (order.delivery_status) {
      return {
        text: "Delivered",
        bg: "bg-orange-100",
        textCol: "text-orange-800",
        icon: <Truck size={14} className="mr-1" />,
      };
    }
    if (order.dispatch_status) {
      return {
        text: "Dispatch Done",
        bg: "bg-violet-100",
        textCol: "text-violet-800",
        icon: <FileText size={14} className="mr-1" />,
      };
    }
    if (order.booking_id) {
      return {
        text: "Booking Done",
        bg: "bg-green-100",
        textCol: "text-green-800",
        icon: <FileCheck size={14} className="mr-1" />,
      };
    }
    if (order.report_file) {
      return {
        text: "Invoice Uploaded",
        bg: "bg-blue-100",
        textCol: "text-blue-800",
        icon: <FileText size={14} className="mr-1" />,
      };
    }
    return {
      text: "Pending Invoice",
      bg: "bg-yellow-100",
      textCol: "text-yellow-800",
      icon: <UploadCloud size={14} className="mr-1" />,
    };
  };

  const getPaymentBadge = (paymentStatusRaw) => {
    const s = (paymentStatusRaw || "").toString().trim().toLowerCase();
    const compact = s.replace(/\s+/g, "");
    // Colors per requirement:
    // pending: white, paid: green, partially paid: yellow, over due: red
    if (compact === "paid") {
      return {
        text: "Paid",
        cls: "bg-green-100 text-green-800 border-green-200",
      };
    }
    if (compact === "partiallypaid") {
      return {
        text: "Partially Paid",
        cls: "bg-yellow-100 text-yellow-800 border-yellow-200",
      };
    }
    if (compact === "overdue" || compact === "overdue") {
      return {
        text: "Over Due",
        cls: "bg-red-100 text-red-800 border-red-200",
      };
    }
    // default pending
    return {
      text: s ? paymentStatusRaw : "Pending",
      cls: "bg-white text-gray-700 border-gray-300",
    };
  };

  // const getInstallationLabel = (installationStatus) => {
  //   const done = Number(installationStatus) === 1;
  //   return done ? { text: "Installed", cls: "text-green-700" } : { text: "Pending", cls: "text-gray-600" };
  // };

  const formatCompanyName = (name) => {
    const text = String(name || "").trim();
    if (!text) return "";
    const words = text.split(/\s+/);
    if (words.length <= 3) return text;
    const first = words.slice(0, 3).join(" ");
    const rest = words.slice(3).join(" ");
    return (
      <span className="inline-block text-left break-words max-w-full">
        {first}
        <br />
        {rest}
      </span>
    );
  };

  const filteredOrders = useMemo(() => {
    if (!orders) return [];

    const lowercasedQuery = appliedSearchQuery.toLowerCase();
    return orders.filter((order) => {
      if (appliedStatusFilter) {
        const orderStatus = getStatusText(order)
          .text.toLowerCase()
          .replace(/\s+/g, "");
        if (orderStatus !== appliedStatusFilter.toLowerCase()) return false;
      }

      if (appliedDateFrom || appliedDateTo) {
        if (!order.created_at) return false;
        const createdKey = new Date(order.created_at).toLocaleDateString(
          "en-CA",
          { timeZone: "Asia/Kolkata" },
        );
        if (appliedDateFrom && createdKey < appliedDateFrom) return false;
        if (appliedDateTo && createdKey > appliedDateTo) return false;
      }

      if (
        appliedCreatedByFilter &&
        order.created_by !== appliedCreatedByFilter
      ) {
        return false;
      }

      if (appliedHasInvoiceFilter) {
        const invoiceNumber = String(order.invoice_number || "").trim();
        if (!invoiceNumber) return false;
      }

      if (order.approval_status === "pending") {
        return false;
      }

      return (
        order.order_id?.toLowerCase().includes(lowercasedQuery) ||
        order.client_name?.toLowerCase().includes(lowercasedQuery) ||
        order.company_name?.toLowerCase().includes(lowercasedQuery) ||
        order.contact?.toLowerCase().includes(lowercasedQuery) ||
        order.state?.toLowerCase().includes(lowercasedQuery)
      );
    });
  }, [
    orders,
    appliedSearchQuery,
    appliedStatusFilter,
    appliedDateFrom,
    appliedDateTo,
    appliedCreatedByFilter,
    appliedHasInvoiceFilter,
  ]);

  if (!orders) {
    return <SkeletonLoader />;
  }

  if (orders.length === 0)
    return <p className="text-gray-600">No orders submitted yet.</p>;

  if (salesThemeView) {
    const getThemedPaymentBadge = (paymentStatusRaw) => {
      const s = (paymentStatusRaw || "").toString().trim().toLowerCase();
      const compact = s.replace(/\s+/g, "");
      if (compact === "paid") {
        return {
          text: "Paid",
          cls: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
        };
      }
      if (compact === "partiallypaid") {
        return {
          text: "Partially Paid",
          cls: "bg-amber-50 text-amber-800 border-amber-200/80",
        };
      }
      if (compact === "overdue") {
        return {
          text: "Over Due",
          cls: "bg-rose-50 text-rose-700 border-rose-200/80",
        };
      }
      return {
        text: s ? paymentStatusRaw : "pending",
        cls: "bg-slate-100 text-slate-700 border-slate-200/80",
      };
    };

    const uniqueCreators = [
      ...new Set(orders?.map((o) => o.created_by).filter(Boolean)),
    ].sort();

    return (
      <div className="sales-orders-page space-y-4">
        {/* Top unified theme header + filter card */}
        <section
          className="rounded-2xl border p-4 sm:p-5 shadow-xs space-y-3"
          style={{
            backgroundColor:
              "color-mix(in srgb, var(--st-accent) 9%, #ffffff)",
            borderColor: "color-mix(in srgb, var(--st-accent) 20%, #e2e8f0)",
          }}
        >
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
              Your Orders
            </h1>
            <div className="flex flex-wrap gap-2">
              <a
                href="/user-dashboard/order/delivery-status"
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs sm:text-sm font-bold text-white shadow-xs transition hover:bg-blue-700"
              >
                📦 Delivery Status
              </a>
              <a
                href="/user-dashboard/estimate-delivery"
                className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-3.5 py-2 text-xs sm:text-sm font-bold text-white shadow-xs transition hover:bg-purple-700"
              >
                ⏱ Estimate Delivery
              </a>
              <a
                href="/user-dashboard/order/new"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs sm:text-sm font-bold text-white shadow-xs transition hover:bg-emerald-700"
              >
                + New Order
              </a>
            </div>
          </div>

          {/* Single-row filter bar */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-[minmax(190px,1.2fr)_minmax(150px,1fr)_minmax(150px,1fr)_minmax(150px,1fr)_minmax(150px,1fr)_auto] lg:items-end">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Search
              </label>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleApplySearch()}
                placeholder="Search by ID, client, company"
                className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-slate-300"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Status
              </label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 outline-none focus:border-slate-300"
              >
                <option value="">All Status</option>
                <option value="pendinginvoice">Pending Invoice</option>
                <option value="invoiceuploaded">Invoice Uploaded</option>
                <option value="bookingdone">Booking Done</option>
                <option value="dispatchdone">Dispatch Done</option>
                <option value="delivered">Delivered</option>
                <option value="installed">Installed</option>
                <option value="rejected">Rejected</option>
                <option value="canceled">Canceled</option>
                <option value="partiallyreturned">Partially Returned</option>
                <option value="fullyreturned">Fully Returned</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                From Date
              </label>
              <TypeableDateFilterInput
                value={dateFrom}
                onChange={setDateFrom}
                className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                To Date
              </label>
              <TypeableDateFilterInput
                value={dateTo}
                onChange={setDateTo}
                className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Created By
              </label>
              <select
                value={createdByFilter}
                onChange={(e) => setCreatedByFilter(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 outline-none focus:border-slate-300"
              >
                <option value="">All Users</option>
                {uniqueCreators.map((user) => (
                  <option key={user} value={user}>
                    {user}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleApplySearch}
              className="sales-theme-btn h-10 rounded-lg px-4 text-sm font-bold shadow-xs transition whitespace-nowrap"
            >
              Search
            </button>
          </div>

          <p className="text-xs font-medium text-slate-500">
            Set filters, then click Search to update the list.
          </p>
        </section>

        {/* Desktop Table Card */}
        <div className="hidden lg:block overflow-x-auto overflow-y-auto max-h-[calc(100vh-210px)] rounded-2xl border border-slate-200/80 bg-white shadow-xs">
          <table className="w-full min-w-[1120px] text-sm">
            <thead className="sticky top-0 z-10 border-b border-slate-200/80 bg-slate-50/90 text-xs font-bold text-slate-600 backdrop-blur-xs">
              <tr>
                <th className="px-3.5 py-3.5 text-center w-10">#</th>
                <th className="px-3.5 py-3.5 text-left whitespace-nowrap">
                  Order ID
                </th>
                <th className="px-3.5 py-3.5 text-left whitespace-nowrap">
                  Created By
                </th>
                <th className="px-3.5 py-3.5 text-left whitespace-nowrap">
                  Order Date
                </th>
                <th className="px-3.5 py-3.5 text-left min-w-[230px]">
                  Company
                </th>
                <th className="px-3.5 py-3.5 text-left min-w-[240px]">Item</th>
                <th className="px-3.5 py-3.5 text-left min-w-[160px]">
                  Status
                </th>
                <th className="px-3.5 py-3.5 text-left whitespace-nowrap">
                  Payment
                </th>
                <th className="px-3.5 py-3.5 text-left whitespace-nowrap">
                  Due Date
                </th>
                <th className="px-3.5 py-3.5 text-left whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredOrders.length > 0 ? (
                filteredOrders.map((r, i) => {
                  const status = getStatusText(r);
                  const pay = getThemedPaymentBadge(
                    deriveOrderListPaymentStatus(r)
                  );
                  const isRejected =
                    String(r.approval_status || "").toLowerCase() ===
                    "rejected";
                  return (
                    <tr
                      key={r.order_id}
                      className="align-middle transition hover:bg-slate-50/60"
                    >
                      <td className="px-3.5 py-4 text-center text-xs font-medium text-slate-500">
                        {i + 1}
                      </td>
                      <td className="px-3.5 py-4 font-extrabold tabular-nums text-slate-900 whitespace-nowrap">
                        {r.order_id}
                      </td>
                      <td className="px-3.5 py-4 text-xs font-medium text-slate-700">
                        {r.created_by}
                      </td>
                      <td className="px-3.5 py-4 text-xs font-medium tabular-nums text-slate-700 whitespace-nowrap">
                        {dayjs(r.created_at).format("DD-MM-YYYY")}
                      </td>
                      <td className="px-3.5 py-4">
                        <div className="space-y-0.5 text-xs">
                          <div className="text-[13px] font-bold text-slate-900 leading-snug">
                            {formatCompanyName(r.company_name) || "—"}
                          </div>
                          <div className="text-slate-600">
                            Client:{" "}
                            <span className="font-medium text-slate-700">
                              {r.client_name || "—"}
                            </span>
                          </div>
                          <div className="text-slate-600 tabular-nums">
                            Contact:{" "}
                            <span className="font-medium text-slate-700">
                              {r.contact || "—"}
                            </span>
                          </div>
                          <div className="text-slate-600">
                            Location:{" "}
                            <span className="font-medium text-slate-700">
                              {r.state || "—"}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="px-3.5 py-4">
                        <div className="space-y-1.5 text-xs">
                          <div className="leading-snug text-slate-700">
                            {r.item_name || "—"}
                          </div>
                          {r.item_code ? (
                            <span className="inline-block rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-800">
                              Modal: {r.item_code}
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-3.5 py-4">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold ${status.bg} ${status.textCol}`}
                          >
                            {status.text}
                          </span>
                          {r.approval_remark ? (
                            <span
                              className={`max-w-[200px] text-[11px] leading-snug line-clamp-4 ${
                                isRejected
                                  ? "text-rose-700 font-medium"
                                  : "text-slate-600 font-medium"
                              }`}
                              title={r.approval_remark}
                            >
                              {r.approval_remark}
                            </span>
                          ) : null}
                          <DispatchStatusPhotoStrip
                            orderId={r.order_id}
                            dispatchStatus={r.dispatch_status}
                            buttonMode
                          />
                        </div>
                      </td>
                      <td className="px-3.5 py-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${pay.cls}`}
                        >
                          {pay.text}
                        </span>
                      </td>
                      <td className="px-3.5 py-4 text-xs font-medium tabular-nums text-slate-700 whitespace-nowrap">
                        {r.duedate
                          ? dayjs(r.duedate).format("DD-MM-YYYY")
                          : "—"}
                      </td>
                      <td className="px-3.5 py-4 whitespace-nowrap">
                        <div className="relative flex items-center gap-2">
                          <RejectedOrderEditButton row={r} username={username} />
                          <ActionButtons
                            r={r}
                            userRole={userRole}
                            isOpen={openMenuId === r.order_id}
                            toggleMenu={() => toggleMenu(r.order_id)}
                            onOrderPaymentSaved={onOrderPaymentSaved}
                            boxedButton
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td
                    colSpan={10}
                    className="px-6 py-10 text-center text-sm text-slate-500"
                  >
                    No orders found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        <div className="lg:hidden space-y-3">
          {filteredOrders.length > 0 ? (
            filteredOrders.map((r, i) => {
              const status = getStatusText(r);
              const pay = getThemedPaymentBadge(
                deriveOrderListPaymentStatus(r)
              );
              return (
                <div
                  key={r.order_id}
                  className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs space-y-2 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-medium text-slate-400">
                        #{i + 1} ·{" "}
                        {dayjs(r.created_at).format("DD-MM-YYYY")}
                      </span>
                      <div className="text-sm font-extrabold tabular-nums text-slate-900">
                        {r.order_id}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${status.bg} ${status.textCol}`}
                      >
                        {status.text}
                      </span>
                      <ActionButtons
                        r={r}
                        userRole={userRole}
                        isOpen={openMenuId === r.order_id}
                        toggleMenu={() => toggleMenu(r.order_id)}
                        onOrderPaymentSaved={onOrderPaymentSaved}
                        boxedButton
                      />
                    </div>
                  </div>
                  <div className="font-bold text-slate-900">
                    {formatCompanyName(r.company_name)}
                  </div>
                  <div className="text-slate-600">
                    Client: {r.client_name} · {r.contact}
                  </div>
                  <div className="text-slate-600">Location: {r.state}</div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${pay.cls}`}
                    >
                      {pay.text}
                    </span>
                    {r.item_code ? (
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                        Modal: {r.item_code}
                      </span>
                    ) : null}
                  </div>
                  {r.approval_remark ? (
                    <div className="text-rose-700 font-medium">
                      {r.approval_remark}
                    </div>
                  ) : null}
                  <div className="pt-1">
                    <RejectedOrderEditButton row={r} username={username} />
                  </div>
                </div>
              );
            })
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              No orders found.
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 🧰 Filters */}
      <div className="flex flex-wrap items-end gap-3">
        <OrderListSearchInput
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          onApply={handleApplySearch}
        />
        <div className="min-w-[140px] flex-1 sm:max-w-[200px]">
          <label className="block text-xs text-gray-600 mb-1">Status</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
          >
            <option value="">All Status</option>
            <option value="pendinginvoice">Pending Invoice</option>
            <option value="invoiceuploaded">Invoice Uploaded</option>
            <option value="bookingdone">Booking Done</option>
            <option value="dispatchdone">Dispatch Done</option>
            <option value="delivered">Delivered</option>
            <option value="installed">Installed</option>
            <option value="rejected">Rejected</option>
            <option value="canceled">Canceled</option>
            <option value="partiallyreturned">Partially Returned</option>
            <option value="fullyreturned">Fully Returned</option>
          </select>
        </div>
        <div className="min-w-[140px] flex-1 sm:max-w-[200px]">
          <label className="block text-xs text-gray-600 mb-1">From Date</label>
          <TypeableDateFilterInput value={dateFrom} onChange={setDateFrom} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"/>
        </div>
        <div className="min-w-[140px] flex-1 sm:max-w-[200px]">
          <label className="block text-xs text-gray-600 mb-1">To Date</label>
          <TypeableDateFilterInput value={dateTo} onChange={setDateTo} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"/>
        </div>
        <div className="min-w-[140px] flex-1 sm:max-w-[200px]">
          <label className="block text-xs text-gray-600 mb-1">Created By</label>
          <select
            value={createdByFilter}
            onChange={(e) => setCreatedByFilter(e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
          >
            <option value="">All Users</option>
            {[...new Set(orders?.map((o) => o.created_by).filter(Boolean))]
              .sort()
              .map((user) => (
                <option key={user} value={user}>
                  {user}
                </option>
              ))}
          </select>
        </div>
        <OrderListSearchApplyButton onApply={handleApplySearch} />
      </div>
      <p className="text-xs text-gray-500">
        Set filters, then click Search to update the list.
      </p>

      {/* 👨‍💼 TABLE VIEW for large screens */}
      <div className="hidden lg:block overflow-x-auto overflow-y-auto max-h-[calc(100vh-160px)] min-h-[calc(100vh-240px)] bg-white rounded-xl shadow-lg">
        <table className="w-full min-w-[1100px] text-sm">
          <thead className="bg-gray-800 text-white sticky top-0 z-10">
            <tr>
              <th className="px-3 py-3 font-semibold text-center">#</th>
              <th className="px-3 py-3 font-semibold text-left">Order ID</th>
              <th className="px-3 py-3 font-semibold text-left">Created By</th>
              <th className="px-3 py-3 font-semibold text-left">Order Date</th>
              <th className="px-3 py-3 font-semibold text-left">Company</th>
              <th className="px-3 py-3 font-semibold text-left">Item</th>
              <th className="px-3 py-3 font-semibold text-center">Status</th>
              <th className="px-3 py-3 font-semibold text-center">Payment</th>
              <th className="px-3 py-3 font-semibold text-center">Due Date</th>
              {/* {canShowInstall && (
                <th className="px-3 py-3 font-semibold text-center">Install</th>
              )} */}
              <th className="px-3 py-3 font-semibold text-center">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {filteredOrders.length > 0 ? (
              filteredOrders.map((r, i) => {
                const status = getStatusText(r);
                const pay = getPaymentBadge(deriveOrderListPaymentStatus(r));
                // const inst = getInstallationLabel(r.installation_status);
                return (
                  <tr
                    key={r.order_id}
                    className="hover:bg-gray-50 text-center transition-colors duration-150"
                  >
                    <td className="px-3 py-3">{i + 1}</td>
                    <td className="px-3 py-3 font-medium text-gray-800">
                      {r.order_id}
                    </td>
                    <td className="px-3 py-3 font-medium text-gray-800">
                      {r.created_by}
                    </td>
                    <td className="px-3 py-3 text-left">
                      {dayjs(r.created_at).format("DD-MM-YYYY")}
                    </td>
                    <td className="px-3 py-3 text-left">
                      <div className="space-y-1 text-xs">
                        <div>
                          <span className="font-semibold">Client:</span>{" "}
                          {r.client_name}
                        </div>
                        <div>
                          <span className="font-semibold">Company:</span>{" "}
                          {formatCompanyName(r.company_name)}
                        </div>
                        <div>
                          <span className="font-semibold">Contact:</span>{" "}
                          {r.contact}
                        </div>
                        <div>
                          <span className="font-semibold">Location:</span>{" "}
                          {r.state}
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-left">
                      <div className="space-y-1 text-xs">
                        <div>
                          <span className="font-semibold">Item:</span> {r.item_name}
                        </div>
                        <div>
                          <span className="font-semibold">Modal:</span> {r.item_code}
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-col items-center gap-1">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${status.bg} ${status.textCol}`}
                        >
                          {status.icon} {status.text}
                        </span>
                        {r.approval_remark && (
                          <span
                            className="text-xs text-gray-600 max-w-[180px] line-clamp-2 block text-left"
                            title={r.approval_remark}
                          >
                            {r.approval_remark}
                          </span>
                        )}
                        <DispatchStatusPhotoStrip
                          orderId={r.order_id}
                          dispatchStatus={r.dispatch_status}
                        />
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${pay.cls}`}
                      >
                        {pay.text}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-center">
                      {dayjs(r.duedate).format("DD-MM-YYYY")}
                    </td>
                    {/* {canShowInstall && (
                      <td className="px-3 py-3">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border bg-white ${inst.cls}`}>
                          {inst.text}
                        </span>
                      </td>
                    )} */}
                    <td className="px-3 py-3 space-x-2 flex items-center justify-center relative">
                      <RejectedOrderEditButton row={r} username={username} />
                      <ActionButtons
                        r={r}
                        userRole={userRole}
                        isOpen={openMenuId === r.order_id}
                        toggleMenu={() => toggleMenu(r.order_id)}
                        onOrderPaymentSaved={onOrderPaymentSaved}
                      />
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={8} className="px-6 py-4 text-center text-gray-500">
                  No orders found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* 📱 CARD VIEW for mobile */}
      <div className="lg:hidden space-y-4">
        {filteredOrders.length > 0 ? (
          filteredOrders.map((r, i) => {
            const status = getStatusText(r);
            return (
              <div
                key={r.order_id}
                className="bg-white border border-gray-200 rounded-xl shadow-md p-4 space-y-2 text-sm"
              >
                <div className="flex justify-between items-center text-gray-500">
                  <span className="text-xs">#{i + 1}</span>
                  <div className="flex items-center">
                    <span className="font-medium text-gray-800 mr-2">
                      {dayjs(r.created_at).format("DD-MM-YYYY")}
                    </span>
                    <div className="flex flex-col items-end gap-1">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${status.bg} ${status.textCol}`}
                      >
                        {status.text}
                      </span>
                      <DispatchStatusPhotoStrip
                        orderId={r.order_id}
                        dispatchStatus={r.dispatch_status}
                      />
                    </div>
                    <span>
                      <ActionButtons
                        r={r}
                        userRole={userRole}
                        isOpen={openMenuId === r.order_id}
                        toggleMenu={() => toggleMenu(r.order_id)}
                        onOrderPaymentSaved={onOrderPaymentSaved}
                      />
                    </span>
                  </div>
                </div>
                <div>
                  <strong>Order Id:</strong> {r.order_id}
                </div>

                <div>
                  <strong>Client:</strong> {r.client_name}
                </div>
                <div className="whitespace-normal break-words max-w-full">
                  <strong>Company:</strong> {formatCompanyName(r.company_name)}
                </div>
                <div>
                  <strong>Contact:</strong> {r.contact}
                </div>
                <div>
                  <strong>Location:</strong> {r.state}
                </div>
                {r.approval_remark && (
                  <div>
                    <strong>Remark:</strong> {r.approval_remark}
                  </div>
                )}
                <div className="pt-2">
                  <RejectedOrderEditButton row={r} username={username} />
                </div>
              </div>
            );
          })
        ) : (
          <p className="text-center text-gray-500">No orders found.</p>
        )}
      </div>
    </div>
  );
}

function RejectedOrderEditButton({ row, username }) {
  if (!canEditRejectedOrder(row, username)) return null;
  return (
    <Link
      href={orderEditPath("sales-dashboard", row.order_id)}
      className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
    >
      <Pencil size={14} aria-hidden />
      Edit & resubmit
    </Link>
  );
}

// 🔘 Modular Action Buttons (used in both views)
function ActionButtons({
  r,
  userRole,
  isOpen,
  toggleMenu,
  onOrderPaymentSaved,
  boxedButton = false,
}) {
  if (r.is_cancelled && String(r.approval_status || "").toLowerCase() !== "rejected") {
    return null;
  }
  if (String(r.approval_status || "").toLowerCase() === "rejected") {
    return null;
  }

  const popRef = useRef(null);
  const role = (userRole || "").toString().trim().toLowerCase();
  const canViewSales =
    isSalesRole(userRole) ||
    [
      "back office",
      "accountant",
      "admin",
      "warehouse incharge",
      "gem portal",
      "team leader",
      "service head",
    ].includes(role) ||
    role.includes("gem");
  const isAdmin = role === "admin";
  const isTeamLeader = role === "team leader";
  const isWarehouse = role === "warehouse incharge";
  const accountantOnlyMenu = isAccountantOnlyMenuRole(userRole);
  const hasBooking =
    r.booking_id !== undefined &&
    r.booking_id !== null &&
    String(r.booking_id).trim() !== "" &&
    String(r.booking_id) !== "0";
  const dispatchStatus = Number(r.dispatch_status);

  useEffect(() => {
    if (!isOpen) return;
    const onClick = (e) => {
      if (!popRef.current) return;
      // Don't close if clicking on a link, button, or inside any modal dialog
      if (
        e.target.closest("a") ||
        e.target.closest("button") ||
        e.target.closest('[role="dialog"]') ||
        e.target.closest(".fixed.inset-0")
      ) {
        return;
      }
      if (!popRef.current.contains(e.target)) {
        toggleMenu();
      }
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("touchstart", onClick);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("touchstart", onClick);
    };
  }, [isOpen, toggleMenu]);

  return (
    <div className="relative inline-block text-left">
      <button
        onClick={toggleMenu}
        className={
          boxedButton
            ? "inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:border-slate-300"
            : "p-2 rounded-full hover:bg-gray-200 transition-colors duration-150"
        }
        title="Show actions"
      >
        <MoreVertical size={18} />
      </button>
      {isOpen && (
        <div
          ref={popRef}
          className="absolute right-0 mt-2 w-56 origin-top-right rounded-lg bg-white shadow-lg ring-1 ring-black/5 z-20 border"
        >
          <div className="py-1 text-sm">
            {accountantOnlyMenu ? (
              <>
                <AccountantReportActionLinks
                  order={r}
                  viewSalesHref={`/sales-dashboard/order/${r.order_id}`}
                  uploadHref={`/user-dashboard/order/upload/${r.order_id}`}
                  viewHref={`/user-dashboard/order/view/${r.order_id}`}
                  onClick={(e) => e.stopPropagation()}
                />
                {hasBooking && (
                  <Link
                    href={`/sales-dashboard/order/view-booking/${r.order_id}`}
                    className="flex items-center gap-2 px-3 py-2 hover:bg-gray-50 text-gray-700"
                    title="View Booking"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <FileCheck size={16} />
                    <span>View Booking</span>
                  </Link>
                )}
                {r.report_file && (
                  <div className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                    <EditPaymentButton order={r} onPaymentSaved={onOrderPaymentSaved} />
                  </div>
                )}
                {hasBooking && dispatchStatus === 1 && (
                  <Link
                    href={`/sales-dashboard/order/dispatch/view/${r.order_id}`}
                    className="flex items-center gap-2 px-3 py-2 hover:bg-gray-50 text-gray-700"
                    title="View Dispatch"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Search size={16} />
                    <span>View Dispatch</span>
                  </Link>
                )}
                {dispatchStatus === 1 &&
                  ![1, 2, 3].includes(Number(r.is_returned || 0)) && (
                    <div
                      className="border-t border-gray-100 mt-1 pt-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <ReturnInitiateMenuItem
                        order={r}
                        orderListPath="/sales-dashboard/order"
                      />
                    </div>
                  )}
                <ViewCreditNoteMenuLink
                  order={r}
                  userRole={userRole}
                  hrefBase="/admin-dashboard"
                  onClick={(e) => e.stopPropagation()}
                />
                <AccountantReturnViewMenuItems
                  order={r}
                  onClick={(e) => e.stopPropagation()}
                />
              </>
            ) : (
              <>
            {canViewSales && (
              <Link
                href={`/sales-dashboard/order/${r.order_id}`}
                className="flex items-center gap-2 px-3 py-2 hover:bg-gray-50 text-gray-700"
                title="View Sales"
                onClick={(e) => e.stopPropagation()}
              >
                <ClipboardList size={16} />
                <span>View Sales</span>
              </Link>
            )}
            {canViewSales && orderHasViewablePayment(r) && (
              <div onClick={(e) => e.stopPropagation()}>
                <ViewPaymentButton order={r} />
              </div>
            )}
            {["admin", "team leader"].includes(role) &&
              (r.report_file ? (
                <Link
                  href={`/user-dashboard/order/view/${r.order_id}`}
                  className="flex items-center gap-2 px-3 py-2 hover:bg-gray-50 text-gray-700"
                  title="View Report"
                  onClick={(e) => e.stopPropagation()}
                >
                  <FileText size={16} />
                  <span>View Report</span>
                </Link>
              ) : (
                <div className="flex items-center">
                  <Link
                    href={`/user-dashboard/order/upload/${r.order_id}`}
                    className="flex-1 flex items-center gap-2 px-3 py-2 hover:bg-gray-50 text-yellow-700"
                    title="Upload Report"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <UploadCloud size={16} />
                    <span>Upload Report</span>
                  </Link>
                  <div className="px-2">
                    <DeleteButton orderId={r.order_id} />
                  </div>
                </div>
              ))}
            {(isAdmin || isTeamLeader) &&
              (hasBooking ? (
                <Link
                  href={`/user-dashboard/order/view-booking/${r.order_id}`}
                  className="flex items-center gap-2 px-3 py-2 hover:bg-gray-50 text-gray-700"
                  title="View Booking"
                  onClick={(e) => e.stopPropagation()}
                >
                  <FileCheck size={16} />
                  <span>View Booking</span>
                </Link>
              ) : r.report_file ? (
                <Link
                  href={`/user-dashboard/order/upload-booking/${r.order_id}`}
                  className="flex items-center gap-2 px-3 py-2 hover:bg-gray-50 text-green-700"
                  title="Create Booking"
                  onClick={(e) => e.stopPropagation()}
                >
                  <UploadCloud size={16} />
                  <span>Create Booking</span>
                </Link>
              ) : null)}
            {isWarehouse && hasBooking && dispatchStatus === 0 && (
              <>
                <Link
                  href={`/user-dashboard/order/dispatch/${r.order_id}`}
                  className="flex items-center gap-2 px-3 py-2 hover:bg-gray-50 text-gray-700"
                  title="Dispatch"
                  onClick={(e) => e.stopPropagation()}
                >
                  <CheckCircle size={16} />
                  <span>Dispatch</span>
                </Link>
              </>
            )}
            {canViewSales &&
              hasBooking &&
              dispatchStatus === 1 && (
                <>
                  <Link
                    href={`/sales-dashboard/order/dispatch/view/${r.order_id}`}
                    className="flex items-center gap-2 px-3 py-2 hover:bg-gray-50 text-gray-700"
                    title="View Dispatch"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Search size={16} />
                    <span>View Dispatch</span>
                  </Link>
                </>
              )}
            <UpdateDeliveryMenuItem order={r} />
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function EditPaymentButton({ order, onPaymentSaved }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    payment_id: order.payment_id || "",
    payment_date: "",
    payment_amount: "",
    payment_status: order.payment_status || "",
  });
  const [status, setStatus] = useState(order.payment_status || "");
  const totalamt = order.totalamt || 0;

  const rows = buildOrderPaymentRows(order);

  const formatPrevDate = (d) => {
    if (!d) return "-";
    const v = dayjs(d);
    return v.isValid() ? v.format("DD-MM-YYYY") : d;
  };

  const totalPaid = sumOrderPaymentAmounts(order);

  const onChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const save = async () => {
    try {
      setSaving(true);
      const res = await fetch("/api/orders/payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_id: order.order_id,
          payment_id: form.payment_id || null,
          payment_date: form.payment_date || null,
          payment_amount:
            form.payment_amount === "" ? null : Number(form.payment_amount),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success)
        throw new Error(json.error || "Save failed");
      setStatus(json.payment_status);
      setForm((prev) => ({ ...prev, payment_status: json.payment_status }));
      onPaymentSaved?.(order.order_id, {
        payment_status: json.payment_status,
        payment_id: json.payment_id,
        payment_date: json.payment_date,
        payment_amount: json.payment_amount,
      });
      setOpen(false);
      router.refresh();
    } catch (e) {
      console.error(e);
      alert(e.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const isPaid =
    (status || order.payment_status || "")
      .toString()
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "") === "paid";

  return (
    <>
      <button
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        className="inline-flex items-center justify-center px-2 py-1 rounded bg-purple-50 text-purple-700 hover:bg-purple-100 text-xs"
        title={isPaid ? "View Payment" : "Edit Payment"}
      >
        {isPaid ? "View Payment" : "Edit Payment"}
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30">
          <div className="bg-white rounded-lg shadow-lg p-4 w-full max-w-md">
            <h3 className="font-semibold mb-3">
              {isPaid ? "View Payment" : "Edit Payment"}
            </h3>
            <p>Total Amount : {totalamt}</p>
            <div className="space-y-3">
              <div className="text-xs text-gray-700">
                <div className="font-medium mb-1">Previous Payments</div>
                {rows.length ? (
                  <div className="border rounded">
                    <div className="grid grid-cols-3 text-gray-600 bg-gray-50 px-2 py-1">
                      <div>ID</div>
                      <div>Date</div>
                      <div className="text-right">Amount</div>
                    </div>
                    <div className="max-h-40 overflow-auto">
                      {rows.map((r, idx) => (
                        <div
                          key={idx}
                          className="grid grid-cols-3 px-2 py-1 border-t"
                        >
                          <div className="truncate" title={r.id}>
                            {r.id || "-"}
                          </div>
                          <div>{formatPrevDate(r.date)}</div>
                          <div className="text-right">{r.amount || "-"}</div>
                        </div>
                      ))}
                    </div>
                    <div className="grid grid-cols-3 px-2 py-1 border-t bg-gray-50">
                      <div className="col-span-2 font-medium">Total Paid</div>
                      <div className="text-right font-semibold">
                        {totalPaid}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-gray-500">No previous payments</div>
                )}
              </div>
              {!isPaid && (
                <>
                  <Input
                    label="Payment ID (UTR No)"
                    name="payment_id"
                    onChange={onChange}
                  />
                  <Input
                    label="Payment Date"
                    name="payment_date"
                    type="date"
                    onChange={onChange}
                  />
                  <Input
                    label="Payment Amount"
                    name="payment_amount"
                    type="number"
                    onChange={onChange}
                  />
                </>
              )}
              <div className="text-sm text-gray-600">
                Status:{" "}
                <span className="font-medium">
                  {form.payment_status || "-"}
                </span>
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setOpen(false)}
                className="px-3 py-1 rounded border"
              >
                {isPaid ? "Close" : "Cancel"}
              </button>
              {!isPaid && (
                <button
                  onClick={save}
                  disabled={saving}
                  className="px-3 py-1 rounded bg-purple-600 text-white disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function Input({ label, name, value, onChange, type = "text" }) {
  return (
    <div>
      <label className="block text-xs text-gray-600 mb-1">{label}</label>
      <input
        name={name}
        type={type}
        value={value}
        onChange={onChange}
        className="w-full border rounded px-2 py-1 text-sm"
      />
    </div>
  );
}

function UpdateDeliveryMenuItem({ order }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [deliveredOn, setDeliveredOn] = useState("");
  const [deliveryProof, setDeliveryProof] = useState(null);
  const [uploading, setUploading] = useState(false);

  // Fetch current user
  useEffect(() => {
    const fetchUser = async () => {
      try {
        const res = await fetch("/api/me");
        if (res.ok) {
          const data = await res.json();
          setCurrentUser(data.username);
        }
      } catch (error) {
        console.error("Error fetching user:", error);
      }
    };
    fetchUser();
  }, []);

  // Check if menu item should be shown
  const shouldShow = () => {
    // Only show if dispatch_status is 1
    if (Number(order.dispatch_status) !== 1) return false;

    // Only show if current user is the booking_by person
    if (!currentUser || order.booking_by !== currentUser) return false;

    return true;
  };

  const isDelivered = Number(order.delivery_status) === 1;

  const handleSave = async () => {
    if (!deliveredOn) {
      alert("Please select delivery date");
      return;
    }

    try {
      setSaving(true);
      let deliveryProofUrl = null;

      // Upload delivery proof if file is selected
      if (deliveryProof) {
        setUploading(true);
        const formData = new FormData();
        formData.append("file", deliveryProof);

        const uploadRes = await fetch("/api/upload-delivery-proof", {
          method: "POST",
          body: formData,
        });

        if (!uploadRes.ok) {
          throw new Error("Failed to upload delivery proof");
        }

        const uploadJson = await uploadRes.json();
        deliveryProofUrl = uploadJson.url;
        setUploading(false);
      }

      const res = await fetch("/api/orders/delivery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_id: order.order_id,
          delivered_on: deliveredOn,
          delivery_proof: deliveryProofUrl,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to update delivery status");
      }

      alert("Delivery status updated successfully!");
      setOpen(false);
      router.refresh();
    } catch (error) {
      console.error(error);
      alert(error.message || "Failed to update delivery status");
    } finally {
      setSaving(false);
      setUploading(false);
    }
  };

  if (!shouldShow()) return null;

  const formatDate = (d) => {
    if (!d) return "-";
    const date = new Date(d);
    return isNaN(date) ? d : date.toLocaleDateString("en-IN");
  };

  return (
    <>
      <button
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        className="w-full flex items-center gap-2 px-3 py-2 hover:bg-gray-50 text-blue-700 text-left"
        title={isDelivered ? "View Delivery" : "Update Delivery Status"}
      >
        <Truck size={16} />
        <span>{isDelivered ? "View Delivery" : "Update Delivery"}</span>
      </button>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/30"
          onClick={(e) => e.stopPropagation()}
        >
          <div
            className="bg-white rounded-lg shadow-lg p-6 w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-semibold mb-4">
              {isDelivered ? "Delivery Details" : "Update Delivery Status"}
            </h3>

            <div className="space-y-4">
              <div>
                <p className="text-sm text-gray-600">
                  Order ID:{" "}
                  <span className="font-medium text-gray-800">
                    {order.order_id}
                  </span>
                </p>
                <p className="text-sm text-gray-600">
                  Client:{" "}
                  <span className="font-medium text-gray-800">
                    {order.client_name}
                  </span>
                </p>
              </div>

              <div>
                <label className="block text-sm text-gray-600 mb-1">
                  Expected Delivery Date:
                </label>
                <p className="text-sm font-medium text-gray-800">
                  {formatDate(order.delivery_date)}
                </p>
              </div>

              {isDelivered ? (
                <>
                  <div>
                    <label className="block text-sm text-gray-700 font-medium mb-1">
                      Actual Delivery Date:
                    </label>
                    <p className="text-sm font-medium text-gray-800">
                      {formatDate(order.delivered_on)}
                    </p>
                  </div>

                  <div>
                    <label className="block text-sm text-gray-700 font-medium mb-1">
                      Delivery Proof:
                    </label>
                    {order.delivery_proof ? (
                      <div className="flex gap-3">
                        <a
                          href={order.delivery_proof}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-blue-50 text-blue-700 rounded-lg hover:bg-blue-100 text-sm font-medium transition"
                        >
                          <svg
                            className="w-4 h-4"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                            />
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                            />
                          </svg>
                          View
                        </a>
                        <a
                          href={order.delivery_proof}
                          download
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-green-50 text-green-700 rounded-lg hover:bg-green-100 text-sm font-medium transition"
                        >
                          <svg
                            className="w-4 h-4"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                            />
                          </svg>
                          Download
                        </a>
                      </div>
                    ) : (
                      <p className="text-sm text-gray-500 italic">
                        No delivery proof uploaded
                      </p>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-sm text-gray-700 font-medium mb-1">
                      Actual Delivery Date *
                    </label>
                    <TypeableDateFilterInput value={deliveredOn} onChange={setDeliveredOn} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      required/>
                  </div>

                  <div>
                    <label className="block text-sm text-gray-700 font-medium mb-1">
                      Delivery Proof (Optional)
                    </label>
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      onChange={(e) => setDeliveryProof(e.target.files[0])}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                    {deliveryProof && (
                      <p className="text-xs text-gray-600 mt-1">
                        Selected: {deliveryProof.name}
                      </p>
                    )}
                  </div>
                </>
              )}
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button
                onClick={() => setOpen(false)}
                className="px-4 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 text-sm font-medium"
              >
                {isDelivered ? "Close" : "Cancel"}
              </button>
              {!isDelivered && (
                <button
                  onClick={handleSave}
                  disabled={saving || uploading}
                  className="px-4 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium"
                >
                  {uploading
                    ? "Uploading..."
                    : saving
                      ? "Saving..."
                      : "Mark as Delivered"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
