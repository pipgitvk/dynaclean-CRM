"use client";

import Link from "next/link";
import { useState } from "react";
import { Eye } from "lucide-react";
import { formatCrmDateOnly } from "@/lib/crmDateFormat";
import { formatCrmDatetimeForISTDisplay } from "@/lib/timezone";
import { parseOpenInstallationServiceReportIds } from "@/lib/openInstallationServiceLineItems";
import { OpenInstallationServiceReportButtons } from "@/components/installation/OpenInstallationReportButton";
import { SbiInstallationAddressCell } from "@/components/ServiceBeforeInstallation/SbiInstallationAddressCell";
import SbiStateBadge from "@/components/ServiceBeforeInstallation/SbiStateBadge";
import PaymentPendingOrderDetailsModal from "@/components/reports/PaymentPendingOrderDetailsModal";

const TH = "px-4 py-3.5 text-left text-xs font-bold uppercase tracking-wide text-slate-500";

const SERIAL_NUMBER_CLASS =
  "font-mono text-[12px] font-extrabold tracking-tight text-rose-900";
const SERIAL_NUMBER_LINK_CLASS = `${SERIAL_NUMBER_CLASS} hover:underline`;

function serialReportsHref(dashboardBase, serialNumber) {
  const serial = String(serialNumber || "").trim();
  const base = String(dashboardBase || "").trim();
  if (!serial || !base) return null;
  return `/${base}/service-before-installation/serial-reports/${encodeURIComponent(serial)}`;
}

const MODEL_PILL_CLASSES = [
  "bg-violet-100 text-violet-900 border-violet-200/80",
  "bg-sky-100 text-sky-900 border-sky-200/80",
  "bg-emerald-100 text-emerald-900 border-emerald-200/80",
  "bg-amber-100 text-amber-900 border-amber-200/80",
  "bg-fuchsia-100 text-fuchsia-800 border-fuchsia-200/80",
  "bg-cyan-100 text-cyan-900 border-cyan-200/80",
];

function formatDate(raw) {
  if (!raw) return "—";
  return formatCrmDatetimeForISTDisplay(raw) || formatCrmDateOnly(String(raw).slice(0, 10)) || "—";
}

function formatDateShort(raw) {
  if (!raw) return "";
  return formatCrmDateOnly(String(raw).slice(0, 10)) || "";
}

function modelPillClass(model) {
  const s = String(model || "").trim();
  if (!s) return MODEL_PILL_CLASSES[0];
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h + s.charCodeAt(i) * (i + 1)) % MODEL_PILL_CLASSES.length;
  return MODEL_PILL_CLASSES[h];
}

function DetailField({ label, value, multiline = false, boldValue = false }) {
  const text = value == null ? "" : String(value).trim();
  if (!text) return null;
  return (
    <div className={`text-xs text-slate-700 ${multiline ? "whitespace-pre-wrap" : ""}`}>
      <span className="font-semibold text-slate-500">{label}: </span>
      <span className={boldValue ? "font-bold text-slate-900" : ""}>{text}</span>
    </div>
  );
}

function salesPersonLabel(row) {
  const orderRep = String(row.order_sales_person || row.emp_name || "").trim();
  return orderRep || "";
}

function registeredByLabel(row) {
  return String(row.registered_by || "").trim();
}

function registeredDateDisplay(row) {
  const raw = row.registered_at || row.invoice_date;
  if (!raw) return "";
  return formatCrmDateOnly(String(raw).slice(0, 10)) || formatDate(raw);
}

export function RegistrationDateByCell({ row }) {
  const date = registeredDateDisplay(row);
  const by = registeredByLabel(row);
  if ((!date || date === "—") && !by) {
    return <span className="text-slate-400">—</span>;
  }
  return (
    <div className="min-w-[8rem] space-y-1">
      {date && date !== "—" ? (
        <div className="text-sm leading-snug text-slate-800">
          <span className="text-xs font-semibold text-slate-500">Reg. Date</span>
          <span className="mx-1 text-slate-400">–</span>
          <span className="font-medium tabular-nums text-slate-900">{date}</span>
        </div>
      ) : null}
      {by ? (
        <div className="text-sm leading-snug text-slate-800">
          <span className="text-xs font-semibold text-slate-500">Reg. By</span>
          <span className="mx-1 text-slate-400">–</span>
          <span className="font-semibold text-slate-900">{by}</span>
        </div>
      ) : null}
    </div>
  );
}

function deliveryProofHref(proof) {
  const p = String(proof || "").trim();
  if (!p) return "";
  if (/^https?:\/\//i.test(p)) return p;
  if (p.startsWith("/")) return p;
  return `/uploads/${p}`;
}

function DeliveryDateProofCell({ row }) {
  const delivered = formatDateShort(row.delivered_on) || formatDate(row.delivered_on);
  const expected = formatDateShort(row.delivery_date) || formatDate(row.delivery_date);
  const proof = deliveryProofHref(row.delivery_proof);
  if (!delivered && (!expected || expected === "—") && !proof) {
    return <span className="text-slate-400">—</span>;
  }
  return (
    <div className="min-w-[8.5rem] space-y-1 text-xs">
      {delivered && delivered !== "—" ? (
        <div className="text-sm text-slate-800">
          <span className="font-bold text-slate-900">Delivered</span>
          <span className="mx-1 font-bold text-slate-400">–</span>
          <span className="tabular-nums font-bold text-slate-900">{delivered}</span>
        </div>
      ) : null}
      {expected && expected !== "—" ? (
        <div className="text-sm text-slate-800">
          <span className="font-bold text-slate-900">Date</span>
          <span className="mx-1 font-bold text-slate-400">–</span>
          <span className="tabular-nums font-bold text-slate-900">{expected}</span>
        </div>
      ) : null}
      {proof ? (
        <a
          href={proof}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-block font-semibold text-violet-700 underline hover:text-violet-900"
        >
          Delivery proof
        </a>
      ) : null}
    </div>
  );
}

function OrderIdOpenButton({ orderId, dashboardBase, onOpen }) {
  if (dashboardBase) {
    return (
      <Link
        href={`/${dashboardBase}/order/${encodeURIComponent(orderId)}`}
        className="inline-flex items-center gap-1 rounded-md border border-violet-200 bg-violet-50 px-2 py-0.5 font-semibold text-violet-800 hover:bg-violet-100 hover:underline"
        title="View order"
      >
        <Eye className="h-3 w-3 shrink-0" aria-hidden />
        <span>
          <span className="font-medium text-slate-500">Order</span> {orderId}
        </span>
      </Link>
    );
  }
  return (
    <button
      type="button"
      onClick={onOpen}
      className="inline-flex items-center gap-1 rounded-md border border-violet-200 bg-violet-50 px-2 py-0.5 text-left font-semibold text-violet-800 hover:bg-violet-100 hover:underline"
      title="View order details"
    >
      <Eye className="h-3 w-3 shrink-0" aria-hidden />
      <span>
        <span className="font-medium text-slate-500">Order</span> {orderId}
      </span>
    </button>
  );
}

function OrderDetailsCell({ row, dashboardBase, customerHref, serialHref, userRole = "" }) {
  const [orderModalId, setOrderModalId] = useState(null);
  const orderId = String(row.order_id || "").trim();
  const invoice = String(row.invoice_number || "").trim();
  const hasAny = orderId || row.serial_number || row.customer_id || invoice;
  if (!hasAny) return <span className="text-slate-400">—</span>;

  return (
    <>
      <div className="min-w-[10rem] max-w-[14rem] space-y-1 text-xs">
        {orderId ? (
          <div>
            <OrderIdOpenButton
              orderId={orderId}
              dashboardBase={dashboardBase}
              onOpen={() => setOrderModalId(orderId)}
            />
          </div>
        ) : null}
        <div className="text-slate-700">
          <span className="font-semibold text-slate-500">Serial: </span>
          {serialHref ? (
            <Link href={serialHref} className={SERIAL_NUMBER_LINK_CLASS}>
              {row.serial_number}
            </Link>
          ) : (
            <span className={SERIAL_NUMBER_CLASS}>{row.serial_number || "—"}</span>
          )}
        </div>
        <div className="text-slate-700">
          <span className="font-semibold text-slate-500">Customer ID: </span>
          {customerHref ? (
            <Link href={customerHref} className="font-semibold text-violet-700 hover:underline">
              {row.customer_id}
            </Link>
          ) : (
            <span>{row.customer_id || "—"}</span>
          )}
        </div>
        {invoice ? (
          <div className="text-slate-700">
            <span className="font-semibold text-slate-500">Invoice: </span>
            <span className="font-medium text-slate-900">{invoice}</span>
          </div>
        ) : null}
      </div>
      {!dashboardBase && orderId ? (
        <PaymentPendingOrderDetailsModal
          open={Boolean(orderModalId)}
          orderId={orderModalId}
          userRole={userRole}
          onClose={() => setOrderModalId(null)}
        />
      ) : null}
    </>
  );
}

function ModelCell({ row }) {
  const model = String(row.model || "").trim();
  const label = model || String(row.product_name || "").trim();
  if (!label) return <span className="text-slate-400">—</span>;
  return (
    <span
      className={`inline-flex rounded-lg border px-2.5 py-1 text-xs font-bold ${modelPillClass(model || label)}`}
    >
      {label}
    </span>
  );
}

function CompanyContactCell({ row }) {
  const email = String(row.email || "").trim();
  const hasAny = row.customer_name || row.contact_person || row.contact || email;
  if (!hasAny) return <span className="text-slate-400">—</span>;
  return (
    <div className="min-w-[11rem] max-w-[16rem] space-y-0.5">
      <DetailField label="Company" value={row.customer_name} boldValue />
      <DetailField label="Person" value={row.contact_person} boldValue />
      <DetailField label="Contact" value={row.contact} boldValue />
      {email ? <DetailField label="Email" value={email} boldValue /> : null}
    </div>
  );
}

function SalesUserCell({ row }) {
  const sales = salesPersonLabel(row);
  if (!sales) return <span className="text-slate-400">—</span>;
  return <span className="text-sm font-medium text-slate-900">{sales}</span>;
}

function totalRegisteredReportServiceIds(row) {
  const map = parseOpenInstallationServiceReportIds(row?.installation_report_ids);
  return [...map.entries()]
    .filter(([, ids]) => ids?.length)
    .map(([serviceId]) => String(serviceId).trim())
    .filter(Boolean);
}

export function TotalRegisteredProductActionCell({
  row,
  dashboardBase = "",
  onWarrantyAction,
}) {
  const serial = String(row.serial_number || "").trim();
  if (!serial) return <span className="text-slate-300">—</span>;

  const btn =
    "inline-flex items-center justify-center rounded-md px-2.5 py-1.5 text-center text-[11px] font-semibold text-white shadow-sm transition-colors";

  const reportServiceIds = totalRegisteredReportServiceIds(row);

  return (
    <div className="flex flex-col items-stretch gap-1.5">
      <button
        type="button"
        className={`${btn} bg-red-700 hover:bg-red-800`}
        onClick={() => onWarrantyAction?.("complaint", serial, row)}
      >
        Complaint
      </button>
      {reportServiceIds.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1">
          {reportServiceIds.map((serviceId) => (
            <OpenInstallationServiceReportButtons
              key={serviceId}
              row={row}
              dashboardBase={dashboardBase}
              serviceId={serviceId}
              iconOnly
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function TotalRegisteredProductsTableHead() {
  return (
    <tr>
      <th className={TH}>Reg. Date / By</th>
      <th className={TH}>Delivery</th>
      <th className={TH}>Order Details</th>
      <th className={TH}>Model</th>
      <th className={TH}>Company / Contact</th>
      <th className={TH}>Delivery Address</th>
      <th className={TH}>State</th>
      <th className={TH}>Sales User</th>
      <th className={`${TH} text-right min-w-[6rem]`}>Action</th>
    </tr>
  );
}

export function TotalRegisteredProductsTableRows({
  rows,
  dashboardBase,
  page = 0,
  pageSize = 50,
  userRole = "",
  onWarrantyAction,
}) {
  return rows.map((row, idx) => {
    const rowKey = row.id || row.serial_number || `tr-${page * pageSize + idx}`;
    const serialHref = serialReportsHref(dashboardBase, row.serial_number);
    const customerHref = row.customer_id
      ? `/${dashboardBase}/view-customer/${row.customer_id}`
      : null;
    const zebra = idx % 2 === 0 ? "bg-white" : "bg-violet-50/35";
    return (
      <tr key={rowKey} className={`${zebra} align-top hover:bg-violet-50/55`}>
        <td className="px-4 py-3.5 align-top">
          <RegistrationDateByCell row={row} />
        </td>
        <td className="px-4 py-3.5 align-top">
          <DeliveryDateProofCell row={row} />
        </td>
        <td className="px-4 py-3.5 align-top">
          <OrderDetailsCell
            row={row}
            dashboardBase={dashboardBase}
            customerHref={customerHref}
            serialHref={serialHref}
            userRole={userRole}
          />
        </td>
        <td className="px-4 py-3.5 align-top">
          <ModelCell row={row} />
        </td>
        <td className="px-4 py-3.5 align-top">
          <CompanyContactCell row={row} />
        </td>
        <td className="min-w-[10rem] max-w-[18rem] px-4 py-3.5 align-top text-sm text-slate-700">
          <SbiInstallationAddressCell row={row} />
        </td>
        <td className="whitespace-nowrap px-4 py-3.5 text-sm">
          <SbiStateBadge state={row.state} />
        </td>
        <td className="px-4 py-3.5 align-top">
          <SalesUserCell row={row} />
        </td>
        <td className="px-4 py-3.5 text-right align-top">
          <TotalRegisteredProductActionCell
            row={row}
            dashboardBase={dashboardBase}
            onWarrantyAction={onWarrantyAction}
          />
        </td>
      </tr>
    );
  });
}