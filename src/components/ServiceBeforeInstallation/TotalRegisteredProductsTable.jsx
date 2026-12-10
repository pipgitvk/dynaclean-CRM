"use client";

import Link from "next/link";
import { useState } from "react";
import { Eye } from "lucide-react";
import { formatCrmDateOnly } from "@/lib/crmDateFormat";
import { formatCrmDatetimeForISTDisplay } from "@/lib/timezone";
import { formatFollowedAtDisplay } from "@/lib/enrichSbiLastFollowup";
import { isServiceRecordAssigned } from "@/lib/serviceRecordAssignment";
import { isAutoWarrantyRegisteredBy } from "@/lib/autoRegisterWarrantyOnDelivery";
import { effectiveSiteContactForDisplay } from "@/lib/serviceBeforeInstallationWpList";
import { SbiInstallationAddressCell } from "@/components/ServiceBeforeInstallation/SbiInstallationAddressCell";
import SbiStateBadge from "@/components/ServiceBeforeInstallation/SbiStateBadge";
import PaymentPendingOrderDetailsModal from "@/components/reports/PaymentPendingOrderDetailsModal";

const TH = "px-4 py-3.5 text-left text-xs font-bold uppercase tracking-wide text-slate-500";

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

function modelPillClass(model) {
  const s = String(model || "").trim();
  if (!s) return MODEL_PILL_CLASSES[0];
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h + s.charCodeAt(i) * (i + 1)) % MODEL_PILL_CLASSES.length;
  return MODEL_PILL_CLASSES[h];
}

function DetailField({ label, value, multiline = false }) {
  const text = value == null ? "" : String(value).trim();
  if (!text) return null;
  return (
    <div className={`text-xs text-slate-700 ${multiline ? "whitespace-pre-wrap" : ""}`}>
      <span className="font-semibold text-slate-500">{label}: </span>
      {text}
    </div>
  );
}

function salesPersonLabel(row) {
  const orderRep = String(row.order_sales_person || row.emp_name || "").trim();
  const registeredBy = String(row.registered_by || "").trim();
  return orderRep || registeredBy || "";
}

function registeredByLabel(row) {
  return String(row.registered_by || "").trim();
}

function registeredDateDisplay(row) {
  const raw = row.registered_at || row.invoice_date;
  if (!raw) return "";
  return formatCrmDateOnly(String(raw).slice(0, 10)) || formatDate(raw);
}

function RegistrationDateByCell({ row }) {
  const date = registeredDateDisplay(row);
  const by = registeredByLabel(row);
  if ((!date || date === "—") && !by) {
    return <span className="text-slate-400">—</span>;
  }
  return (
    <div className="min-w-[8rem] space-y-1">
      {date && date !== "—" ? (
        <div className="text-sm leading-snug text-slate-800">
          <span className="text-xs font-semibold text-slate-500">Regst. Date</span>
          <span className="mx-1 text-slate-400">–</span>
          <span className="font-medium tabular-nums text-slate-900">{date}</span>
        </div>
      ) : null}
      {by ? (
        <div className="text-sm leading-snug text-slate-800">
          <span className="text-xs font-semibold text-slate-500">Regst. By</span>
          <span className="mx-1 text-slate-400">–</span>
          <span className="text-base font-semibold text-slate-900">{by}</span>
        </div>
      ) : null}
    </div>
  );
}

function CompanyDetailBlock({ row }) {
  const hasAny =
    row.customer_name ||
    row.email ||
    row.contact_person ||
    row.contact ||
    row.customer_address;
  if (!hasAny) return <span className="text-slate-400">—</span>;
  return (
    <div className="min-w-[11rem] max-w-[16rem] space-y-0.5">
      <DetailField label="Company" value={row.customer_name} />
      <DetailField label="Email" value={row.email} />
      <DetailField label="Person" value={row.contact_person} />
      <DetailField label="Contact" value={row.contact} />
      <DetailField label="Address" value={row.customer_address} multiline />
    </div>
  );
}

function SiteContactDetailBlock({ row }) {
  const { site_person: displayPerson, site_contact: displayContact } =
    effectiveSiteContactForDisplay(row);
  const hasAny =
    row.installed_address || displayPerson || displayContact || row.site_email;
  if (!hasAny) return <span className="text-slate-400">—</span>;
  return (
    <div className="min-w-[11rem] max-w-[16rem] space-y-0.5">
      <DetailField label="Address" value={row.installed_address} multiline />
      <DetailField label="Person" value={displayPerson} />
      <DetailField label="Contact" value={displayContact} />
      <DetailField label="Email" value={row.site_email} />
    </div>
  );
}

function OrderIdOpenButton({ orderId, onOpen }) {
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

function InvoiceDetailBlock({ row, userRole = "" }) {
  const [orderModalId, setOrderModalId] = useState(null);
  const orderId = String(row.order_id || "").trim();
  const hasAny =
    row.invoice_number || row.invoice_date || row.invoice_file || orderId;
  if (!hasAny) return <span className="text-slate-400">—</span>;
  const invoiceFile = row.invoice_file ? String(row.invoice_file).trim() : "";
  return (
    <>
      <div className="min-w-[9rem] max-w-[14rem] space-y-0.5 text-xs">
        <DetailField label="#" value={row.invoice_number} />
        <DetailField label="Date" value={formatDate(row.invoice_date)} />
        {orderId ? (
          <OrderIdOpenButton orderId={orderId} onOpen={() => setOrderModalId(orderId)} />
        ) : null}
        {invoiceFile ? (
          <a
            href={`/uploads/${invoiceFile}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block font-semibold text-violet-700 underline hover:text-violet-900"
          >
            View File
          </a>
        ) : null}
      </div>
      <PaymentPendingOrderDetailsModal
        open={Boolean(orderModalId)}
        orderId={orderModalId}
        userRole={userRole}
        onClose={() => setOrderModalId(null)}
      />
    </>
  );
}

function ProductIdentityBlock({ row, customerHref, serialHref }) {
  const modelLabel = [row.product_name, row.model].filter(Boolean).join(" · ") || "—";
  const hasAny = row.customer_id || row.serial_number || modelLabel !== "—";
  if (!hasAny) return <span className="text-slate-400">—</span>;
  return (
    <div className="min-w-[10rem] max-w-[14rem] space-y-1 text-xs">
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
      <div className="text-slate-700">
        <span className="font-semibold text-slate-500">Serial: </span>
        {serialHref ? (
          <Link href={serialHref} className="font-semibold text-violet-700 hover:underline">
            {row.serial_number}
          </Link>
        ) : (
          <span>{row.serial_number || "—"}</span>
        )}
      </div>
      <div className="text-slate-800">
        <span className="font-semibold text-slate-500">Model: </span>
        {row.model ? (
          <span
            className={`inline-flex rounded-md border px-1.5 py-0.5 text-[11px] font-bold ${modelPillClass(row.model)}`}
          >
            {modelLabel}
          </span>
        ) : (
          <span>{modelLabel}</span>
        )}
      </div>
    </div>
  );
}

function SalesServiceTeamBlock({ row }) {
  const sales = salesPersonLabel(row);
  const engineer = isServiceRecordAssigned(row.service_engineer)
    ? String(row.service_engineer).trim()
    : "";
  const thirdParty = isServiceRecordAssigned(row.third_party_engineer)
    ? String(row.third_party_engineer).trim()
    : "";
  if (!sales && !engineer && !thirdParty) return <span className="text-slate-400">—</span>;
  return (
    <div className="min-w-[9rem] max-w-[13rem] space-y-0.5 text-xs">
      <DetailField label="Sales person" value={sales} />
      <DetailField label="Service engineer" value={engineer} />
      <DetailField label="Third party engineer" value={thirdParty} />
    </div>
  );
}

function InstallationWarrantyBlock({ row }) {
  const install = formatDate(row.installation_date);
  const warrantyEnd = formatDate(row.warranty_end_date);
  if (install === "—" && warrantyEnd === "—") {
    return <span className="text-slate-400">—</span>;
  }
  return (
    <div className="min-w-[8.5rem] space-y-0.5 text-xs">
      <DetailField label="Installation" value={install === "—" ? "" : install} />
      <DetailField label="Warranty end" value={warrantyEnd === "—" ? "" : warrantyEnd} />
    </div>
  );
}

function LastFollowupTableCell({ value, notes, className = "px-4 py-3.5 align-top" }) {
  const formatted = formatFollowedAtDisplay(value);
  const remark = String(notes || "").trim();
  if (!formatted && !remark) {
    return <td className={`min-w-[10.5rem] text-sm text-slate-400 ${className}`}>—</td>;
  }
  return (
    <td className={`min-w-[10.5rem] max-w-[14rem] text-sm align-top ${className}`}>
      {formatted ? (
        <div className="whitespace-nowrap">
          <span className="text-slate-500">Last Followed:</span>{" "}
          <span className="font-medium tabular-nums text-slate-800">{formatted}</span>
        </div>
      ) : (
        <span className="text-slate-400">—</span>
      )}
      {remark ? (
        <div
          className="mt-1 line-clamp-3 whitespace-pre-wrap break-words text-xs text-slate-500"
          title={remark}
        >
          {remark}
        </div>
      ) : null}
    </td>
  );
}

function registeredProductHistoryPayload(row) {
  return {
    machine_id: row.id,
    serial_number: row.serial_number,
    model: row.model,
    contact: row.contact,
    email: row.email,
    includeCustomerFollowups: false,
  };
}

export function TotalRegisteredProductActionCell({
  row,
  ProductFollowupIcons,
  onMachineHistory,
  onWarrantyAction,
  onServiceHistory,
}) {
  const serial = String(row.serial_number || "").trim();
  if (!serial) return <span className="text-slate-300">—</span>;

  const installed = Boolean(String(row.installed_address || "").trim());
  const isAutoRegistered = isAutoWarrantyRegisteredBy(row.registered_by);
  const btn =
    "block w-full min-w-[6.5rem] rounded-md px-2.5 py-1.5 text-center text-[11px] font-semibold text-white shadow-sm transition-colors";

  const runAction = (type) => {
    if (type === "history") {
      onMachineHistory?.(registeredProductHistoryPayload(row));
      return;
    }
    onWarrantyAction?.(type, serial, row);
  };

  return (
    <div className="flex flex-col gap-1">
      {ProductFollowupIcons ? (
        <ProductFollowupIcons
          product={registeredProductHistoryPayload(row)}
          className="!mt-0 mb-0.5"
          variant="icon"
        />
      ) : null}
      {!installed && !isAutoRegistered ? (
        <button
          type="button"
          className={`${btn} bg-green-700 hover:bg-green-800`}
          onClick={() => runAction("install")}
        >
          Install
        </button>
      ) : null}
      <button
        type="button"
        className={`${btn} bg-red-700 hover:bg-red-800`}
        onClick={() => runAction("complaint")}
      >
        Complaint
      </button>
      <button
        type="button"
        className={`${btn} bg-amber-600 hover:bg-amber-700`}
        onClick={() => runAction("edit")}
      >
        Edit
      </button>
      <button
        type="button"
        className={`${btn} bg-slate-700 hover:bg-slate-800`}
        onClick={() => onServiceHistory?.(serial)}
      >
        Service History
      </button>
    </div>
  );
}

export function TotalRegisteredProductsTableHead() {
  return (
    <tr>
      <th className={TH}>#</th>
      <th className={TH}>Customer / Serial / Model</th>
      <th className={TH}>Regst. Date</th>
      <th className={TH}>Company</th>
      <th className={TH}>Site Contact</th>
      <th className={TH}>State</th>
      <th className={TH}>Delivery Address</th>
      <th className={TH}>Installation / Warranty</th>
      <th className={TH}>Invoice</th>
      <th className={TH}>Sales / Service</th>
      <th className={TH}>Last Followed</th>
      <th className={`${TH} text-right min-w-[7rem]`}>Action</th>
    </tr>
  );
}

export function TotalRegisteredProductsTableRows({
  rows,
  dashboardBase,
  page = 0,
  pageSize = 50,
  userRole = "",
  ProductFollowupIcons,
  onMachineHistory,
  onWarrantyAction,
  onServiceHistory,
}) {
  return rows.map((row, idx) => {
    const rowNum = page * pageSize + idx + 1;
    const serialHref = row.serial_number
      ? `/${dashboardBase}/warranty/service-records/${encodeURIComponent(row.serial_number)}`
      : null;
    const customerHref = row.customer_id
      ? `/${dashboardBase}/view-customer/${row.customer_id}`
      : null;
    const zebra = idx % 2 === 0 ? "bg-white" : "bg-violet-50/35";
    return (
      <tr key={row.id || row.serial_number || rowNum} className={`${zebra} align-top hover:bg-violet-50/55`}>
        <td className="whitespace-nowrap px-4 py-3.5 text-sm tabular-nums text-slate-500">{rowNum}</td>
        <td className="px-4 py-3.5 align-top">
          <ProductIdentityBlock row={row} customerHref={customerHref} serialHref={serialHref} />
        </td>
        <td className="px-4 py-3.5 align-top">
          <RegistrationDateByCell row={row} />
        </td>
        <td className="px-4 py-3.5 align-top">
          <CompanyDetailBlock row={row} />
        </td>
        <td className="px-4 py-3.5 align-top">
          <SiteContactDetailBlock row={row} />
        </td>
        <td className="whitespace-nowrap px-4 py-3.5 text-sm">
          <SbiStateBadge state={row.state} />
        </td>
        <td className="min-w-[10rem] max-w-[18rem] px-4 py-3.5 align-top text-sm text-slate-700">
          <SbiInstallationAddressCell row={row} />
        </td>
        <td className="px-4 py-3.5 align-top">
          <InstallationWarrantyBlock row={row} />
        </td>
        <td className="px-4 py-3.5 align-top">
          <InvoiceDetailBlock row={row} userRole={userRole} />
        </td>
        <td className="px-4 py-3.5 align-top">
          <SalesServiceTeamBlock row={row} />
        </td>
        <LastFollowupTableCell
          value={row.last_followup_at}
          notes={row.last_followup_notes}
          className="px-4 py-3.5 align-top"
        />
        <td className="px-4 py-3.5 text-right align-top">
          <TotalRegisteredProductActionCell
            row={row}
            ProductFollowupIcons={ProductFollowupIcons}
            onMachineHistory={onMachineHistory}
            onWarrantyAction={onWarrantyAction}
            onServiceHistory={onServiceHistory}
          />
        </td>
      </tr>
    );
  });
}