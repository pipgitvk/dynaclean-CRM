"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import dayjs from "dayjs";
import { Eye } from "lucide-react";

const TAB_TITLES = {
  demos: "Online demos done",
  visits: "Visits completed",
  quotations: "Quotations",
  orders: "Orders received",
};

function formatCurrency(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return "—";
  return `₹${num.toLocaleString("en-IN")}`;
}

export default function SalesTodayReportTabTable({
  tab,
  items = [],
  isLoading = false,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");

  const filtered = useMemo(() => {
    const q = appliedQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter((row) =>
      Object.values(row).some(
        (val) => val != null && String(val).toLowerCase().includes(q)
      )
    );
  }, [items, appliedQuery]);

  const title = TAB_TITLES[tab] || "Records";

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-6 py-4 border-b border-slate-100">
        <div className="flex items-baseline gap-2">
          <h2 className="text-lg font-extrabold text-slate-900">{title}</h2>
          <span className="text-xs font-medium text-slate-500">
            {isLoading
              ? "Loading..."
              : `${filtered.length} ${filtered.length === 1 ? "result" : "results"}`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search anything in table..."
            className="h-10 w-full sm:w-[220px] rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setAppliedQuery(searchQuery)}
            className="sales-theme-btn h-10 rounded-lg px-5 text-sm font-semibold transition cursor-pointer"
          >
            Search
          </button>
          {(searchQuery || appliedQuery) && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setAppliedQuery("");
              }}
              className="h-10 rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        {isLoading ? (
          <div className="p-8 space-y-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-10 w-full animate-pulse rounded-lg bg-slate-100"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-400">
            No records found for this category.
          </div>
        ) : tab === "demos" ? (
          <table className="min-w-full text-sm">
            <thead className="border-b border-slate-100 text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-6 py-3.5 text-left">Customer</th>
                <th className="px-4 py-3.5 text-left">Models</th>
                <th className="px-4 py-3.5 text-left whitespace-nowrap">Location</th>
                <th className="px-4 py-3.5 text-left whitespace-nowrap">Demo Date</th>
                <th className="px-4 py-3.5 text-left whitespace-nowrap">Status</th>
                <th className="px-6 py-3.5 text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((row, idx) => {
                const models = [row.model1, row.model2, row.model3]
                  .map((m) => String(m || "").trim())
                  .filter(Boolean);
                return (
                  <tr key={row.id ?? idx} className="hover:bg-slate-50/70 align-top">
                    <td className="px-6 py-4">
                      <div className="font-bold text-slate-900">
                        {row.customer_name || "—"}
                      </div>
                      {row.mobile && (
                        <div className="text-xs text-slate-600 tabular-nums mt-0.5">
                          {row.mobile}
                        </div>
                      )}
                      {row.company && (
                        <div className="text-xs text-slate-500">{row.company}</div>
                      )}
                      {row.customer_id && (
                        <div className="text-[11px] font-medium text-sky-600 mt-0.5 tabular-nums">
                          ID {row.customer_id}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      {models.length > 0 ? (
                        <div className="flex flex-wrap gap-1 max-w-[200px]">
                          {models.map((code, i) => (
                            <span
                              key={i}
                              className="inline-flex rounded-md bg-blue-50 border border-blue-200 px-2 py-0.5 text-xs font-semibold text-blue-700"
                            >
                              {code}
                            </span>
                          ))}
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-slate-700">
                      {row.demo_address || "—"}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-slate-700 tabular-nums">
                      {row.demo_date_time
                        ? dayjs(row.demo_date_time).format("DD MMM YYYY, HH:mm")
                        : "—"}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                        {row.demo_status || "Complete"}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right whitespace-nowrap">
                      {row.customer_id ? (
                        <Link
                          href={`/sales-dashboard/view-customer/${row.customer_id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View
                        </Link>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : tab === "visits" ? (
          <table className="min-w-full text-sm">
            <thead className="border-b border-slate-100 text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-6 py-3.5 text-left">Customer</th>
                <th className="px-4 py-3.5 text-left">Model</th>
                <th className="px-4 py-3.5 text-left whitespace-nowrap">Location</th>
                <th className="px-4 py-3.5 text-left whitespace-nowrap">Visit Date</th>
                <th className="px-4 py-3.5 text-left whitespace-nowrap">Status</th>
                <th className="px-6 py-3.5 text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((row, idx) => {
                const models = String(row.model || "")
                  .split(",")
                  .map((m) => m.trim())
                  .filter(Boolean);
                const vDate = row.visit_date || row.scheduled_date;
                return (
                  <tr key={row.id ?? idx} className="hover:bg-slate-50/70 align-top">
                    <td className="px-6 py-4">
                      <div className="font-bold text-slate-900">
                        {row.customer_name || "—"}
                      </div>
                      {row.contact && (
                        <div className="text-xs text-slate-600 tabular-nums mt-0.5">
                          {row.contact}
                        </div>
                      )}
                      {row.customer_id && (
                        <div className="text-[11px] font-medium text-sky-600 mt-0.5 tabular-nums">
                          ID {row.customer_id}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      {models.length > 0 ? (
                        <div className="flex flex-wrap gap-1 max-w-[200px]">
                          {models.map((code, i) => (
                            <span
                              key={i}
                              className="inline-flex rounded-md bg-blue-50 border border-blue-200 px-2 py-0.5 text-xs font-semibold text-blue-700"
                            >
                              {code}
                            </span>
                          ))}
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-slate-700">
                      {row.location || "—"}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-slate-700 tabular-nums">
                      {vDate ? dayjs(vDate).format("DD MMM YYYY, HH:mm") : "—"}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold capitalize text-emerald-700">
                        {row.visit_status || "completed"}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right whitespace-nowrap">
                      {row.customer_id ? (
                        <Link
                          href={`/sales-dashboard/view-customer/${row.customer_id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View
                        </Link>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : tab === "quotations" ? (
          <table className="min-w-full text-sm">
            <thead className="border-b border-slate-100 text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-6 py-3.5 text-left whitespace-nowrap">Quote #</th>
                <th className="px-4 py-3.5 text-left whitespace-nowrap">Customer ID</th>
                <th className="px-4 py-3.5 text-left">Company</th>
                <th className="px-4 py-3.5 text-left whitespace-nowrap">Grand Total</th>
                <th className="px-4 py-3.5 text-left whitespace-nowrap">Created At</th>
                <th className="px-6 py-3.5 text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((row, idx) => (
                <tr key={row.quote_number ?? idx} className="hover:bg-slate-50/70">
                  <td className="px-6 py-4 font-bold text-slate-900 whitespace-nowrap">
                    {row.quote_number || "—"}
                  </td>
                  <td className="px-4 py-4 whitespace-nowrap tabular-nums">
                    {row.customer_id ? (
                      <Link
                        href={`/sales-dashboard/view-customer/${row.customer_id}`}
                        className="font-semibold text-sky-600 hover:underline"
                      >
                        {row.customer_id}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-4 text-slate-800">
                    {row.company_name || "—"}
                  </td>
                  <td className="px-4 py-4 font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                    {formatCurrency(row.grand_total)}
                  </td>
                  <td className="px-4 py-4 text-slate-600 whitespace-nowrap tabular-nums">
                    {row.created_at
                      ? dayjs(row.created_at).format("DD MMM YYYY, HH:mm")
                      : "—"}
                  </td>
                  <td className="px-6 py-4 text-right whitespace-nowrap">
                    <Link
                      href={`/user-dashboard/quotations/${row.quote_number}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      View
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="min-w-full text-sm">
            <thead className="border-b border-slate-100 text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-6 py-3.5 text-left whitespace-nowrap">Order ID</th>
                <th className="px-4 py-3.5 text-left">Client Name</th>
                <th className="px-4 py-3.5 text-left whitespace-nowrap">Contact</th>
                <th className="px-4 py-3.5 text-left">Company</th>
                <th className="px-4 py-3.5 text-left whitespace-nowrap">Created By</th>
                <th className="px-4 py-3.5 text-left whitespace-nowrap">Created At</th>
                <th className="px-6 py-3.5 text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((row, idx) => (
                <tr key={row.order_id ?? idx} className="hover:bg-slate-50/70">
                  <td className="px-6 py-4 font-bold text-slate-900 whitespace-nowrap tabular-nums">
                    {row.order_id || "—"}
                  </td>
                  <td className="px-4 py-4 font-semibold text-slate-900">
                    {row.client_name || "—"}
                  </td>
                  <td className="px-4 py-4 text-slate-700 whitespace-nowrap tabular-nums">
                    {row.contact || "—"}
                  </td>
                  <td className="px-4 py-4 text-slate-800">
                    {row.company_name || "—"}
                  </td>
                  <td className="px-4 py-4 text-slate-700 whitespace-nowrap">
                    {row.created_by || "—"}
                  </td>
                  <td className="px-4 py-4 text-slate-600 whitespace-nowrap tabular-nums">
                    {row.created_at
                      ? dayjs(row.created_at).format("DD MMM YYYY, HH:mm")
                      : "—"}
                  </td>
                  <td className="px-6 py-4 text-right whitespace-nowrap">
                    <Link
                      href={`/user-dashboard/order/${row.order_id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      View
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
