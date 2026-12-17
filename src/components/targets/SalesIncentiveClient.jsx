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
    className: "bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100",
  },
  rejected: {
    label: "Rejected",
    className: "bg-red-50 text-red-600 ring-1 ring-red-100",
  },
  cancelled: {
    label: "Cancelled",
    className: "bg-amber-50 text-amber-600 ring-1 ring-amber-100",
  },
  pending: {
    label: "Pending",
    className: "bg-slate-100 text-slate-600 ring-1 ring-slate-200",
  },
};

const ROW_ACCENTS = [
  "border-l-emerald-300",
  "border-l-pink-300",
  "border-l-teal-300",
  "border-l-orange-300",
  "border-l-amber-300",
  "border-l-yellow-300",
];

function OrderCompanyDetails({ row }) {
  const hasAny =
    row.client_name?.trim() ||
    row.company_name?.trim() ||
    row.contact?.trim() ||
    row.location?.trim();
  if (!hasAny) {
    return <span className="text-gray-400">—</span>;
  }
  const companyLine = [row.company_name?.trim(), row.contact?.trim()]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="space-y-0.5 text-sm leading-snug">
      <p className="font-semibold text-gray-900">{row.client_name?.trim() || "—"}</p>
      {companyLine ? <p className="text-xs text-gray-600">{companyLine}</p> : null}
      {row.location?.trim() ? (
        <p className="text-xs text-gray-600">{row.location.trim()}</p>
      ) : null}
    </div>
  );
}

function paymentStatusBadgeClass(paymentStatusRaw) {
  const s = String(paymentStatusRaw || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "");
  if (s === "paid") return "bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100";
  if (s === "partiallypaid") return "bg-amber-50 text-amber-600 ring-1 ring-amber-100";
  if (s === "overdue") return "bg-red-50 text-red-600 ring-1 ring-red-100";
  return "bg-pink-50 text-pink-600 ring-1 ring-pink-100";
}

function formatPaymentStatusLabel(paymentStatusRaw) {
  const s = String(paymentStatusRaw || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "");
  if (s === "paid") return "Paid";
  if (s === "partiallypaid") return "Partially Paid";
  if (s === "overdue") return "Over Due";
  const raw = String(paymentStatusRaw || "").trim();
  return raw || "Pending";
}

function PaymentStatusCell({ row }) {
  const derived = deriveOrderListPaymentStatus(row);
  const label = formatPaymentStatusLabel(derived);
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${paymentStatusBadgeClass(derived)}`}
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
  const rawPct = target > 0 ? Math.round((achieved / target) * 100) : null;
  const barPct = rawPct == null ? 0 : Math.min(100, rawPct);
  const targetAchieved = target > 0 && achieved >= target;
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
      <div>
        <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
          <div className="h-1.5 w-full bg-[linear-gradient(90deg,#7c3aed_0%,#c026d3_22%,#ec4899_40%,#f97316_58%,#facc15_76%,#22c55e_100%)]" />
          <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-5">
            <div className="min-w-0">
              <h1 className="text-3xl font-bold tracking-tight text-gray-900">
                Incentive 🎯
              </h1>
              <p className="mt-1 text-sm text-gray-500">
                Orders in {periodLabel}
                {data?.order_start && data?.order_end
                  ? ` (${formatCrmDateOnly(data.order_start)} – ${formatCrmDateOnly(data.order_end)})`
                  : null}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <select
                aria-label="Month"
                value={filterMonth}
                onChange={(e) => setFilterMonth(Number(e.target.value))}
                className="min-w-[9rem] rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-800"
              >
                {MONTH_NAMES.map((name, index) => (
                  <option key={name} value={index + 1}>
                    {name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Year"
                value={filterYear}
                onChange={(e) => setFilterYear(Number(e.target.value))}
                className="min-w-[6.5rem] rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-800"
              >
                {yearOptions.map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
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
            <div className="rounded-2xl border border-indigo-100 border-t-4 border-t-indigo-500 bg-violet-50/60 p-5 shadow-sm">
              <p className="text-sm font-medium text-gray-600">Target</p>
              <p className="mt-2 text-3xl font-bold text-indigo-700">
                {formatInrWhole(target)}
              </p>
              <p className="mt-3 text-sm text-gray-500">Monthly goal</p>
            </div>
            <div className="rounded-2xl border border-emerald-100 border-t-4 border-t-emerald-500 bg-emerald-50/70 p-5 shadow-sm">
              <p className="text-sm font-medium text-gray-600">Achieved</p>
              <p className="mt-2 text-3xl font-bold text-emerald-700">
                {formatInrWhole(achieved)}
              </p>
              {rawPct != null ? (
                <p className="mt-3 text-sm font-medium text-emerald-700">
                  {rawPct}% of target
                </p>
              ) : null}
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-emerald-100">
                <div
                  className="h-full rounded-full bg-emerald-500"
                  style={{ width: `${barPct}%` }}
                />
              </div>
            </div>
            <div className="rounded-2xl border border-amber-100 border-t-4 border-t-amber-400 bg-amber-50/70 p-5 shadow-sm">
              <p className="text-sm font-medium text-gray-600">Approved orders</p>
              <p className="mt-2 text-3xl font-bold text-amber-500">
                {data.approved_order_count ?? 0}
              </p>
            </div>
            <div className="rounded-2xl border border-pink-100 border-t-4 border-t-pink-500 bg-pink-50/70 p-5 shadow-sm">
              <p className="text-sm font-medium text-gray-600">Target status</p>
              <p className="mt-2 text-2xl font-bold text-pink-600">
                {targetAchieved
                  ? "Target achieved 🎉"
                  : target > 0
                    ? "In progress"
                    : "No target set"}
              </p>
              <p className="mt-3 text-sm text-gray-500">
                {targetAchieved
                  ? "Congratulations!"
                  : target > 0
                    ? "Keep going!"
                    : "Awaiting target"}
              </p>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
            <div className="px-6 pb-1 pt-5">
              <h2 className="text-xl font-bold text-gray-900">
                Order process — {periodLabel}
              </h2>
              <p className="mt-1 text-sm text-gray-500">
                All orders linked to your quotations in this period. Approved orders count
                toward target achievement.
              </p>
            </div>
            {orderRows.length === 0 ? (
              <p className="p-6 text-center text-sm text-gray-500">
                No orders processed in this period.
              </p>
            ) : (
              <div className="overflow-x-auto px-6 pb-6 pt-4">
                <table className="min-w-full border-separate border-spacing-0 text-sm">
                  <thead>
                    <tr>
                      <th className="rounded-l-lg border-l-4 border-l-transparent bg-slate-100 px-4 py-3 text-left text-sm font-semibold text-gray-800">
                        Order
                      </th>
                      <th className="bg-slate-100 px-4 py-3 text-left text-sm font-semibold text-gray-800">
                        Company
                      </th>
                      <th className="bg-slate-100 px-4 py-3 text-left text-sm font-semibold text-gray-800">
                        Model
                      </th>
                      <th className="bg-slate-100 px-4 py-3 text-left text-sm font-semibold text-gray-800">
                        Quote
                      </th>
                      <th className="bg-slate-100 px-4 py-3 text-left text-sm font-semibold text-gray-800">
                        Date
                      </th>
                      <th className="bg-slate-100 px-4 py-3 text-left text-sm font-semibold text-gray-800">
                        Status
                      </th>
                      <th className="bg-slate-100 px-4 py-3 text-left text-sm font-semibold text-gray-800">
                        Payment
                      </th>
                      <th className="rounded-r-lg bg-slate-100 px-4 py-3 text-right text-sm font-semibold text-gray-800">
                        Amount
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {orderRows.map((row, index) => {
                      const meta = STATUS_META[row.statusKey] || STATUS_META.pending;
                      return (
                        <tr key={row.order_id} className="hover:bg-slate-50/70">
                          <td
                            className={`border-b border-slate-100 ${ROW_ACCENTS[index % ROW_ACCENTS.length]} border-l-4 px-4 py-4 align-top`}
                          >
                            <Link
                              href={`${orderLinkPrefix}/${encodeURIComponent(row.order_id)}`}
                              className="whitespace-nowrap font-semibold text-violet-600 hover:underline"
                            >
                              #{row.order_id}
                            </Link>
                          </td>
                          <td className="min-w-[12rem] max-w-[18rem] border-b border-slate-100 px-4 py-4 align-top">
                            <OrderCompanyDetails row={row} />
                          </td>
                          <td className="max-w-[12rem] border-b border-slate-100 px-4 py-4 align-top text-gray-700">
                            {row.model_codes?.trim() ? row.model_codes : "—"}
                          </td>
                          <td className="whitespace-nowrap border-b border-slate-100 px-4 py-4 align-top text-gray-500">
                            {row.quote_number || "—"}
                          </td>
                          <td className="border-b border-slate-100 px-4 py-4 align-top text-gray-600">
                            {row.order_date ? formatCrmDateOnly(row.order_date) : "—"}
                          </td>
                          <td className="border-b border-slate-100 px-4 py-4 align-top">
                            <span
                              className={`inline-flex items-center whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${meta.className}`}
                            >
                              {meta.label}
                            </span>
                          </td>
                          <td className="border-b border-slate-100 px-4 py-4 align-top">
                            <PaymentStatusCell row={row} />
                          </td>
                          <td className="whitespace-nowrap border-b border-slate-100 px-4 py-4 text-right align-top font-bold text-gray-900">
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

          <div className="grid gap-6 sm:grid-cols-2">
            <div className="rounded-2xl border border-violet-100 bg-violet-50/70 px-6 py-5">
              <p className="text-sm text-gray-500">Total (order amount w/o GST)</p>
              <p className="mt-2 text-3xl font-bold text-gray-900">
                {formatInrWhole(data.order_amount_without_gst)}
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 px-6 py-5">
              <p className="text-sm text-gray-500">Your incentive</p>
              <p className="mt-2 text-3xl font-bold text-emerald-700">
                {data.incentive_eligible
                  ? formatInrWhole(data.incentive_amount)
                  : formatInrWhole(0)}
              </p>
              {!data.incentive_eligible && data.incentive_label ? (
                <p className="mt-1 text-xs text-emerald-600">{data.incentive_label}</p>
              ) : null}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
