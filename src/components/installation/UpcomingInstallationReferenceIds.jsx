"use client";

import Link from "next/link";
import { useState } from "react";
import { Eye } from "lucide-react";
import { listUpcomingInstallationServiceIds } from "@/components/installation/UpcomingInstallationServiceStatusColumn";
import { listOpenInstallationSerialNumbers } from "@/lib/openInstallationServiceLineItems";
import OpenInstallationServicesModal from "@/components/installation/OpenInstallationServicesModal";
import { openInstallationViewMoreBtnClassCompact } from "@/components/installation/openInstallationViewMoreBtnClass";
import { sbiSerialReportsHref } from "@/lib/serviceBeforeInstallationSerialReports";

const LIST_PREVIEW_COUNT = 3;

/** Invoice, order, service IDs, and serial numbers for upcoming installation rows. */
export default function UpcomingInstallationReferenceIds({
  record,
  className = "",
  serviceIdActions = null,
  dashboardBase = "",
  /** When true, only invoice + order — no service ID / serial lists in the table. */
  hideServiceAndSerialLists = false,
  /** Show service_id even when hideServiceAndSerialLists is true. */
  showServiceId = false,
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
  const hideServiceIds = hideServiceAndSerialLists && !showServiceId;
  const hideSerials = hideServiceAndSerialLists;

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

  const renderSerialRow = (sn, idx) => {
    const href = sbiSerialReportsHref(dashboardBase, sn);
    return dashboardBase && href ? (
      <div key={`${sn}-${idx}`}>
        <Link
          href={href}
          className="font-mono text-[12px] font-extrabold tracking-tight text-red-700 hover:underline"
        >
          {sn}
        </Link>
      </div>
    ) : (
      <div key={`${sn}-${idx}`} className="font-mono text-[12px] font-extrabold tracking-tight text-red-700">
        {sn}
      </div>
    );
  };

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

  const serviceListModals = (
    <>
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
  );

  if (screenshotStyle) {
    const primaryServiceId = serviceIds[0] || "";
    const primarySerial = serials[0] || "";
    const serviceValueClass = "font-semibold text-rose-800 hover:underline";
    const serviceValueClassStatic = "font-semibold text-rose-800";
    const serialValueClass =
      "font-mono text-[12px] font-extrabold tracking-tight text-rose-900 hover:underline";
    const serialValueClassStatic =
      "font-mono text-[12px] font-extrabold tracking-tight text-rose-900";

    const invoicePillContent =
      invoice === "—" ? (
        <span className="text-slate-500">—</span>
      ) : clickableInvoiceOrder && dashboardBase && invoiceFile ? (
        <a
          href={`/uploads/${invoiceFile}`}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-slate-800 hover:underline"
        >
          {invoice}
        </a>
      ) : clickableInvoiceOrder && dashboardBase ? (
        <Link
          href={`/${dashboardBase}/invoices/${encodeURIComponent(invoiceNum)}`}
          className="font-semibold text-slate-800 hover:underline"
        >
          {invoice}
        </Link>
      ) : (
        <span className="font-semibold text-slate-800">{invoice}</span>
      );

    const orderValue =
      orderLabel === "—" ? (
        <span className="text-slate-500">—</span>
      ) : clickableInvoiceOrder && dashboardBase ? (
        <Link
          href={`/${dashboardBase}/order/view/${encodeURIComponent(orderId)}`}
          className="font-semibold text-slate-800 hover:underline"
        >
          {orderLabel}
        </Link>
      ) : (
        <span className="font-semibold text-slate-800">{orderLabel}</span>
      );

    return (
      <div
        className={`min-w-[9rem] space-y-1.5 text-[11px] font-semibold leading-snug text-slate-800 ${className}`}
      >
        <div>
          <span className="inline-flex max-w-full rounded-full border border-indigo-300 bg-white px-2.5 py-1 shadow-sm">
            {invoicePillContent}
          </span>
        </div>
        <div className="text-slate-900">
          <span className="font-semibold text-slate-800">Ord </span>
          {orderValue}
        </div>
        {hideServiceIds ? null : (
            <div className="flex flex-wrap items-baseline gap-x-1 text-slate-900">
              {serviceIdActions ? (
                <span className="shrink-0">{serviceIdActions}</span>
              ) : null}
              <span className="font-semibold text-slate-800">Service </span>
              {!primaryServiceId ? (
                <span className="text-slate-500">—</span>
              ) : dashboardBase ? (
                <Link
                  href={`/${dashboardBase}/complete-service/${encodeURIComponent(primaryServiceId)}`}
                  className={serviceValueClass}
                >
                  {primaryServiceId}
                </Link>
              ) : (
                <span className={serviceValueClassStatic}>{primaryServiceId}</span>
              )}
              {serviceHidden > 0 ? (
                <button
                  type="button"
                  onClick={() => setServicesModalOpen(true)}
                  className={`${openInstallationViewMoreBtnClassCompact} ml-1`}
                  title={`View all ${serviceIds.length} services`}
                >
                  <Eye className="h-3 w-3" aria-hidden />
                  <span>+{serviceHidden}</span>
                </button>
              ) : null}
            </div>
        )}
        {hideSerials ? null : (
            <div className="flex flex-wrap items-baseline gap-x-1 text-slate-900">
              <span className="font-semibold text-slate-800">S/N </span>
              {!primarySerial ? (
                <span className="text-slate-500">—</span>
              ) : dashboardBase && sbiSerialReportsHref(dashboardBase, primarySerial) ? (
                <Link
                  href={sbiSerialReportsHref(dashboardBase, primarySerial)}
                  className={serialValueClass}
                >
                  {primarySerial}
                </Link>
              ) : (
                <span className={serialValueClassStatic}>{primarySerial}</span>
              )}
              {serialHidden > 0 ? (
                <button
                  type="button"
                  onClick={() => setSerialModalOpen(true)}
                  className={`${openInstallationViewMoreBtnClassCompact} ml-1 font-sans`}
                  title={`View all ${serials.length} serial numbers`}
                >
                  <Eye className="h-3 w-3" aria-hidden />
                  <span>+{serialHidden}</span>
                </button>
              ) : null}
            </div>
        )}
        {serviceListModals}
      </div>
    );
  }

  return (
    <div className={`space-y-1 text-xs ${className}`}>
      <div>
        <span className="font-bold text-blue-600">Inv:</span> {invoiceBody}
      </div>
      <div>
        <span className="font-bold text-slate-700">Ord:</span> {orderBody}
      </div>
      {hideQuote ? null : (
        <div>
          <span className="font-bold text-cyan-700">Quote:</span> {quoteNumber}
        </div>
      )}
      {hideServiceIds ? null : (
          <div className="flex flex-wrap items-start gap-1.5">
            {serviceIdActions ? (
              <span className="shrink-0">{serviceIdActions}</span>
            ) : null}
            <div className="min-w-0 flex-1">
              <span className="font-bold text-orange-600">service_id:</span>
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
      )}
      {hideSerials ? null : (
          <div>
            <span className="font-bold text-red-600">S/N:</span>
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
      )}
      {serviceListModals}
    </div>
  );
}
