"use client";

import Link from "next/link";
import { formatCrmDateOnly } from "@/lib/crmDateFormat";
import { formatFollowedAtDisplay } from "@/lib/enrichSbiLastFollowup";
import { serialReportModelName } from "@/lib/serialReportModelName";
import { SbiInstallationAddressCell } from "@/components/ServiceBeforeInstallation/SbiInstallationAddressCell";
import SbiStateBadge from "@/components/ServiceBeforeInstallation/SbiStateBadge";
import { OpenCompletionsActionsCell } from "@/components/ServiceBeforeInstallation/OpenCompletionsComplaintTable";
import { sbiMachineReportsHref } from "@/lib/serviceBeforeInstallationMachineReports";

const TH =
  "px-1.5 py-3.5 text-left text-[10px] font-extrabold uppercase tracking-wide text-slate-900";

const HEADERS = [
  ["Delivery / Customer", "bg-pink-200"],
  ["Order / Model", "bg-sky-200"],
  ["State", "bg-amber-200"],
  ["Company", "bg-violet-200"],
  ["Delivery Address", "bg-emerald-200"],
  ["Sales Person", "bg-teal-200"],
  ["Last Follow-up", "bg-orange-200"],
  ["Next Follow-up", "bg-cyan-200"],
  ["Actions", "bg-fuchsia-200"],
];

function formatDeliveryDate(value) {
  if (value == null || value === "") return "—";
  const s = String(value).trim();
  if (!s || s.startsWith("0000-00-00")) return "—";
  return formatCrmDateOnly(s) || s.slice(0, 10) || s;
}

function salesPersonLabel(row) {
  return (
    String(row.order_sales_person || row.registered_by || row.emp_name || "").trim() || "—"
  );
}

function machineFollowupRowForActions(row) {
  return {
    ...row,
    machine_id: row.machine_id ?? row.id,
    model: serialReportModelName(row.product_name, row.model),
  };
}

function MachineFollowupCompanyCell({ row }) {
  const company = String(row.customer_name || "").trim();
  const person = String(row.contact_person || row.site_person || "").trim();
  const phone = String(row.contact || "").trim();
  const email = String(row.email || "").trim();
  const hasAny = company || person || phone || email;
  if (!hasAny) return <span className="text-slate-400">—</span>;
  return (
    <div className="min-w-[9rem] max-w-[14rem] space-y-0.5">
      {company ? (
        <div className="break-words text-sm font-semibold text-slate-900">{company}</div>
      ) : null}
      {person ? (
        <div className="break-words text-xs font-medium text-slate-800">{person}</div>
      ) : null}
      {phone ? (
        <div className="text-xs font-extrabold tabular-nums text-slate-900">{phone}</div>
      ) : null}
      {email ? (
        <div className="break-all text-xs text-slate-600">{email}</div>
      ) : null}
    </div>
  );
}

export function MachineFollowupTableHead() {
  return (
    <tr>
      {HEADERS.map(([label, color]) => (
        <th
          key={label}
          className={`${TH} ${label === "Actions" ? "min-w-[10.5rem]" : ""}`}
        >
          <div className={`min-h-9 rounded-xl px-2.5 py-2.5 ${color}`}>{label}</div>
        </th>
      ))}
    </tr>
  );
}

export function MachineFollowupTableRows({
  rows,
  dashboardBase,
  page,
  pageSize,
  userRole = "",
  onMachineFollowUp,
  onMachineHistory,
  onAssignEngineer,
  onRefreshRows,
  onRowUpdated,
}) {
  const tints = ["bg-pink-50", "bg-blue-50", "bg-emerald-50", "bg-amber-50"];

  return rows.map((row, idx) => {
    const tint = tints[(page * pageSize + idx) % tints.length];
    const customerId = Number(row.customer_id);
    const customerHref =
      Number.isFinite(customerId) && customerId > 0
        ? `/${dashboardBase}/view-customer/${customerId}`
        : null;
    const orderId = String(row.order_id || "").trim();
    const model = serialReportModelName(row.product_name, row.model);
    const serial = String(row.serial_number || "").trim();
    const reportHref = sbiMachineReportsHref(dashboardBase, serial);
    const lastAt = formatFollowedAtDisplay(row.last_followup_at);
    const lastAction = String(row.last_followup_notes ?? row.last_followup_action ?? "").trim();
    const lastFollowupBy = String(row.last_followup_by || "").trim();
    const nextAt =
      formatFollowedAtDisplay(row.next_followup_date) || formatDeliveryDate(row.next_followup_date);
    const machineCount = Number(row.machine_count || 0);
    const actionRow = machineFollowupRowForActions(row);

    return (
      <tr
        key={row.id || `${row.customer_id}-${idx}`}
        className={`${tint} border-b-2 border-white hover:bg-violet-100/80`}
      >
        <td className="min-w-[8rem] px-3 py-4 align-top">
          <div className="text-xs font-semibold tabular-nums text-slate-600">
            {formatDeliveryDate(row.delivery_date)}
          </div>
          {customerHref ? (
            <Link
              href={customerHref}
              className="mt-1 block font-mono text-sm font-extrabold text-violet-700 hover:underline"
            >
              {row.customer_id}
            </Link>
          ) : (
            <span className="mt-1 block font-mono text-sm font-extrabold text-slate-500">—</span>
          )}
          {machineCount > 1 ? (
            <span className="mt-1 block text-[10px] font-bold text-slate-500">
              +{machineCount - 1} more machine{machineCount - 1 === 1 ? "" : "s"}
            </span>
          ) : null}
        </td>
        <td className="min-w-[7rem] px-3 py-4 align-top text-xs">
          {orderId ? (
            <Link
              href={`/${dashboardBase}/order/${encodeURIComponent(orderId)}`}
              className="font-bold text-violet-700 hover:underline"
            >
              {orderId}
            </Link>
          ) : (
            <span className="text-slate-400">—</span>
          )}
          {model ? (
            <span className="mt-2 inline-block rounded-lg border border-blue-300 bg-blue-100 px-2 py-1 font-mono text-[11px] font-extrabold text-blue-900">
              {model}
            </span>
          ) : null}
          {serial ? (
            reportHref ? (
              <Link
                href={reportHref}
                className="mt-1 block font-mono text-[11px] font-semibold text-orange-700 hover:underline"
              >
                {serial}
              </Link>
            ) : (
              <div className="mt-1 font-mono text-[11px] font-semibold text-orange-700">{serial}</div>
            )
          ) : null}
        </td>
        <td className="min-w-[5rem] px-3 py-4 align-top">
          <SbiStateBadge state={row.state} className="text-[11px] font-extrabold" />
        </td>
        <td className="min-w-[9rem] max-w-[14rem] px-3 py-4 align-top">
          <MachineFollowupCompanyCell row={row} />
        </td>
        <td className="min-w-[10rem] max-w-[18rem] px-3 py-4 align-top text-xs">
          <SbiInstallationAddressCell row={row} />
        </td>
        <td className="min-w-[7rem] px-3 py-4 align-top text-sm font-semibold text-slate-800">
          {salesPersonLabel(row)}
        </td>
        <td className="min-w-[9rem] max-w-[14rem] px-3 py-4 align-top text-xs">
          {!lastAt && !lastAction && !lastFollowupBy ? (
            <span className="text-slate-400">—</span>
          ) : (
            <>
              {lastFollowupBy ? (
                <div className="font-extrabold text-slate-900">{lastFollowupBy}</div>
              ) : null}
              {lastAt ? (
                <div
                  className={`tabular-nums font-semibold text-amber-700 ${lastFollowupBy ? "mt-1" : ""}`}
                >
                  {lastAt}
                </div>
              ) : !lastFollowupBy && !lastAction ? (
                <span className="text-slate-400">—</span>
              ) : null}
              {lastAction ? (
                <div className="mt-1 line-clamp-3 whitespace-pre-wrap break-words font-medium text-slate-800">
                  {lastAction}
                </div>
              ) : null}
            </>
          )}
        </td>
        <td className="min-w-[7rem] whitespace-nowrap px-3 py-4 align-top text-xs font-bold tabular-nums text-cyan-800">
          {nextAt && nextAt !== "—" ? nextAt : "—"}
        </td>
        <td className="min-w-[10.5rem] px-3 py-4 align-top">
          <OpenCompletionsActionsCell
            row={actionRow}
            dashboardBase={dashboardBase}
            openCompletionsBucket="pending"
            userRole={userRole}
            onMachineFollowUp={onMachineFollowUp}
            onMachineHistory={onMachineHistory}
            onAssignEngineer={onAssignEngineer}
            onRefreshRows={onRefreshRows}
            onRowUpdated={onRowUpdated}
            showSerialReportsWhenSerial
            machineReportsDetail
          />
        </td>
      </tr>
    );
  });
}