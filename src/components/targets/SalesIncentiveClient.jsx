"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { formatCrmDateOnly } from "@/lib/crmDateFormat";
import { useUser } from "@/context/UserContext";
import { formatInrWhole } from "@/lib/salesTargetIncentive";
import { deriveOrderListPaymentStatus } from "@/lib/paymentOrderStatus";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function monthDateRange(year, month) {
  const pad = (n) => String(n).padStart(2, "0");
  const format = (date) =>
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return {
    dateFrom: format(new Date(year, month - 1, 1)),
    dateTo: format(new Date(year, month, 0)),
  };
}

const STATUS_META = {
  approved: {
    label: "Approved",
    className: "bg-green-100 text-green-800",
  },
  rejected: {
    label: "Rejected",
    className: "bg-red-100 text-red-800",
  },
  cancelled: {
    label: "Cancelled",
    className: "bg-amber-100 text-amber-900",
  },
  pending: {
    label: "Pending",
    className: "bg-gray-100 text-gray-700",
  },
};

function FormatCompanyName({ name }) {
  const text = String(name || "").trim();
  if (!text) return <>—</>;
  const words = text.split(/\s+/);
  if (words.length <= 3) return <>{text}</>;
  return (
    <>
      {words.slice(0, 3).join(" ")}
      <br />
      {words.slice(3).join(" ")}
    </>
  );
}

function OrderCompanyDetails({ row }) {
  const hasAny =
    row.client_name?.trim() ||
    row.company_name?.trim() ||
    row.contact?.trim() ||
    row.location?.trim();
  if (!hasAny) {
    return <span className="text-gray-400">—</span>;
  }
  return (
    <div className="space-y-0.5 text-left text-xs leading-snug text-gray-800">
      <div>
        <span className="font-semibold text-gray-700">Client:</span>{" "}
        {row.client_name?.trim() || "—"}
      </div>
      <div>
        <span className="font-semibold text-gray-700">Company:</span>{" "}
        <FormatCompanyName name={row.company_name} />
      </div>
      <div>
        <span className="font-semibold text-gray-700">Contact:</span>{" "}
        {row.contact?.trim() || "—"}
      </div>
      <div>
        <span className="font-semibold text-gray-700">Location:</span>{" "}
        {row.location?.trim() || "—"}
      </div>
    </div>
  );
}

function paymentStatusBadgeClass(paymentStatusRaw) {
  const s = String(paymentStatusRaw || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "");
  if (s === "paid") {
    return "bg-green-100 text-green-800 border-green-200";
  }
  if (s === "partiallypaid") {
    return "bg-yellow-100 text-yellow-800 border-yellow-200";
  }
  if (s === "overdue") {
    return "bg-red-100 text-red-800 border-red-200";
  }
  return "bg-white text-gray-700 border-gray-300";
}

function formatPaymentStatusLabel(paymentStatusRaw) {
  const s = String(paymentStatusRaw || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "");
  if (s === "paid") return "Paid";
  if (s === "partiallypaid") return "Partially Paid";
  if (s === "overdue" || s === "overdue") return "Over Due";
  const raw = String(paymentStatusRaw || "").trim();
  return raw || "Pending";
}

function PaymentStatusCell({ row }) {
  const derived = deriveOrderListPaymentStatus(row);
  const label = formatPaymentStatusLabel(derived);
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${paymentStatusBadgeClass(derived)}`}
    >
      {label}
    </span>
  );
}

function flattenOrders(buckets) {
  if (!buckets) return [];
  const out = [];
  for (const key of ["approved", "pending", "cancelled"]) {
    for (const o of buckets[key] || []) {
      out.push({ ...o, statusKey: key });
    }
  }
  out.sort((a, b) => {
    const da = a.order_date ? String(a.order_date) : "";
    const db = b.order_date ? String(b.order_date) : "";
    return db.localeCompare(da);
  });
  return out;
}

export default function SalesIncentiveClient({
  orderLinkPrefix = "/sales-dashboard/order",
}) {
  const { user } = useUser();
  const now = new Date();
  const [filterMonth, setFilterMonth] = useState(() => now.getMonth() + 1);
  const [filterYear, setFilterYear] = useState(() => now.getFullYear());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [data, setData] = useState(null);

  const range = useMemo(
    () => monthDateRange(filterYear, filterMonth),
    [filterYear, filterMonth],
  );

  const yearOptions = useMemo(() => {
    const y = new Date().getFullYear();
    return Array.from({ length: 8 }, (_, i) => y - 5 + i);
  }, []);

  const load = useCallback(async () => {
    const username = String(user?.username ?? "").trim();
    if (!username) {
      setLoading(false);
      setData(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        username,
        startDate: range.dateFrom,
        endDate: range.dateTo,
        orders: "1",
      });
      const res = await fetch(`/api/target-completion?${params.toString()}`, {
        credentials: "include",
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "Could not load incentive data");
      }
      setData(json);
    } catch (e) {
      setError(e.message || "Failed to load");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [user?.username, range.dateFrom, range.dateTo]);

  useEffect(() => {
    load();
  }, [load]);

  const orderRows = useMemo(() => flattenOrders(data?.orders), [data?.orders]);
  const target = Number(data?.target) || 0;
  const achieved = Number(data?.completed_amount) || 0;
  const pct =
    target > 0 ? Math.min(100, Math.round((achieved / target) * 100)) : null;
  const periodLabel = `${MONTH_NAMES[filterMonth - 1]} ${filterYear}`;

  if (!user?.username && !loading) {
    return (
      <p className="text-center text-sm text-gray-500">
        Sign in to view your incentive.
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-4 rounded-lg border border-gray-100 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-1">
          <label htmlFor="incentive-month" className="text-xs font-medium text-gray-600">
            Month
          </label>
          <select
            id="incentive-month"
            value={filterMonth}
            onChange={(e) => setFilterMonth(Number(e.target.value))}
            className="min-w-[140px] rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
          >
            {MONTH_NAMES.map((name, index) => (
              <option key={name} value={index + 1}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="incentive-year" className="text-xs font-medium text-gray-600">
            Year
          </label>
          <select
            id="incentive-year"
            value={filterYear}
            onChange={(e) => setFilterYear(Number(e.target.value))}
            className="min-w-[100px] rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
          >
            {yearOptions.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
        </div>
        <p className="text-xs text-gray-500 sm:ml-auto sm:pb-2">
          Orders in {periodLabel}
          {data?.order_start && data?.order_end
            ? ` (${formatCrmDateOnly(data.order_start)} – ${formatCrmDateOnly(data.order_end)})`
            : null}
        </p>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-gray-600">
          <Loader2 className="h-6 w-6 animate-spin" />
          Loading…
        </div>
      ) : null}

      {error ? (
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>
      ) : null}

      {!loading && !error && data ? (
        <>
          {data.message === "No target set for this period." || target <= 0 ? (
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              No sales target is assigned for this period. Order details below may still
              appear once a target exists for the month.
            </p>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium uppercase text-gray-500">Target</p>
              <p className="mt-1 text-2xl font-bold text-gray-900">
                {formatInrWhole(target)}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 shadow-sm">
              <p className="text-xs font-medium uppercase text-emerald-800">Achieved</p>
              <p className="mt-1 text-2xl font-bold text-emerald-950">
                {formatInrWhole(achieved)}
              </p>
              {pct != null ? (
                <p className="mt-1 text-xs text-emerald-800">{pct}% of target</p>
              ) : null}
            </div>
            <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium uppercase text-gray-500">
                Approved orders
              </p>
              <p className="mt-1 text-2xl font-bold text-gray-900">
                {data.approved_order_count ?? 0}
              </p>
              <p className="mt-1 text-xs text-gray-500">
                Cancelled: {data.cancelled_order_count ?? 0}
              </p>
            </div>
            <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 shadow-sm">
              <p className="text-xs font-medium uppercase text-indigo-800">
                Target status
              </p>
              <p className="mt-1 text-sm font-semibold text-indigo-950">
                {achieved >= target && target > 0
                  ? "Target achieved"
                  : "In progress"}
              </p>
              {data.message ? (
                <p className="mt-1 text-xs text-indigo-800">{data.message}</p>
              ) : null}
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
            <div className="border-b border-gray-100 px-4 py-3">
              <h2 className="text-base font-semibold text-gray-900">
                Order process — {periodLabel}
              </h2>
              <p className="text-xs text-gray-500">
                All orders linked to your quotations in this period. Approved orders count
                toward target achievement.
              </p>
            </div>
            {orderRows.length === 0 ? (
              <p className="p-6 text-center text-sm text-gray-500">
                No orders processed in this period.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50 text-left text-xs uppercase text-gray-600">
                      <th className="px-4 py-3 font-semibold">Order</th>
                      <th className="px-4 py-3 font-semibold">Company</th>
                      <th className="px-4 py-3 font-semibold">Model</th>
                      <th className="px-4 py-3 font-semibold">Quote</th>
                      <th className="px-4 py-3 font-semibold">Date</th>
                      <th className="px-4 py-3 font-semibold">Order status</th>
                      <th className="px-4 py-3 font-semibold">Payment</th>
                      <th className="px-4 py-3 text-right font-semibold">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {orderRows.map((row) => {
                      const meta = STATUS_META[row.statusKey] || STATUS_META.pending;
                      return (
                        <tr key={row.order_id} className="hover:bg-gray-50">
                          <td className="px-4 py-2.5">
                            <Link
                              href={`${orderLinkPrefix}/${encodeURIComponent(row.order_id)}`}
                              className="font-medium text-indigo-700 hover:underline"
                            >
                              #{row.order_id}
                            </Link>
                          </td>
                          <td className="min-w-[11rem] max-w-[16rem] px-4 py-2.5 align-top">
                            <OrderCompanyDetails row={row} />
                          </td>
                          <td className="px-4 py-2.5 font-medium text-gray-800">
                            {row.model_codes?.trim() ? row.model_codes : "—"}
                          </td>
                          <td className="px-4 py-2.5 text-gray-600">
                            {row.quote_number || "—"}
                          </td>
                          <td className="px-4 py-2.5 text-gray-600">
                            {row.order_date
                              ? formatCrmDateOnly(row.order_date)
                              : "—"}
                          </td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${meta.className}`}
                            >
                              {meta.label}
                            </span>
                          </td>
                          <td className="px-4 py-2.5">
                            <PaymentStatusCell row={row} />
                          </td>
                          <td className="px-4 py-2.5 text-right font-medium text-gray-900">
                            ₹{Number(row.amount || 0).toLocaleString("en-IN")}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-xl border-2 border-gray-200 bg-gray-50 p-4 sm:p-6">
            <dl className="grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-sm text-gray-500">Total (order amount w/o GST)</dt>
                <dd className="mt-1 text-2xl font-bold text-gray-900">
                  {formatInrWhole(data.order_amount_without_gst)}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-gray-500">Incentive</dt>
                <dd className="mt-1 text-2xl font-bold text-emerald-800">
                  {data.incentive_eligible
                    ? formatInrWhole(data.incentive_amount)
                    : formatInrWhole(0)}
                </dd>
                {!data.incentive_eligible && data.incentive_label ? (
                  <p className="mt-1 text-xs text-gray-500">{data.incentive_label}</p>
                ) : null}
              </div>
            </dl>
          </div>
        </>
      ) : null}
    </div>
  );
}