"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import SerialReportsMetaCards from "@/components/ServiceBeforeInstallation/SerialReportsMetaCards";
import { serialReportModelName } from "@/lib/serialReportModelName";
import {
  SerialReportsTableHead,
  SerialReportsTableRows,
} from "@/components/ServiceBeforeInstallation/SerialReportsComplaintTable";

function expenseClaimAmount(exp) {
  return (
    Number(exp?.TicketCost || 0) +
    Number(exp?.HotelCost || 0) +
    Number(exp?.MealsCost || 0) +
    Number(exp?.OtherExpenses || 0)
  );
}

function sumSerialReportExpenses(reports) {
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

export default function SerialReportsListPage({ dashboardBase = "admin-dashboard" }) {
  const params = useParams();
  const router = useRouter();
  const serial_number = decodeSerialParam(params?.serial_number);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reports, setReports] = useState([]);
  const [meta, setMeta] = useState({
    model: null,
    product_name: null,
    customer_name: null,
    customer_address: null,
    delivery_address: null,
  });

  const load = useCallback(() => {
    if (!serial_number) return;
    setLoading(true);
    setError(null);
    fetch(
      `/api/service-before-installation/serial-complaints?serial_number=${encodeURIComponent(serial_number)}`,
      { cache: "no-store", credentials: "same-origin" },
    )
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.success) {
          throw new Error(data?.error || "Failed to load complaints");
        }
        return data;
      })
      .then((data) => {
        setReports(Array.isArray(data?.data) ? data.data : []);
        setMeta(data?.meta || {});
        setLoading(false);
      })
      .catch((err) => {
        setError(err?.message || "Failed to load complaints");
        setLoading(false);
      });
  }, [serial_number]);

  useEffect(() => {
    load();
  }, [load]);

  const modelLine = serialReportModelName(meta.product_name, meta.model);
  const expenseTotals = useMemo(() => sumSerialReportExpenses(reports), [reports]);

  const backHref = `/${dashboardBase}/service-before-installation/open-completions?openCompletionsBucket=pending`;

  return (
    <div className="relative min-h-screen w-full pb-10 pt-2 sm:pt-3">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-gradient-to-b from-violet-100/50 via-violet-50/25 to-transparent"
        aria-hidden
      />
      <div className="relative mx-auto w-full max-w-[min(100%,90rem)] px-4 md:px-6">
        <button
          type="button"
          onClick={() => router.back()}
          className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-slate-600 hover:text-violet-800"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
          Back
        </button>

        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-slate-900 md:text-2xl">
              Complaints &amp; installation for this serial
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Completed complaints and installations. Expenses show every claim linked to each
              service ID. Use Reports to open a service report or step videos when available.
            </p>
          </div>
          <Link
            href={backHref}
            className="text-sm font-semibold text-violet-700 hover:underline"
          >
            Open complaints list
          </Link>
        </div>

        <SerialReportsMetaCards
          serialNumber={serial_number}
          modelLine={modelLine}
          customerName={String(meta.customer_name || "").trim()}
          customerAddress={String(meta.customer_address || "").trim()}
          deliveryAddress={String(meta.delivery_address || "").trim()}
          count={reports.length}
          expenseTotals={expenseTotals}
          loading={loading}
        />

        <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
          {loading ? (
            <div className="py-16 text-center text-sm font-medium text-slate-500">
              Loading service history…
            </div>
          ) : error ? (
            <div className="m-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              {error}
            </div>
          ) : reports.length === 0 ? (
            <div className="py-16 text-center text-sm text-slate-500">
              No completed complaints or installations for this serial.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-[1240px] w-full border-collapse text-left text-sm">
                <thead className="sticky top-0 z-10 bg-white">
                  <SerialReportsTableHead />
                </thead>
                <tbody>
                  <SerialReportsTableRows rows={reports} dashboardBase={dashboardBase} />
                </tbody>
              </table>
            </div>
          )}

          {!loading && !error && reports.length > 0 ? (
            <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-3 text-sm font-semibold text-slate-700 sm:px-5">
              {reports.length} completed record{reports.length === 1 ? "" : "s"}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
