"use client";

import Link from "next/link";
import { useState } from "react";
import { Eye } from "lucide-react";
import { listUpcomingInstallationServiceIds } from "@/components/installation/UpcomingInstallationServiceStatusColumn";
import { listOpenInstallationSerialNumbers } from "@/lib/openInstallationServiceLineItems";
import OpenInstallationServicesModal from "@/components/installation/OpenInstallationServicesModal";
import { openInstallationViewMoreBtnClassCompact } from "@/components/installation/openInstallationViewMoreBtnClass";

const LIST_PREVIEW_COUNT = 3;

/** Invoice, order, service IDs, and serial numbers for upcoming installation rows. */
export default function UpcomingInstallationReferenceIds({
  record,
  className = "",
  serviceIdActions = null,
  dashboardBase = "",
  /** When true, only invoice + order — no service ID / serial lists in the table. */
  hideServiceAndSerialLists = false,
  hideQuote = false,
  screenshotStyle = false,
  /** Completed installation table — invoice # / order id open order & invoice views. */
  clickableInvoiceOrder = false,
}) {
  const [servicesModalOpen, setServicesModalOpen] = useState(false);
  const [serialModalOpen, setSerialModalOpen] = useState(false);

  const invoiceNum = String(record?.invoice_number || "").trim();
  const invoiceFile = String(record?.invoice_file || "").trim();
  const invoice = invoiceNum || "—";
  const orderIdRaw = record?.order_id;
  const orderId =
    orderIdRaw != null && String(orderIdRaw).trim() !== "" ? String(orderIdRaw).trim() : "";
  const orderLabel = orderId || "—";
  const quoteNumber = String(record?.quote_number || "").trim() || "—";

  const invoiceBody = (() => {
    if (invoice === "—") return <span className="ml-1 text-slate-500">—</span>;
    if (!clickableInvoiceOrder || !dashboardBase) {
      return (
        <span className={`${screenshotStyle ? "" : "ml-1"} font-semibold text-blue-600`}>
          {invoice}
        </span>
      );
    }
    if (invoiceFile) {
      return (
        <a
          href={`/uploads/${invoiceFile}`}
          target="_blank"
          rel="noopener noreferrer"
          className={`${screenshotStyle ? "" : "ml-1"} font-semibold text-blue-600 hover:underline`}
        >
          {invoice}
        </a>
      );
    }
    return (
      <Link
        href={`/${dashboardBase}/invoices/${encodeURIComponent(invoiceNum)}`}
        className={`${screenshotStyle ? "" : "ml-1"} font-semibold text-blue-600 hover:underline`}
      >
        {invoice}
      </Link>
    );
  })();

  const orderBody = (() => {
    if (orderLabel === "—") return <span className="ml-1 text-slate-500">—</span>;
    if (!clickableInvoiceOrder || !dashboardBase) {
      return (
        <span className={`${screenshotStyle ? "" : "ml-1"} font-semibold text-green-600`}>
          {orderLabel}
        </span>
      );
    }
    return (
      <Link
        href={`/${dashboardBase}/order/view/${encodeURIComponent(orderId)}`}
        className={`${screenshotStyle ? "" : "ml-1"} font-semibold text-green-600 hover:underline`}
      >
        {orderLabel}
      </Link>
    );
  })();
  const serviceIds = listUpcomingInstallationServiceIds(record);
  const serials = listOpenInstallationSerialNumbers(record);

  const renderServiceIdRow = (id, idx) =>
    dashboardBase ? (
      <div key={`${id}-${idx}`}>
        <Link
          href={`/${dashboardBase}/complete-service/${encodeURIComponent(id)}`}
          className="font-semibold text-orange-600 hover:underline"
        >
          {id}
        </Link>
      </div>
    ) : (
      <div key={`${id}-${idx}`} className="font-semibold text-orange-600">
        {id}
      </div>
    );

  const renderSerialRow = (sn, idx) =>
    dashboardBase ? (
      <div key={`${sn}-${idx}`}>
        <Link
          href={`/${dashboardBase}/warranty/service-records/${encodeURIComponent(sn)}`}
          className="font-mono font-semibold text-red-600 hover:underline"
        >
          {sn}
        </Link>
      </div>
    ) : (
      <div key={`${sn}-${idx}`} className="font-mono font-semibold text-red-600">
        {sn}
      </div>
    );

  const visibleServiceIds =
    serviceIds.length > LIST_PREVIEW_COUNT
      ? serviceIds.slice(0, LIST_PREVIEW_COUNT)
      : serviceIds;
  const serviceHidden =
    serviceIds.length > LIST_PREVIEW_COUNT
      ? serviceIds.length - LIST_PREVIEW_COUNT
      : 0;

  const visibleSerials =
    serials.length > LIST_PREVIEW_COUNT ? serials.slice(0, LIST_PREVIEW_COUNT) : serials;
  const serialHidden =
    serials.length > LIST_PREVIEW_COUNT ? serials.length - LIST_PREVIEW_COUNT : 0;

  return (
    <div
      className={`space-y-1 text-xs ${
        screenshotStyle ? "min-w-[7.5rem] text-[10px] leading-snug" : ""
      } ${className}`}
    >
      <div>
        {screenshotStyle ? (
          <span className="inline-flex rounded-md border border-indigo-300 bg-white px-2 py-1">
            {invoiceBody}
          </span>
        ) : (
          <>
            <span className="text-blue-600 font-bold">Inv:</span> {invoiceBody}
          </>
        )}
      </div>
      <div>
        <span className="font-bold text-slate-700">{screenshotStyle ? "Ord" : "Ord:"}</span>{" "}
        {orderBody}
      </div>
      {hideQuote ? null : (
        <div>
          <span className="text-cyan-700 font-bold">Quote:</span> {quoteNumber}
        </div>
      )}
      {hideServiceAndSerialLists ? null : (
        <>
          <div className="flex flex-wrap items-start gap-1.5">
            {serviceIdActions ? (
              <span className="shrink-0">{serviceIdActions}</span>
            ) : null}
            <div className="min-w-0 flex-1">
              <span className="font-bold text-orange-600">
                {screenshotStyle ? "Service" : "service_id:"}
              </span>
              {serviceIds.length === 0 ? (
                <span className="ml-1">—</span>
              ) : (
                <div className="mt-0.5 space-y-0.5">
                  {visibleServiceIds.map((id, idx) => renderServiceIdRow(id, idx))}
                  {serviceHidden > 0 ? (
                    <button
                      type="button"
                      onClick={() => setServicesModalOpen(true)}
                      className={openInstallationViewMoreBtnClassCompact}
                      title={`View all ${serviceIds.length} services`}
                    >
                      <Eye className="h-3 w-3" aria-hidden />
                      <span>+{serviceHidden} more</span>
                    </button>
                  ) : null}
                </div>
              )}
            </div>
          </div>

          <div>
            <span className="text-red-600 font-bold">S/N:</span>
            {serials.length === 0 ? (
              <span className="ml-1">—</span>
            ) : (
              <div className="mt-0.5 space-y-0.5">
                {visibleSerials.map((sn, idx) => renderSerialRow(sn, idx))}
                {serialHidden > 0 ? (
                  <button
                    type="button"
                    onClick={() => setSerialModalOpen(true)}
                    className={`${openInstallationViewMoreBtnClassCompact} font-sans`}
                    title={`View all ${serials.length} serial numbers`}
                  >
                    <Eye className="h-3 w-3" aria-hidden />
                    <span>+{serialHidden} more</span>
                  </button>
                ) : null}
              </div>
            )}
          </div>

          <OpenInstallationServicesModal
            isOpen={servicesModalOpen}
            onClose={() => setServicesModalOpen(false)}
            title={`Services (${serviceIds.length})`}
            row={record}
            dashboardBase={dashboardBase}
            showStatusEditor={false}
          />
          <OpenInstallationServicesModal
            isOpen={serialModalOpen}
            onClose={() => setSerialModalOpen(false)}
            title={`Serial numbers & services (${serials.length})`}
            row={record}
            dashboardBase={dashboardBase}
            showStatusEditor={false}
            showSerial
          />
        </>
      )}
    </div>
  );
}
