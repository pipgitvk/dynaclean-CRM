"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ChevronLeft, Search } from "lucide-react";
import MachineReportsMetaCards from "@/components/ServiceBeforeInstallation/MachineReportsMetaCards";
import { serialReportModelName } from "@/lib/serialReportModelName";
import {
  MachineReportsTableHead,
  MachineReportsTableRows,
} from "@/components/ServiceBeforeInstallation/MachineReportsComplaintTable";

function expenseClaimAmount(exp) {
  return (
    Number(exp?.TicketCost || 0) +
    Number(exp?.HotelCost || 0) +
    Number(exp?.MealsCost || 0) +
    Number(exp?.OtherExpenses || 0)
  );
}

function sumMachineReportExpenses(reports) {
  const seen = new Set();
  let count = 0;
  let amount = 0;
  for (const row of reports || []) {
    for (const exp of row?.expenses || []) {
      const id = exp?.ID;
      if (id != null) {
        const key = String(id);
        if (seen.has(key)) continue;
        seen.add(key);
      }
      count += 1;
      amount += expenseClaimAmount(exp);
    }
  }
  return { count, amount };
}

function rowSearchText(row) {
  const model = serialReportModelName(row?.product_name, row?.model);
  return [
    row?.service_id,
    row?.serial_number,
    row?.contact,
    row?.site_contact,
    model,
    row?.complaint_summary,
    row?.status,
    row?.service_type,
    row?.customer_name,
    row?.status_description,
  ]
    .map((v) => String(v ?? "").trim())
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function decodeSerialParam(value) {
  const raw = Array.isArray(value) ? value[0] : value;
  const s = String(raw || "").trim();
  if (!s) return "";
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** Service history for one machine serial (opened from Machine Follow-up). */
export default function ServiceBeforeInstallationMachineReportsClient({
  dashboardBase = "admin-dashboard",
}) {
  const params = useParams();
  const router = useRouter();
  const serial_number = decodeSerialParam(params?.serial_number);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reports, setReports] = useState([]);
  const [products, setProducts] = useState([]);
  const [searchText, setSearchText] = useState("");
  const [serialFilter, setSerialFilter] = useState("");
  const [meta, setMeta] = useState({
    entry_serial: "",
    customer_id: null,
    model: null,
    product_name: null,
    customer_name: null,
    customer_address: null,
    delivery_address: null,
    product_count: 0,
  });

  const load = useCallback(() => {
    if (!serial_number) return;
    setLoading(true);
    setError(null);
    fetch(
      `/api/service-before-installation/machine-reports?serial_number=${encodeURIComponent(serial_number)}`,
      { cache: "no-store", credentials: "same-origin" },
    )
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.success) {
          throw new Error(data?.error || "Failed to load machine history");
        }
        return data;
      })
      .then((data) => {
        setReports(Array.isArray(data?.data) ? data.data : []);
        setProducts(Array.isArray(data?.products) ? data.products : []);
        setMeta(data?.meta || {});
        setLoading(false);
      })
      .catch((err) => {
        setError(err?.message || "Failed to load machine history");
        setLoading(false);
      });
  }, [serial_number]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setSearchText("");
    setSerialFilter("");
  }, [serial_number]);

  const serialOptions = useMemo(() => {
    const set = new Set();
    for (const p of products) {
      const sn = String(p?.serial_number || "").trim();
      if (sn) set.add(sn);
    }
    for (const row of reports) {
      const sn = String(row?.serial_number || "").trim();
      if (sn) set.add(sn);
    }
    return [...set].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, [products, reports]);

  const filteredReports = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    const serial = serialFilter.trim().toLowerCase();
    return reports.filter((row) => {
      if (serial) {
        const rowSn = String(row?.serial_number || "")
          .trim()
          .toLowerCase();
        if (rowSn !== serial) return false;
      }
      if (!q) return true;
      return rowSearchText(row).includes(q);
    });
  }, [reports, searchText, serialFilter]);

  const filtersActive = Boolean(searchText.trim() || serialFilter.trim());

  const modelLine = serialReportModelName(meta.product_name, meta.model);
  const expenseTotals = useMemo(() => sumMachineReportExpenses(reports), [reports]);
  const filteredExpenseTotals = useMemo(
    () => sumMachineReportExpenses(filteredReports),
    [filteredReports],
  );

  const machineFollowupHref = `/${dashboardBase}/service-before-installation/machine-followup`;
  const hubHref = `/${dashboardBase}/service-before-installation`;
  const customerId = Number(meta.customer_id);
  const customerHref =
    Number.isFinite(customerId) && customerId > 0
      ? `/${dashboardBase}/view-customer/${customerId}`
      : null;
  const entrySerial = String(meta.entry_serial || serial_number || "").trim();
  const productCount = products.length || Number(meta.product_count) || 0;

  return (
    <div className="relative min-h-screen w-full pb-10 pt-2 sm:pt-3">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-gradient-to-b from-emerald-100/45 via-teal-50/20 to-transparent"
        aria-hidden
      />
      <div className="relative mx-auto w-full max-w-[min(100%,90rem)] px-4 md:px-6">
        <button
          type="button"
          onClick={() => router.back()}
          className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-slate-600 hover:text-teal-800"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
          Back
        </button>

        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-slate-900 md:text-2xl">
              Machine reports — customer
              {customerHref ? (
                <>
                  {" "}
                  <Link href={customerHref} className="text-teal-800 hover:underline">
                    #{customerId}
                  </Link>
                </>
              ) : (
                ""
              )}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Opened from serial <span className="font-mono font-bold text-orange-800">{entrySerial || "—"}</span>.
              Showing all {productCount || "—"} machine{productCount === 1 ? "" : "s"} and every
              complaint / installation linked to this customer&apos;s serials. Expenses are per
              service ID.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 text-sm font-semibold">
            {customerHref ? (
              <Link href={customerHref} className="text-violet-700 hover:underline">
                View customer
              </Link>
            ) : null}
            <Link href={machineFollowupHref} className="text-teal-800 hover:underline">
              Machine follow-up
            </Link>
            <Link href={hubHref} className="text-violet-700 hover:underline">
              SBI Hub
            </Link>
          </div>
        </div>

        <MachineReportsMetaCards
          serialNumber={entrySerial || serial_number}
          modelLine={modelLine}
          customerName={String(meta.customer_name || "").trim()}
          customerAddress={String(meta.customer_address || "").trim()}
          deliveryAddress={String(meta.delivery_address || "").trim()}
          count={reports.length}
          expenseTotals={expenseTotals}
          loading={loading}
        />

        {!loading && !error && reports.length > 0 ? (
          <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm sm:flex-row sm:items-end sm:gap-4">
            <label className="block min-w-0 flex-1">
              <span className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-wide text-slate-500">
                Search
              </span>
              <span className="relative flex">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden
                />
                <input
                  type="search"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Service ID, mobile, model, summary, status, type…"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/80 py-2.5 pl-10 pr-3 text-sm font-medium text-slate-900 outline-none ring-teal-500/30 transition focus:border-teal-400 focus:bg-white focus:ring-2"
                />
              </span>
            </label>
            <label className="block w-full sm:w-56 md:w-64">
              <span className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-wide text-slate-500">
                Serial number
              </span>
              <input
                type="search"
                list="machine-reports-serial-options"
                value={serialFilter}
                onChange={(e) => setSerialFilter(e.target.value)}
                placeholder="All serials — type to search"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2.5 font-mono text-sm font-semibold text-slate-900 outline-none ring-teal-500/30 transition focus:border-teal-400 focus:bg-white focus:ring-2"
                autoComplete="off"
              />
              <datalist id="machine-reports-serial-options">
                {serialOptions.map((sn) => (
                  <option key={sn} value={sn} />
                ))}
              </datalist>
            </label>
            {filtersActive ? (
              <button
                type="button"
                onClick={() => {
                  setSearchText("");
                  setSerialFilter("");
                }}
                className="shrink-0 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-600 transition hover:bg-slate-50"
              >
                Clear
              </button>
            ) : null}
          </div>
        ) : null}

        <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
          {loading ? (
            <div className="py-16 text-center text-sm font-medium text-slate-500">
              Loading machine history…
            </div>
          ) : error ? (
            <div className="m-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              {error}
            </div>
          ) : reports.length === 0 ? (
            <div className="py-16 text-center text-sm text-slate-500">
              No complaints or installations found for this customer&apos;s machines.
            </div>
          ) : filteredReports.length === 0 ? (
            <div className="py-16 text-center text-sm text-slate-500">
              No records match your search.{" "}
              <button
                type="button"
                className="font-bold text-teal-800 underline"
                onClick={() => {
                  setSearchText("");
                  setSerialFilter("");
                }}
              >
                Clear filters
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-[1400px] w-full border-collapse text-left text-sm">
                <thead className="sticky top-0 z-10 bg-white">
                  <MachineReportsTableHead />
                </thead>
                <tbody>
                  <MachineReportsTableRows
                    rows={filteredReports}
                    dashboardBase={dashboardBase}
                    highlightSerial={entrySerial}
                  />
                </tbody>
              </table>
            </div>
          )}

          {!loading && !error && reports.length > 0 && filteredReports.length > 0 ? (
            <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-3 text-sm font-semibold text-slate-700 sm:px-5">
              {filtersActive
                ? `${filteredReports.length} of ${reports.length} record${reports.length === 1 ? "" : "s"}`
                : `${reports.length} record${reports.length === 1 ? "" : "s"}`}
              {filtersActive && filteredExpenseTotals.count > 0 ? (
                <span className="ml-2 font-medium text-orange-800">
                  · {filteredExpenseTotals.count} expense
                  {filteredExpenseTotals.count === 1 ? "" : "s"} in view
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}