"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import toast, { Toaster } from "react-hot-toast";
import {
  AlertTriangle,
  BarChart3,
  Building2,
  CalendarClock,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  Eye,
  FilePlus,
  FileText,
  Loader2,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  Plus,
  Shield,
  ShieldCheck,
  UserPlus,
  Video,
  Wrench,
  X,
  History,
  Pencil,
  Trash2,
} from "lucide-react";
import { formatSbiNum } from "@/components/ServiceBeforeInstallation/ServiceBeforeInstallationKpiCard";
import OpenInstallationOverdueDashboardCard from "@/components/ServiceBeforeInstallation/OpenInstallationOverdueDashboardCard";
import OpenInstallationNotRegisteredDashboardCard from "@/components/ServiceBeforeInstallation/OpenInstallationNotRegisteredDashboardCard";
import OpenCompletionsHeaderDashboardCards from "@/components/ServiceBeforeInstallation/OpenCompletionsHeaderDashboardCards";
import {
  displayComplaintDateForServiceRecord,
  displayRegDateForServiceRecord,
} from "@/lib/serviceRecordComplaintDisplay";
import {
  getActiveAmcKpiMeta,
  getActiveWarrantyKpiMeta,
  getSegmentMeta,
  MACHINE_FOLLOWUP_KPI_API,
  MACHINE_FOLLOWUP_LIST_API,
  OPEN_INSTALLATION_OVERDUE_DASHBOARD_CARD,
  openCompletionsTableCountApi,
  openCompletionsTableListApi,
  OPEN_INSTALLATION_GOOGLE_FEEDBACK_API,
  isOpenInstallationNotRegisteredTable,
  openInstallationKpiCardIdFromFilter,
  openInstallationTableCountApi,
  openInstallationTableListApi,
} from "@/lib/serviceBeforeInstallationHub";
import { openCompletionsBucketRecordCount } from "@/lib/openCompletionsKpiSql";
import {
  isTempSerialNumber,
  openInstallationBucketRecordCount,
} from "@/lib/openInstallationKpiSql";
import { activeAmcBucketRecordCount } from "@/lib/activeAmcKpiSql";
import { activeWarrantyBucketRecordCount } from "@/lib/activeWarrantyKpiSql";
import {
  defaultSbiSelectFilters,
  normalizeAmcBucket,
  normalizeOpenCompletionsBucket,
  normalizeOpenInstallationBucket,
  normalizeTotalRegisteredFilters,
  normalizeWarrantyBucket,
} from "@/lib/serviceBeforeInstallationFilters";
import { sbiSerialReportsHref } from "@/lib/serviceBeforeInstallationSerialReports";
import ServiceBeforeInstallationFilters from "@/components/ServiceBeforeInstallation/ServiceBeforeInstallationFilters";
import ServiceBeforeInstallationOpenInstallationKpiStrip from "@/components/ServiceBeforeInstallation/ServiceBeforeInstallationOpenInstallationKpiStrip";
import ServiceBeforeInstallationOpenCompletionsKpiSection from "@/components/ServiceBeforeInstallation/ServiceBeforeInstallationOpenCompletionsKpiSection";
import ServiceBeforeInstallationActiveWarrantyKpiStrip from "@/components/ServiceBeforeInstallation/ServiceBeforeInstallationActiveWarrantyKpiStrip";
import ServiceBeforeInstallationActiveAmcKpiStrip from "@/components/ServiceBeforeInstallation/ServiceBeforeInstallationActiveAmcKpiStrip";
import ServiceBeforeInstallationMachineFollowupKpiStrip from "@/components/ServiceBeforeInstallation/ServiceBeforeInstallationMachineFollowupKpiStrip";
import ServiceBeforeInstallationIncompleteReportsKpiSection from "@/components/ServiceBeforeInstallation/ServiceBeforeInstallationIncompleteReportsKpiSection";
import {
  IncompleteServiceReportsTableHead,
  IncompleteServiceReportsTableRows,
} from "@/components/ServiceBeforeInstallation/IncompleteServiceReportsTable";
import {
  INCOMPLETE_SERVICE_REPORTS_BUCKET_STORAGE_KEY,
  INCOMPLETE_SERVICE_REPORTS_COUNT_API,
  INCOMPLETE_SERVICE_REPORTS_KPI_API,
  INCOMPLETE_SERVICE_REPORTS_LIST_API,
  INCOMPLETE_SERVICE_REPORTS_RESCHEDULE_DECISION_API,
  incompleteServiceReportsBucketRecordCount,
  incompleteServiceReportsShowsChecklistColumn,
  incompleteServiceReportsTableColumnCount,
  normalizeIncompleteServiceReportsBucket,
} from "@/lib/incompleteServiceReportsHub";
import {
  OpenCompletionsComplaintRows,
  OpenCompletionsComplaintTableHead,
  openCompletionsShowsGoogleFeedbackColumn,
  openCompletionsShowsLastSummaryColumn,
  openCompletionsTableColumnCount,
  openCompletionsUsesCompletedTableLayout,
  openCompletionsUsesInstallationAssignForm,
} from "@/components/ServiceBeforeInstallation/OpenCompletionsComplaintTable";
import SbiCompletedServiceRecordEditModal, {
  canShowCompletedEdit,
} from "@/components/ServiceBeforeInstallation/SbiCompletedServiceRecordEditModal";
import {
  MachineFollowupTableHead,
  MachineFollowupTableRows,
} from "@/components/ServiceBeforeInstallation/MachineFollowupTable";
import {
  TotalRegisteredProductsTableHead,
  TotalRegisteredProductsTableRows,
} from "@/components/ServiceBeforeInstallation/TotalRegisteredProductsTable";
import { formatCrmDateOnly } from "@/lib/crmDateFormat";
import { formatCrmDatetimeForISTDisplay } from "@/lib/timezone";
import {
  formatUpcomingInstallationYmd,
  getUpcomingInstallationActualDeliveryDisplay,
  hasActualDeliveryDate,
  getUpcomingInstallationExpectedDateDisplay,
} from "@/lib/upcomingInstallationDeliveryDisplay";
import {
  engineerAssignedByLabel,
  isServiceRecordAssigned,
} from "@/lib/serviceRecordAssignment";
import { effectiveOpenInstallationServiceStatus } from "@/lib/openInstallationEffectiveServiceStatus";
import { isAutoWarrantyRegisteredBy } from "@/lib/autoRegisterWarrantyOnDelivery";
import UpcomingInstallationReferenceIds from "@/components/installation/UpcomingInstallationReferenceIds";
import {
  listUpcomingInstallationServiceIds,
  parseUpcomingInstallationServiceDetails,
} from "@/components/installation/UpcomingInstallationServiceStatusColumn";
import OpenInstallationStatusColumn from "@/components/installation/OpenInstallationStatusColumn";
import { OpenInstallationServiceReportButtons } from "@/components/installation/OpenInstallationReportButton";
import OpenInstallationServicesModal from "@/components/installation/OpenInstallationServicesModal";
import MakeReportMethodPickerModal from "@/components/installation/MakeReportMethodPickerModal";
import PaymentPendingOrderDetailsModal from "@/components/reports/PaymentPendingOrderDetailsModal";
import { parseOpenInstallationDispatchItems } from "@/lib/openInstallationDispatchItems";
import {
  buildOpenInstallationServiceLineItems,
  expandOpenInstallationOrderRow,
  listOpenInstallationCompletedReportServiceIds,
  listOpenInstallationReportIdsForService,
  listOpenInstallationSerialNumbers,
  mergeExpandedOpenInstallationPatch,
  openInstallationRowHasCompletedInstallationReports,
} from "@/lib/openInstallationServiceLineItems";
import {
  openInstallationViewMoreBtnClass,
  openInstallationViewMoreBtnClassCompact,
} from "@/components/installation/openInstallationViewMoreBtnClass";
import { useWarrantyProductFollowup } from "@/components/warranty/WarrantyProductFollowupControls";
import { formatFollowedAtDisplay } from "@/lib/enrichSbiLastFollowup";
import {
  WarrantyComplaintModal,
  WarrantyProductEditModal,
  WarrantyInstallRequestModal,
} from "@/components/warranty/WarrantyProductServiceModals";
import GoogleFeedbackProofCell from "@/components/services/GoogleFeedbackProofCell";
import ServiceRecordAssignEngineerModal from "@/components/services/ServiceRecordAssignEngineerModal";
import {
  ASSIGN_FORM_ASSIGNED_TO_ONLY,
  ASSIGN_FORM_OPEN_INSTALLATION_DELIVERED,
  assignFormVariantForServiceRecord,
} from "@/lib/serviceRecordStatusPermissions";
import { canExportServiceBeforeInstallationCsv } from "@/lib/serviceBeforeInstallationRoles";
import SbiSiteContactDetailsCell, {
  siteContactDetailsExportLine,
} from "@/components/ServiceBeforeInstallation/SbiSiteContactDetailsCell";
import {
  effectiveOpenInstallationDeliveryAddressForDisplay,
  effectiveSiteContactForDisplay,
  sbiComplaintInstallationAddressText,
  sbiInstallationAddressText,
} from "@/lib/serviceBeforeInstallationWpList";
import { SbiInstallationAddressCell } from "@/components/ServiceBeforeInstallation/SbiInstallationAddressCell";
import SbiStateBadge from "@/components/ServiceBeforeInstallation/SbiStateBadge";
import { serviceRecordStatusDisplayLabel } from "@/lib/serviceRecordStatusPermissions";

const DEFAULT_PAGE_SIZE = 10;
const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];
const OPEN_INSTALLATION_BUCKET_STORAGE_KEY = "sbi.openInstallationBucket";
const OPEN_COMPLETIONS_BUCKET_STORAGE_KEY = "sbi.openCompletionsBucket";
const WARRANTY_BUCKET_STORAGE_KEY = "sbi.warrantyBucket";
const AMC_BUCKET_STORAGE_KEY = "sbi.amcBucket";

const OPEN_INSTALLATION_TABLE_TEXT_CLASS =
  "text-[11px] font-semibold leading-snug text-slate-800";

const OPEN_INSTALLATION_DETAIL_CELL_CLASS = `min-w-[8rem] space-y-1.5 ${OPEN_INSTALLATION_TABLE_TEXT_CLASS}`;

function readStoredOpenInstallationBucket() {
  if (typeof window === "undefined") return "";
  try {
    const fromUrl = new URLSearchParams(window.location.search).get("openInstallationBucket");
    const fromStore = window.localStorage.getItem(OPEN_INSTALLATION_BUCKET_STORAGE_KEY);
    return normalizeOpenInstallationBucket(fromUrl || fromStore);
  } catch {
    return "";
  }
}

function persistOpenInstallationBucket(bucket) {
  const v = normalizeOpenInstallationBucket(bucket) || "delivered_pending";
  if (typeof window === "undefined") return v;
  try {
    window.localStorage.setItem(OPEN_INSTALLATION_BUCKET_STORAGE_KEY, v);
    const url = new URL(window.location.href);
    if (url.searchParams.get("openInstallationBucket") !== v) {
      url.searchParams.set("openInstallationBucket", v);
      window.history.replaceState(
        window.history.state,
        "",
        `${url.pathname}${url.search}${url.hash}`,
      );
    }
  } catch {
    // ignore storage / history failures
  }
  return v;
}

/** Hide quote; invoice + order links in reference column. */
const OPEN_INSTALLATION_COMPACT_REF_BUCKETS = new Set([
  "completed",
  "delivered_pending",
  "delivery_pending",
  "installation_planned",
]);

function segmentShowsSiteContactDetailsColumn(segment) {
  return segment === "open-installation" || segment === "open-completions";
}

function openInstallationUsesCompactRefs(segment, bucket) {
  return (
    segment === "open-installation" &&
    OPEN_INSTALLATION_COMPACT_REF_BUCKETS.has(String(bucket || "").trim())
  );
}

function stickyOpenInstallationBucket(preferred) {
  return (
    normalizeOpenInstallationBucket(preferred) ||
    readStoredOpenInstallationBucket() ||
    "delivered_pending"
  );
}

function readStoredOpenCompletionsBucket() {
  if (typeof window === "undefined") return "";
  try {
    const fromUrl = new URLSearchParams(window.location.search).get("openCompletionsBucket");
    const fromStore = window.localStorage.getItem(OPEN_COMPLETIONS_BUCKET_STORAGE_KEY);
    return normalizeOpenCompletionsBucket(fromUrl || fromStore);
  } catch {
    return "";
  }
}

function persistOpenCompletionsBucket(bucket) {
  const v = normalizeOpenCompletionsBucket(bucket) || "total_registered";
  if (typeof window === "undefined") return v;
  try {
    window.localStorage.setItem(OPEN_COMPLETIONS_BUCKET_STORAGE_KEY, v);
    const url = new URL(window.location.href);
    if (url.searchParams.get("openCompletionsBucket") !== v) {
      url.searchParams.set("openCompletionsBucket", v);
      window.history.replaceState(
        window.history.state,
        "",
        `${url.pathname}${url.search}${url.hash}`,
      );
    }
  } catch {
    // ignore
  }
  return v;
}

function stickyOpenCompletionsBucket(preferred) {
  return (
    normalizeOpenCompletionsBucket(preferred) ||
    readStoredOpenCompletionsBucket() ||
    "total_registered"
  );
}

function readStoredIncompleteServiceReportsBucket() {
  if (typeof window === "undefined") return "";
  try {
    const fromUrl = new URLSearchParams(window.location.search).get(
      "incompleteServiceReportsBucket",
    );
    const fromStore = window.localStorage.getItem(INCOMPLETE_SERVICE_REPORTS_BUCKET_STORAGE_KEY);
    return normalizeIncompleteServiceReportsBucket(fromUrl || fromStore);
  } catch {
    return "";
  }
}

function persistIncompleteServiceReportsBucket(bucket) {
  const v = normalizeIncompleteServiceReportsBucket(bucket) || "no_followup_by_engineer";
  if (typeof window === "undefined") return v;
  try {
    window.localStorage.setItem(INCOMPLETE_SERVICE_REPORTS_BUCKET_STORAGE_KEY, v);
    const url = new URL(window.location.href);
    if (url.searchParams.get("incompleteServiceReportsBucket") !== v) {
      url.searchParams.set("incompleteServiceReportsBucket", v);
      window.history.replaceState(
        window.history.state,
        "",
        `${url.pathname}${url.search}${url.hash}`,
      );
    }
  } catch {
    // ignore
  }
  return v;
}

function stickyIncompleteServiceReportsBucket(preferred) {
  return (
    normalizeIncompleteServiceReportsBucket(preferred) ||
    readStoredIncompleteServiceReportsBucket() ||
    "no_followup_by_engineer"
  );
}

function readStoredWarrantyBucket() {
  if (typeof window === "undefined") return "";
  try {
    const fromUrl = new URLSearchParams(window.location.search).get("warrantyBucket");
    const fromStore = window.localStorage.getItem(WARRANTY_BUCKET_STORAGE_KEY);
    return normalizeWarrantyBucket(fromUrl || fromStore);
  } catch {
    return "";
  }
}

function persistWarrantyBucket(bucket) {
  const v = normalizeWarrantyBucket(bucket) || "active";
  if (typeof window === "undefined") return v;
  try {
    window.localStorage.setItem(WARRANTY_BUCKET_STORAGE_KEY, v);
    const url = new URL(window.location.href);
    if (url.searchParams.get("warrantyBucket") !== v) {
      url.searchParams.set("warrantyBucket", v);
      window.history.replaceState(
        window.history.state,
        "",
        `${url.pathname}${url.search}${url.hash}`,
      );
    }
  } catch {
    // ignore
  }
  return v;
}

function stickyWarrantyBucket(preferred) {
  return normalizeWarrantyBucket(preferred) || readStoredWarrantyBucket() || "active";
}

function readStoredAmcBucket() {
  if (typeof window === "undefined") return "";
  try {
    const fromUrl = new URLSearchParams(window.location.search).get("amcBucket");
    const fromStore = window.localStorage.getItem(AMC_BUCKET_STORAGE_KEY);
    return normalizeAmcBucket(fromUrl || fromStore);
  } catch {
    return "";
  }
}

function persistAmcBucket(bucket) {
  const v = normalizeAmcBucket(bucket) || "active";
  if (typeof window === "undefined") return v;
  try {
    window.localStorage.setItem(AMC_BUCKET_STORAGE_KEY, v);
    const url = new URL(window.location.href);
    if (url.searchParams.get("amcBucket") !== v) {
      url.searchParams.set("amcBucket", v);
      window.history.replaceState(
        window.history.state,
        "",
        `${url.pathname}${url.search}${url.hash}`,
      );
    }
  } catch {
    // ignore
  }
  return v;
}

function stickyAmcBucket(preferred) {
  return normalizeAmcBucket(preferred) || readStoredAmcBucket() || "active";
}

const SEGMENT_ICONS = {
  "total-registered": Package,
  "open-installation": Wrench,
  "open-completions": ClipboardList,
  "overdue-delayed-installation": AlertTriangle,
  "active-warranty": ShieldCheck,
  "due-warranty-expiry": CalendarClock,
  "active-amc": Shield,
  "due-amc-expiring": CalendarClock,
  "machine-followup": MessageCircle,
  "incomplete-service-reports": FileText,
};

const MODEL_PILL_CLASSES = [
  "bg-violet-100 text-violet-800 border-violet-200/80",
  "bg-sky-100 text-sky-800 border-sky-200/80",
  "bg-emerald-100 text-emerald-800 border-emerald-200/80",
  "bg-amber-100 text-amber-900 border-amber-200/80",
  "bg-fuchsia-100 text-fuchsia-800 border-fuchsia-200/80",
  "bg-cyan-100 text-cyan-900 border-cyan-200/80",
];

function isWarrantyProductSegment(segment) {
  return (
    segment === "total-registered" ||
    segment === "active-warranty" ||
    segment === "due-warranty-expiry"
  );
}

function initialSbiFiltersForSegment(segment, stickyBucket = "") {
  const base = defaultSbiSelectFilters();
  if (segment === "open-installation") {
    return {
      ...base,
      openInstallationBucket: stickyOpenInstallationBucket(stickyBucket),
      itemType: "products",
    };
  }
  if (segment === "open-completions") {
    return {
      ...base,
      openCompletionsBucket: stickyOpenCompletionsBucket(stickyBucket),
    };
  }
  if (segment === "incomplete-service-reports") {
    return {
      ...base,
      incompleteServiceReportsBucket: stickyIncompleteServiceReportsBucket(stickyBucket),
    };
  }
  if (segment === "active-warranty") {
    return {
      ...base,
      warrantyBucket: stickyWarrantyBucket(stickyBucket),
    };
  }
  if (segment === "active-amc") {
    return {
      ...base,
      amcBucket: stickyAmcBucket(stickyBucket),
    };
  }
  return base;
}

function applyFilterState(setDraft, setApplied, next) {
  setDraft(next);
  setApplied(next);
}

function formatDate(raw) {
  if (!raw) return "—";
  return formatCrmDatetimeForISTDisplay(raw) || formatCrmDateOnly(String(raw).slice(0, 10)) || "—";
}

function LastFollowupTableCell({
  value,
  notes,
  className = "px-4 py-3.5",
  screenshotStyle = false,
}) {
  const formatted = formatFollowedAtDisplay(value);
  const remark = notes != null && String(notes).trim() !== "" ? String(notes).trim() : "";
  if (screenshotStyle) {
    return (
      <td className={`align-top ${className}`}>
        {!formatted && !remark ? (
          <span className="text-[11px] text-slate-400">—</span>
        ) : (
          <div className={`min-w-[10rem] max-w-[14rem] ${OPEN_INSTALLATION_DETAIL_CELL_CLASS}`}>
            {formatted ? (
              <div className="font-semibold tabular-nums text-slate-800">{formatted}</div>
            ) : null}
            {remark ? (
              <div
                className="line-clamp-3 whitespace-pre-wrap break-words text-slate-800"
                title={remark}
              >
                {remark}
              </div>
            ) : null}
          </div>
        )}
      </td>
    );
  }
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
          <OrderIdOpenButton
            orderId={orderId}
            onOpen={() => setOrderModalId(orderId)}
          />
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

function salesPersonLabel(row) {
  const orderRep = String(row.order_sales_person || row.emp_name || "").trim();
  const registeredBy = String(row.registered_by || "").trim();
  return orderRep || registeredBy || "";
}

function registeredByLabel(row) {
  return String(row.registered_by || "").trim();
}

function registrationDateByExport(row, { useInvoiceFallback = false } = {}) {
  const registeredOnly =
    row.warranty_registered != null && Number(row.warranty_registered) !== 1;
  if (registeredOnly) return "";
  const raw = useInvoiceFallback
    ? row.registered_at || row.invoice_date
    : row.registered_at;
  const date = raw
    ? formatCrmDateOnly(String(raw).slice(0, 10)) || formatDate(raw)
    : "";
  const by = registeredByLabel(row);
  const byPart = by ? `Regst. By – ${by}` : "";
  return [date, byPart].filter(Boolean).join(" · ");
}

function registeredDateDisplay(row) {
  const raw = row.registered_at || row.invoice_date;
  if (!raw) return "";
  return formatCrmDateOnly(String(raw).slice(0, 10)) || formatDate(raw);
}

function RegistrationDateByCell({
  row,
  requireWarrantyRegistered = false,
  screenshotStyle = false,
}) {
  if (requireWarrantyRegistered && Number(row.warranty_registered) !== 1) {
    return <span className="text-slate-400">—</span>;
  }
  const date = registeredDateDisplay(row);
  const by = registeredByLabel(row);
  if ((!date || date === "—") && !by) {
    return <span className="text-slate-400">—</span>;
  }
  if (screenshotStyle) {
    return (
      <div className="space-y-1.5">
        {date && date !== "—" ? (
          <div className="tabular-nums text-slate-800">{date}</div>
        ) : null}
        {by ? <div className="font-semibold text-slate-800">{by}</div> : null}
      </div>
    );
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

function teamFilterOptionsFromRows(rows) {
  const salesPersons = new Set();
  const serviceEngineers = new Set();
  const thirdPartyEngineers = new Set();
  const instCompletedBys = new Set();
  const assignedBys = new Set();
  const registeredBys = new Set();
  const models = new Set();
  for (const row of rows) {
    for (const it of parseOpenInstallationDispatchItems(row.model, row.name)) {
      const code = String(it.code || "").trim();
      const name = String(it.name || "").trim();
      if (code) models.add(code);
      if (name) models.add(name);
    }
    const rawModel = String(row.model || row.product_name || "").trim();
    if (rawModel) models.add(rawModel);
    const sales = salesPersonLabel(row);
    if (sales) salesPersons.add(sales);
    if (isServiceRecordAssigned(row.service_engineer)) {
      const name = String(row.service_engineer).trim();
      serviceEngineers.add(name);
      instCompletedBys.add(name);
    }
    if (isServiceRecordAssigned(row.third_party_engineer)) {
      const name = String(row.third_party_engineer).trim();
      thirdPartyEngineers.add(name);
      instCompletedBys.add(name);
    }
    const completedBy = openInstallationCompletedByEngineer(row);
    if (completedBy) instCompletedBys.add(completedBy);
    const engineerAssignedBy = engineerAssignedByLabel(row);
    if (engineerAssignedBy) assignedBys.add(engineerAssignedBy);
    const regBy = registeredByLabel(row);
    if (regBy) registeredBys.add(regBy);
  }
  return {
    salesPersons: [...salesPersons],
    serviceEngineers: [...serviceEngineers],
    thirdPartyEngineers: [...thirdPartyEngineers],
    instCompletedBys: [...instCompletedBys],
    assignedBys: [...assignedBys],
    registeredBys: [...registeredBys],
    models: [...models],
  };
}

function mergeTeamFilterOptions(fromApi, fromRows) {
  const merge = (a = [], b = []) =>
    [...new Set([...a, ...b])].sort((x, y) => x.localeCompare(y, undefined, { sensitivity: "base" }));
  const serviceEngineers = merge(fromApi?.serviceEngineers, fromRows?.serviceEngineers);
  const thirdPartyEngineers = merge(fromApi?.thirdPartyEngineers, fromRows?.thirdPartyEngineers);
  return {
    salesPersons: merge(fromApi?.salesPersons, fromRows?.salesPersons),
    serviceEngineers,
    thirdPartyEngineers,
    instCompletedBys: merge(
      fromApi?.instCompletedBys?.length
        ? fromApi.instCompletedBys
        : [...serviceEngineers, ...thirdPartyEngineers],
      fromRows?.instCompletedBys,
    ),
    assignedBys: merge(fromApi?.assignedBys, fromRows?.assignedBys),
    registeredBys: merge(fromApi?.registeredBys, fromRows?.registeredBys),
    models: merge(fromApi?.models, fromRows?.models),
  };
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

function formatNum(n) {
  return Number(n || 0).toLocaleString("en-IN");
}

function formatAssignedEngineer(assignedTo) {
  if (isServiceRecordAssigned(assignedTo)) return String(assignedTo).trim();
  return "Not assigned";
}

function OpenInstallationEngineerCell({ row }) {
  const internal = isServiceRecordAssigned(row.service_engineer)
    ? String(row.service_engineer).trim()
    : "";
  const thirdParty = isServiceRecordAssigned(row.third_party_engineer)
    ? String(row.third_party_engineer).trim()
    : "";
  if (!internal && !thirdParty) return <span className="text-slate-400">—</span>;
  return (
    <div className="min-w-[7rem] max-w-[11rem] space-y-0.5 text-xs text-slate-800">
      {internal ? (
        <div>
          <span className="font-semibold text-slate-500">Svc: </span>
          {internal}
        </div>
      ) : null}
      {thirdParty ? (
        <div>
          <span className="font-semibold text-slate-500">3P: </span>
          {thirdParty}
        </div>
      ) : null}
    </div>
  );
}

function openInstallationCompletedByEngineer(row) {
  const fromReport = String(row.installation_report_engineer || "").trim();
  if (fromReport) return fromReport;
  const recorded = String(row.completed_by_service_engineer || "").trim();
  if (recorded) return recorded;
  return "";
}

function openInstallationServiceItemsForBucket(row, openInstallationBucket = "") {
  const items = parseUpcomingInstallationServiceDetails(row?.service_details).map((it) => ({
    ...it,
    status: effectiveOpenInstallationServiceStatus(row, it),
  }));
  const bucket = normalizeOpenInstallationBucket(openInstallationBucket);
  if (bucket === "delivered_pending") {
    return items.filter(
      (it) => String(it.status || "").trim().toUpperCase() === "PENDING",
    );
  }
  if (bucket === "completed") {
    return items.filter(
      (it) => String(it.status || "").trim().toUpperCase() === "COMPLETED",
    );
  }
  if (bucket === "installation_planned") {
    return items.filter((it) => {
      const s = String(it.status || "").trim().toUpperCase();
      return s === "PLANNED" || s === "IN PROGRESS";
    });
  }
  return items;
}

function assignedEngineerFromServiceItems(pool) {
  const list = Array.isArray(pool) ? pool : [];
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const assigned = list[i]?.assignedTo;
    if (isServiceRecordAssigned(assigned)) return String(assigned).trim();
  }
  return "";
}

function openInstallationAssignedEngineerForDisplay(row, openInstallationBucket = "") {
  const fromItems = assignedEngineerFromServiceItems(
    openInstallationServiceItemsForBucket(row, openInstallationBucket),
  );
  if (fromItems) return fromItems;
  if (isServiceRecordAssigned(row?.assigned_to)) return String(row.assigned_to).trim();
  if (isServiceRecordAssigned(row?.service_engineer)) {
    return String(row.service_engineer).trim();
  }
  if (isServiceRecordAssigned(row?.third_party_engineer)) {
    return String(row.third_party_engineer).trim();
  }
  return "";
}

/** Completed bucket: service engineer from COMPLETED installation SR `assigned_to`. */
function openInstallationCompletedByAssignedTo(row) {
  return openInstallationAssignedEngineerForDisplay(row, "completed");
}

function assignedByEngineerExport(row) {
  const assignedBy = engineerAssignedByLabel(row);
  const completedBy = openInstallationCompletedByEngineer(row);
  return [
    assignedBy ? `Assigned By: ${assignedBy}` : "",
    completedBy ? `Completed by: ${completedBy}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

function openInstallationInstallationStatusExport(row, openInstallationBucket = "") {
  if (normalizeOpenInstallationBucket(openInstallationBucket) === "completed") {
    const assignedBy = engineerAssignedByLabel(row);
    const completedBy =
      openInstallationCompletedByAssignedTo(row) ||
      openInstallationCompletedByEngineer(row);
    return [
      assignedBy ? `Assigned By: ${assignedBy}` : "",
      completedBy ? `Completed by: ${completedBy}` : "",
    ]
      .filter(Boolean)
      .join(" · ");
  }
  const assignedBy = engineerAssignedByLabel(row);
  const assignedTo = openInstallationAssignedEngineerForDisplay(
    row,
    openInstallationBucket,
  );
  return [
    assignedBy ? `Assigned By: ${assignedBy}` : "",
    assignedTo ? `Assigned to: ${assignedTo}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

function openInstallationInstallationStatusLines(row, openInstallationBucket = "") {
  const isCompletedBucket =
    normalizeOpenInstallationBucket(openInstallationBucket) === "completed";
  const lines = [];
  const assignedBy = engineerAssignedByLabel(row);
  if (isCompletedBucket) {
    const completedBy =
      openInstallationCompletedByAssignedTo(row) ||
      openInstallationCompletedByEngineer(row);
    if (assignedBy) lines.push({ label: "Assigned By", value: assignedBy });
    if (completedBy) lines.push({ label: "Completed by", value: completedBy });
    return lines;
  }
  const assignedTo = openInstallationAssignedEngineerForDisplay(
    row,
    openInstallationBucket,
  );
  if (assignedBy) lines.push({ label: "Assigned By", value: assignedBy });
  if (assignedTo) lines.push({ label: "Assigned to", value: assignedTo });
  return lines;
}

function openInstallationInstallationStatusValueClass(label) {
  return label === "Assigned to" || label === "Completed by"
    ? "font-extrabold text-slate-900"
    : "font-semibold text-slate-900";
}

function OpenInstallationAssignedByEngineerCell({
  row,
  screenshotStyle = false,
  openInstallationBucket = "",
}) {
  const lines = openInstallationInstallationStatusLines(row, openInstallationBucket);

  if (!lines.length) {
    return <span className="text-slate-400">—</span>;
  }

  if (screenshotStyle) {
    return (
      <div className={OPEN_INSTALLATION_DETAIL_CELL_CLASS}>
        {lines.map((line) => (
          <div key={line.label}>
            <span>{line.label} </span>
            <span className={openInstallationInstallationStatusValueClass(line.label)}>
              {line.value}
            </span>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="min-w-[8.5rem] max-w-[12rem] space-y-1.5">
      {lines.map((line) => (
        <div key={line.label} className="text-sm leading-snug text-slate-800">
          <span className="text-xs font-semibold text-slate-500">{line.label}</span>
          <span className="mx-1 text-slate-400">–</span>
          <span className={openInstallationInstallationStatusValueClass(line.label)}>
            {line.value}
          </span>
        </div>
      ))}
    </div>
  );
}

function modelPillClass(model) {
  const s = String(model || "").trim();
  if (!s) return MODEL_PILL_CLASSES[0];
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h + s.charCodeAt(i) * (i + 1)) % MODEL_PILL_CLASSES.length;
  return MODEL_PILL_CLASSES[h];
}

function openInstallationModelExport(row) {
  return parseOpenInstallationDispatchItems(row.model, row.name)
    .map((it) => {
      if (it.code && it.name) return `${it.code}: ${it.name}`;
      return it.code || it.name;
    })
    .join(" | ");
}

const OPEN_INSTALLATION_MODEL_PREVIEW = 3;
/** Open Installation: compact row + single View more when product lines exceed this count. */
const OPEN_INSTALLATION_COMPACT_PRODUCT_THRESHOLD = 3;

function OpenInstallationDispatchItemLine({ it, itemKey }) {
  return (
    <li key={itemKey}>
      {it.code ? (
        <span
          className={`inline-flex rounded-md border px-1.5 py-0.5 text-[11px] font-semibold leading-tight ${modelPillClass(it.code)}`}
        >
          {it.code}
        </span>
      ) : it.name ? (
        <span className="text-[11px] font-semibold leading-tight text-slate-800">{it.name}</span>
      ) : null}
    </li>
  );
}

function openInstallationRowHasExpandableDetails(row) {
  const products = parseOpenInstallationDispatchItems(row?.model, row?.name);
  const serviceIds = listUpcomingInstallationServiceIds(row);
  const serials = listOpenInstallationSerialNumbers(row);
  const statuses = parseUpcomingInstallationServiceDetails(row?.service_details);
  return (
    products.length > 0 ||
    serviceIds.length > 0 ||
    serials.length > 0 ||
    statuses.length > 0 ||
    Boolean(String(row?.service_id || "").trim())
  );
}

function OpenInstallationModelSummary({ row }) {
  const items = parseOpenInstallationDispatchItems(row.model, row.name);
  if (!items.length) {
    return <span className="text-xs text-slate-400">—</span>;
  }
  const label = items.length === 1 ? "1 product" : `${items.length} products`;
  return <span className="text-xs font-medium text-slate-600">{label}</span>;
}

function OpenInstallationRowViewMore({
  row,
  dashboardBase,
  userRole,
  onRowPatched,
  onAssignEngineer,
  openInstallationBucket = "",
}) {
  const [open, setOpen] = useState(false);
  if (!openInstallationRowHasExpandableDetails(row)) {
    return <span className="text-xs text-slate-400">—</span>;
  }
  const orderLabel = row.order_id ? `Order ${row.order_id}` : "Order details";
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={openInstallationViewMoreBtnClass}
        title="View products, serials, services and status"
      >
        <Eye className="h-3 w-3" aria-hidden />
        <span>View more</span>
      </button>
      <OpenInstallationServicesModal
        isOpen={open}
        onClose={() => setOpen(false)}
        title={orderLabel}
        row={row}
        dashboardBase={dashboardBase}
        role={userRole}
        onRowPatched={onRowPatched}
        onAssignEngineer={onAssignEngineer}
        showStatusEditor
        openInstallationBucket={openInstallationBucket}
      />
    </>
  );
}

function OpenInstallationModelCell({ row, dashboardBase = "" }) {
  const [allOpen, setAllOpen] = useState(false);
  const items = parseOpenInstallationDispatchItems(row.model, row.name);
  if (!items.length) {
    return <span className="text-slate-400">—</span>;
  }

  const hasMore = items.length > OPEN_INSTALLATION_MODEL_PREVIEW;
  const visible = hasMore ? items.slice(0, OPEN_INSTALLATION_MODEL_PREVIEW) : items;
  const hiddenCount = items.length - OPEN_INSTALLATION_MODEL_PREVIEW;

  return (
    <>
      <ul className="min-w-[10.5rem] max-w-[16rem] list-none space-y-2">
        {visible.map((it, idx) => (
          <OpenInstallationDispatchItemLine
            key={`${it.code}-${idx}`}
            itemKey={`${it.code}-${idx}`}
            it={it}
          />
        ))}
        {hasMore ? (
          <li>
            <button
              type="button"
              onClick={() => setAllOpen(true)}
              className={`${openInstallationViewMoreBtnClass} text-xs`}
              title={`View all ${items.length} products`}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden />
              <span>+{hiddenCount} more</span>
            </button>
          </li>
        ) : null}
      </ul>

      <OpenInstallationServicesModal
        isOpen={allOpen}
        onClose={() => setAllOpen(false)}
        title={`Products & services (${items.length})`}
        row={row}
        dashboardBase={dashboardBase}
        showStatusEditor={false}
      />
    </>
  );
}

function buildPageWindow(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i);
  const pages = new Set([0, total - 1, current, current - 1, current + 1]);
  const list = [...pages].filter((p) => p >= 0 && p < total).sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < list.length; i += 1) {
    if (i > 0 && list[i] - list[i - 1] > 1) out.push("…");
    out.push(list[i]);
  }
  return out;
}

const SBI_CSV_EXPORT_PAGE_LIMIT = 200;
const SBI_CSV_EXPORT_MAX_ROWS = 50_000;

async function fetchAllRowsForSbiExport({
  listUrl,
  listFilters,
  deferServiceEnrich = "0",
  extraParams = {},
}) {
  const all = [];
  let skip = 0;

  while (all.length < SBI_CSV_EXPORT_MAX_ROWS) {
    const compactParams = Object.fromEntries(
      Object.entries({
        ...listFilters,
        ...extraParams,
        limit: SBI_CSV_EXPORT_PAGE_LIMIT,
        skip,
        includeFilterOptions: "0",
        skipTotal: "1",
        includeOpenInstallationBreakdown: "0",
        deferServiceEnrich,
      }).filter(([, v]) => v !== "" && v != null && v !== false),
    );
    const res = await axios.get(listUrl, {
      params: compactParams,
      timeout: 120_000,
    });
    if (!res.data?.success) break;
    const batch = (res.data.data || []).filter(
      (row) => !isTempSerialNumber(row.serial_number),
    );
    all.push(...batch);
    const pag = res.data.pagination || {};
    const total = Number(pag.total) || 0;
    const hasMore =
      Boolean(pag.hasMore) || batch.length >= SBI_CSV_EXPORT_PAGE_LIMIT;
    skip += batch.length;
    if (!batch.length || !hasMore) break;
    if (total > 0 && all.length >= total) break;
  }
  return all;
}

function exportRowsCsv(rows, segment, openInstallationBucket = "") {
  if (!rows.length) return;
  const headersBySegment = {
    "open-completions": [
      "Service ID",
      "Serial",
      "Customer",
      "Model",
      "Delivery Address",
      "Type",
      "Status",
      "Site Contact Details",
      "Assigned By",
      "Service Engineer",
      "Complaint Date",
    ],
    "open-installation": [
      "Dispatch Date",
      "Order Details",
      "Company / Contact",
      "Delivery Address",
      "Model",
      "State",
      "Delivery Status",
      "Registration Details",
      "Installation Status",
      "Status",
      "Site Contact Details",
      "Last Follow-up",
      "Action",
    ],
    "overdue-delayed-installation": [
      "Dispatch Date",
      "Inv | Ord | Quote | service_id | S/N",
      "Company / State · Delivery",
      "Contact Person · Contact No",
      "Sales Person",
      "Assigned By / Completed by",
      "Model",
      "Order / Delivery",
      "Regst. / Registration",
      "Status / Installed",
      "Action",
    ],
    "active-amc": ["Serial", "Company", "Contact", "Status", "AMC Start", "AMC End"],
    "due-amc-expiring": ["Serial", "Company", "Contact", "Status", "AMC Start", "AMC End"],
    "total-registered": [
      "Reg. Date / By",
      "Delivery",
      "Order Details",
      "Model",
      "Company / Contact",
      "Delivery Address",
      "State",
      "Sales User",
    ],
    "active-warranty": [
      "Serial",
      "Customer",
      "State",
      "Order / Sales",
      "Model",
      "Contact",
      "Installation",
      "Warranty End",
      "Installed Address",
    ],
  };
  const defaultHeaders = [
    "Serial",
    "Customer",
    "Model",
    "Contact",
    "Installation",
    "Warranty End",
    "Installed Address",
  ];
  const headers = headersBySegment[segment] || defaultHeaders;

  const lines = rows.map((row) => {
    if (segment === "open-completions") {
      return [
        row.service_id,
        row.serial_number,
        row.customer_name,
        row.model,
        sbiComplaintInstallationAddressText(row),
        row.service_type,
        row.status,
        siteContactDetailsExportLine(row, { submittedOnly: true }),
        engineerAssignedByLabel(row),
        formatAssignedEngineer(row.assigned_to),
        formatDate(row.planned_date || row.complaint_date),
      ];
    }
    if (segment === "open-installation") {
      const assignSubmittedOnly =
        openInstallationAssignSiteSubmittedOnly(openInstallationBucket);
      return [
        formatUpcomingInstallationYmd(row.dispatch_date),
        [
          row.invoice_number,
          row.order_id,
          row.quote_number,
          row.service_id,
          row.serial_number,
        ]
          .filter(Boolean)
          .join(" / "),
        [
          row.company_name,
          openInstallationContactExport(row),
          salesPersonLabel(row) ? `Sales: ${salesPersonLabel(row)}` : "",
        ]
          .filter(Boolean)
          .join(" · "),
        effectiveOpenInstallationDeliveryAddressForDisplay(row, {
          submittedOnly: assignSubmittedOnly,
        }),
        openInstallationModelExport(row),
        row.state,
        orderDeliveryExport(row, {
          hideExpected:
            normalizeOpenInstallationBucket(openInstallationBucket) === "completed",
        }),
        registrationExport(row),
        openInstallationInstallationStatusExport(row, openInstallationBucket),
        serviceRecordStatusDisplayLabel(row.status) || row.status,
        siteContactDetailsExportLine(row, { submittedOnly: assignSubmittedOnly }),
        [
          formatFollowedAtDisplay(row.last_followup_at),
          String(row.last_followup_notes || "").trim(),
        ]
          .filter(Boolean)
          .join(" · "),
        "",
      ];
    }
    if (segment === "overdue-delayed-installation") {
      return [
        formatUpcomingInstallationYmd(row.dispatch_date),
        [
          row.invoice_number,
          row.order_id,
          row.quote_number,
          row.service_id,
          row.serial_number,
        ]
          .filter(Boolean)
          .join(" / "),
        companyStateDeliveryExport(row),
        openInstallationContactExport(row),
        salesPersonLabel(row),
        assignedByEngineerExport(row),
        openInstallationModelExport(row),
        orderDeliveryExport(row),
        registrationExport(row),
        openInstallationServiceStatusExport(row),
      ];
    }
    if (segment === "active-amc" || segment === "due-amc-expiring") {
      return [
        row.serial_number,
        row.company_name,
        row.contact,
        row.status,
        formatDate(row.amc_start_datetime),
        formatDate(row.amc_end_datetime),
      ];
    }
    if (segment === "active-warranty") {
      const orderId = String(row.order_id || "").trim();
      const sales = salesPersonLabel(row);
      return [
        row.serial_number,
        row.customer_name,
        row.state,
        [orderId ? `Order: ${orderId}` : "", sales ? `Sales: ${sales}` : ""].filter(Boolean).join(" · "),
        row.model,
        row.contact,
        formatDate(row.installation_date),
        formatDate(row.warranty_end_date),
        row.installed_address,
      ];
    }
    if (segment === "total-registered") {
      const orderId = String(row.order_id || "").trim();
      const modelText = String(row.model || row.product_name || "").trim();
      const sales = String(row.order_sales_person || row.emp_name || "").trim();
      const delivered = row.delivered_on
        ? formatCrmDateOnly(String(row.delivered_on).slice(0, 10)) || formatDate(row.delivered_on)
        : "";
      const deliveryDate = row.delivery_date
        ? formatCrmDateOnly(String(row.delivery_date).slice(0, 10)) || formatDate(row.delivery_date)
        : "";
      const email = String(row.email || "").trim();
      return [
        registrationDateByExport(row, { useInvoiceFallback: true }),
        [
          delivered ? `Delivered: ${delivered}` : "",
          deliveryDate ? `Date: ${deliveryDate}` : "",
          row.delivery_proof ? "Proof: yes" : "",
        ]
          .filter(Boolean)
          .join(" | "),
        [
          orderId ? `Order: ${orderId}` : "",
          row.serial_number ? `Serial: ${row.serial_number}` : "",
          row.customer_id ? `Customer: ${row.customer_id}` : "",
          row.invoice_number ? `Invoice: ${row.invoice_number}` : "",
        ]
          .filter(Boolean)
          .join(" | "),
        modelText,
        [
          row.customer_name,
          row.contact_person,
          row.contact,
          email ? `Email: ${email}` : "",
        ]
          .filter(Boolean)
          .join(" | "),
        sbiInstallationAddressText(row),
        row.state,
        sales,
      ];
    }
    return [
      row.serial_number,
      row.customer_name,
      row.model,
      row.contact,
      formatDate(row.installation_date),
      formatDate(row.warranty_end_date),
      row.installed_address,
    ];
  });

  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = [headers.map(esc).join(","), ...lines.map((r) => r.map(esc).join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `service-before-installation-${segment}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function DetailSegmentHeader({ meta, segment, trailing = null }) {
  const Icon = SEGMENT_ICONS[segment] || Package;
  const isOpenInstallation = segment === "open-installation";
  return (
    <header
      className={`mb-5 flex flex-col gap-4 rounded-2xl px-4 py-5 shadow-[0_4px_20px_-10px_rgba(15,23,42,0.1)] sm:flex-row sm:items-stretch sm:gap-5 sm:px-6 sm:py-6 ${
        isOpenInstallation
          ? "min-h-[9.4rem] border border-emerald-600/20 bg-gradient-to-r from-[#347754] via-[#63b98d] to-[#a5e276] text-white shadow-[0_12px_28px_-16px_rgba(31,105,69,0.6)]"
          : "border border-slate-200/80 bg-white"
      }`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-4">
        <div
          className={`shrink-0 rounded-xl p-3 text-white ${
            isOpenInstallation
              ? "border border-white/40 bg-white/15 shadow-md shadow-emerald-950/10"
              : "bg-gradient-to-br from-violet-600 to-purple-600 shadow-md shadow-violet-500/20"
          }`}
        >
          <Icon className="h-6 w-6" strokeWidth={2.1} aria-hidden />
        </div>
        <div className="min-w-0">
          <h1
            className={`text-xl font-bold tracking-tight sm:text-2xl ${
              isOpenInstallation ? "text-white" : "text-slate-900"
            }`}
          >
            {meta.title}
          </h1>
          <p
            className={`mt-0.5 text-sm sm:text-base ${
              isOpenInstallation ? "text-white/90" : "text-slate-500"
            }`}
          >
            {meta.subtitle}
          </p>
        </div>
      </div>
      {trailing ? (
        <div className="w-full min-w-0 shrink-0 sm:ml-auto sm:w-auto sm:pl-2">{trailing}</div>
      ) : null}
    </header>
  );
}

function ActiveWarrantyAllProductsSummaryCard({ totals, loading }) {
  const active = Number(totals?.active_warranty) || 0;
  const expired = Number(totals?.expired_warranty) || 0;
  const total = active + expired;
  const settled = totals?.active_warranty != null && totals?.expired_warranty != null;
  const waiting = Boolean(loading) && !settled;
  const activePct = total > 0 ? Math.round((active / total) * 1000) / 10 : 0;
  const expiredPct = total > 0 ? Math.max(0, 100 - activePct) : 0;

  return (
    <section
      aria-labelledby="aw-all-products-heading"
      className="relative w-full overflow-hidden rounded-2xl border border-violet-200/75 bg-gradient-to-br from-violet-50/95 via-white to-fuchsia-50/50 px-4 py-3.5 shadow-[0_10px_32px_-14px_rgba(124,58,237,0.45)] ring-1 ring-inset ring-white/80 sm:w-[min(100%,18rem)]"
    >
      <div
        className="pointer-events-none absolute -right-8 -top-10 h-24 w-24 rounded-full bg-violet-400/20 blur-2xl"
        aria-hidden
      />
      <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-12 bg-gradient-to-t from-violet-500/[0.06] to-transparent" aria-hidden />

      <div className="relative flex items-start gap-3">
        <div className="shrink-0 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 p-2.5 text-white shadow-lg shadow-violet-500/30">
          <Package className="h-5 w-5" strokeWidth={2.15} aria-hidden />
        </div>
        <div className="min-w-0 flex-1 pt-0.5">
          <p
            id="aw-all-products-heading"
            className="text-[10px] font-bold uppercase tracking-[0.14em] text-violet-700/90"
          >
            All products
          </p>
          {waiting ? (
            <div className="mt-2.5 space-y-2" aria-hidden>
              <div className="h-9 w-20 animate-pulse rounded-lg bg-violet-200/40" />
              <div className="h-1.5 w-full animate-pulse rounded-full bg-slate-200/80" />
            </div>
          ) : (
            <p className="mt-1 text-[1.75rem] font-extrabold leading-none tabular-nums tracking-tight text-slate-900 sm:text-3xl">
              {formatSbiNum(total)}
            </p>
          )}
        </div>
      </div>

      {settled && !waiting ? (
        <div className="relative mt-3.5 space-y-2">
          <div
            className="flex h-2 w-full overflow-hidden rounded-full bg-slate-200/70 shadow-inner"
            role="img"
            aria-label={`Active ${activePct} percent, expired ${expiredPct} percent`}
          >
            {active > 0 ? (
              <div
                className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-[width] duration-500 ease-out"
                style={{ width: `${activePct}%` }}
              />
            ) : null}
            {expired > 0 ? (
              <div
                className="h-full bg-gradient-to-r from-rose-500 to-red-500 transition-[width] duration-500 ease-out"
                style={{ width: `${expiredPct}%` }}
              />
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/90 bg-emerald-50/95 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 shadow-sm">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500 shadow-[0_0_0_2px_rgba(16,185,129,0.25)]" />
              Active {formatSbiNum(active)}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200/90 bg-rose-50/95 px-2.5 py-1 text-[11px] font-semibold text-rose-800 shadow-sm">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500 shadow-[0_0_0_2px_rgba(244,63,94,0.2)]" />
              Expired {formatSbiNum(expired)}
            </span>
          </div>
        </div>
      ) : null}
    </section>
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

function RegisteredProductServiceHistoryModal({
  open,
  serialNumber,
  dashboardBase,
  onClose,
}) {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || !serialNumber) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      setRecords([]);
      try {
        const res = await fetch(
          `/api/service-records?serial_number=${encodeURIComponent(serialNumber)}`,
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || "Failed to load service history");
        if (!cancelled) {
          setRecords(Array.isArray(data.records) ? data.records : []);
        }
      } catch (e) {
        if (!cancelled) setError(e?.message || "Failed to load service history");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, serialNumber]);

  if (!open) return null;

  const fullPageHref = sbiSerialReportsHref(dashboardBase, serialNumber);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col rounded-xl bg-white shadow-xl">
        <div className="flex shrink-0 items-start justify-between gap-3 border-b px-5 py-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <History className="h-5 w-5 text-violet-600" aria-hidden />
              Service History
            </h3>
            <p className="text-sm text-slate-500 mt-0.5">
              Serial: <span className="font-semibold text-slate-800">{serialNumber}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-auto p-4">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-600">
              <Loader2 className="h-5 w-5 animate-spin text-violet-600" />
              Loading service records…
            </div>
          ) : error ? (
            <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
          ) : records.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500">
              No service records for this serial.
            </p>
          ) : (
            <table className="min-w-full text-sm border border-slate-200 rounded-lg overflow-hidden">
              <thead className="bg-slate-100 text-left text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-3 py-2">Service ID</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Reg. Date</th>
                  <th className="px-3 py-2">Complaint Date</th>
                  <th className="px-3 py-2">Summary</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Completed</th>
                  <th className="px-3 py-2 text-right">Report</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {records.map((row) => (
                  <tr key={row.service_id} className="hover:bg-violet-50/40">
                    <td className="px-3 py-2 font-mono text-xs font-semibold text-violet-800">
                      {row.service_id}
                    </td>
                    <td className="px-3 py-2 text-slate-700">{row.service_type || "—"}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {displayRegDateForServiceRecord(row) || "—"}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {displayComplaintDateForServiceRecord(row) || "—"}
                    </td>
                    <td className="px-3 py-2 max-w-[200px] truncate" title={row.complaint_summary}>
                      {row.complaint_summary || "—"}
                    </td>
                    <td className="px-3 py-2 text-xs font-medium">{row.status || "—"}</td>
                    <td className="px-3 py-2 whitespace-nowrap text-xs">
                      {row.completed_date || "—"}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <Link
                        href={`/${dashboardBase}/warranty/completion-report/${row.service_id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-semibold text-violet-700 hover:underline"
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="flex shrink-0 items-center justify-between gap-2 border-t px-5 py-3">
          {fullPageHref ? (
            <Link
              href={fullPageHref}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-semibold text-violet-700 hover:underline"
            >
              Open serial reports
            </Link>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-200 px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-300"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

function RegisteredProductActionCell({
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

function WarrantyProductRows({
  rows,
  dashboardBase,
  page,
  pageSize,
  segment,
  userRole = "",
  ProductFollowupIcons,
  onMachineHistory,
  onWarrantyAction,
  onServiceHistory,
}) {
  const detailLayout = segment === "total-registered";

  return rows.map((row, idx) => {
    const rowNum = page * pageSize + idx + 1;
    const serialHref = sbiSerialReportsHref(dashboardBase, row.serial_number);
    const customerHref = row.customer_id
      ? `/${dashboardBase}/view-customer/${row.customer_id}`
      : null;
    const zebra = idx % 2 === 0 ? "bg-white" : "bg-violet-50/35";
    const warrantyRecordsLayout = segment === "active-warranty";
    if (!detailLayout) {
      const orderId = String(row.order_id || "").trim();
      const salesName = salesPersonLabel(row);
      return (
        <tr key={row.id || row.serial_number || rowNum} className={`${zebra} hover:bg-violet-50/55`}>
          <td className="whitespace-nowrap px-4 py-3.5 text-sm tabular-nums text-slate-500">{rowNum}</td>
          <td className="whitespace-nowrap px-4 py-3.5">
            {serialHref ? (
              <Link href={serialHref} className="font-semibold text-violet-700 hover:underline">
                {row.serial_number}
              </Link>
            ) : (
              row.serial_number || "—"
            )}
          </td>
          <td className="px-4 py-3.5">
            <span className="inline-flex items-center gap-2 text-slate-800">
              <Building2 className="h-4 w-4 shrink-0 text-violet-500" aria-hidden />
              <span className="font-medium">{row.customer_name || "—"}</span>
            </span>
          </td>
          {warrantyRecordsLayout ? (
            <td className="whitespace-nowrap px-4 py-3.5 text-sm">
              <SbiStateBadge state={row.state} />
            </td>
          ) : null}
          {warrantyRecordsLayout ? (
            <td className="px-4 py-3.5 text-sm text-slate-800">
              {!orderId && !salesName ? (
                "—"
              ) : (
                <div className="min-w-[6.5rem] space-y-1">
                  <div className="leading-snug">
                    <span className="text-xs font-semibold text-slate-500">Order</span>
                    <span className="mx-1 text-slate-300">·</span>
                    {orderId ? (
                      <Link
                        href={`/${dashboardBase}/order/${encodeURIComponent(orderId)}`}
                        className="font-semibold text-violet-700 hover:underline"
                      >
                        {orderId}
                      </Link>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </div>
                  <div className="leading-snug">
                    <span className="text-xs font-semibold text-slate-500">Sales</span>
                    <span className="mx-1 text-slate-300">·</span>
                    <span className="font-medium text-slate-900">{salesName || "—"}</span>
                  </div>
                </div>
              )}
            </td>
          ) : null}
          <td className="px-4 py-3.5">
            {row.model ? (
              <span
                className={`inline-flex rounded-lg border px-2.5 py-1 text-xs font-bold ${modelPillClass(row.model)}`}
              >
                {row.model}
              </span>
            ) : (
              "—"
            )}
          </td>
          <td className="whitespace-nowrap px-4 py-3.5">
            {row.contact ? (
              <a
                href={`tel:${row.contact}`}
                className="inline-flex items-center gap-2 text-slate-700 hover:text-violet-700"
              >
                <Phone className="h-4 w-4 text-violet-500" aria-hidden />
                {row.contact}
              </a>
            ) : (
              "—"
            )}
          </td>
          <td className="whitespace-nowrap px-4 py-3.5">{formatDate(row.installation_date)}</td>
          <td className="whitespace-nowrap px-4 py-3.5">{formatDate(row.warranty_end_date)}</td>
          <td className="max-w-[220px] px-4 py-3.5 xl:max-w-none">
            <span className="line-clamp-2 text-slate-700">{row.installed_address || "—"}</span>
          </td>
          <LastFollowupTableCell value={row.last_followup_at} notes={row.last_followup_notes} />
          <td className="whitespace-nowrap px-4 py-3.5 text-right">
            <div className="inline-flex items-center gap-1">
              {serialHref ? (
                <Link
                  href={serialHref}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-violet-200 hover:text-violet-700"
                  title="View"
                >
                  <Eye className="h-4 w-4" />
                </Link>
              ) : null}
            </div>
          </td>
        </tr>
      );
    }

    return (
      <tr key={row.id || row.serial_number || rowNum} className={`${zebra} hover:bg-violet-50/55 align-top`}>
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
          <RegisteredProductActionCell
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

function formatComplaintStatusLabel(status) {
  return serviceRecordStatusDisplayLabel(status);
}

function ServiceRows({ rows, dashboardBase, page, pageSize, variant = "complaint" }) {
  const reportHref = (serviceId) =>
    `/${dashboardBase}/view-service-report/${encodeURIComponent(serviceId)}`;
  const showServiceRecordLayout = variant === "installation" || variant === "complaint";
  const dateField = (row) => formatDate(row.planned_date || row.complaint_date);

  return rows.map((row, idx) => {
    const rowNum = page * pageSize + idx + 1;
    const zebra = idx % 2 === 0 ? "bg-white" : "bg-violet-50/35";
    return (
      <tr key={row.service_id} className={`${zebra} hover:bg-violet-50/55`}>
        <td className="px-4 py-3.5 text-sm text-slate-500">{rowNum}</td>
        <td className="px-4 py-3.5">
          <Link href={reportHref(row.service_id)} className="font-mono text-sm font-semibold text-violet-700 hover:underline">
            {row.service_id}
          </Link>
        </td>
        <td className="px-4 py-3.5">
          {row.serial_number ? (
            (() => {
              const href =
                sbiSerialReportsHref(dashboardBase, row.serial_number) ||
                reportHref(row.service_id);
              return (
                <Link href={href} className="font-semibold text-violet-700 hover:underline">
                  {row.serial_number}
                </Link>
              );
            })()
          ) : (
            "—"
          )}
        </td>
        <td className="px-4 py-3.5">{row.customer_name || "—"}</td>
        {showServiceRecordLayout ? (
          <td className="max-w-[160px] truncate px-4 py-3.5 font-mono text-xs xl:max-w-none">{row.model || "—"}</td>
        ) : null}
        <td className="px-4 py-3.5">{row.service_type || "—"}</td>
        <td className="px-4 py-3.5">
          {variant === "complaint" ? formatComplaintStatusLabel(row.status) : row.status || "—"}
        </td>
        {showServiceRecordLayout ? (
          <td className="max-w-[180px] truncate px-4 py-3.5 text-sm text-slate-800 xl:max-w-none">
            {formatAssignedEngineer(row.assigned_to)}
          </td>
        ) : null}
        <td className="px-4 py-3.5">{dateField(row)}</td>
        {showServiceRecordLayout ? (
          <td className="px-4 py-3.5 text-right">
            <Link
              href={reportHref(row.service_id)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-violet-200 hover:text-violet-700"
              title="Open service report"
            >
              <Eye className="h-4 w-4" />
            </Link>
          </td>
        ) : null}
      </tr>
    );
  });
}

function companyStateExport(row) {
  const company = String(row.company_name || "").trim();
  const state = String(row.state || "").trim();
  return [
    company ? `Company: ${company}` : "",
    state ? `State: ${state}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

function openInstallationContactPersonLabel(row) {
  const latest = effectiveSiteContactForDisplay(row);
  if (latest.site_person) return latest.site_person;
  return String(row.contact_person || row.client_name || "").trim();
}

function openInstallationContactPhoneLabel(row) {
  const latest = effectiveSiteContactForDisplay(row);
  if (latest.site_contact) return latest.site_contact;
  return String(row.contact || "").trim();
}

function companyStateDeliveryExport(row) {
  const addr = String(row.delivery_address || "").trim();
  return [companyStateExport(row), addr].filter(Boolean).join(" · ");
}

function OpenInstallationCompanyStateDeliveryCell({ row }) {
  const company = String(row.company_name || "").trim();
  const state = String(row.state || "").trim();
  const address = String(row.delivery_address || "").trim();
  if (!company && !state && !address) {
    return <span className="text-slate-400">—</span>;
  }
  return (
    <div className="min-w-[9rem] max-w-[260px] space-y-1.5 xl:max-w-none">
      {company ? (
        <div className="text-sm leading-snug text-slate-800">
          <span className="text-xs font-semibold text-slate-500">Company</span>
          <span className="mx-1 text-slate-400">–</span>
          <span className="font-semibold text-slate-900">{company}</span>
        </div>
      ) : null}
      {state ? (
        <div className="text-sm leading-snug text-slate-800">
          <span className="text-xs font-semibold text-slate-500">State</span>
          <span className="mx-1 text-slate-400">–</span>
          <span className="font-semibold text-slate-900">{state}</span>
        </div>
      ) : null}
      {address ? (
        <div className="text-sm leading-snug text-slate-700">
          <span className="text-xs font-semibold text-slate-500">Delivery</span>
          <span className="mx-1 text-slate-400">–</span>
          <span className="whitespace-pre-wrap font-medium text-slate-800">{address}</span>
        </div>
      ) : null}
    </div>
  );
}

function OpenInstallationCompanyContactCell({ row, screenshotStyle = false }) {
  const company = String(row.company_name || "").trim();
  const person = openInstallationContactPersonLabel(row);
  const phone = openInstallationContactPhoneLabel(row);
  const salesPerson = salesPersonLabel(row);

  if (!company && !person && !phone && (!salesPerson || screenshotStyle)) {
    return <span className="text-slate-400">—</span>;
  }

  return (
    <div
      className={`${
        screenshotStyle
          ? `min-w-[10rem] max-w-[13rem] space-y-1.5 ${OPEN_INSTALLATION_TABLE_TEXT_CLASS}`
          : "min-w-[11rem] max-w-[17rem] space-y-1 leading-snug"
      }`}
    >
      {company ? (
        <div className={screenshotStyle ? "text-slate-800" : "font-semibold text-slate-900"}>
          {company}
        </div>
      ) : null}
      {person ? (
        <div className={screenshotStyle ? "text-slate-800" : "text-slate-700"}>
          <span className="text-slate-500">
            {screenshotStyle ? "Contact person name: " : "Contact: "}
          </span>
          {person}
        </div>
      ) : null}
      {phone ? (
        <div className={screenshotStyle ? "tabular-nums text-slate-800" : "font-bold tabular-nums text-slate-800"}>
          <span className="font-medium text-slate-500">
            {screenshotStyle ? "Contact no: " : "Phone: "}
          </span>
          {phone}
        </div>
      ) : null}
      {!screenshotStyle && salesPerson ? (
        <div className="text-[10px] text-slate-500">Sales: {salesPerson}</div>
      ) : null}
    </div>
  );
}

function openInstallationAssignSiteSubmittedOnly(openInstallationBucket) {
  return normalizeOpenInstallationBucket(openInstallationBucket) === "delivered_pending";
}

function OpenInstallationDeliveryAddressCell({ row, submittedOnly = false }) {
  const address = effectiveOpenInstallationDeliveryAddressForDisplay(row, {
    submittedOnly,
  });
  return address ? (
    <div className={`min-w-[10rem] max-w-[18rem] whitespace-pre-wrap ${OPEN_INSTALLATION_TABLE_TEXT_CLASS}`}>
      {address}
    </div>
  ) : (
    <span className="text-slate-400">—</span>
  );
}

function OpenInstallationStateCell({ row }) {
  return (
    <SbiStateBadge
      state={row.state}
      className="text-[11px] font-semibold leading-snug"
    />
  );
}

function openInstallationContactExport(row) {
  const person = openInstallationContactPersonLabel(row);
  const phone = openInstallationContactPhoneLabel(row);
  return [
    person ? `Contact Person: ${person}` : "",
    phone ? `Contact No: ${phone}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

function OpenInstallationContactPersonCell({ row }) {
  const person = openInstallationContactPersonLabel(row);
  const phone = openInstallationContactPhoneLabel(row);
  if (!person && !phone) {
    return <span className="text-slate-400">—</span>;
  }
  return (
    <div className="min-w-[7rem] max-w-[200px] space-y-1.5 xl:max-w-none">
      {person ? (
        <div className="text-sm leading-snug text-slate-800">
          <span className="text-xs font-semibold text-slate-500">Contact Person</span>
          <span className="mx-1 text-slate-400">–</span>
          <span className="font-semibold text-slate-900">{person}</span>
        </div>
      ) : null}
      {phone ? (
        <div className="text-sm leading-snug text-slate-800">
          <span className="text-xs font-semibold text-slate-500">Contact No</span>
          <span className="mx-1 text-slate-400">–</span>
          <span className="font-semibold tabular-nums text-slate-900">{phone}</span>
        </div>
      ) : null}
    </div>
  );
}

function openInstallationExpectedDateClass(row) {
  const bucket = String(row?.installation_status || "").trim().toLowerCase();
  if (bucket === "overdue") return "font-semibold text-red-700";
  if (bucket === "upcoming") return "font-semibold text-amber-800";
  return "font-semibold text-violet-900";
}

function OpenInstallationDeliveryBlock({ row, hideExpected = false }) {
  const expected = getUpcomingInstallationExpectedDateDisplay(row);
  const actual = getUpcomingInstallationActualDeliveryDisplay(row);
  const expValueClass = openInstallationExpectedDateClass(row);
  const actValueClass = hasActualDeliveryDate(row)
    ? "font-semibold text-emerald-700"
    : "font-semibold text-slate-400";
  const rowLabelClass = "font-semibold text-violet-900";
  return (
    <div className={`min-w-[8.5rem] space-y-0.5 ${OPEN_INSTALLATION_TABLE_TEXT_CLASS}`}>
      {hideExpected ? null : (
        <div>
          <span className={rowLabelClass}>Exp </span>
          <span className={expValueClass}>{expected.text}</span>
        </div>
      )}
      <div>
        <span className={rowLabelClass}>Act </span>
        <span className={actValueClass}>{actual.text}</span>
      </div>
    </div>
  );
}

function openInstallationOrderDelivered(row) {
  const deliveryStatus =
    row?.order_delivery_status != null && row?.order_delivery_status !== ""
      ? Number(row.order_delivery_status)
      : null;
  if (deliveryStatus != null && !Number.isNaN(deliveryStatus)) {
    return deliveryStatus !== 0;
  }
  return hasActualDeliveryDate(row);
}

function OpenInstallationOrderStatusBadge({ row }) {
  const delivered = openInstallationOrderDelivered(row);
  return (
    <span
      className={`inline-flex rounded-lg border px-2.5 py-1 text-[11px] font-semibold tracking-wide ${
        delivered
          ? "border-emerald-300 bg-emerald-100 text-emerald-900"
          : "border-sky-300 bg-sky-100 text-sky-900"
      }`}
    >
      {delivered ? "Delivered" : "Not delivered"}
    </span>
  );
}

function OpenInstallationOrderDeliveryCell({ row, hideExpected = false }) {
  return (
    <div className={`min-w-[8.5rem] space-y-1.5 ${OPEN_INSTALLATION_TABLE_TEXT_CLASS}`}>
      <OpenInstallationOrderStatusBadge row={row} />
      <OpenInstallationDeliveryBlock row={row} hideExpected={hideExpected} />
    </div>
  );
}

function orderDeliveryExport(row, { hideExpected = false } = {}) {
  const status = openInstallationOrderDelivered(row) ? "Delivered" : "Not delivered";
  const exp = getUpcomingInstallationExpectedDateDisplay(row).text;
  const act = getUpcomingInstallationActualDeliveryDisplay(row).text;
  return hideExpected
    ? [status, `Act: ${act}`].join(" · ")
    : [status, `Exp: ${exp}`, `Act: ${act}`].join(" · ");
}

function openInstallationPrimaryServiceId(row) {
  const items = parseUpcomingInstallationServiceDetails(row?.service_details);
  const completed = items.find(
    (it) => String(it.status || "").trim().toUpperCase() === "COMPLETED",
  );
  if (completed?.serviceId) return completed.serviceId;
  return (
    items[0]?.serviceId ||
    String(row?.service_id || "")
      .split(",")[0]
      ?.trim() ||
    ""
  );
}

function openInstallationCompletedEditServiceIds(row) {
  const withReport = listOpenInstallationCompletedReportServiceIds(row);
  const completed = parseUpcomingInstallationServiceDetails(row?.service_details)
    .filter((it) => String(it.status || "").trim().toUpperCase() === "COMPLETED")
    .map((it) => String(it.serviceId || "").trim())
    .filter(Boolean);
  const merged = [...new Set([...withReport, ...completed])];
  if (merged.length) return merged;
  const primary = openInstallationPrimaryServiceId(row);
  return primary ? [primary] : [];
}

/** INSTALLATION service still open — hide Make Report when SR is completed. */
function openInstallationPendingServiceId(row) {
  const items = parseUpcomingInstallationServiceDetails(row?.service_details);
  const pending = items.find(
    (it) => !openInstallationServiceStatusClosedForMakeReport(it.status),
  );
  if (pending?.serviceId) return pending.serviceId;
  if (items.length) return "";
  const fallback = String(row?.service_id || "").split(",")[0]?.trim() || "";
  if (!fallback) return "";
  const status = String(row?.status || row?.service_status || "")
    .trim()
    .toUpperCase();
  if (openInstallationServiceStatusClosedForMakeReport(status)) return "";
  return fallback;
}

const OPEN_INSTALLATION_MAKE_REPORT_CLOSED_STATUSES = new Set([
  "COMPLETED",
  "WORKED",
  "CANCELLED",
]);

function openInstallationServiceStatusClosedForMakeReport(status) {
  return OPEN_INSTALLATION_MAKE_REPORT_CLOSED_STATUSES.has(
    String(status || "")
      .trim()
      .toUpperCase(),
  );
}

/** All open (non-completed) service IDs for an installation row. */
function openInstallationPendingServiceIds(row) {
  const items = parseUpcomingInstallationServiceDetails(row?.service_details);
  const pendingIds = items
    .filter((it) => !openInstallationServiceStatusClosedForMakeReport(it.status))
    .map((it) => String(it.serviceId || "").trim())
    .filter(Boolean);
  if (pendingIds.length) return pendingIds;
  if (items.length) return [];
  const fallback = String(row?.service_id || "").split(",")[0]?.trim() || "";
  if (!fallback) return [];
  const status = String(row?.status || row?.service_status || "")
    .trim()
    .toUpperCase();
  if (openInstallationServiceStatusClosedForMakeReport(status)) return [];
  return [fallback];
}

/** Pending / open installation services that still need a saved installation_reports row. */
function openInstallationMakeReportServiceIds(row) {
  return openInstallationPendingServiceIds(row).filter(
    (id) => listOpenInstallationReportIdsForService(row, id).length === 0,
  );
}

function openInstallationShowMakeReportIcon(row) {
  return openInstallationMakeReportServiceIds(row).length > 0;
}

/** View Report icon — only COMPLETED services that have an installation_reports row. */
function openInstallationShowReportsPopupIcon(row) {
  return openInstallationRowHasCompletedInstallationReports(row);
}

function openInstallationVideoCompletionUrl(row) {
  const sid = String(row?.service_id || "")
    .split(",")[0]
    ?.trim();
  const mapped = String(row?.video_completion_by_service || "");
  if (sid && mapped) {
    for (const part of mapped.split(";;")) {
      const trimmed = part.trim();
      const colon = trimmed.indexOf(":");
      if (colon <= 0) continue;
      if (trimmed.slice(0, colon).trim() === sid) {
        const url = trimmed.slice(colon + 1).trim();
        if (url) return url;
      }
    }
  }
  return String(row?.video_completion || "").trim();
}

function OpenInstallationReportButtons({ row, dashboardBase, iconOnly = false }) {
  const [allOpen, setAllOpen] = useState(false);
  const serviceIds = listOpenInstallationCompletedReportServiceIds(row);
  if (!serviceIds.length) return null;
  if (serviceIds.length === 1) {
    return (
      <OpenInstallationServiceReportButtons
        row={row}
        dashboardBase={dashboardBase}
        iconOnly={iconOnly}
      />
    );
  }

  const hasMore = serviceIds.length > OPEN_INSTALLATION_MODEL_PREVIEW;
  const visibleIds = hasMore
    ? serviceIds.slice(0, OPEN_INSTALLATION_MODEL_PREVIEW)
    : serviceIds;
  const hiddenCount = serviceIds.length - OPEN_INSTALLATION_MODEL_PREVIEW;

  const renderReportButtons = (ids) =>
    ids.map((id) => (
      <OpenInstallationServiceReportButtons
        key={id}
        row={row}
        dashboardBase={dashboardBase}
        serviceId={id}
        compactLabel
        iconOnly={iconOnly}
      />
    ));

  return (
    <>
      <div className="flex w-full flex-col items-stretch gap-1">
        {renderReportButtons(visibleIds)}
        {hasMore ? (
          <button
            type="button"
            onClick={() => setAllOpen(true)}
            className={`${openInstallationViewMoreBtnClass} justify-center`}
            title={`View all ${serviceIds.length} reports`}
          >
            <Eye className="h-3 w-3" aria-hidden />
            <span>+{hiddenCount} more</span>
          </button>
        ) : null}
      </div>

      <OpenInstallationServicesModal
        isOpen={allOpen}
        onClose={() => setAllOpen(false)}
        title={`Services & reports (${serviceIds.length})`}
        row={row}
        dashboardBase={dashboardBase}
        showStatusEditor={false}
        reportsOnly
      />
    </>
  );
}

function openInstallationFollowupProduct(row) {
  const serviceId = openInstallationPrimaryServiceId(row);
  const serial =
    String(row?.serial_number || "")
      .split(",")[0]
      ?.trim() || "";
  if (!serviceId && !serial) return null;
  return {
    service_id: serviceId,
    serial_number: serial,
    model: row.model,
    contact: row.contact,
    email: row.email,
    includeCustomerFollowups: false,
  };
}

function openInstallationServiceStatusExport(row) {
  const items = parseUpcomingInstallationServiceDetails(row?.service_details);
  if (items.length > 0) {
    return items
      .map((it) => {
        const installed = it.completedDate ? ` installed ${it.completedDate}` : "";
        return `${it.serviceId}:${it.status}${installed}`;
      })
      .join(" | ");
  }
  const fallbackId = String(row?.service_id || "").trim();
  const installed =
    row.installed_date || row.completed_date || row.installation_date || "";
  if (fallbackId) {
    return installed ? `${fallbackId} installed ${installed}` : fallbackId;
  }
  return installed ? `installed ${installed}` : "";
}

function MakeReportServicePickerModal({ open, serviceIds, onClose, onSelectServiceId }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-xl bg-white shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
          <div>
            <h3 className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <FilePlus className="h-5 w-5 text-violet-600" aria-hidden />
              Make Report
            </h3>
            <p className="mt-0.5 text-sm text-slate-500">
              Select the service ID you want to fill the report for.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-col gap-2 p-5">
          {serviceIds.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => onSelectServiceId?.(id)}
              className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-left hover:border-violet-300 hover:bg-violet-50"
            >
              <span className="font-mono text-sm font-semibold text-violet-800">
                Service ID: {id}
              </span>
              <span className="text-xs font-medium text-violet-600">Open</span>
            </button>
          ))}
        </div>

        <div className="flex justify-end border-t px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-200 px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-300"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

function OpenInstallationActionCell({
  row,
  dashboardBase,
  ProductFollowupIcons,
  screenshotStyle = false,
  hideReportButtons = false,
  openInstallationBucket = "",
  userRole = "",
  onAssignEngineer,
  onRefreshRows,
  onRefreshKpis,
}) {
  const followupProduct = openInstallationFollowupProduct(row);
  const pendingServiceIds = openInstallationMakeReportServiceIds(row);
  const makeReportServiceId = pendingServiceIds[0] || "";
  const canMakeReport = pendingServiceIds.length > 0;
  const assignServiceId = openInstallationPendingServiceId(row);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [methodPickerServiceId, setMethodPickerServiceId] = useState("");
  const [reportsModalOpen, setReportsModalOpen] = useState(false);
  const [googleFeedbackOpen, setGoogleFeedbackOpen] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);
  const [completedEditOpen, setCompletedEditOpen] = useState(false);
  const hasMultiplePending = pendingServiceIds.length > 1;
  const isCompletedBucket =
    normalizeOpenInstallationBucket(openInstallationBucket) === "completed";
  const showCompletedEdit = isCompletedBucket && canShowCompletedEdit(userRole);
  const completedEditServiceIds = openInstallationCompletedEditServiceIds(row);
  const videoUrl = openInstallationVideoCompletionUrl(row);

  const openMakeReportForService = (serviceId) => {
    setPickerOpen(false);
    setMethodPickerServiceId(String(serviceId || "").trim());
  };

  const openMakeReportEntry = () => {
    if (hasMultiplePending) {
      setPickerOpen(true);
      return;
    }
    if (makeReportServiceId) openMakeReportForService(makeReportServiceId);
  };
  const showReportsPopup = openInstallationShowReportsPopupIcon(row);
  const hasCompletedReports = openInstallationRowHasCompletedInstallationReports(row);
  const googleFeedbackYes =
    String(row?.google_feedback_collected || "")
      .trim()
      .toLowerCase() === "yes";

  return (
    <>
      {screenshotStyle ? (
        <div className="grid min-w-[4.5rem] grid-cols-2 items-center gap-1.5">
          {showCompletedEdit ? (
            <button
              type="button"
              title="Remove saved report"
              aria-label="Remove saved report"
              onClick={() => setCompletedEditOpen(true)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-rose-100 text-rose-900 shadow-sm transition hover:bg-rose-200"
            >
              <Trash2 className="h-4 w-4" aria-hidden />
            </button>
          ) : null}
          {hasCompletedReports ? (
            <button
              type="button"
              title="View installation reports"
              aria-label="View installation reports"
              onClick={() => setReportsModalOpen(true)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-800 shadow-sm transition hover:bg-emerald-200"
            >
              <FileText className="h-4 w-4" aria-hidden />
            </button>
          ) : null}

          {isCompletedBucket ? null : canMakeReport ? (
            <button
              type="button"
              title="Make report"
              aria-label="Make report"
              onClick={openMakeReportEntry}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-rose-100 text-rose-700 shadow-sm transition hover:bg-rose-200"
            >
              <FilePlus className="h-4 w-4" aria-hidden />
            </button>
          ) : null}

          {isCompletedBucket ? null : assignServiceId && onAssignEngineer ? (
            <button
              type="button"
              title="Assign engineer"
              aria-label={`Assign engineer for service ${assignServiceId}`}
              onClick={() =>
                onAssignEngineer({
                  ...row,
                  service_id: assignServiceId,
                  service_type: "INSTALLATION",
                })
              }
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-100 text-indigo-800 shadow-sm transition hover:bg-indigo-200"
            >
              <UserPlus className="h-4 w-4" aria-hidden />
            </button>
          ) : isCompletedBucket ? null : (
            <button
              type="button"
              title="Assign engineer unavailable"
              aria-label="Assign engineer unavailable"
              disabled
              className="inline-flex h-8 w-8 cursor-not-allowed items-center justify-center rounded-lg bg-indigo-100 text-indigo-800 shadow-sm"
            >
              <UserPlus className="h-4 w-4" aria-hidden />
            </button>
          )}

          {isCompletedBucket ? null : followupProduct && ProductFollowupIcons ? (
            <ProductFollowupIcons
              product={followupProduct}
              variant="single-icon"
              action="followup"
            />
          ) : isCompletedBucket ? null : (
            <button
              type="button"
              title="Do follow-up unavailable"
              aria-label="Do follow-up unavailable"
              disabled
              className="inline-flex h-8 w-8 cursor-not-allowed items-center justify-center rounded-lg bg-sky-100 text-sky-800 shadow-sm"
            >
              <MessageCircle className="h-4 w-4" aria-hidden />
            </button>
          )}

          {followupProduct && ProductFollowupIcons ? (
            <ProductFollowupIcons
              product={followupProduct}
              variant="single-icon"
              action="history"
            />
          ) : (
            <button
              type="button"
              title="Follow-up history unavailable"
              aria-label="Follow-up history unavailable"
              disabled
              className="inline-flex h-8 w-8 cursor-not-allowed items-center justify-center rounded-lg bg-violet-100 text-violet-800 shadow-sm"
            >
              <History className="h-4 w-4" aria-hidden />
            </button>
          )}

          {googleFeedbackYes ? (
            <button
              type="button"
              title="Google feedback"
              aria-label="View Google feedback"
              onClick={() => setGoogleFeedbackOpen(true)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-800 shadow-sm transition hover:bg-emerald-200"
            >
              <BarChart3 className="h-4 w-4" aria-hidden />
            </button>
          ) : null}

          {isCompletedBucket && videoUrl ? (
            <button
              type="button"
              title="Completion video"
              aria-label="View completion video"
              onClick={() => setVideoOpen(true)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-rose-100 text-rose-800 shadow-sm transition hover:bg-rose-200"
            >
              <Video className="h-4 w-4" aria-hidden />
            </button>
          ) : null}
        </div>
      ) : (
        <div className="flex min-w-[5.5rem] flex-col items-start gap-2">
        <div className="flex flex-row flex-wrap items-center gap-2">
        {showCompletedEdit ? (
          <button
            type="button"
            title="Remove saved report"
            aria-label="Remove saved report"
            onClick={() => setCompletedEditOpen(true)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-rose-600 text-white shadow-sm transition hover:bg-rose-700"
          >
            <Trash2 className="h-4 w-4" aria-hidden />
          </button>
        ) : null}
        {showReportsPopup ? (
          <button
            type="button"
            title="View installation reports"
            aria-label="View installation reports"
            onClick={() => setReportsModalOpen(true)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-sm transition hover:bg-emerald-700"
          >
            <FileText className="h-4 w-4" aria-hidden />
          </button>
        ) : null}
        {isCompletedBucket ? null : canMakeReport ? (
          <button
            type="button"
            title="+ Make Report"
            aria-label="Make report"
            onClick={openMakeReportEntry}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-violet-600 text-white shadow-sm transition hover:bg-violet-700"
          >
            <FilePlus className="h-4 w-4" aria-hidden />
          </button>
        ) : null}
        {isCompletedBucket ? null : assignServiceId && onAssignEngineer ? (
          <button
            type="button"
            title="Assign engineer"
            aria-label={`Assign engineer for service ${assignServiceId}`}
            onClick={() =>
              onAssignEngineer({
                ...row,
                service_id: assignServiceId,
                service_type: "INSTALLATION",
              })
            }
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-sm transition hover:bg-indigo-700"
          >
            <UserPlus className="h-4 w-4" aria-hidden />
          </button>
        ) : null}
        {googleFeedbackYes ? (
          <button
            type="button"
            title="Google feedback"
            aria-label="View Google feedback"
            onClick={() => setGoogleFeedbackOpen(true)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-sm transition hover:bg-emerald-700"
          >
            <BarChart3 className="h-4 w-4" aria-hidden />
          </button>
        ) : null}
        {isCompletedBucket && videoUrl ? (
          <button
            type="button"
            title="Completion video"
            aria-label="View completion video"
            onClick={() => setVideoOpen(true)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-rose-600 text-white shadow-sm transition hover:bg-rose-700"
          >
            <Video className="h-4 w-4" aria-hidden />
          </button>
        ) : null}
      </div>
      {followupProduct && ProductFollowupIcons ? (
        <ProductFollowupIcons
          product={followupProduct}
          className="!mt-0 mb-0"
          variant={isCompletedBucket ? "single-icon" : "button"}
          action={isCompletedBucket ? "history" : undefined}
        />
      ) : null}
      {hideReportButtons || showReportsPopup ? null : (
        <OpenInstallationReportButtons row={row} dashboardBase={dashboardBase} />
      )}
      {!screenshotStyle && row.order_id ? (
        <Link
          href={`/${dashboardBase}/order/${encodeURIComponent(row.order_id)}`}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-violet-700 hover:underline"
        >
          <Eye className="h-3.5 w-3.5" aria-hidden />
          View order
        </Link>
      ) : !screenshotStyle ? (
        <span className="text-xs text-slate-400">—</span>
      ) : null}
        </div>
      )}
      <MakeReportServicePickerModal
        open={pickerOpen}
        serviceIds={pendingServiceIds}
        onClose={() => setPickerOpen(false)}
        onSelectServiceId={openMakeReportForService}
      />
      <MakeReportMethodPickerModal
        open={Boolean(methodPickerServiceId)}
        serviceId={methodPickerServiceId}
        dashboardBase={dashboardBase}
        onClose={() => setMethodPickerServiceId("")}
      />
      <SbiCompletedServiceRecordEditModal
        open={completedEditOpen}
        onClose={() => setCompletedEditOpen(false)}
        row={row}
        serviceIds={completedEditServiceIds}
        userRole={userRole}
        onRemoved={(payload) => {
          if (payload?.serviceId && payload?.status) {
            handleOpenCompletionsRowPatch(payload.serviceId, { status: payload.status });
          }
          onRefreshKpis?.();
          onRefreshRows?.();
        }}
      />

      <OpenInstallationServicesModal
        isOpen={reportsModalOpen}
        onClose={() => setReportsModalOpen(false)}
        title="Installation reports"
        row={row}
        dashboardBase={dashboardBase}
        showStatusEditor={false}
        reportsOnly
      />
      {googleFeedbackOpen ? (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/40 p-4"
          role="presentation"
          onClick={() => setGoogleFeedbackOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-xl bg-white p-4 shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="open-installation-google-feedback-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <h3
                id="open-installation-google-feedback-title"
                className="font-semibold text-slate-900"
              >
                Google feedback
              </h3>
              <button
                type="button"
                title="Close Google feedback"
                aria-label="Close Google feedback"
                onClick={() => setGoogleFeedbackOpen(false)}
                className="rounded-md p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
            <GoogleFeedbackProofCell record={row} showNullState />
          </div>
        </div>
      ) : null}
      {videoOpen && videoUrl ? (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/40 p-4"
          role="presentation"
          onClick={() => setVideoOpen(false)}
        >
          <div
            className="w-full max-w-2xl rounded-xl bg-white p-4 shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="open-installation-completion-video-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <h3
                id="open-installation-completion-video-title"
                className="font-semibold text-slate-700"
              >
                Completion video
              </h3>
              <button
                type="button"
                title="Close completion video"
                aria-label="Close completion video"
                onClick={() => setVideoOpen(false)}
                className="rounded-md p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
            <video
              src={videoUrl}
              controls
              playsInline
              preload="metadata"
              className="aspect-video w-full rounded-lg bg-slate-950"
            >
              Your browser does not support embedded video.
            </video>
            <a
              href={videoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-block text-xs font-semibold text-violet-700 hover:underline"
            >
              Open video in new tab
            </a>
          </div>
        </div>
      ) : null}
    </>
  );
}

function openInstallationWarrantyProductsSearchTerm(row) {
  const serial =
    String(row.serial_number || "")
      .split(",")[0]
      ?.trim() || "";
  if (serial) return serial;
  const invoice = String(row.invoice_number || "").trim();
  if (invoice) return invoice;
  return String(row.company_name || "").trim();
}

function OpenInstallationRegistrationBadge({ row, dashboardBase }) {
  const registered = Number(row.warranty_registered) === 1;
  const badgeClass = `inline-flex rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
    registered
      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
      : "border-amber-200 bg-amber-50 text-amber-900"
  }`;
  const label = registered ? "Registered" : "Not registered";

  if (registered && dashboardBase) {
    const term = openInstallationWarrantyProductsSearchTerm(row);
    if (term) {
      const href = `/${dashboardBase}/warranty/products?search=${encodeURIComponent(term)}`;
      return (
        <Link
          href={href}
          className={`${badgeClass} transition hover:border-emerald-300 hover:bg-emerald-100 hover:underline`}
          title="View registered warranty product"
        >
          {label}
        </Link>
      );
    }
  }

  return <span className={badgeClass}>{label}</span>;
}

function registrationExport(row) {
  const status = Number(row.warranty_registered) === 1 ? "Registered" : "Not registered";
  const detail = registrationDateByExport(row);
  return [detail, status].filter(Boolean).join(" · ");
}

function openInstallationRegisterHref(dashboardBase, row) {
  const orderId = String(row?.order_id || "").trim();
  if (!dashboardBase || !orderId) return "";
  return `/${dashboardBase}/warranty?order_id=${encodeURIComponent(orderId)}&mode=order`;
}

function OpenInstallationRegistrationCell({
  row,
  dashboardBase,
  screenshotStyle = false,
  hideRegisterNow = false,
}) {
  const registered = Number(row.warranty_registered) === 1;
  const orderId = String(row.order_id || "").trim();
  const productsHref =
    orderId &&
    `/${dashboardBase}/warranty/products?search=${encodeURIComponent(orderId)}`;
  const registerHref = openInstallationRegisterHref(dashboardBase, row);
  const showRegisterNow = !registered && registerHref && !hideRegisterNow;
  return (
    <div
      className={
        screenshotStyle
          ? OPEN_INSTALLATION_DETAIL_CELL_CLASS
          : "min-w-[8rem] space-y-1.5"
      }
    >
      {registered ? (
        <RegistrationDateByCell row={row} screenshotStyle={screenshotStyle} />
      ) : null}
      <OpenInstallationRegistrationBadge row={row} dashboardBase={dashboardBase} />
      {showRegisterNow ? (
        <Link
          href={registerHref}
          className="inline-flex rounded-md bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
        >
          Register Now
        </Link>
      ) : null}
      {!screenshotStyle && registered && productsHref ? (
        <Link
          href={productsHref}
          className="inline-flex rounded-md border border-violet-200 bg-violet-50 px-2 py-1 text-[11px] font-semibold text-violet-800 hover:bg-violet-100"
        >
          Registered Products
        </Link>
      ) : null}
    </div>
  );
}

function OpenInstallationRows({
  rows,
  dashboardBase,
  page,
  pageSize,
  userRole,
  onOpenInstallationRowPatch,
  onAssignEngineer,
  onRefreshRows,
  onRefreshKpis,
  ProductFollowupIcons,
  segment = "",
  openInstallationBucket = "",
  serviceId = "",
}) {
  const compactRefs = openInstallationUsesCompactRefs(segment, openInstallationBucket);
  const displayRows = (rows || []).flatMap((row) =>
    expandOpenInstallationOrderRow(row, openInstallationBucket, serviceId),
  );
  return displayRows.map((row, idx) => {
    const screenshotLayout = segment === "open-installation";
    const productCount = parseOpenInstallationDispatchItems(row.model, row.name).length;
    const useCompactViewMore =
      segment === "open-installation" &&
      productCount > OPEN_INSTALLATION_COMPACT_PRODUCT_THRESHOLD;
    const rowNum = page * pageSize + idx + 1;
    const zebra = idx % 2 === 0 ? "bg-white" : "bg-violet-50/35";
    const dispatchLabel = formatUpcomingInstallationYmd(row.dispatch_date);
    const cellPadding = screenshotLayout ? "px-3 py-3 align-top" : "px-4 py-3.5 align-top";
    const references = (
      <td key="references" className={cellPadding}>
        <UpcomingInstallationReferenceIds
          record={row}
          dashboardBase={dashboardBase}
          hideServiceAndSerialLists={useCompactViewMore}
          hideQuote={screenshotLayout || compactRefs}
          screenshotStyle={screenshotLayout}
          clickableInvoiceOrder={compactRefs}
        />
      </td>
    );
    const model = (
      <td
        key="model"
        className={`${cellPadding} ${screenshotLayout ? "" : "xl:max-w-none"}`}
      >
        {useCompactViewMore ? (
          <OpenInstallationModelSummary row={row} />
        ) : (
          <OpenInstallationModelCell row={row} dashboardBase={dashboardBase} />
        )}
      </td>
    );
    const orderDelivery = (
      <td key="order-delivery" className={cellPadding}>
        <OpenInstallationOrderDeliveryCell
          row={row}
          hideExpected={
            normalizeOpenInstallationBucket(openInstallationBucket) === "completed"
          }
        />
      </td>
    );
    const registration = (
      <td key="registration" className={cellPadding}>
        <OpenInstallationRegistrationCell
          row={row}
          dashboardBase={dashboardBase}
          screenshotStyle={screenshotLayout}
          hideRegisterNow={openInstallationBucket === "delivery_pending"}
        />
      </td>
    );
    const status = (
      <td key="status" className={cellPadding}>
        {useCompactViewMore ? (
          <OpenInstallationRowViewMore
            row={row}
            dashboardBase={dashboardBase}
            userRole={userRole}
            onRowPatched={onOpenInstallationRowPatch}
            onAssignEngineer={onAssignEngineer}
            openInstallationBucket={openInstallationBucket}
          />
        ) : (
          <OpenInstallationStatusColumn
            row={row}
            role={userRole}
            onRowPatched={onOpenInstallationRowPatch}
            onAssignEngineer={onAssignEngineer}
            dashboardBase={dashboardBase}
            openInstallationBucket={openInstallationBucket}
            screenshotStyle={screenshotLayout}
          />
        )}
      </td>
    );
    const followup = (
      <LastFollowupTableCell
        key="followup"
        value={row.last_followup_at}
        notes={row.last_followup_notes}
        className={cellPadding}
        screenshotStyle={screenshotLayout}
      />
    );
    const action = (
      <td key="action" className={cellPadding}>
        <OpenInstallationActionCell
          row={row}
          dashboardBase={dashboardBase}
          ProductFollowupIcons={ProductFollowupIcons}
          screenshotStyle={screenshotLayout}
          hideReportButtons={useCompactViewMore}
          openInstallationBucket={openInstallationBucket}
          userRole={userRole}
          onAssignEngineer={onAssignEngineer}
          onRefreshRows={onRefreshRows}
          onRefreshKpis={onRefreshKpis}
        />
      </td>
    );
    const assignSiteSubmittedOnly =
      openInstallationAssignSiteSubmittedOnly(openInstallationBucket);
    const showSiteContactDetails = segmentShowsSiteContactDetailsColumn(segment);
    const siteContactDetails = showSiteContactDetails ? (
      <td key="site-contact-details" className={cellPadding}>
        <SbiSiteContactDetailsCell
          row={row}
          submittedOnly={assignSiteSubmittedOnly}
          wrapClassName={`min-w-[9rem] max-w-[14rem] space-y-1 ${OPEN_INSTALLATION_TABLE_TEXT_CLASS}`}
        />
      </td>
    ) : null;
    const cells = screenshotLayout
      ? [
          <td key="dispatch-date" className={`whitespace-nowrap px-3 py-3 align-top tabular-nums ${OPEN_INSTALLATION_TABLE_TEXT_CLASS}`}>
            {dispatchLabel}
          </td>,
          references,
          <td key="company-contact" className={cellPadding}>
            <OpenInstallationCompanyContactCell row={row} screenshotStyle />
          </td>,
          <td key="delivery-address" className={cellPadding}>
            <OpenInstallationDeliveryAddressCell
              row={row}
              submittedOnly={assignSiteSubmittedOnly}
            />
          </td>,
          model,
          <td key="state" className={cellPadding}>
            <OpenInstallationStateCell row={row} />
          </td>,
          orderDelivery,
          registration,
          <td key="installation-status" className={cellPadding}>
            <OpenInstallationAssignedByEngineerCell
              row={row}
              screenshotStyle
              openInstallationBucket={openInstallationBucket}
            />
          </td>,
          status,
          siteContactDetails,
          followup,
          action,
        ]
      : [
          <td key="row-number" className="whitespace-nowrap px-4 py-3.5 text-sm text-slate-500">
            {rowNum}
          </td>,
          <td
            key="dispatch-date"
            className="whitespace-nowrap px-4 py-3.5 text-sm font-medium text-slate-800"
          >
            {dispatchLabel}
          </td>,
          references,
          <td key="company" className={cellPadding}>
            <OpenInstallationCompanyStateDeliveryCell row={row} />
          </td>,
          <td key="contact" className={cellPadding}>
            <OpenInstallationContactPersonCell row={row} />
          </td>,
          <td key="sales-person" className="px-4 py-3.5 text-sm text-slate-800">
            {salesPersonLabel(row) || "—"}
          </td>,
          <td key="assigned-by" className={cellPadding}>
            <OpenInstallationAssignedByEngineerCell
              row={row}
              openInstallationBucket={openInstallationBucket}
            />
          </td>,
          model,
          orderDelivery,
          registration,
          <td key="google-feedback" className={cellPadding}>
            <GoogleFeedbackProofCell record={row} showNullState />
          </td>,
          status,
          followup,
          action,
        ];
    return (
      <tr
        key={row._lineKey || row.service_id || row.order_id || row.id || rowNum}
        className={`${zebra} hover:bg-violet-50/55 align-top`}
      >
        {cells.filter(Boolean)}
      </tr>
    );
  });
}

function AmcRows({ rows, page, pageSize, dashboardBase }) {
  return rows.map((row, idx) => {
    const rowNum = page * pageSize + idx + 1;
    const zebra = idx % 2 === 0 ? "bg-white" : "bg-violet-50/35";
    const serialHref = sbiSerialReportsHref(dashboardBase, row.serial_number);
    return (
      <tr key={row.id || rowNum} className={`${zebra} hover:bg-violet-50/55`}>
        <td className="px-4 py-3.5 text-sm text-slate-500">{rowNum}</td>
        <td className="px-4 py-3.5 font-mono">
          {serialHref ? (
            <Link href={serialHref} className="font-semibold text-violet-700 hover:underline">
              {row.serial_number}
            </Link>
          ) : (
            row.serial_number || "—"
          )}
        </td>
        <td className="px-4 py-3.5">{row.company_name || "—"}</td>
        <td className="px-4 py-3.5">{row.contact || "—"}</td>
        <td className="px-4 py-3.5">{row.status || "—"}</td>
        <td className="px-4 py-3.5">{formatDate(row.amc_start_datetime)}</td>
        <td className="px-4 py-3.5">{formatDate(row.amc_end_datetime)}</td>
        <LastFollowupTableCell value={row.last_followup_at} notes={row.last_followup_notes} />
      </tr>
    );
  });
}

function ServiceRecordTableHead({ dateLabel }) {
  const th =
    "px-4 py-3.5 text-left text-xs font-bold uppercase tracking-wide text-slate-500 bg-slate-50/95";
  return (
    <tr>
      <th className={th}>#</th>
      <th className={th}>Service ID</th>
      <th className={th}>Serial</th>
      <th className={th}>Customer</th>
      <th className={th}>Model</th>
      <th className={th}>Type</th>
      <th className={th}>Status</th>
      <th className={th}>Service Engineer</th>
      <th className={th}>{dateLabel}</th>
      <th className={`${th} text-right`}>Report</th>
    </tr>
  );
}

function TableHead({
  segment,
  openCompletionsBucket = "",
  openInstallationBucket = "",
  incompleteServiceReportsBucket = "",
}) {
  const openInstallationRefsCompact = openInstallationUsesCompactRefs(
    segment,
    openInstallationBucket,
  );
  const showOpenCompletionsGoogleFeedback =
    segment === "open-completions" &&
    openCompletionsShowsGoogleFeedbackColumn(openCompletionsBucket);
  const th =
    "px-4 py-3.5 text-left text-xs font-extrabold uppercase tracking-wide text-slate-900 bg-slate-50/95";
  const thOpenInstallation =
    "px-4 py-3.5 text-left text-[11px] font-extrabold uppercase tracking-wide text-slate-900";
  if (segment === "open-installation" || segment === "overdue-delayed-installation") {
    if (segment === "open-installation") {
      const showSiteContactDetails = segmentShowsSiteContactDetailsColumn(segment);
      const completedBucket =
        normalizeOpenInstallationBucket(openInstallationBucket) === "completed";
      return (
        <tr>
          <th className={thOpenInstallation}>Dispatch Date</th>
          <th className={thOpenInstallation}>Order Details</th>
          <th className={thOpenInstallation}>Company / Contact</th>
          <th className={thOpenInstallation}>Delivery Address</th>
          <th className={thOpenInstallation}>Model</th>
          <th className={thOpenInstallation}>State</th>
          <th className={thOpenInstallation}>Delivery Status</th>
          <th className={thOpenInstallation}>Registration Details</th>
          <th className={thOpenInstallation}>
            {completedBucket ? "Assigned By / Completed by" : "Installation Status"}
          </th>
          <th className={thOpenInstallation}>Status</th>
          {showSiteContactDetails ? (
            <th className={thOpenInstallation}>Site Contact Details</th>
          ) : null}
          <th className={thOpenInstallation}>Last Follow-up</th>
          <th className={thOpenInstallation}>Action</th>
        </tr>
      );
    }
    return (
      <tr>
        <th className={th}>#</th>
        <th className={th}>Dispatch Date</th>
        <th className={th}>
          {openInstallationRefsCompact
            ? "Inv | Ord | service_id | S/N"
            : "Inv | Ord | Quote | service_id | S/N"}
        </th>
        <th className={th}>Company / State · Delivery</th>
        <th className={th}>Contact Person · Contact No</th>
        <th className={th}>Sales Person</th>
        <th className={th}>Assigned By / Completed by</th>
        <th className={th}>Model</th>
        <th className={th}>Order / Delivery</th>
        <th className={th}>Regst. / Registration</th>
        <th className={th}>Google Feedback</th>
        <th className={th}>Status</th>
        <th className={th}>Last Followed</th>
        <th className={th}>Action</th>
      </tr>
    );
  }
  if (segment === "open-completions") {
    return (
      <OpenCompletionsComplaintTableHead
        showGoogleFeedbackColumn={showOpenCompletionsGoogleFeedback}
        showLastSummaryColumn={openCompletionsShowsLastSummaryColumn(openCompletionsBucket)}
        openCompletionsBucket={openCompletionsBucket}
      />
    );
  }
  if (segment === "active-amc" || segment === "due-amc-expiring") {
    return (
      <tr>
        <th className={th}>#</th>
        <th className={th}>Serial</th>
        <th className={th}>Company</th>
        <th className={th}>Contact</th>
        <th className={th}>Status</th>
        <th className={th}>AMC Start</th>
        <th className={th}>AMC End</th>
        <th className={th}>Last Followed</th>
      </tr>
    );
  }
  if (segment === "active-warranty") {
    return (
      <tr>
        <th className={th}>#</th>
        <th className={th}>Serial</th>
        <th className={th}>Customer</th>
        <th className={th}>State</th>
        <th className={th}>Order / Sales</th>
        <th className={th}>Model</th>
        <th className={th}>Contact</th>
        <th className={th}>Installation</th>
        <th className={th}>Warranty End</th>
        <th className={th}>Installed Address</th>
        <th className={th}>Last Followed</th>
        <th className={`${th} text-right`}>Actions</th>
      </tr>
    );
  }
  if (segment === "machine-followup") {
    return <MachineFollowupTableHead />;
  }
  if (segment === "incomplete-service-reports") {
    return (
      <IncompleteServiceReportsTableHead
        incompleteServiceReportsBucket={incompleteServiceReportsBucket}
      />
    );
  }
  if (segment === "total-registered") {
    return <TotalRegisteredProductsTableHead />;
  }
  return (
    <tr>
      <th className={th}>#</th>
      <th className={th}>Serial</th>
      <th className={th}>Customer</th>
      <th className={th}>Model</th>
      <th className={th}>Contact</th>
      <th className={th}>Installation</th>
      <th className={th}>Warranty End</th>
      <th className={th}>Installed Address</th>
      <th className={th}>Last Followed</th>
      <th className={`${th} text-right`}>Actions</th>
    </tr>
  );
}

function TableBody({
  segment,
  rows,
  dashboardBase,
  page,
  pageSize,
  userRole,
  onOpenInstallationRowPatch,
  onOpenCompletionsRowPatch,
  onAssignEngineer,
  onRefreshRows,
  onRefreshKpis,
  onMachineFollowUp,
  onMachineHistory,
  onWarrantyAction,
  onServiceHistory,
  ProductFollowupIcons,
  openCompletionsBucket = "",
  openInstallationBucket = "",
  serviceId = "",
  onIncompleteRescheduleDecision,
  incompleteServiceReportsBucket = "",
}) {
  const showOpenCompletionsGoogleFeedback =
    segment === "open-completions" &&
    openCompletionsShowsGoogleFeedbackColumn(openCompletionsBucket);
  if (segment === "open-installation" || segment === "overdue-delayed-installation") {
    return (
      <OpenInstallationRows
        rows={rows}
        dashboardBase={dashboardBase}
        page={page}
        pageSize={pageSize}
        userRole={userRole}
        onOpenInstallationRowPatch={onOpenInstallationRowPatch}
        onAssignEngineer={onAssignEngineer}
        onRefreshRows={onRefreshRows}
        onRefreshKpis={onRefreshKpis}
        ProductFollowupIcons={ProductFollowupIcons}
        segment={segment}
        openInstallationBucket={openInstallationBucket}
        serviceId={serviceId}
      />
    );
  }
  if (segment === "open-completions") {
    return (
      <OpenCompletionsComplaintRows
        rows={rows}
        dashboardBase={dashboardBase}
        page={page}
        pageSize={pageSize}
        userRole={userRole}
        formatDate={formatDate}
        ProductFollowupIcons={ProductFollowupIcons}
        onMachineFollowUp={onMachineFollowUp}
        onMachineHistory={onMachineHistory}
        onRowUpdated={onOpenCompletionsRowPatch}
        onRefreshRows={onRefreshRows}
        onAssignEngineer={onAssignEngineer}
        showGoogleFeedbackColumn={showOpenCompletionsGoogleFeedback}
        openCompletionsBucket={openCompletionsBucket}
      />
    );
  }
  if (segment === "active-amc" || segment === "due-amc-expiring") {
    return (
      <AmcRows rows={rows} page={page} pageSize={pageSize} dashboardBase={dashboardBase} />
    );
  }
  if (segment === "incomplete-service-reports") {
    return (
      <IncompleteServiceReportsTableRows
        rows={rows}
        dashboardBase={dashboardBase}
        page={page}
        pageSize={pageSize}
        incompleteServiceReportsBucket={incompleteServiceReportsBucket}
        onRescheduleDecision={onIncompleteRescheduleDecision}
        onAssignEngineer={onAssignEngineer}
      />
    );
  }
  if (segment === "machine-followup") {
    return (
      <MachineFollowupTableRows
        rows={rows}
        dashboardBase={dashboardBase}
        page={page}
        pageSize={pageSize}
        userRole={userRole}
        onMachineFollowUp={onMachineFollowUp}
        onMachineHistory={onMachineHistory}
        onAssignEngineer={onAssignEngineer}
        onRefreshRows={onRefreshRows}
        onRowUpdated={onOpenCompletionsRowPatch}
      />
    );
  }
  if (segment === "total-registered") {
    return (
      <TotalRegisteredProductsTableRows
        rows={rows}
        dashboardBase={dashboardBase}
        page={page}
        pageSize={pageSize}
        userRole={userRole}
        onWarrantyAction={onWarrantyAction}
      />
    );
  }
  return (
    <WarrantyProductRows
      rows={rows}
      dashboardBase={dashboardBase}
      page={page}
      pageSize={pageSize}
      segment={segment}
      userRole={userRole}
      ProductFollowupIcons={segment === "total-registered" ? ProductFollowupIcons : undefined}
      onMachineHistory={segment === "total-registered" ? onMachineHistory : undefined}
      onWarrantyAction={segment === "total-registered" ? onWarrantyAction : undefined}
      onServiceHistory={segment === "total-registered" ? onServiceHistory : undefined}
    />
  );
}

function SbiTableStatusRow({ colSpan, children }) {
  return (
    <tr className="sbi-table-message-row">
      <td colSpan={colSpan} className="p-0">
        <div className="sticky left-0 flex min-h-[12rem] w-[min(100vw-6rem,56rem)] max-w-full flex-col items-center justify-center px-4 py-10">
          {children}
        </div>
      </td>
    </tr>
  );
}

function colSpanForSegment(
  segment,
  openCompletionsBucket = "",
  openInstallationBucket = "",
  incompleteServiceReportsBucket = "",
) {
  if (segment === "machine-followup") return 9;
  if (segment === "incomplete-service-reports") {
    return incompleteServiceReportsTableColumnCount(incompleteServiceReportsBucket);
  }
  if (segment === "total-registered") return 9;
  if (segment === "active-warranty") return 12;
  if (isWarrantyProductSegment(segment)) return 10;
  if (segment === "open-completions") {
    return openCompletionsTableColumnCount(openCompletionsBucket);
  }
  if (segment === "open-installation") {
    return segmentShowsSiteContactDetailsColumn(segment) ? 13 : 12;
  }
  if (segment === "overdue-delayed-installation") return 11;
  if (segment === "active-amc" || segment === "due-amc-expiring") return 8;
  return 10;
}

function tableMinWidthClass(
  segment,
  openCompletionsBucket = "",
  openInstallationBucket = "",
  incompleteServiceReportsBucket = "",
) {
  if (segment === "open-installation" || segment === "overdue-delayed-installation") {
    if (segment === "open-installation") {
      return segmentShowsSiteContactDetailsColumn(segment)
        ? "min-w-[1580px]"
        : "min-w-[1480px]";
    }
    return "min-w-[1380px]";
  }
  if (segment === "open-completions") {
    if (openCompletionsUsesCompletedTableLayout(openCompletionsBucket)) {
      return "min-w-[1280px]";
    }
    return openCompletionsShowsGoogleFeedbackColumn(openCompletionsBucket)
      ? "min-w-[1700px]"
      : "min-w-[1600px]";
  }
  if (segment === "machine-followup") return "min-w-[1240px]";
  if (segment === "incomplete-service-reports") {
    if (incompleteServiceReportsTableColumnCount(incompleteServiceReportsBucket) >= 14) {
      return "min-w-[1680px]";
    }
    if (incompleteServiceReportsTableColumnCount(incompleteServiceReportsBucket) >= 13) {
      return "min-w-[1580px]";
    }
    return "min-w-[1480px]";
  }
  if (segment === "total-registered") return "min-w-[1280px]";
  if (segment === "active-warranty") return "min-w-[1180px]";
  return "min-w-full";
}

/** Top scrollbar synced with table (no label — scrollbar only). */
function SbiRecordsTableScroll({ syncKey = "", className = "", children }) {
  const topRef = useRef(null);
  const mainRef = useRef(null);
  const spacerRef = useRef(null);
  const syncLockRef = useRef(false);
  const [showTopBar, setShowTopBar] = useState(true);

  const syncScroll = useCallback((source, target) => {
    if (!source || !target || syncLockRef.current) return;
    syncLockRef.current = true;
    target.scrollLeft = source.scrollLeft;
    requestAnimationFrame(() => {
      syncLockRef.current = false;
    });
  }, []);

  const measureScroll = useCallback(() => {
    const main = mainRef.current;
    const spacer = spacerRef.current;
    if (!main) return;
    const table = main.querySelector("table");
    const sw = Math.max(table?.scrollWidth || 0, main.scrollWidth, 0);
    const cw = main.clientWidth;
    if (spacer && sw > 0) spacer.style.width = `${sw}px`;
    setShowTopBar((prev) => {
      if (prev) return sw > cw;
      return sw > cw + 24;
    });
  }, []);

  useLayoutEffect(() => {
    measureScroll();
    const id = requestAnimationFrame(() => measureScroll());
    return () => cancelAnimationFrame(id);
  }, [measureScroll, syncKey]);

  useEffect(() => {
    const main = mainRef.current;
    if (!main) return undefined;
    const ro = new ResizeObserver(() => measureScroll());
    ro.observe(main);
    const table = main.querySelector("table");
    if (table) ro.observe(table);
    return () => ro.disconnect();
  }, [measureScroll, syncKey]);

  useEffect(() => {
    if (!showTopBar) return;
    const main = mainRef.current;
    const top = topRef.current;
    if (main && top) top.scrollLeft = main.scrollLeft;
  }, [showTopBar, syncKey]);

  return (
    <div className={`border-t border-slate-100 ${className}`}>
      <div
        ref={topRef}
        onScroll={() => syncScroll(topRef.current, mainRef.current)}
        className={`max-w-full overflow-x-auto overflow-y-hidden ${showTopBar ? "h-3.5" : "hidden"}`}
        aria-label="Scroll table horizontally"
      >
        <div ref={spacerRef} className="h-px shrink-0" aria-hidden />
      </div>
      <div
        ref={mainRef}
        onScroll={() => {
          if (showTopBar) syncScroll(mainRef.current, topRef.current);
        }}
        className="relative max-w-full overflow-x-auto overscroll-x-contain pb-1"
      >
        {children}
      </div>
    </div>
  );
}

export default function ServiceBeforeInstallationDetailClient({
  segment,
  dashboardBase = "admin-dashboard",
  userRole = "",
  initialOpenInstallationBucket = "",
  initialOpenCompletionsBucket = "",
  initialWarrantyBucket = "",
  initialAmcBucket = "",
  initialIncompleteServiceReportsBucket = "",
}) {
  const meta = getSegmentMeta(segment);
  const hubHref = `/${dashboardBase}/service-before-installation`;
  const warrantyHref = `/${dashboardBase}/warranty`;
  const canExportCsv = canExportServiceBeforeInstallationCsv(userRole);
  const warrantyFollowupSavedRef = useRef(() => {});
  const { ProductFollowupIcons, followupModals, openMachineFollowUp, openMachineHistory } =
    useWarrantyProductFollowup(() => warrantyFollowupSavedRef.current());
  const [warrantyRowModal, setWarrantyRowModal] = useState(null);
  const [serviceHistorySerial, setServiceHistorySerial] = useState(null);
  const [assignRecord, setAssignRecord] = useState(null);

  const handleWarrantyRowAction = useCallback((type, serial, row) => {
    const siteContact = effectiveSiteContactForDisplay(row);
    setWarrantyRowModal({
      type: String(type || "").trim(),
      serial: String(serial || "").trim(),
      installationAddress: sbiComplaintInstallationAddressText(row),
      sitePerson: siteContact.site_person,
      siteContact: siteContact.site_contact,
    });
  }, []);

  const initialStickyForSegment =
    segment === "open-completions"
      ? initialOpenCompletionsBucket
      : segment === "incomplete-service-reports"
        ? initialIncompleteServiceReportsBucket
        : segment === "active-warranty"
          ? initialWarrantyBucket
          : segment === "active-amc"
            ? initialAmcBucket
            : initialOpenInstallationBucket;

  const [draftFilters, setDraftFilters] = useState(() =>
    initialSbiFiltersForSegment(segment, initialStickyForSegment),
  );
  const [appliedFilters, setAppliedFilters] = useState(() =>
    initialSbiFiltersForSegment(segment, initialStickyForSegment),
  );
  const headerMeta = useMemo(() => {
    if (!meta) return meta;
    const base = {
      ...meta,
      title: meta.detailTitle || meta.title,
    };
    if (segment === "active-warranty") {
      const kpiMeta = getActiveWarrantyKpiMeta(appliedFilters.warrantyBucket || "active");
      return { ...base, subtitle: kpiMeta.subtitle || base.subtitle };
    }
    if (segment === "active-amc") {
      const kpiMeta = getActiveAmcKpiMeta(appliedFilters.amcBucket || "active");
      return { ...base, subtitle: kpiMeta.subtitle || base.subtitle };
    }
    return base;
  }, [meta, segment, appliedFilters.warrantyBucket, appliedFilters.amcBucket]);
  const stickyBucketRef = useRef(
    segment === "open-installation"
      ? stickyOpenInstallationBucket(initialOpenInstallationBucket)
      : segment === "open-completions"
        ? stickyOpenCompletionsBucket(initialOpenCompletionsBucket)
        : segment === "incomplete-service-reports"
          ? stickyIncompleteServiceReportsBucket(initialIncompleteServiceReportsBucket)
          : segment === "active-warranty"
            ? stickyWarrantyBucket(initialWarrantyBucket)
            : segment === "active-amc"
              ? stickyAmcBucket(initialAmcBucket)
              : "",
  );
  const prevSegmentRef = useRef(segment);
  const [openInstallationBucketReady, setOpenInstallationBucketReady] = useState(
    () =>
      segment !== "open-installation" ||
      Boolean(normalizeOpenInstallationBucket(initialOpenInstallationBucket)),
  );
  const [openCompletionsBucketReady, setOpenCompletionsBucketReady] = useState(
    () =>
      segment !== "open-completions" ||
      Boolean(normalizeOpenCompletionsBucket(initialOpenCompletionsBucket)),
  );
  const [warrantyBucketReady, setWarrantyBucketReady] = useState(
    () => segment !== "active-warranty" || Boolean(normalizeWarrantyBucket(initialWarrantyBucket)),
  );
  const [amcBucketReady, setAmcBucketReady] = useState(
    () => segment !== "active-amc" || Boolean(normalizeAmcBucket(initialAmcBucket)),
  );
  const [incompleteServiceReportsBucketReady, setIncompleteServiceReportsBucketReady] =
    useState(
      () =>
        segment !== "incomplete-service-reports" ||
        Boolean(normalizeIncompleteServiceReportsBucket(initialIncompleteServiceReportsBucket)),
    );
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(
    segment === "machine-followup" ? 50 : DEFAULT_PAGE_SIZE,
  );
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, hasMore: false });
  const [tableFilterOptions, setTableFilterOptions] = useState(null);
  const tableFilterOptionsFetchKeyRef = useRef(null);
  const listTotalRef = useRef(0);
  const rowsFetchAbortRef = useRef(null);
  const kpiFetchAbortRef = useRef(null);
  const countFetchAbortRef = useRef(null);
  const kpiFetchedKeyRef = useRef("");
  const kpiRequestIdRef = useRef(0);
  const rowsRequestIdRef = useRef(0);
  const applyListTotalRef = useRef(null);
  const servicesEnrichRequestIdRef = useRef(0);
  const openInstallationBreakdownRef = useRef({
    delivered_installation_pending: null,
    delivery_pending_after_dispatch: null,
    installation_planned: null,
    completed_installation: null,
    completed_not_registered: null,
    feedback_collected: null,
    total: null,
  });
  const [loading, setLoading] = useState(true);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [applyingFilters, setApplyingFilters] = useState(false);
  const [countLoading, setCountLoading] = useState(false);
  const [installationBreakdown, setInstallationBreakdown] = useState({
    total_registered: 0,
    installation_pending: 0,
    installation_completed: 0,
  });
  const [openInstallationBreakdown, setOpenInstallationBreakdown] = useState({
    delivered_installation_pending: null,
    delivery_pending_after_dispatch: null,
    installation_planned: null,
    completed_installation: null,
    completed_not_registered: null,
    feedback_collected: null,
    total: null,
  });
  const [openInstallationKpiLoading, setOpenInstallationKpiLoading] = useState(
    () => segment === "open-installation",
  );
  const [plannedKpiLoading, setPlannedKpiLoading] = useState(
    () => segment === "open-installation",
  );
  const [deliveryPendingKpiLoading, setDeliveryPendingKpiLoading] = useState(
    () => segment === "open-installation",
  );
  const [completedKpiLoading, setCompletedKpiLoading] = useState(
    () => segment === "open-installation",
  );
  const [feedbackCollectedKpiLoading, setFeedbackCollectedKpiLoading] = useState(
    () => segment === "open-installation",
  );
  const [notRegisteredKpiLoading, setNotRegisteredKpiLoading] = useState(
    () => segment === "open-installation",
  );
  const [openCompletionsBreakdown, setOpenCompletionsBreakdown] = useState({
    total_complaints_registered: null,
    pending_complaint: null,
    planned_complaint: null,
    completed_complaint: null,
    pending_by_customer: null,
    pending_for_spares: null,
    pending_over_48h_no_plan: null,
    google_feedback: null,
  });
  const [openCompletionsKpiLoading, setOpenCompletionsKpiLoading] = useState(
    () => segment === "open-completions",
  );
  const [incompleteServiceReportsBreakdown, setIncompleteServiceReportsBreakdown] = useState({
    planned_installation_and_complaint: null,
    no_followup_by_engineer: null,
    reschedule_requests: null,
    not_completed: null,
    accepted_request: null,
    pending_for_spares: null,
    total: null,
  });
  const [incompleteServiceReportsKpiLoading, setIncompleteServiceReportsKpiLoading] = useState(
    () => segment === "incomplete-service-reports",
  );
  const incompleteServiceReportsBreakdownRef = useRef({
    planned_installation_and_complaint: null,
    no_followup_by_engineer: null,
    reschedule_requests: null,
    not_completed: null,
    accepted_request: null,
    pending_for_spares: null,
    total: null,
  });
  incompleteServiceReportsBreakdownRef.current = incompleteServiceReportsBreakdown;
  const [activeWarrantyBreakdown, setActiveWarrantyBreakdown] = useState({
    active_warranty: null,
    expiring_30_days: null,
    expired_warranty: null,
  });
  const [activeWarrantyKpiLoading, setActiveWarrantyKpiLoading] = useState(
    () => segment === "active-warranty",
  );
  const [machineFollowupBreakdown, setMachineFollowupBreakdown] = useState({
    machine_followup: null,
    no_followup_over_15_days: null,
  });
  const [machineFollowupKpiLoading, setMachineFollowupKpiLoading] = useState(
    () => segment === "machine-followup",
  );
  const machineFollowupBreakdownRef = useRef({
    machine_followup: null,
    no_followup_over_15_days: null,
  });
  const activeWarrantyBreakdownRef = useRef({
    active_warranty: null,
    expiring_30_days: null,
    expired_warranty: null,
  });
  const openCompletionsBreakdownRef = useRef({
    total_complaints_registered: null,
    pending_complaint: null,
    planned_complaint: null,
    completed_complaint: null,
    pending_by_customer: null,
    pending_for_spares: null,
    pending_over_48h_no_plan: null,
    google_feedback: null,
  });
  openInstallationBreakdownRef.current = openInstallationBreakdown;
  openCompletionsBreakdownRef.current = openCompletionsBreakdown;
  machineFollowupBreakdownRef.current = machineFollowupBreakdown;
  activeWarrantyBreakdownRef.current = activeWarrantyBreakdown;
  const [activeAmcBreakdown, setActiveAmcBreakdown] = useState({
    active_amc: null,
    expiring_30_days: null,
    expired_amc: null,
  });
  const [activeAmcKpiLoading, setActiveAmcKpiLoading] = useState(() => segment === "active-amc");
  const activeAmcBreakdownRef = useRef({
    active_amc: null,
    expiring_30_days: null,
    expired_amc: null,
  });
  activeAmcBreakdownRef.current = activeAmcBreakdown;

  useEffect(() => {
    if (segment !== "open-installation") {
      setOpenInstallationBucketReady(true);
      return;
    }
    const nextBucket = stickyOpenInstallationBucket(
      stickyBucketRef.current || initialOpenInstallationBucket,
    );
    stickyBucketRef.current = nextBucket;
    persistOpenInstallationBucket(nextBucket);
    setAppliedFilters((prev) =>
      prev.openInstallationBucket === nextBucket
        ? prev
        : { ...prev, openInstallationBucket: nextBucket },
    );
    setDraftFilters((prev) =>
      prev.openInstallationBucket === nextBucket
        ? prev
        : { ...prev, openInstallationBucket: nextBucket },
    );
    setOpenInstallationBucketReady(true);
  }, [segment, initialOpenInstallationBucket]);

  useEffect(() => {
    if (segment !== "open-installation") return;
    const bucket = String(appliedFilters.openInstallationBucket || "").trim();
    if (bucket !== "completed") return;
    const reg = String(appliedFilters.warrantyRegistration || "").trim();
    if (reg === "registered" || reg === "not_registered") return;
    const next = { ...appliedFilters, warrantyRegistration: "registered" };
    setAppliedFilters(next);
    setDraftFilters(next);
  }, [segment, appliedFilters]);

  useEffect(() => {
    if (segment !== "open-completions") {
      setOpenCompletionsBucketReady(true);
      return;
    }
    const nextBucket = stickyOpenCompletionsBucket(
      stickyBucketRef.current || initialOpenCompletionsBucket,
    );
    stickyBucketRef.current = nextBucket;
    persistOpenCompletionsBucket(nextBucket);
    setAppliedFilters((prev) =>
      prev.openCompletionsBucket === nextBucket
        ? prev
        : { ...prev, openCompletionsBucket: nextBucket },
    );
    setDraftFilters((prev) =>
      prev.openCompletionsBucket === nextBucket
        ? prev
        : { ...prev, openCompletionsBucket: nextBucket },
    );
    setOpenCompletionsBucketReady(true);
  }, [segment, initialOpenCompletionsBucket]);

  useEffect(() => {
    if (segment !== "active-warranty") {
      setWarrantyBucketReady(true);
      return;
    }
    const nextBucket = stickyWarrantyBucket(stickyBucketRef.current || initialWarrantyBucket);
    stickyBucketRef.current = nextBucket;
    persistWarrantyBucket(nextBucket);
    setAppliedFilters((prev) =>
      prev.warrantyBucket === nextBucket ? prev : { ...prev, warrantyBucket: nextBucket },
    );
    setDraftFilters((prev) =>
      prev.warrantyBucket === nextBucket ? prev : { ...prev, warrantyBucket: nextBucket },
    );
    setWarrantyBucketReady(true);
  }, [segment, initialWarrantyBucket]);

  useEffect(() => {
    if (segment !== "active-amc") {
      setAmcBucketReady(true);
      return;
    }
    const nextBucket = stickyAmcBucket(stickyBucketRef.current || initialAmcBucket);
    stickyBucketRef.current = nextBucket;
    persistAmcBucket(nextBucket);
    setAppliedFilters((prev) =>
      prev.amcBucket === nextBucket ? prev : { ...prev, amcBucket: nextBucket },
    );
    setDraftFilters((prev) =>
      prev.amcBucket === nextBucket ? prev : { ...prev, amcBucket: nextBucket },
    );
    setAmcBucketReady(true);
  }, [segment, initialAmcBucket]);

  useEffect(() => {
    if (segment !== "incomplete-service-reports") {
      setIncompleteServiceReportsBucketReady(true);
      return;
    }
    const nextBucket = stickyIncompleteServiceReportsBucket(
      stickyBucketRef.current || initialIncompleteServiceReportsBucket,
    );
    stickyBucketRef.current = nextBucket;
    persistIncompleteServiceReportsBucket(nextBucket);
    setAppliedFilters((prev) =>
      prev.incompleteServiceReportsBucket === nextBucket
        ? prev
        : { ...prev, incompleteServiceReportsBucket: nextBucket },
    );
    setDraftFilters((prev) =>
      prev.incompleteServiceReportsBucket === nextBucket
        ? prev
        : { ...prev, incompleteServiceReportsBucket: nextBucket },
    );
    setIncompleteServiceReportsBucketReady(true);
  }, [segment, initialIncompleteServiceReportsBucket]);

  useEffect(() => {
    if (prevSegmentRef.current === segment) return;
    prevSegmentRef.current = segment;
    setPage(0);
    setTableFilterOptions(null);
    tableFilterOptionsFetchKeyRef.current = null;
    if (segment === "open-installation") {
      stickyBucketRef.current = stickyOpenInstallationBucket(stickyBucketRef.current);
    } else if (segment === "open-completions") {
      stickyBucketRef.current = stickyOpenCompletionsBucket(stickyBucketRef.current);
    } else if (segment === "incomplete-service-reports") {
      stickyBucketRef.current = stickyIncompleteServiceReportsBucket(stickyBucketRef.current);
    } else if (segment === "active-warranty") {
      stickyBucketRef.current = stickyWarrantyBucket(stickyBucketRef.current);
    } else if (segment === "active-amc") {
      stickyBucketRef.current = stickyAmcBucket(stickyBucketRef.current);
    } else {
      stickyBucketRef.current = "";
    }
    const next = initialSbiFiltersForSegment(segment, stickyBucketRef.current);
    setDraftFilters(next);
    setAppliedFilters(next);
  }, [segment]);

  const openInstallationKpiFilterKey = useMemo(() => {
    if (segment !== "open-installation") return "";
    const {
      openInstallationBucket: _bucket,
      registeredInstallation: _reg,
      ...rest
    } = appliedFilters;
    return JSON.stringify(rest);
  }, [segment, appliedFilters]);

  const openCompletionsKpiFilterKey = useMemo(() => {
    if (segment !== "open-completions") return "";
    const { serviceStatus: _status, openCompletionsBucket: _bucket, ...rest } = appliedFilters;
    return JSON.stringify(rest);
  }, [segment, appliedFilters]);

  const incompleteServiceReportsKpiFilterKey = useMemo(() => {
    if (segment !== "incomplete-service-reports") return "";
    const { incompleteServiceReportsBucket: _bucket, ...rest } = appliedFilters;
    return `isr:${JSON.stringify(rest)}`;
  }, [segment, appliedFilters]);

  const activeWarrantyKpiFilterKey = useMemo(() => {
    if (segment !== "active-warranty") return "";
    const { warrantyBucket: _bucket, ...rest } = appliedFilters;
    return JSON.stringify(rest);
  }, [segment, appliedFilters]);

  const fetchActiveWarrantyKpis = useCallback(async () => {
    if (segment !== "active-warranty") return;
    const filterKey = activeWarrantyKpiFilterKey;
    if (kpiFetchedKeyRef.current === filterKey) return;

    kpiFetchAbortRef.current?.abort();
    const controller = new AbortController();
    kpiFetchAbortRef.current = controller;

    kpiFetchedKeyRef.current = filterKey;
    setActiveWarrantyKpiLoading(true);
    try {
      const { warrantyBucket: _bucket, ...params } = appliedFilters;
      const res = await axios.get("/api/service-before-installation/active-warranty/kpi", {
        params,
        signal: controller.signal,
        timeout: 12_000,
      });
      if (res.data?.success && res.data.breakdown) {
        setActiveWarrantyBreakdown(res.data.breakdown);
        activeWarrantyBreakdownRef.current = res.data.breakdown;
      }
    } catch (e) {
      if (e?.code !== "ERR_CANCELED") console.error(e);
    } finally {
      if (!controller.signal.aborted) {
        setActiveWarrantyKpiLoading(false);
      }
    }
  }, [segment, appliedFilters, activeWarrantyKpiFilterKey]);

  const activeAmcKpiFilterKey = useMemo(() => {
    if (segment !== "active-amc") return "";
    const { amcBucket: _bucket, ...rest } = appliedFilters;
    return JSON.stringify(rest);
  }, [segment, appliedFilters]);

  const fetchActiveAmcKpis = useCallback(async () => {
    if (segment !== "active-amc") return;
    const filterKey = activeAmcKpiFilterKey;
    if (kpiFetchedKeyRef.current === filterKey) return;

    kpiFetchAbortRef.current?.abort();
    const controller = new AbortController();
    kpiFetchAbortRef.current = controller;

    kpiFetchedKeyRef.current = filterKey;
    setActiveAmcKpiLoading(true);
    try {
      const { amcBucket: _bucket, ...params } = appliedFilters;
      const res = await axios.get("/api/service-before-installation/active-amc/kpi", {
        params,
        signal: controller.signal,
        timeout: 12_000,
      });
      if (res.data?.success && res.data.breakdown) {
        setActiveAmcBreakdown(res.data.breakdown);
        activeAmcBreakdownRef.current = res.data.breakdown;
      }
    } catch (e) {
      if (e?.code !== "ERR_CANCELED") console.error(e);
    } finally {
      if (!controller.signal.aborted) {
        setActiveAmcKpiLoading(false);
      }
    }
  }, [segment, appliedFilters, activeAmcKpiFilterKey]);

  const fetchOpenCompletionsKpis = useCallback(async () => {
    if (segment !== "open-completions") return;
    const filterKey = openCompletionsKpiFilterKey;
    if (kpiFetchedKeyRef.current === filterKey) return;

    kpiFetchAbortRef.current?.abort();
    const controller = new AbortController();
    kpiFetchAbortRef.current = controller;

    kpiFetchedKeyRef.current = filterKey;
    setOpenCompletionsKpiLoading(true);
    try {
      const { serviceStatus: _status, openCompletionsBucket: _bucket, ...params } = appliedFilters;
      const res = await axios.get("/api/service-before-installation/open-completions/kpi", {
        params,
        signal: controller.signal,
        timeout: 12_000,
      });
      if (res.data?.success && res.data.breakdown) {
        setOpenCompletionsBreakdown(res.data.breakdown);
      }
    } catch (e) {
      if (e?.code !== "ERR_CANCELED") console.error(e);
    } finally {
      if (!controller.signal.aborted) {
        setOpenCompletionsKpiLoading(false);
      }
    }
  }, [segment, appliedFilters, openCompletionsKpiFilterKey]);

  const fetchIncompleteServiceReportsKpis = useCallback(async () => {
    if (segment !== "incomplete-service-reports") return;
    const filterKey = incompleteServiceReportsKpiFilterKey;
    if (kpiFetchedKeyRef.current === filterKey) return;

    kpiFetchAbortRef.current?.abort();
    const controller = new AbortController();
    kpiFetchAbortRef.current = controller;

    kpiFetchedKeyRef.current = filterKey;
    setIncompleteServiceReportsKpiLoading(true);
    try {
      const { incompleteServiceReportsBucket: _bucket, ...params } = appliedFilters;
      const res = await axios.get(INCOMPLETE_SERVICE_REPORTS_KPI_API, {
        params,
        signal: controller.signal,
        timeout: 15_000,
      });
      if (res.data?.success && res.data.breakdown) {
        setIncompleteServiceReportsBreakdown(res.data.breakdown);
      }
    } catch (e) {
      if (e?.code === "ERR_CANCELED") {
        kpiFetchedKeyRef.current = "";
        return;
      }
      console.error(e);
    } finally {
      if (!controller.signal.aborted) {
        setIncompleteServiceReportsKpiLoading(false);
      }
    }
  }, [segment, appliedFilters, incompleteServiceReportsKpiFilterKey]);

  const applyListTotal = useCallback(
    (total, rowsLen = 0) => {
      const n = Number(total) || 0;
      if (n > 0) listTotalRef.current = n;
      setPagination((prev) => {
        const nextTotal = n > 0 ? n : prev.total || 0;
        const nextHasMore =
          nextTotal > 0
            ? page * pageSize + (rowsLen || pageSize) < nextTotal
            : prev.hasMore;
        const nextPending = nextTotal <= 0;
        if (
          prev.total === nextTotal &&
          prev.hasMore === nextHasMore &&
          Boolean(prev.totalPending) === nextPending
        ) {
          return prev;
        }
        return { total: nextTotal, hasMore: nextHasMore, totalPending: nextPending };
      });
      setCountLoading(false);
    },
    [page, pageSize],
  );
  applyListTotalRef.current = applyListTotal;

  const fetchIncompleteServiceReportsCount = useCallback(async () => {
    if (segment !== "incomplete-service-reports") return;
    countFetchAbortRef.current?.abort();
    const controller = new AbortController();
    countFetchAbortRef.current = controller;

    setCountLoading(true);
    try {
      const res = await axios.get(INCOMPLETE_SERVICE_REPORTS_COUNT_API, {
        params: appliedFilters,
        signal: controller.signal,
        timeout: 15_000,
      });
      if (res.data?.success) {
        const total = Number(res.data.pagination?.total ?? 0);
        applyListTotal(total);
      }
    } catch (e) {
      if (e?.code === "ERR_CANCELED") return;
      console.error(e);
    } finally {
      if (!controller.signal.aborted) {
        setCountLoading(false);
      }
    }
  }, [segment, appliedFilters, applyListTotal]);

  const patchBreakdownField = useCallback((field, total) => {
    const n = Number(total);
    if (!Number.isFinite(n)) return;
    setOpenInstallationBreakdown((prev) => {
      if (prev[field] === n) return prev;
      const next = { ...prev, [field]: n };
      openInstallationBreakdownRef.current = next;
      return next;
    });
  }, []);

  const patchFeedbackCollected = useCallback((total) => {
    patchBreakdownField("feedback_collected", total);
  }, [patchBreakdownField]);

  /** Google feedback collected count — does not block list / other KPI cards. */
  const fetchFeedbackCollectedKpiCount = useCallback(
    async (signal) => {
      if (segment !== "open-installation") return;
      const {
        openInstallationBucket: _bucket,
        dispatchStatus: _dispatchStatus,
        ...kpiFilters
      } = appliedFilters;
      setFeedbackCollectedKpiLoading(true);
      try {
        const res = await axios.get(OPEN_INSTALLATION_GOOGLE_FEEDBACK_API, {
          params: {
            ...kpiFilters,
            countOnly: "1",
            limit: 1,
            skip: 0,
          },
          signal,
          timeout: 12_000,
        });
        if (res.data?.success) {
          const n = Number(
            res.data.count ??
              res.data.feedback_collected ??
              res.data.pagination?.total ??
              0,
          );
          patchFeedbackCollected(n);
          if (String(appliedFilters.openInstallationBucket || "").trim() === "feedback_collected") {
            applyListTotal(n);
          }
        } else {
          setOpenInstallationBreakdown((prev) => {
            if (prev.feedback_collected != null) return prev;
            const next = { ...prev, feedback_collected: 0 };
            openInstallationBreakdownRef.current = next;
            return next;
          });
        }
      } catch (e) {
        if (e?.code !== "ERR_CANCELED") console.error(e);
        setOpenInstallationBreakdown((prev) => {
          if (prev.feedback_collected != null) return prev;
          const next = { ...prev, feedback_collected: 0 };
          openInstallationBreakdownRef.current = next;
          return next;
        });
      } finally {
        if (!signal?.aborted) setFeedbackCollectedKpiLoading(false);
      }
    },
    [segment, appliedFilters, patchFeedbackCollected, applyListTotal],
  );

  /** Completed header cards — registered + not registered (one cached KPI API). */
  const fetchCompletedRegistrationKpiCounts = useCallback(
    async (signal) => {
      if (segment !== "open-installation") return;
      const {
        openInstallationBucket: _bucket,
        warrantyRegistration: _reg,
        ...countFilters
      } = appliedFilters;
      setNotRegisteredKpiLoading(true);
      setCompletedKpiLoading(true);
      try {
        const res = await axios.get(
          "/api/service-before-installation/open-installation/kpi",
          {
            params: { ...countFilters, completedRegistration: "1" },
            signal,
            timeout: 60_000,
          },
        );
        if (res.data?.success) {
          const notReg = Number(res.data.completed_not_registered ?? 0);
          const registered = Number(res.data.completed_installation ?? 0);
          patchBreakdownField("completed_not_registered", notReg);
          patchBreakdownField("completed_installation", registered);
          const activeBucket = String(appliedFilters.openInstallationBucket || "").trim();
          const reg = String(appliedFilters.warrantyRegistration || "").trim();
          if (
            activeBucket === "completed" &&
            appliedFilters.warrantyRegistration === "not_registered"
          ) {
            applyListTotal(notReg);
          } else if (
            activeBucket === "completed" &&
            (reg === "registered" || reg === "")
          ) {
            applyListTotal(registered);
          }
        } else {
          setOpenInstallationBreakdown((prev) => {
            if (
              prev.completed_not_registered != null &&
              prev.completed_installation != null
            ) {
              return prev;
            }
            const next = {
              ...prev,
              completed_not_registered: prev.completed_not_registered ?? 0,
              completed_installation: prev.completed_installation ?? 0,
            };
            openInstallationBreakdownRef.current = next;
            return next;
          });
        }
      } catch (e) {
        if (e?.code !== "ERR_CANCELED") console.error(e);
        setOpenInstallationBreakdown((prev) => {
          if (
            prev.completed_not_registered != null &&
            prev.completed_installation != null
          ) {
            return prev;
          }
          const next = {
            ...prev,
            completed_not_registered: prev.completed_not_registered ?? 0,
            completed_installation: prev.completed_installation ?? 0,
          };
          openInstallationBreakdownRef.current = next;
          return next;
        });
      } finally {
        setNotRegisteredKpiLoading(false);
        setCompletedKpiLoading(false);
      }
    },
    [segment, appliedFilters, patchBreakdownField, applyListTotal],
  );

  const fetchOpenInstallationKpiCard = useCallback(
    async ({ bucket, field, setLoading, signal, requestId }) => {
      if (segment !== "open-installation") return;
      const { openInstallationBucket: _b, ...kpiFilters } = appliedFilters;
      setLoading(true);
      try {
        const res = await axios.get(
          "/api/service-before-installation/open-installation/kpi",
          {
            params: { ...kpiFilters, openInstallationBucket: "", kpiBucket: bucket },
            signal,
            timeout: 25_000,
          },
        );
        if (requestId !== kpiRequestIdRef.current) return;
        if (res.data?.success) {
          const n = Number(res.data.count ?? res.data[field] ?? 0);
          patchBreakdownField(field, n);
          const activeBucket = String(appliedFilters.openInstallationBucket || "").trim();
          if (
            !(listTotalRef.current > 0) &&
            activeBucket &&
            openInstallationBucketRecordCount(
              activeBucket,
              {
                ...openInstallationBreakdownRef.current,
                [field]: n,
              },
              appliedFilters.warrantyRegistration,
            ) === n
          ) {
            applyListTotalRef.current?.(n);
          }
        } else {
          setOpenInstallationBreakdown((prev) => {
            if (prev[field] != null) return prev;
            const next = { ...prev, [field]: 0 };
            openInstallationBreakdownRef.current = next;
            return next;
          });
        }
      } catch (e) {
        if (e?.code !== "ERR_CANCELED") console.error(e);
        const timedOut =
          e?.code === "ECONNABORTED" ||
          String(e?.message || "").toLowerCase().includes("timeout");
        const listFallback =
          timedOut &&
          field === "installation_planned" &&
          String(appliedFilters.openInstallationBucket || "").trim() ===
            "installation_planned" &&
          Number(listTotalRef.current || 0) > 0
            ? Number(listTotalRef.current)
            : null;
        if (listFallback != null) {
          patchBreakdownField(field, listFallback);
          return;
        }
        if (timedOut) return;
        setOpenInstallationBreakdown((prev) => {
          if (prev[field] != null) return prev;
          const next = { ...prev, [field]: 0 };
          openInstallationBreakdownRef.current = next;
          return next;
        });
      } finally {
        if (!signal?.aborted && requestId === kpiRequestIdRef.current) {
          setLoading(false);
        }
      }
    },
    [segment, appliedFilters, patchBreakdownField],
  );

  /** One lite KPI scan for 3 neworder cards; planned + Google Feedback stay independent. */
  const fetchOpenInstallationKpis = useCallback(async () => {
    if (segment !== "open-installation") return;
    const filterKey = openInstallationKpiFilterKey;
    if (kpiFetchedKeyRef.current === filterKey) {
      if (
        openInstallationBreakdownRef.current.completed_installation == null ||
        openInstallationBreakdownRef.current.completed_not_registered == null
      ) {
        void fetchCompletedRegistrationKpiCounts(kpiFetchAbortRef.current?.signal);
      }
      return;
    }

    const requestId = (kpiRequestIdRef.current += 1);
    kpiFetchAbortRef.current?.abort();
    const controller = new AbortController();
    kpiFetchAbortRef.current = controller;
    const { signal } = controller;

    kpiFetchedKeyRef.current = filterKey;
    setOpenInstallationKpiLoading(true);
    setDeliveryPendingKpiLoading(true);
    setPlannedKpiLoading(true);
    setFeedbackCollectedKpiLoading(true);
    setCompletedKpiLoading(true);
    setNotRegisteredKpiLoading(true);

    const { openInstallationBucket: _b, ...kpiFilters } = appliedFilters;
    const params = { ...kpiFilters, openInstallationBucket: "" };

    void (async () => {
      try {
        const res = await axios.get("/api/service-before-installation/open-installation/kpi", {
          params,
          signal,
          timeout: 20_000,
        });
        if (requestId !== kpiRequestIdRef.current) return;
        if (res.data?.success && res.data.openInstallationBreakdown) {
          const b = res.data.openInstallationBreakdown;
          setOpenInstallationBreakdown((prev) => {
            const next = {
              ...prev,
              delivered_installation_pending: b.delivered_installation_pending,
              overdue_delayed_installation: b.overdue_delayed_installation,
              delivery_pending_after_dispatch: b.delivery_pending_after_dispatch,
              total: b.total ?? prev.total,
            };
            if (
              prev.delivered_installation_pending === next.delivered_installation_pending &&
              prev.overdue_delayed_installation === next.overdue_delayed_installation &&
              prev.delivery_pending_after_dispatch === next.delivery_pending_after_dispatch &&
              prev.total === next.total
            ) {
              return prev;
            }
            openInstallationBreakdownRef.current = next;
            return next;
          });
          const activeBucket = String(appliedFilters.openInstallationBucket || "").trim();
          const n = openInstallationBucketRecordCount(
            activeBucket,
            b,
            appliedFilters.warrantyRegistration,
          );
          if (n > 0) applyListTotalRef.current?.(n);
        }
      } catch (e) {
        if (e?.code !== "ERR_CANCELED") console.error(e);
      } finally {
        if (!signal.aborted && requestId === kpiRequestIdRef.current) {
          setOpenInstallationKpiLoading(false);
          setDeliveryPendingKpiLoading(false);
        }
      }
    })();

    window.setTimeout(() => {
      if (signal.aborted || requestId !== kpiRequestIdRef.current) return;
      void fetchOpenInstallationKpiCard({
        bucket: "planned",
        field: "installation_planned",
        setLoading: setPlannedKpiLoading,
        signal,
        requestId,
      });
    }, 150);
    void fetchCompletedRegistrationKpiCounts(signal);
    window.setTimeout(() => {
      if (signal.aborted || requestId !== kpiRequestIdRef.current) return;
      void fetchFeedbackCollectedKpiCount(signal);
    }, 250);
  }, [
    segment,
    openInstallationKpiFilterKey,
    appliedFilters,
    fetchOpenInstallationKpiCard,
    fetchFeedbackCollectedKpiCount,
    fetchCompletedRegistrationKpiCounts,
  ]);

  const enrichOpenInstallationServiceColumns = useCallback(async (baseRows, listRequestId) => {
    if (!baseRows?.length) return;
    const enrichId = (servicesEnrichRequestIdRef.current += 1);
    try {
      const res = await axios.post(
        "/api/service-before-installation/open-installation/services-enrich",
        { rows: baseRows },
        { timeout: 25_000 },
      );
      if (
        res.data?.success &&
        enrichId === servicesEnrichRequestIdRef.current &&
        listRequestId === rowsRequestIdRef.current
      ) {
        const patchByQuote = new Map(
          (res.data.data || []).map((r) => [
            String(r.quote_number || "").trim().toLowerCase(),
            r,
          ]),
        );
        if (patchByQuote.size) {
          const pendingBucket =
            String(appliedFilters.openInstallationBucket || "").trim() ===
            "delivered_pending";
          setRows((prev) =>
            prev
              .map((row) => {
                const hit = patchByQuote.get(String(row.quote_number || "").trim().toLowerCase());
                return hit ? { ...row, ...hit } : row;
              })
              .filter((row) => {
                if (isTempSerialNumber(row.serial_number)) return false;
                if (!pendingBucket) return true;
                return (
                  expandOpenInstallationOrderRow(row, "delivered_pending").length > 0
                );
              }),
          );
        }
      }
    } catch (e) {
      if (e?.code !== "ERR_CANCELED") console.error(e);
    }
  }, [appliedFilters.openInstallationBucket]);

  const fetchOpenInstallationCount = useCallback(async () => {
    if (segment !== "open-installation" && segment !== "overdue-delayed-installation") {
      return;
    }
    countFetchAbortRef.current?.abort();
    const controller = new AbortController();
    countFetchAbortRef.current = controller;
    const bucket = String(appliedFilters.openInstallationBucket || "").trim();
    const isFeedbackTable =
      segment === "open-installation" && bucket === "feedback_collected";
    const isNotRegisteredTable = isOpenInstallationNotRegisteredTable(
      bucket,
      appliedFilters.warrantyRegistration,
    );
    const isDedicatedTable = isFeedbackTable || isNotRegisteredTable;

    setCountLoading(true);
    try {
      const { openInstallationBucket: _bucket, ...countFilters } = appliedFilters;
      const res = await axios.get(
        segment === "open-installation"
          ? openInstallationTableCountApi(bucket, appliedFilters.warrantyRegistration)
          : `/api/service-before-installation/${segment}`,
        {
          params: {
            ...countFilters,
            ...(segment === "open-installation" && bucket && !isDedicatedTable
              ? { openInstallationBucket: bucket }
              : {}),
            ...(segment !== "open-installation" || isDedicatedTable
              ? { countOnly: "1" }
              : {}),
            limit: pageSize,
            skip: page * pageSize,
          },
          signal: controller.signal,
          timeout: 15_000,
        },
      );
      if (res.data?.success) {
        const total = Number(
          res.data.pagination?.total ??
            res.data.completed_not_registered ??
            res.data.feedback_collected ??
            0,
        );
        applyListTotal(total);
        if (isFeedbackTable) patchFeedbackCollected(total);
      }
    } catch (e) {
      if (e?.code === "ERR_CANCELED") return;
      console.error(e);
      if (isFeedbackTable && !(listTotalRef.current > 0)) {
        const fallback = Math.max(pageSize, page * pageSize + pageSize);
        applyListTotal(fallback);
      }
    } finally {
      if (!controller.signal.aborted) {
        setCountLoading(false);
      }
    }
  }, [segment, appliedFilters, page, pageSize, applyListTotal, patchFeedbackCollected]);

  const fetchOpenCompletionsCount = useCallback(async () => {
    if (segment !== "open-completions") return;
    countFetchAbortRef.current?.abort();
    const controller = new AbortController();
    countFetchAbortRef.current = controller;

    setCountLoading(true);
    try {
      const { openCompletionsBucket: _bucket, serviceStatus: _status, ...countFilters } =
        appliedFilters;
      const bucket = String(appliedFilters.openCompletionsBucket || "total_registered").trim();
      const res = await axios.get(openCompletionsTableCountApi(bucket), {
        params: { ...countFilters, openCompletionsBucket: bucket, serviceStatus: "" },
        signal: controller.signal,
        timeout: 15_000,
      });
      if (res.data?.success) {
        const total = Number(res.data.pagination?.total ?? 0);
        applyListTotal(total);
      }
    } catch (e) {
      if (e?.code === "ERR_CANCELED") return;
      console.error(e);
    } finally {
      if (!controller.signal.aborted) {
        setCountLoading(false);
      }
    }
  }, [segment, appliedFilters, applyListTotal]);

  const machineFollowupKpiFilterKey = useMemo(() => {
    if (segment !== "machine-followup") return "";
    return `mf:${JSON.stringify(appliedFilters)}`;
  }, [segment, appliedFilters]);

  const fetchMachineFollowupKpis = useCallback(async () => {
    if (segment !== "machine-followup") return;
    const filterKey = machineFollowupKpiFilterKey;
    if (kpiFetchedKeyRef.current === filterKey) return;

    kpiFetchAbortRef.current?.abort();
    const controller = new AbortController();
    kpiFetchAbortRef.current = controller;

    kpiFetchedKeyRef.current = filterKey;
    setMachineFollowupKpiLoading(true);
    setCountLoading(true);
    try {
      const res = await axios.get(MACHINE_FOLLOWUP_KPI_API, {
        params: appliedFilters,
        signal: controller.signal,
        timeout: 60_000,
      });
      if (res.data?.success) {
        const bd = res.data.breakdown || {};
        const total = Number(bd.machine_followup ?? res.data.total ?? 0);
        const stale15 = Number(bd.no_followup_over_15_days ?? 0);
        setMachineFollowupBreakdown({
          machine_followup: Number.isFinite(total) ? total : 0,
          no_followup_over_15_days: Number.isFinite(stale15) ? stale15 : 0,
        });
        const staleList =
          String(appliedFilters.machineFollowupStaleOnly || "").trim() === "1";
        applyListTotal(staleList ? stale15 : total);
      }
    } catch (e) {
      if (e?.code === "ERR_CANCELED") {
        kpiFetchedKeyRef.current = "";
        return;
      }
      console.error(e);
      setMachineFollowupBreakdown((prev) => ({
        machine_followup: prev.machine_followup ?? 0,
        no_followup_over_15_days: prev.no_followup_over_15_days ?? 0,
      }));
    } finally {
      if (!controller.signal.aborted) {
        setMachineFollowupKpiLoading(false);
        setCountLoading(false);
      }
    }
  }, [segment, appliedFilters, machineFollowupKpiFilterKey, applyListTotal]);

  const fetchRows = useCallback(async () => {
    const requestId = (rowsRequestIdRef.current += 1);
    rowsFetchAbortRef.current?.abort();
    const controller = new AbortController();
    rowsFetchAbortRef.current = controller;
    const { signal } = controller;

    setLoading(true);
    const isOpenInstallationList =
      segment === "open-installation" || segment === "overdue-delayed-installation";
    const activeBucket = String(appliedFilters.openInstallationBucket || "").trim();
    const knownTotal =
      listTotalRef.current ||
      (isOpenInstallationList
        ? openInstallationBucketRecordCount(
            activeBucket,
            openInstallationBreakdownRef.current,
            appliedFilters.warrantyRegistration,
          )
        : 0);

    // Open Installation: each card has its own table API (/list/{bucket}).
    if (isOpenInstallationList) {
      const isFeedbackTable =
        segment === "open-installation" && activeBucket === "feedback_collected";
      const isNotRegisteredTable = isOpenInstallationNotRegisteredTable(
        activeBucket,
        appliedFilters.warrantyRegistration,
      );
      try {
        const { range: _range, ...listFilters } = appliedFilters;
        const listUrl =
          segment === "open-installation"
            ? openInstallationTableListApi(
                activeBucket,
                appliedFilters.warrantyRegistration,
              )
            : `/api/service-before-installation/${segment}`;
        const compactParams = Object.fromEntries(
          Object.entries({
            ...listFilters,
            openInstallationBucket:
              activeBucket || String(listFilters.openInstallationBucket || "").trim(),
            limit: pageSize,
            skip: page * pageSize,
            includeFilterOptions: "0",
            skipTotal: "1",
            includeOpenInstallationBreakdown: "0",
            deferServiceEnrich: isFeedbackTable ? "0" : "1",
          }).filter(([, v]) => v !== "" && v != null && v !== false),
        );
        const res = await axios.get(listUrl, {
          params: compactParams,
          signal,
          timeout: 30_000,
        });
        if (res.data?.success && requestId === rowsRequestIdRef.current) {
          const data = (res.data.data || []).filter(
            (row) => !isTempSerialNumber(row.serial_number),
          );
          const pag = res.data.pagination || {};
          const hasMoreFlag = Boolean(pag.hasMore) || data.length >= pageSize;
          const apiTotal = Number(
            pag.total ?? res.data.completed_not_registered ?? 0,
          );
          const total =
            isNotRegisteredTable && apiTotal > 0
              ? apiTotal
              : knownTotal > 0
                ? knownTotal
                : listTotalRef.current || 0;
          setRows(data);
          setPagination({
            total,
            hasMore: total > 0 ? page * pageSize + data.length < total : hasMoreFlag,
          });
          if (isNotRegisteredTable && apiTotal > 0) {
            applyListTotal(apiTotal);
          }
          if (isFeedbackTable && !hasMoreFlag) {
            const exact = page * pageSize + data.length;
            applyListTotal(exact, data.length);
            patchFeedbackCollected(exact);
          }
          // Enrich after paint (serial/model/engineer) — never blocks first rows.
          if (data.length) {
            window.setTimeout(() => {
              if (requestId !== rowsRequestIdRef.current) return;
              void enrichOpenInstallationServiceColumns(data, requestId);
            }, 0);
          }
        }
      } catch (e) {
        if (e?.code === "ERR_CANCELED") return;
        console.error("[open-installation list]", e?.response?.data || e.message || e);
      } finally {
        if (!signal.aborted && requestId === rowsRequestIdRef.current) {
          setLoading(false);
          setApplyingFilters(false);
        }
      }

      if (signal.aborted || requestId !== rowsRequestIdRef.current) return;

      if (
        segment === "open-installation" &&
        kpiFetchedKeyRef.current !== openInstallationKpiFilterKey
      ) {
        void fetchOpenInstallationKpis();
      }

      // Prefer card totals; skip extra COUNT unless KPI still has not returned.
      const fromCards = openInstallationBucketRecordCount(
        activeBucket,
        openInstallationBreakdownRef.current,
        appliedFilters.warrantyRegistration,
      );
      if (fromCards > 0) {
        applyListTotal(fromCards);
        setCountLoading(false);
      } else if (!(listTotalRef.current > 0)) {
        window.setTimeout(() => {
          if (requestId !== rowsRequestIdRef.current) return;
          if (listTotalRef.current > 0) {
            setCountLoading(false);
            return;
          }
          void fetchOpenInstallationCount();
        }, 500);
      } else {
        setCountLoading(false);
      }
      return;
    }

    if (segment === "open-completions") {
      const activeBucket = String(appliedFilters.openCompletionsBucket || "total_registered").trim();
      const knownTotal =
        listTotalRef.current ||
        openCompletionsBucketRecordCount(activeBucket, openCompletionsBreakdownRef.current);

      if (kpiFetchedKeyRef.current !== openCompletionsKpiFilterKey) {
        void fetchOpenCompletionsKpis();
      }

      try {
        const { openCompletionsBucket: _bucket, serviceStatus: _status, ...listFilters } =
          appliedFilters;
        const res = await axios.get(openCompletionsTableListApi(activeBucket), {
          params: {
            ...listFilters,
            openCompletionsBucket: activeBucket,
            serviceStatus: "",
            limit: pageSize,
            skip: page * pageSize,
          },
          signal,
          timeout: 12_000,
        });
        if (res.data?.success && requestId === rowsRequestIdRef.current) {
          const data = res.data.data || [];
          const pag = res.data.pagination || {};
          const hasMoreFlag = Boolean(pag.hasMore) || data.length >= pageSize;
          const total = knownTotal > 0 ? knownTotal : listTotalRef.current || 0;
          setRows(data);
          setPagination({
            total,
            hasMore: total > 0 ? page * pageSize + data.length < total : hasMoreFlag,
          });
        }
      } catch (e) {
        if (e?.code === "ERR_CANCELED") return;
        console.error(e);
      } finally {
        if (!signal.aborted && requestId === rowsRequestIdRef.current) {
          setLoading(false);
          setApplyingFilters(false);
        }
      }

      if (signal.aborted || requestId !== rowsRequestIdRef.current) return;

      const fromCards = openCompletionsBucketRecordCount(
        activeBucket,
        openCompletionsBreakdownRef.current,
      );
      if (fromCards > 0) {
        applyListTotal(fromCards);
        setCountLoading(false);
      } else if (!(listTotalRef.current > 0)) {
        window.setTimeout(() => {
          if (requestId !== rowsRequestIdRef.current) return;
          if (listTotalRef.current > 0) {
            setCountLoading(false);
            return;
          }
          void fetchOpenCompletionsCount();
        }, 500);
      } else {
        setCountLoading(false);
      }
      return;
    }

    if (segment === "incomplete-service-reports") {
      const activeBucket = String(
        appliedFilters.incompleteServiceReportsBucket || "no_followup_by_engineer",
      ).trim();
      const knownTotal =
        listTotalRef.current ||
        incompleteServiceReportsBucketRecordCount(
          activeBucket,
          incompleteServiceReportsBreakdownRef.current,
        );

      if (kpiFetchedKeyRef.current !== incompleteServiceReportsKpiFilterKey) {
        void fetchIncompleteServiceReportsKpis();
      }

      try {
        const res = await axios.get(INCOMPLETE_SERVICE_REPORTS_LIST_API, {
          params: {
            ...appliedFilters,
            incompleteServiceReportsBucket: activeBucket,
            limit: pageSize,
            skip: page * pageSize,
          },
          signal,
          timeout: 20_000,
        });
        if (res.data?.success && requestId === rowsRequestIdRef.current) {
          const data = res.data.data || [];
          const pag = res.data.pagination || {};
          const hasMoreFlag = Boolean(pag.hasMore) || data.length >= pageSize;
          const total = knownTotal > 0 ? knownTotal : listTotalRef.current || 0;
          setRows(data);
          setPagination({
            total,
            hasMore: total > 0 ? page * pageSize + data.length < total : hasMoreFlag,
            totalPending: total <= 0,
          });
        }
      } catch (e) {
        if (e?.code === "ERR_CANCELED") return;
        console.error(e);
      } finally {
        if (!signal.aborted && requestId === rowsRequestIdRef.current) {
          setLoading(false);
          setApplyingFilters(false);
        }
      }

      if (signal.aborted || requestId !== rowsRequestIdRef.current) return;

      const fromCards = incompleteServiceReportsBucketRecordCount(
        activeBucket,
        incompleteServiceReportsBreakdownRef.current,
      );
      if (fromCards > 0) {
        applyListTotal(fromCards);
        setCountLoading(false);
      } else if (!(listTotalRef.current > 0)) {
        window.setTimeout(() => {
          if (requestId !== rowsRequestIdRef.current) return;
          if (listTotalRef.current > 0) {
            setCountLoading(false);
            return;
          }
          void fetchIncompleteServiceReportsCount();
        }, 500);
      } else {
        setCountLoading(false);
      }
      return;
    }

    if (segment === "active-warranty") {
      const activeBucket = String(appliedFilters.warrantyBucket || "active").trim();
      const knownTotal =
        listTotalRef.current ||
        activeWarrantyBucketRecordCount(activeBucket, activeWarrantyBreakdownRef.current);

      if (kpiFetchedKeyRef.current !== activeWarrantyKpiFilterKey) {
        void fetchActiveWarrantyKpis();
      }

      try {
        const { warrantyBucket: _bucket, ...listFilters } = appliedFilters;
        const res = await axios.get(`/api/service-before-installation/active-warranty`, {
          params: {
            ...listFilters,
            warrantyBucket: activeBucket,
            limit: pageSize,
            skip: page * pageSize,
            includeFilterOptions: "0",
            deferTotal: "0",
            skipTotal: "0",
          },
          signal,
          timeout: 20_000,
        });
        if (res.data?.success && requestId === rowsRequestIdRef.current) {
          const data = res.data.data || [];
          const pag = res.data.pagination || {};
          const total =
            knownTotal > 0
              ? knownTotal
              : Number(pag.total) || listTotalRef.current || 0;
          if (total > 0) listTotalRef.current = total;
          setRows(data);
          setPagination({
            total,
            hasMore: total > 0 ? page * pageSize + data.length < total : Boolean(pag.hasMore),
          });
        }
      } catch (e) {
        if (e?.code === "ERR_CANCELED") return;
        console.error(e);
      } finally {
        if (!signal.aborted && requestId === rowsRequestIdRef.current) {
          setLoading(false);
          setApplyingFilters(false);
        }
      }

      if (signal.aborted || requestId !== rowsRequestIdRef.current) return;

      const fromCards = activeWarrantyBucketRecordCount(
        activeBucket,
        activeWarrantyBreakdownRef.current,
      );
      if (fromCards > 0) {
        applyListTotal(fromCards);
        setCountLoading(false);
      }
      return;
    }

    if (segment === "active-amc") {
      const activeBucket = String(appliedFilters.amcBucket || "active").trim();
      const knownTotal =
        listTotalRef.current ||
        activeAmcBucketRecordCount(activeBucket, activeAmcBreakdownRef.current);

      if (kpiFetchedKeyRef.current !== activeAmcKpiFilterKey) {
        void fetchActiveAmcKpis();
      }

      try {
        const { amcBucket: _bucket, ...listFilters } = appliedFilters;
        const res = await axios.get(`/api/service-before-installation/active-amc`, {
          params: {
            ...listFilters,
            amcBucket: activeBucket,
            limit: pageSize,
            skip: page * pageSize,
          },
          signal,
          timeout: 20_000,
        });
        if (res.data?.success && requestId === rowsRequestIdRef.current) {
          const data = res.data.data || [];
          const pag = res.data.pagination || {};
          const total =
            Number(pag.total) || knownTotal || listTotalRef.current || 0;
          if (total > 0) listTotalRef.current = total;
          setRows(data);
          setPagination({
            total,
            hasMore: total > 0 ? page * pageSize + data.length < total : Boolean(pag.hasMore),
          });
        }
      } catch (e) {
        if (e?.code === "ERR_CANCELED") return;
        console.error(e);
      } finally {
        if (!signal.aborted && requestId === rowsRequestIdRef.current) {
          setLoading(false);
          setApplyingFilters(false);
        }
      }

      if (signal.aborted || requestId !== rowsRequestIdRef.current) return;

      const fromCards = activeAmcBucketRecordCount(
        activeBucket,
        activeAmcBreakdownRef.current,
      );
      if (fromCards > 0) {
        applyListTotal(fromCards);
        setCountLoading(false);
      }
      return;
    }

    if (segment === "machine-followup") {
      try {
        const res = await axios.get(MACHINE_FOLLOWUP_LIST_API, {
          params: {
            ...appliedFilters,
            limit: pageSize,
            skip: page * pageSize,
          },
          signal,
          timeout: 45_000,
        });
        if (res.data?.success && requestId === rowsRequestIdRef.current) {
          const data = res.data.data || [];
          const pag = res.data.pagination || {};
          const hasMoreFlag = Boolean(pag.hasMore) || data.length >= pageSize;
          const knownTotal = listTotalRef.current || 0;
          setRows(data);
          setPagination({
            total: knownTotal,
            hasMore:
              knownTotal > 0
                ? page * pageSize + data.length < knownTotal
                : hasMoreFlag,
            totalPending: knownTotal <= 0,
          });
        }
      } catch (e) {
        if (e?.code === "ERR_CANCELED") return;
        console.error(e);
      } finally {
        if (!signal.aborted && requestId === rowsRequestIdRef.current) {
          setLoading(false);
          setApplyingFilters(false);
        }
      }
      return;
    }

    try {
      const res = await axios.get(`/api/service-before-installation/${segment}`, {
        params: {
          ...appliedFilters,
          limit: pageSize,
          skip: page * pageSize,
          includeFilterOptions: "0",
          deferTotal: "0",
          skipTotal: "0",
          includeOpenInstallationBreakdown: "0",
        },
        signal,
        timeout: 20_000,
      });
      if (res.data?.success) {
        const data = res.data.data || [];
        const pag = res.data.pagination || { total: 0, hasMore: false };
        const total = Number(pag.total) || 0;
        if (total > 0) listTotalRef.current = total;
        setRows(data);
        setPagination({
          total,
          hasMore: Boolean(pag.hasMore) || page * pageSize + data.length < total,
        });
        if (res.data.installationBreakdown) {
          setInstallationBreakdown(res.data.installationBreakdown);
        }
        setCountLoading(false);
      }
    } catch (e) {
      if (e?.code === "ERR_CANCELED") return;
      console.error(e);
    } finally {
      if (!signal.aborted && requestId === rowsRequestIdRef.current) {
        setLoading(false);
        setApplyingFilters(false);
      }
    }
  }, [
    segment,
    appliedFilters,
    page,
    pageSize,
    openInstallationKpiFilterKey,
    openCompletionsKpiFilterKey,
    incompleteServiceReportsKpiFilterKey,
    fetchOpenInstallationCount,
    fetchOpenInstallationKpis,
    fetchOpenCompletionsCount,
    fetchOpenCompletionsKpis,
    fetchIncompleteServiceReportsCount,
    fetchIncompleteServiceReportsKpis,
    fetchActiveWarrantyKpis,
    activeWarrantyKpiFilterKey,
    fetchActiveAmcKpis,
    activeAmcKpiFilterKey,
    fetchFeedbackCollectedKpiCount,
    patchFeedbackCollected,
    enrichOpenInstallationServiceColumns,
    applyListTotal,
  ]);

  useEffect(() => {
    const refresh = () => {
      void fetchRows();
    };
    warrantyFollowupSavedRef.current = refresh;
  }, [fetchRows]);

  const handleExportCsv = useCallback(async () => {
    setExportingCsv(true);
    try {
      let exportRows = rows;
      const isOpenInstallationList =
        segment === "open-installation" || segment === "overdue-delayed-installation";

      if (isOpenInstallationList) {
        const activeBucket = String(appliedFilters.openInstallationBucket || "").trim();
        const { range: _range, ...listFilters } = appliedFilters;
        const listUrl =
          segment === "open-installation"
            ? openInstallationTableListApi(
                activeBucket,
                appliedFilters.warrantyRegistration,
              )
            : `/api/service-before-installation/${segment}`;
        exportRows = await fetchAllRowsForSbiExport({
          listUrl,
          listFilters: {
            ...listFilters,
            openInstallationBucket:
              activeBucket || String(listFilters.openInstallationBucket || "").trim(),
          },
          deferServiceEnrich: "0",
        });
      } else if (segment === "open-completions") {
        const activeBucket = String(
          appliedFilters.openCompletionsBucket || "total_registered",
        ).trim();
        const { openCompletionsBucket: _bucket, serviceStatus: _status, ...listFilters } =
          appliedFilters;
        exportRows = await fetchAllRowsForSbiExport({
          listUrl: openCompletionsTableListApi(activeBucket),
          listFilters,
        });
      } else if (segment === "active-warranty") {
        const activeBucket = String(appliedFilters.warrantyBucket || "active").trim();
        const { warrantyBucket: _bucket, ...listFilters } = appliedFilters;
        exportRows = await fetchAllRowsForSbiExport({
          listUrl: "/api/service-before-installation/active-warranty",
          listFilters: { ...listFilters, warrantyBucket: activeBucket },
          extraParams: { deferTotal: "0", skipTotal: "0" },
        });
      } else if (segment === "active-amc") {
        const activeBucket = String(appliedFilters.amcBucket || "active").trim();
        const { amcBucket: _bucket, ...listFilters } = appliedFilters;
        exportRows = await fetchAllRowsForSbiExport({
          listUrl: "/api/service-before-installation/active-amc",
          listFilters: { ...listFilters, amcBucket: activeBucket },
        });
      } else if (segment === "machine-followup") {
        exportRows = await fetchAllRowsForSbiExport({
          listUrl: MACHINE_FOLLOWUP_LIST_API,
          listFilters: appliedFilters,
        });
      } else {
        exportRows = await fetchAllRowsForSbiExport({
          listUrl: `/api/service-before-installation/${segment}`,
          listFilters: appliedFilters,
          extraParams: { deferTotal: "0", skipTotal: "0" },
        });
      }

      if (!exportRows.length) {
        window.alert("No rows to export.");
        return;
      }
      exportRowsCsv(
        exportRows,
        segment,
        appliedFilters.openInstallationBucket,
      );
    } catch (e) {
      console.error("[SBI CSV export]", e?.response?.data || e);
      window.alert("Export failed. Please try again.");
    } finally {
      setExportingCsv(false);
    }
  }, [segment, appliedFilters, rows]);

  const handleDownloadPdf = useCallback(async () => {
    if (segment !== "open-installation") return;
    setExportingPdf(true);
    try {
      const activeBucket = String(appliedFilters.openInstallationBucket || "").trim();
      const { range: _range, ...listFilters } = appliedFilters;
      const exportRows = await fetchAllRowsForSbiExport({
        listUrl: openInstallationTableListApi(
          activeBucket,
          appliedFilters.warrantyRegistration,
        ),
        listFilters: {
          ...listFilters,
          openInstallationBucket:
            activeBucket || String(listFilters.openInstallationBucket || "").trim(),
        },
        deferServiceEnrich: "0",
      });
      if (!exportRows.length) {
        window.alert("No rows to export.");
        return;
      }

      const [{ jsPDF }, autoTableModule] = await Promise.all([
        import("jspdf"),
        import("jspdf-autotable"),
      ]);
      const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a3" });
      const head = [[
        "Dispatch Date",
        "Order Details",
        "Company / Contact",
        "Delivery Address",
        "Model",
        "State",
        "Delivery Status",
        "Registration Details",
        "Installation Status",
        "Status",
        "Last Follow-up",
        "Action",
      ]];
      const body = exportRows.map((row) => [
        formatUpcomingInstallationYmd(row.dispatch_date),
        [
          row.invoice_number,
          row.order_id,
          row.quote_number,
          row.service_id,
          row.serial_number,
        ]
          .filter(Boolean)
          .join("\n"),
        [
          row.company_name,
          openInstallationContactExport(row),
          salesPersonLabel(row) ? `Sales: ${salesPersonLabel(row)}` : "",
        ]
          .filter(Boolean)
          .join("\n"),
        String(row.delivery_address || "").trim(),
        openInstallationModelExport(row),
        row.state,
        orderDeliveryExport(row, {
          hideExpected: normalizeOpenInstallationBucket(activeBucket) === "completed",
        }),
        registrationExport(row),
        [
          assignedByEngineerExport(row),
          openInstallationServiceStatusExport(row),
        ]
          .filter(Boolean)
          .join("\n"),
        serviceRecordStatusDisplayLabel(row.status) || row.status || "",
        [
          formatFollowedAtDisplay(row.last_followup_at),
          String(row.last_followup_notes || "").trim(),
        ]
          .filter(Boolean)
          .join("\n"),
        "",
      ]);
      autoTableModule.default(doc, {
        head,
        body,
        margin: 20,
        styles: { fontSize: 7, cellPadding: 4, overflow: "linebreak" },
        headStyles: { fillColor: [195, 165, 244], textColor: [23, 32, 51] },
        didParseCell: (data) => {
          if (data.section !== "body") return;
          const rowFills = [
            [244, 236, 250],
            [237, 241, 255],
            [232, 247, 239],
            [255, 251, 222],
          ];
          data.cell.styles.fillColor = rowFills[data.row.index % rowFills.length];
        },
      });
      doc.save("open-installation.pdf");
    } catch (e) {
      console.error("[SBI PDF export]", e?.response?.data || e);
      window.alert("PDF export failed. Please try again.");
    } finally {
      setExportingPdf(false);
    }
  }, [segment, appliedFilters]);

  const fetchTableFilterOptions = useCallback(async () => {
    if (
      segment !== "total-registered" &&
      segment !== "active-warranty" &&
      segment !== "open-installation" &&
      segment !== "overdue-delayed-installation" &&
      segment !== "open-completions"
    ) {
      return;
    }
    const key =
      segment === "overdue-delayed-installation"
        ? "open-installation"
        : segment === "active-warranty"
          ? "active-warranty"
          : segment;
    if (tableFilterOptionsFetchKeyRef.current === key) return;
    tableFilterOptionsFetchKeyRef.current = key;
    try {
      const res = await axios.get(
        segment === "total-registered"
          ? "/api/service-before-installation/total-registered/filters"
          : "/api/service-before-installation/filters",
        {
          params: segment === "total-registered" ? undefined : { segment },
          timeout: 12_000,
        },
      );
      if (res.data?.success && res.data.filterOptions) {
        setTableFilterOptions(res.data.filterOptions);
      }
    } catch (e) {
      console.error(e);
      tableFilterOptionsFetchKeyRef.current = null;
    }
  }, [segment]);

  const requestTableFilterOptions = useCallback(() => {
    void fetchTableFilterOptions();
  }, [fetchTableFilterOptions]);

  const mergedTableFilterOptions = useMemo(
    () => mergeTeamFilterOptions(tableFilterOptions, teamFilterOptionsFromRows(rows)),
    [tableFilterOptions, rows],
  );

  useEffect(() => {
    listTotalRef.current = 0;
  }, [segment]);

  useEffect(() => {
    if (
      segment === "total-registered" ||
      segment === "open-installation" ||
      segment === "overdue-delayed-installation" ||
      segment === "open-completions"
    ) {
      void fetchTableFilterOptions();
    }
  }, [segment, fetchTableFilterOptions]);

  useEffect(() => {
    if (segment !== "open-installation") return;
    const timer = window.setTimeout(() => {
      if (kpiFetchedKeyRef.current === openInstallationKpiFilterKey) return;
      void fetchOpenInstallationKpis();
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [segment, openInstallationKpiFilterKey, fetchOpenInstallationKpis]);

  useEffect(() => {
    if (segment !== "open-completions") return;
    void fetchOpenCompletionsKpis();
  }, [segment, openCompletionsKpiFilterKey, fetchOpenCompletionsKpis]);

  useEffect(() => {
    if (segment !== "active-warranty") return;
    void fetchActiveWarrantyKpis();
  }, [segment, activeWarrantyKpiFilterKey, fetchActiveWarrantyKpis]);

  useEffect(() => {
    if (segment !== "active-amc") return;
    void fetchActiveAmcKpis();
  }, [segment, activeAmcKpiFilterKey, fetchActiveAmcKpis]);

  useEffect(() => {
    if (segment !== "machine-followup") return;
    void fetchMachineFollowupKpis();
  }, [segment, machineFollowupKpiFilterKey, fetchMachineFollowupKpis]);

  useEffect(() => {
    if (segment !== "incomplete-service-reports") return;
    void fetchIncompleteServiceReportsKpis();
  }, [segment, incompleteServiceReportsKpiFilterKey, fetchIncompleteServiceReportsKpis]);

  useEffect(() => {
    if (segment === "open-installation" && !openInstallationBucketReady) return;
    if (segment === "open-completions" && !openCompletionsBucketReady) return;
    if (segment === "incomplete-service-reports" && !incompleteServiceReportsBucketReady) return;
    if (segment === "active-warranty" && !warrantyBucketReady) return;
    if (segment === "active-amc" && !amcBucketReady) return;
    fetchRows();
    return () => rowsFetchAbortRef.current?.abort();
  }, [
    fetchRows,
    segment,
    openInstallationBucketReady,
    openCompletionsBucketReady,
    incompleteServiceReportsBucketReady,
    warrantyBucketReady,
    amcBucketReady,
  ]);

  const totalPages = pagination.totalPending
    ? Math.max(1, page + (pagination.hasMore ? 2 : 1))
    : Math.max(1, Math.ceil((pagination.total || 0) / pageSize));
  const pageWindow = useMemo(() => buildPageWindow(page, totalPages), [page, totalPages]);
  const openCompletionsBucket = appliedFilters.openCompletionsBucket || "";
  const openInstallationBucket = String(appliedFilters.openInstallationBucket || "").trim();
  const incompleteServiceReportsBucket = String(
    appliedFilters.incompleteServiceReportsBucket || "no_followup_by_engineer",
  ).trim();
  const colSpan = colSpanForSegment(
    segment,
    openCompletionsBucket,
    openInstallationBucket,
    incompleteServiceReportsBucket,
  );

  const handleOpenInstallationRowPatch = useCallback((patchedRow) => {
    const key = patchedRow.order_id ?? patchedRow.id;
    if (key == null) return;
    setRows((prev) =>
      prev.map((r) => {
        if ((r.order_id ?? r.id) !== key) return r;
        if (patchedRow._expandedFromOrder) {
          return mergeExpandedOpenInstallationPatch(r, patchedRow);
        }
        return { ...r, ...patchedRow };
      }),
    );

    const nextStatus = String(patchedRow.status || "").trim().toUpperCase();
    if (!nextStatus) return;
    const bucket = normalizeOpenInstallationBucket(openInstallationBucket);
    const leftPlanned =
      bucket === "installation_planned" &&
      nextStatus !== "PLANNED" &&
      nextStatus !== "IN PROGRESS";
    const leftPending = bucket === "delivered_pending" && nextStatus !== "PENDING";
    if (!leftPlanned && !leftPending) return;

    kpiFetchedKeyRef.current = "";
    setOpenInstallationBreakdown((prev) => {
      const next = {
        ...prev,
        delivered_installation_pending: null,
        installation_planned: null,
      };
      openInstallationBreakdownRef.current = next;
      return next;
    });
    void fetchRows();
    void fetchOpenInstallationKpis();
    void fetchOpenInstallationCount();
  }, [
    openInstallationBucket,
    fetchRows,
    fetchOpenInstallationKpis,
    fetchOpenInstallationCount,
  ]);

  const handleOpenCompletionsRowPatch = useCallback((serviceId, patch) => {
    const id = String(serviceId || "").trim();
    if (!id) return;
    const nextStatus = patch?.status;
    setRows((prev) => {
      if (nextStatus && String(nextStatus).trim().toUpperCase() !== "COMPLETED") {
        return prev.filter((r) => String(r.service_id) !== id);
      }
      return prev.map((r) => (String(r.service_id) === id ? { ...r, ...patch } : r));
    });
  }, []);

  const handleOpenInstallationBucketSelect = useCallback(
    (openInstallationBucket) => {
      const nextBucket = persistOpenInstallationBucket(
        openInstallationBucket ||
          stickyBucketRef.current ||
          appliedFilters.openInstallationBucket,
      );
      const currentBucket = String(appliedFilters.openInstallationBucket || "").trim();
      if (nextBucket === currentBucket) {
        stickyBucketRef.current = nextBucket;
        if (
          nextBucket === "completed" &&
          appliedFilters.warrantyRegistration === "not_registered"
        ) {
          setPage(0);
          setLoading(true);
          setCountLoading(true);
          const estTotal = Number(openInstallationBreakdown.completed_installation) || 0;
          listTotalRef.current = estTotal;
          setPagination({ total: estTotal, hasMore: estTotal > pageSize });
          const next = { ...appliedFilters, warrantyRegistration: "registered" };
          setAppliedFilters(next);
          setDraftFilters(next);
        }
        return;
      }
      stickyBucketRef.current = nextBucket;
      setPage(0);
      setLoading(true);
      const estTotal =
        nextBucket === "completed"
          ? Number(openInstallationBreakdown.completed_installation) || 0
          : openInstallationBucketRecordCount(nextBucket, openInstallationBreakdown);
      listTotalRef.current = estTotal;
      setPagination({ total: estTotal, hasMore: estTotal > pageSize });
      const next = {
        ...appliedFilters,
        openInstallationBucket: nextBucket,
        warrantyRegistration:
          nextBucket === "completed"
            ? appliedFilters.warrantyRegistration || "registered"
            : appliedFilters.warrantyRegistration,
      };
      setAppliedFilters(next);
      setDraftFilters(next);
    },
    [appliedFilters, openInstallationBreakdown, pageSize],
  );

  const handleOpenInstallationNotRegisteredSelect = useCallback(() => {
    const nextBucket = persistOpenInstallationBucket("completed");
    if (
      String(appliedFilters.openInstallationBucket || "").trim() === nextBucket &&
      appliedFilters.warrantyRegistration === "not_registered"
    ) {
      return;
    }
    stickyBucketRef.current = nextBucket;
    setPage(0);
    setLoading(true);
    setCountLoading(true);
    const estTotal = Number(openInstallationBreakdown.completed_not_registered) || 0;
    listTotalRef.current = estTotal;
    setPagination({ total: estTotal, hasMore: estTotal > pageSize });
    const next = {
      ...appliedFilters,
      openInstallationBucket: nextBucket,
      warrantyRegistration: "not_registered",
    };
    setAppliedFilters(next);
    setDraftFilters(next);
  }, [appliedFilters, openInstallationBreakdown.completed_not_registered, pageSize]);

  const openInstallationActiveCardId = openInstallationKpiCardIdFromFilter(
    appliedFilters.openInstallationBucket,
  );

  const handleIncompleteRescheduleDecision = useCallback(
    async ({ id, action }) => {
      try {
        const res = await axios.post(INCOMPLETE_SERVICE_REPORTS_RESCHEDULE_DECISION_API, {
          id,
          action,
        });
        if (!res.data?.success) {
          toast.error(res.data?.error || "Could not update reschedule");
          return;
        }
        toast.success(
          action === "approve"
            ? "Reschedule approved — planned date updated."
            : "Reschedule rejected — planned date unchanged.",
        );
        kpiFetchedKeyRef.current = "";
        listTotalRef.current = 0;
        setLoading(true);
        setCountLoading(true);
        setIncompleteServiceReportsKpiLoading(true);
        void fetchIncompleteServiceReportsKpis();
        void fetchRows();
      } catch (e) {
        toast.error(e?.response?.data?.error || e?.message || `Reschedule ${action} failed`);
      }
    },
    [fetchIncompleteServiceReportsKpis, fetchRows],
  );

  const handleIncompleteServiceReportsBucketSelect = useCallback(
    (incompleteServiceReportsBucket) => {
      const nextBucket =
        normalizeIncompleteServiceReportsBucket(incompleteServiceReportsBucket) ||
        "no_followup_by_engineer";
      const current = String(
        appliedFilters.incompleteServiceReportsBucket || "no_followup_by_engineer",
      ).trim();
      if (nextBucket === current) return;
      stickyBucketRef.current = persistIncompleteServiceReportsBucket(nextBucket);
      setPage(0);
      listTotalRef.current = 0;
      setRows([]);
      setPagination({ total: 0, hasMore: false });
      setLoading(true);
      setCountLoading(true);
      const estTotal = incompleteServiceReportsBucketRecordCount(
        nextBucket,
        incompleteServiceReportsBreakdownRef.current,
      );
      if (estTotal > 0) {
        applyListTotal(estTotal);
        setPagination({ total: estTotal, hasMore: estTotal > pageSize });
      }
      const next = { ...appliedFilters, incompleteServiceReportsBucket: nextBucket };
      setAppliedFilters(next);
      setDraftFilters(next);
    },
    [appliedFilters, pageSize, applyListTotal],
  );

  const handleMachineFollowupStaleCardSelect = useCallback(
    (machineFollowupStaleOnly) => {
      const nextStale =
        String(machineFollowupStaleOnly || "").trim() === "1" ? "1" : "";
      const current =
        String(appliedFilters.machineFollowupStaleOnly || "").trim() === "1" ? "1" : "";
      if (nextStale === current) return;
      setPage(0);
      listTotalRef.current = 0;
      setRows([]);
      setPagination({ total: 0, hasMore: false });
      setLoading(true);
      setCountLoading(true);
      const bd = machineFollowupBreakdownRef.current;
      const estTotal =
        nextStale === "1"
          ? Number(bd.no_followup_over_15_days ?? 0)
          : Number(bd.machine_followup ?? 0);
      if (estTotal > 0) {
        applyListTotal(estTotal);
        setPagination({ total: estTotal, hasMore: estTotal > pageSize });
      }
      const next = { ...appliedFilters, machineFollowupStaleOnly: nextStale };
      setAppliedFilters(next);
      setDraftFilters(next);
    },
    [appliedFilters, pageSize, applyListTotal],
  );

  const handleOpenCompletionsBucketSelect = useCallback(
    (openCompletionsBucket) => {
      const nextBucket =
        normalizeOpenCompletionsBucket(openCompletionsBucket) || "total_registered";
      const current = String(
        appliedFilters.openCompletionsBucket || "total_registered",
      ).trim();
      if (nextBucket === current) return;
      stickyBucketRef.current = persistOpenCompletionsBucket(nextBucket);
      setPage(0);
      listTotalRef.current = 0;
      setRows([]);
      setPagination({ total: 0, hasMore: false });
      setLoading(true);
      setCountLoading(true);
      const estTotal = openCompletionsBucketRecordCount(
        nextBucket,
        openCompletionsBreakdownRef.current,
      );
      if (estTotal > 0) {
        applyListTotal(estTotal);
        setPagination({ total: estTotal, hasMore: estTotal > pageSize });
      }
      const next = { ...appliedFilters, openCompletionsBucket: nextBucket };
      setAppliedFilters(next);
      setDraftFilters(next);
    },
    [appliedFilters, pageSize, applyListTotal],
  );

  const showAddRegistered =
    isWarrantyProductSegment(segment) && segment !== "total-registered";

  if (!meta) {
    return <p className="p-6 text-red-600">Unknown segment.</p>;
  }

  return (
    <div className="relative min-h-screen w-full pb-10 pt-2 sm:pt-3">
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 h-56 ${
          segment === "open-installation"
            ? "bg-gradient-to-b from-emerald-50/40 to-transparent"
            : "bg-gradient-to-b from-violet-100/50 via-violet-50/25 to-transparent"
        }`}
        aria-hidden
      />

      <div className="relative z-10 w-full min-w-0 px-1 sm:px-2">
        {segment !== "open-installation" ? (
          <Link
            href={hubHref}
            className="mb-4 inline-flex items-center gap-2 rounded-lg px-1 text-sm font-semibold text-violet-700 hover:text-violet-900"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden />
            Back to Hub
          </Link>
        ) : null}

        <DetailSegmentHeader
          meta={headerMeta}
          segment={segment}
          trailing={
            segment === "active-warranty" ? (
              <ActiveWarrantyAllProductsSummaryCard
                totals={activeWarrantyBreakdown}
                loading={activeWarrantyKpiLoading}
              />
            ) : segment === "open-completions" ? (
              <OpenCompletionsHeaderDashboardCards
                totals={openCompletionsBreakdown}
                loading={openCompletionsKpiLoading}
                activeBucket={appliedFilters.openCompletionsBucket || "total_registered"}
                onSelect={handleOpenCompletionsBucketSelect}
                dashboardBase={dashboardBase}
                userRole={userRole}
                onWarrantyAction={handleWarrantyRowAction}
                onMachineHistory={openMachineHistory}
                onServiceHistory={(serial) =>
                  setServiceHistorySerial(String(serial || "").trim())
                }
                ProductFollowupIcons={ProductFollowupIcons}
              />
            ) : segment === "open-installation" ? (
              <div className="flex w-full min-w-0 flex-row items-stretch justify-end gap-2">
                <OpenInstallationOverdueDashboardCard
                  total={openInstallationBreakdown.overdue_delayed_installation}
                  loading={openInstallationKpiLoading}
                  active={
                    openInstallationActiveCardId ===
                    OPEN_INSTALLATION_OVERDUE_DASHBOARD_CARD.id
                  }
                  onClick={() => handleOpenInstallationBucketSelect("overdue_delayed")}
                />
                <OpenInstallationNotRegisteredDashboardCard
                  total={openInstallationBreakdown.completed_not_registered}
                  loading={notRegisteredKpiLoading}
                  active={
                    String(appliedFilters.openInstallationBucket || "").trim() ===
                      "completed" &&
                    appliedFilters.warrantyRegistration === "not_registered"
                  }
                  onClick={handleOpenInstallationNotRegisteredSelect}
                />
              </div>
            ) : null
          }
        />

        {segment === "machine-followup" ? (
          <ServiceBeforeInstallationMachineFollowupKpiStrip
            breakdown={machineFollowupBreakdown}
            loading={machineFollowupKpiLoading}
            machineFollowupStaleOnly={appliedFilters.machineFollowupStaleOnly || ""}
            onCardSelect={handleMachineFollowupStaleCardSelect}
          />
        ) : null}

        {segment === "open-completions" ? (
          <ServiceBeforeInstallationOpenCompletionsKpiSection
            openCompletionsBucket={appliedFilters.openCompletionsBucket || "total_registered"}
            totals={openCompletionsBreakdown}
            loading={openCompletionsKpiLoading}
            onCardSelect={handleOpenCompletionsBucketSelect}
          />
        ) : null}

        {segment === "incomplete-service-reports" ? (
          <ServiceBeforeInstallationIncompleteReportsKpiSection
            incompleteServiceReportsBucket={
              appliedFilters.incompleteServiceReportsBucket || "no_followup_by_engineer"
            }
            totals={incompleteServiceReportsBreakdown}
            loading={incompleteServiceReportsKpiLoading}
            onCardSelect={handleIncompleteServiceReportsBucketSelect}
          />
        ) : null}

        {segment === "open-installation" ? (
          <ServiceBeforeInstallationOpenInstallationKpiStrip
            openInstallationBucket={appliedFilters.openInstallationBucket}
            warrantyRegistration={appliedFilters.warrantyRegistration}
            totals={openInstallationBreakdown}
            loading={openInstallationKpiLoading}
            plannedLoading={plannedKpiLoading}
            deliveryPendingLoading={deliveryPendingKpiLoading}
            completedLoading={completedKpiLoading}
            noFeedbackLoading={feedbackCollectedKpiLoading}
            onCardSelect={handleOpenInstallationBucketSelect}
          />
        ) : null}

        {segment === "active-warranty" ? (
          <ServiceBeforeInstallationActiveWarrantyKpiStrip
            warrantyBucket={appliedFilters.warrantyBucket || "active"}
            totals={activeWarrantyBreakdown}
            loading={activeWarrantyKpiLoading}
            onCardSelect={(warrantyBucket) => {
              const nextBucket = normalizeWarrantyBucket(warrantyBucket) || "active";
              const current = String(appliedFilters.warrantyBucket || "active").trim();
              if (nextBucket === current) return;
              stickyBucketRef.current = persistWarrantyBucket(nextBucket);
              setPage(0);
              listTotalRef.current = 0;
              setRows([]);
              setPagination({ total: 0, hasMore: false });
              setLoading(true);
              setCountLoading(true);
              const estTotal = activeWarrantyBucketRecordCount(
                nextBucket,
                activeWarrantyBreakdownRef.current,
              );
              if (estTotal > 0) {
                applyListTotal(estTotal);
                setPagination({ total: estTotal, hasMore: estTotal > pageSize });
              }
              const next = { ...appliedFilters, warrantyBucket: nextBucket };
              setAppliedFilters(next);
              setDraftFilters(next);
            }}
          />
        ) : null}

        {segment === "active-amc" ? (
          <ServiceBeforeInstallationActiveAmcKpiStrip
            amcBucket={appliedFilters.amcBucket || "active"}
            totals={activeAmcBreakdown}
            loading={activeAmcKpiLoading}
            onCardSelect={(amcBucket) => {
              const nextBucket = normalizeAmcBucket(amcBucket) || "active";
              const current = String(appliedFilters.amcBucket || "active").trim();
              if (nextBucket === current) return;
              stickyBucketRef.current = persistAmcBucket(nextBucket);
              setPage(0);
              listTotalRef.current = 0;
              setRows([]);
              setPagination({ total: 0, hasMore: false });
              setLoading(true);
              setCountLoading(true);
              const estTotal = activeAmcBucketRecordCount(
                nextBucket,
                activeAmcBreakdownRef.current,
              );
              if (estTotal > 0) {
                applyListTotal(estTotal);
                setPagination({ total: estTotal, hasMore: estTotal > pageSize });
              }
              const next = { ...appliedFilters, amcBucket: nextBucket };
              setAppliedFilters(next);
              setDraftFilters(next);
            }}
          />
        ) : null}

        <ServiceBeforeInstallationFilters
          segment={segment}
          tableFilterOptions={
            segment === "total-registered"
              ? tableFilterOptions || {}
              : mergedTableFilterOptions
          }
          onRequestTableFilterOptions={requestTableFilterOptions}
          className={
            segment === "open-installation"
              ? "sbi-open-installation-filters mb-4"
              : "mb-5 shadow-[0_4px_20px_-10px_rgba(124,58,237,0.2)]"
          }
          value={draftFilters}
          onChange={(next) => {
            setDraftFilters({
              ...next,
              ...(segment === "open-installation"
                ? {
                    openInstallationBucket:
                      stickyBucketRef.current ||
                      appliedFilters.openInstallationBucket ||
                      next.openInstallationBucket ||
                      "delivered_pending",
                  }
                : {}),
              ...(segment === "open-completions"
                ? {
                    openCompletionsBucket:
                      stickyBucketRef.current ||
                      appliedFilters.openCompletionsBucket ||
                      next.openCompletionsBucket ||
                      "total_registered",
                  }
                : {}),
              ...(segment === "incomplete-service-reports"
                ? {
                    incompleteServiceReportsBucket:
                      stickyBucketRef.current ||
                      appliedFilters.incompleteServiceReportsBucket ||
                      next.incompleteServiceReportsBucket ||
                      "not_completed",
                  }
                : {}),
              ...(segment === "active-warranty"
                ? {
                    warrantyBucket:
                      stickyBucketRef.current ||
                      appliedFilters.warrantyBucket ||
                      next.warrantyBucket ||
                      "active",
                  }
                : {}),
              ...(segment === "active-amc"
                ? {
                    amcBucket:
                      stickyBucketRef.current ||
                      appliedFilters.amcBucket ||
                      next.amcBucket ||
                      "active",
                  }
                : {}),
            });
          }}
          loading={applyingFilters}
          onApply={() => {
            setApplyingFilters(true);
            setLoading(true);
            setPage(0);
            listTotalRef.current = 0;
            setRows([]);
            setPagination({ total: 0, hasMore: false });
            setTableFilterOptions(null);
            tableFilterOptionsFetchKeyRef.current = null;
            kpiFetchedKeyRef.current = "";
            setOpenInstallationKpiLoading(true);
            setDeliveryPendingKpiLoading(true);
            setPlannedKpiLoading(true);
            setCompletedKpiLoading(true);
            setFeedbackCollectedKpiLoading(true);
            setOpenCompletionsKpiLoading(segment === "open-completions");
            setIncompleteServiceReportsKpiLoading(segment === "incomplete-service-reports");
            setActiveWarrantyKpiLoading(segment === "active-warranty");
            setActiveAmcKpiLoading(segment === "active-amc");
            if (segment === "open-installation") {
              const keptBucket = persistOpenInstallationBucket(
                stickyBucketRef.current ||
                  appliedFilters.openInstallationBucket ||
                  draftFilters.openInstallationBucket,
              );
              stickyBucketRef.current = keptBucket;
              setAppliedFilters({
                ...draftFilters,
                openInstallationBucket: keptBucket,
              });
            } else if (segment === "open-completions") {
              const keptBucket = persistOpenCompletionsBucket(
                stickyBucketRef.current ||
                  appliedFilters.openCompletionsBucket ||
                  draftFilters.openCompletionsBucket,
              );
              stickyBucketRef.current = keptBucket;
              setAppliedFilters({
                ...draftFilters,
                openCompletionsBucket: keptBucket,
              });
            } else if (segment === "incomplete-service-reports") {
              const keptBucket = persistIncompleteServiceReportsBucket(
                stickyBucketRef.current ||
                  appliedFilters.incompleteServiceReportsBucket ||
                  draftFilters.incompleteServiceReportsBucket,
              );
              stickyBucketRef.current = keptBucket;
              setAppliedFilters({
                ...draftFilters,
                incompleteServiceReportsBucket: keptBucket,
              });
            } else if (segment === "active-warranty") {
              const keptBucket = persistWarrantyBucket(
                stickyBucketRef.current ||
                  appliedFilters.warrantyBucket ||
                  draftFilters.warrantyBucket,
              );
              stickyBucketRef.current = keptBucket;
              setAppliedFilters({
                ...draftFilters,
                warrantyBucket: keptBucket,
              });
            } else if (segment === "active-amc") {
              const keptBucket = persistAmcBucket(
                stickyBucketRef.current ||
                  appliedFilters.amcBucket ||
                  draftFilters.amcBucket,
              );
              stickyBucketRef.current = keptBucket;
              setAppliedFilters({
                ...draftFilters,
                amcBucket: keptBucket,
              });
            } else if (segment === "total-registered") {
              const next = normalizeTotalRegisteredFilters(draftFilters);
              setDraftFilters(next);
              setAppliedFilters(next);
            } else {
              setAppliedFilters(draftFilters);
            }
          }}
          onClear={() => {
            setLoading(true);
            setPage(0);
            if (segment === "open-installation") {
              const keptBucket = persistOpenInstallationBucket(
                stickyBucketRef.current || appliedFilters.openInstallationBucket,
              );
              stickyBucketRef.current = keptBucket;
              const next = initialSbiFiltersForSegment(segment, keptBucket);
              applyFilterState(setDraftFilters, setAppliedFilters, next);
              return;
            }
            if (segment === "open-completions") {
              const keptBucket = persistOpenCompletionsBucket(
                stickyBucketRef.current || appliedFilters.openCompletionsBucket,
              );
              stickyBucketRef.current = keptBucket;
              const next = initialSbiFiltersForSegment(segment, keptBucket);
              applyFilterState(setDraftFilters, setAppliedFilters, next);
              return;
            }
            if (segment === "incomplete-service-reports") {
              const keptBucket = persistIncompleteServiceReportsBucket(
                stickyBucketRef.current || appliedFilters.incompleteServiceReportsBucket,
              );
              stickyBucketRef.current = keptBucket;
              const next = initialSbiFiltersForSegment(segment, keptBucket);
              applyFilterState(setDraftFilters, setAppliedFilters, next);
              return;
            }
            if (segment === "active-warranty") {
              const keptBucket = persistWarrantyBucket(
                stickyBucketRef.current || appliedFilters.warrantyBucket,
              );
              stickyBucketRef.current = keptBucket;
              const next = initialSbiFiltersForSegment(segment, keptBucket);
              applyFilterState(setDraftFilters, setAppliedFilters, next);
              return;
            }
            if (segment === "active-amc") {
              const keptBucket = persistAmcBucket(
                stickyBucketRef.current || appliedFilters.amcBucket,
              );
              stickyBucketRef.current = keptBucket;
              const next = initialSbiFiltersForSegment(segment, keptBucket);
              applyFilterState(setDraftFilters, setAppliedFilters, next);
              return;
            }
            const next = initialSbiFiltersForSegment(segment, "");
            applyFilterState(setDraftFilters, setAppliedFilters, next);
          }}
        />

        <div
          className={
            segment === "open-installation"
              ? "overflow-visible border-0 bg-transparent shadow-none"
              : "overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-[0_8px_30px_-12px_rgba(15,23,42,0.12)]"
          }
        >
          <div
            className={`flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between ${
              segment === "open-installation"
                ? "mb-2 border-0 px-0 py-0"
                : "border-b border-slate-100 px-4 py-4 sm:px-5"
            }`}
          >
            <div
              className={`font-bold text-slate-900 ${
                segment === "open-installation" ? "text-sm" : "text-lg"
              }`}
            >
              {loading && rows.length === 0
                ? "Loading records…"
                : pagination.total > 0
                  ? `${formatNum(pagination.total)} ${segment === "open-installation" ? "records" : "Records"}`
                  : countLoading
                    ? `${formatNum(rows.length)}+ ${segment === "open-installation" ? "records" : "Records"}`
                    : `${formatNum(rows.length)} ${segment === "open-installation" ? "records" : "Records"}`}
              {loading || countLoading ? (
                <Loader2
                  className={`ml-2 inline h-4 w-4 animate-spin ${
                    segment === "open-installation" ? "text-emerald-600" : "text-violet-600"
                  }`}
                  aria-label="Loading"
                />
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {segment === "open-installation" && canExportCsv ? (
                <button
                  type="button"
                  disabled={
                    loading ||
                    exportingPdf ||
                    (pagination.total === 0 && rows.length === 0)
                  }
                  onClick={() => void handleDownloadPdf()}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  {exportingPdf ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                  ) : null}
                  {exportingPdf ? "Preparing PDF…" : "Download PDF"}
                </button>
              ) : null}
              {canExportCsv ? (
                <button
                  type="button"
                  disabled={
                    loading ||
                    exportingCsv ||
                    (pagination.total === 0 && rows.length === 0)
                  }
                  onClick={() => void handleExportCsv()}
                  className={`inline-flex items-center gap-2 border border-slate-200 bg-white font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 ${
                    segment === "open-installation"
                      ? "rounded-lg px-3 py-1.5 text-xs"
                      : "rounded-xl px-4 py-2.5 text-sm"
                  }`}
                >
                  {segment === "open-installation" ? null : exportingCsv ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  ) : (
                    <Download className="h-4 w-4" aria-hidden />
                  )}
                  {exportingCsv
                    ? "Exporting…"
                    : segment === "open-installation"
                      ? "Export CSV"
                      : "Export"}
                </button>
              ) : null}
              {showAddRegistered ? (
                <Link
                  href={warrantyHref}
                  className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-violet-700"
                >
                  <Plus className="h-4 w-4" aria-hidden />
                  Add Registered
                </Link>
              ) : null}
            </div>
          </div>

          <SbiRecordsTableScroll
            syncKey={`${page}-${pageSize}-${rows.length}-${loading ? 1 : 0}`}
            className={
              segment === "open-installation"
                ? "overflow-hidden rounded-lg border border-slate-200 bg-white"
                : ""
            }
          >
            <table
              className={`w-full ${tableMinWidthClass(segment, openCompletionsBucket, openInstallationBucket, incompleteServiceReportsBucket)} transition-opacity ${
                segment === "open-installation"
                  ? `sbi-open-installation-table ${OPEN_INSTALLATION_TABLE_TEXT_CLASS}`
                  : "text-sm"
              } ${loading && rows.length > 0 ? "opacity-50" : ""}`}
            >
              <thead className="sticky top-0 z-10">
                <TableHead
                  segment={segment}
                  openCompletionsBucket={openCompletionsBucket}
                  openInstallationBucket={openInstallationBucket}
                  incompleteServiceReportsBucket={incompleteServiceReportsBucket}
                />
              </thead>
              <tbody
                className={
                  segment === "open-completions"
                    ? "divide-y divide-white"
                    : segment === "open-installation"
                      ? ""
                    : "divide-y divide-slate-100/90"
                }
              >
                {loading && rows.length === 0 ? (
                  <SbiTableStatusRow colSpan={colSpan}>
                    <Loader2
                      className="h-8 w-8 animate-spin text-violet-600"
                      aria-hidden
                    />
                    <p className="mt-3 text-sm font-medium text-slate-600">Loading records…</p>
                  </SbiTableStatusRow>
                ) : !loading && rows.length === 0 ? (
                  <SbiTableStatusRow colSpan={colSpan}>
                    <p className="text-sm font-medium text-slate-500">
                      No records match your filters.
                    </p>
                  </SbiTableStatusRow>
                ) : (
                  <TableBody
                    segment={segment}
                    rows={rows}
                    dashboardBase={dashboardBase}
                    page={page}
                    pageSize={pageSize}
                    userRole={userRole}
                    openCompletionsBucket={openCompletionsBucket}
                    openInstallationBucket={openInstallationBucket}
                    serviceId={appliedFilters.serviceId || ""}
                    onOpenInstallationRowPatch={handleOpenInstallationRowPatch}
                    onOpenCompletionsRowPatch={handleOpenCompletionsRowPatch}
                    onRefreshRows={fetchRows}
                    onRefreshKpis={() => {
                      kpiFetchedKeyRef.current = "";
                      setOpenInstallationBreakdown((prev) => {
                        const next = {
                          ...prev,
                          completed_installation: null,
                          completed_not_registered: null,
                          installation_planned: null,
                        };
                        openInstallationBreakdownRef.current = next;
                        return next;
                      });
                      void fetchOpenInstallationKpis();
                    }}
                    onAssignEngineer={setAssignRecord}
                    onMachineFollowUp={openMachineFollowUp}
                    onMachineHistory={openMachineHistory}
                    onWarrantyAction={
                      segment === "total-registered" ? handleWarrantyRowAction : undefined
                    }
                    onServiceHistory={
                      segment === "total-registered"
                        ? (serial) => setServiceHistorySerial(String(serial || "").trim())
                        : undefined
                    }
                    ProductFollowupIcons={
                      segment === "open-installation" ||
                      segment === "overdue-delayed-installation" ||
                      segment === "open-completions" ||
                      segment === "total-registered"
                        ? ProductFollowupIcons
                        : null
                    }
                    onIncompleteRescheduleDecision={
                      segment === "incomplete-service-reports"
                        ? handleIncompleteRescheduleDecision
                        : undefined
                    }
                    incompleteServiceReportsBucket={
                      segment === "incomplete-service-reports"
                        ? incompleteServiceReportsBucket
                        : ""
                    }
                  />
                )}
              </tbody>
            </table>
            {loading && rows.length > 0 ? (
              <div
                className="pointer-events-none sticky left-0 z-20 flex justify-center py-3"
                aria-live="polite"
                aria-busy="true"
              >
                <div className="inline-flex items-center gap-2 rounded-full border border-violet-100 bg-white px-4 py-2 shadow-md">
                  <Loader2 className="h-4 w-4 animate-spin text-violet-600" aria-hidden />
                  <p className="text-xs font-semibold text-slate-700">Updating list…</p>
                </div>
              </div>
            ) : null}
          </SbiRecordsTableScroll>

          <div className="flex flex-col gap-3 border-t border-slate-100 bg-slate-50/70 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            {segment === "open-completions" ? (
              <p className="text-sm font-semibold text-slate-700">
                {rows.length === 0
                  ? "Showing 0 complaints"
                  : pagination.total > 0
                    ? `Showing ${page * pageSize + 1}–${page * pageSize + rows.length} of ${formatNum(pagination.total)} complaints`
                    : `Showing ${page * pageSize + 1}–${page * pageSize + rows.length}${pagination.hasMore ? "+" : ""} complaints`}
              </p>
            ) : (
              <label className="inline-flex items-center gap-2 text-sm text-slate-600">
                Show
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(0);
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm font-medium text-slate-800"
                >
                  {PAGE_SIZE_OPTIONS.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
                per page
              </label>
            )}

            <div className="flex flex-wrap items-center justify-center gap-1 sm:justify-end">
              <button
                type="button"
                disabled={page <= 0 || loading}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-40"
                aria-label="Previous page"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              {pageWindow.map((item, i) =>
                item === "…" ? (
                  <span key={`ellipsis-${i}`} className="px-1 text-slate-400">
                    …
                  </span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    disabled={loading}
                    onClick={() => setPage(item)}
                    className={`inline-flex h-9 min-w-9 items-center justify-center rounded-lg px-2 text-sm font-semibold ${
                      item === page
                        ? "bg-violet-600 text-white shadow-sm"
                        : "border border-slate-200 bg-white text-slate-700 hover:bg-violet-50"
                    }`}
                  >
                    {item + 1}
                  </button>
                ),
              )}
              <button
                type="button"
                disabled={!pagination.hasMore || loading}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-40"
                aria-label="Next page"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
      {followupModals}
      <ServiceRecordAssignEngineerModal
        open={Boolean(assignRecord)}
        record={assignRecord}
        assignFormVariant={
          assignRecord?._assignAssignedToOnly ||
          String(assignRecord?.status || "").trim().toUpperCase() === "COMPLETED"
            ? ASSIGN_FORM_ASSIGNED_TO_ONLY
            : segment === "open-completions" &&
                !openCompletionsUsesInstallationAssignForm(openCompletionsBucket)
              ? ASSIGN_FORM_ASSIGNED_TO_ONLY
              : segment === "open-completions"
                ? assignFormVariantForServiceRecord(assignRecord)
                : segment === "open-installation" &&
                    normalizeOpenInstallationBucket(openInstallationBucket) ===
                      "delivered_pending"
                  ? ASSIGN_FORM_OPEN_INSTALLATION_DELIVERED
                  : assignFormVariantForServiceRecord(assignRecord)
        }
        onClose={() => setAssignRecord(null)}
        onAssigned={(patch) => {
          if (!assignRecord) return;
          handleOpenInstallationRowPatch({ ...assignRecord, ...patch });
          if (assignRecord.service_id) {
            handleOpenCompletionsRowPatch(assignRecord.service_id, patch);
          }
        }}
      />
      <RegisteredProductServiceHistoryModal
        open={Boolean(serviceHistorySerial)}
        serialNumber={serviceHistorySerial}
        dashboardBase={dashboardBase}
        onClose={() => setServiceHistorySerial(null)}
      />
      {segment === "total-registered" ? <Toaster position="top-right" /> : null}
      {warrantyRowModal?.type === "install" && warrantyRowModal.serial ? (
        <WarrantyInstallRequestModal
          serialNumber={warrantyRowModal.serial}
          hideAssignToUser={segment === "total-registered"}
          onClose={() => setWarrantyRowModal(null)}
          onSuccess={() => setWarrantyRowModal(null)}
        />
      ) : null}
      {warrantyRowModal?.type === "complaint" && warrantyRowModal.serial ? (
        <WarrantyComplaintModal
          serialNumber={warrantyRowModal.serial}
          hideAssignToUser={
            segment === "total-registered" || segment === "open-completions"
          }
          hideAttachments={segment === "total-registered"}
          showInstallationAddress={
            segment === "total-registered" || segment === "open-completions"
          }
          installationAddress={warrantyRowModal.installationAddress}
          sitePerson={warrantyRowModal.sitePerson}
          siteContact={warrantyRowModal.siteContact}
          showRelocateAddress={
            segment === "total-registered" || segment === "open-completions"
          }
          onClose={() => setWarrantyRowModal(null)}
          onSuccess={() => {
            setWarrantyRowModal(null);
            if (segment === "total-registered") {
              void fetchRows();
            } else if (segment === "open-completions") {
              void fetchRows();
              void fetchOpenCompletionsKpis();
              void fetchOpenCompletionsCount();
            }
          }}
        />
      ) : null}
      {warrantyRowModal?.type === "edit" && warrantyRowModal.serial ? (
        <WarrantyProductEditModal
          serialNumber={warrantyRowModal.serial}
          onClose={() => setWarrantyRowModal(null)}
          onSuccess={() => setWarrantyRowModal(null)}
        />
      ) : null}
    </div>
  );
}
