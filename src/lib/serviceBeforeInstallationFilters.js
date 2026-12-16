import { LEADS_HUB_RANGE_OPTIONS, resolveLeadsHubRange } from "@/lib/leadsManageHubRange";
import { normalizeIncompleteServiceReportsBucket } from "@/lib/incompleteServiceReportsHub";

export const SBI_RANGE_SELECT = { id: "select", label: "Select" };

export const EMPTY_SBI_FILTERS = {
  search: "",
  /** open-installation: exact service_records.service_id */
  serviceId: "",
  /** total-registered: exact customers.customer_id (numeric) */
  customerId: "",
  model: "",
  state: "",
  serial: "",
  from: "",
  to: "",
  itemType: "",
  assignedTo: "",
  serviceStatus: "",
  salesPerson: "",
  serviceEngineer: "",
  thirdPartyEngineer: "",
  /** open-installation: internal + third-party / completed-by engineer */
  instCompletedBy: "",
  /** open-installation: order booking / dispatch coordinator */
  assignedBy: "",
  /** open-installation: warranty registration creator */
  registeredBy: "",
  /** total-registered KPI: "" | "pending" | "completed" */
  registeredInstallation: "",
  /** open-installation KPI: "" | "delivered_pending" | "overdue_delayed" | "delivery_pending" | "installation_planned" | "completed" | "feedback_collected" */
  openInstallationBucket: "",
  /** open-completions KPI card bucket */
  openCompletionsBucket: "",
  /** incomplete-service-reports KPI card bucket */
  incompleteServiceReportsBucket: "",
  /** active-warranty KPI card bucket */
  warrantyBucket: "",
  /** active-amc KPI card bucket */
  amcBucket: "",
  /** open-installation list: "" | "registered" | "not_registered" */
  warrantyRegistration: "",
  /** open-installation list: "" | "delivered" | "not_delivered" */
  orderDeliveryStatus: "",
  /** Removed from Open Installation UI — always empty. */
  dispatchStatus: "",
  /** machine-followup KPI: "" | "1" — customers with no follow-up in 15+ days */
  machineFollowupStaleOnly: "",
  range: SBI_RANGE_SELECT.id,
};

function normalizeMachineFollowupStaleOnly(raw) {
  const v = String(raw ?? "")
    .trim()
    .toLowerCase();
  if (v === "1" || v === "true" || v === "yes" || v === "on") return "1";
  return "";
}

function normalizeRegisteredInstallation(raw) {
  const v = String(raw ?? "")
    .trim()
    .toLowerCase();
  if (v === "pending" || v === "completed") return v;
  return "";
}

/** Hub header period dropdown */
export const SBI_HUB_PERIOD_OPTIONS = [SBI_RANGE_SELECT, ...LEADS_HUB_RANGE_OPTIONS];

/** Detail list filters — period + optional all-time */
export const SBI_PERIOD_OPTIONS = [
  SBI_RANGE_SELECT,
  { id: "all", label: "All time" },
  ...LEADS_HUB_RANGE_OPTIONS,
];

/** Apply hub period preset to filter draft (sets from/to for API). */
export function sbiFiltersWithRange(rangeKey, base = EMPTY_SBI_FILTERS, custom = {}) {
  const range = String(rangeKey || SBI_RANGE_SELECT.id).trim().toLowerCase();
  if (range === SBI_RANGE_SELECT.id) {
    return { ...base, range: SBI_RANGE_SELECT.id, from: "", to: "" };
  }
  if (!range || range === "all") {
    return { ...base, range: "all", from: "", to: "" };
  }
  if (range === "custom") {
    const from = String(custom.from ?? base.from ?? "").trim();
    const to = String(custom.to ?? base.to ?? "").trim();
    return { ...base, range: "custom", from, to };
  }
  const resolved = resolveLeadsHubRange(range, custom);
  return { ...base, range, from: resolved.from, to: resolved.to };
}

export function defaultSbiSelectFilters() {
  return sbiFiltersWithRange(SBI_RANGE_SELECT.id);
}

/** Preset: Current Month (till today). */
export function defaultSbiMonthFilters() {
  return sbiFiltersWithRange("month");
}

export function parseSbiFilters(input) {
  const src = input || {};
  const customerIdRaw = String(src.customerId ?? src.customer_id ?? "").trim();
  const customerId = /^\d+$/.test(customerIdRaw) ? customerIdRaw : "";

  return {
    search: String(src.search ?? src.q ?? "").trim(),
    serviceId: String(src.serviceId ?? src.service_id ?? "").trim(),
    customerId,
    model: String(src.model ?? "").trim(),
    state: String(src.state ?? "").trim(),
    serial: String(src.serial ?? "").trim(),
    from: String(src.from ?? "").trim(),
    to: String(src.to ?? "").trim(),
    itemType: normalizeOrderItemType(src.itemType ?? src.item_type),
    assignedTo: String(src.assignedTo ?? src.assigned_to ?? "").trim(),
    serviceStatus: String(src.serviceStatus ?? src.service_status ?? "").trim(),
    salesPerson: String(src.salesPerson ?? src.sales_person ?? "").trim(),
    serviceEngineer: String(src.serviceEngineer ?? src.service_engineer ?? "").trim(),
    thirdPartyEngineer: String(src.thirdPartyEngineer ?? src.third_party_engineer ?? "").trim(),
    instCompletedBy: String(
      src.instCompletedBy ?? src.inst_completed_by ?? src.installationCompletedBy ?? "",
    ).trim(),
    assignedBy: String(src.assignedBy ?? src.assigned_by ?? "").trim(),
    registeredBy: String(src.registeredBy ?? src.registered_by ?? "").trim(),
    registeredInstallation: normalizeRegisteredInstallation(
      src.registeredInstallation ?? src.registered_installation,
    ),
    openInstallationBucket: normalizeOpenInstallationBucket(
      src.openInstallationBucket ?? src.open_installation_bucket,
    ),
    openCompletionsBucket: normalizeOpenCompletionsBucket(
      src.openCompletionsBucket ?? src.open_completions_bucket,
    ),
    incompleteServiceReportsBucket: normalizeIncompleteServiceReportsBucket(
      src.incompleteServiceReportsBucket ?? src.incomplete_service_reports_bucket,
    ),
    warrantyBucket: normalizeWarrantyBucket(src.warrantyBucket ?? src.warranty_bucket),
    amcBucket: normalizeAmcBucket(src.amcBucket ?? src.amc_bucket),
    warrantyRegistration: normalizeWarrantyRegistration(
      src.warrantyRegistration ?? src.warranty_registration ?? src.registration,
    ),
    orderDeliveryStatus: normalizeOrderDeliveryStatus(
      src.orderDeliveryStatus ?? src.order_delivery_status,
    ),
    dispatchStatus: "",
    machineFollowupStaleOnly: normalizeMachineFollowupStaleOnly(
      src.machineFollowupStaleOnly ??
        src.machine_followup_stale_only ??
        src.mfNoFollowup15d ??
        src.mf_no_followup_15d,
    ),
  };
}

/** Parse SBI filters from URLSearchParams (API routes). */
export function parseSbiFiltersFromSearchParams(searchParams) {
  return parseSbiFilters({
    search: searchParams.get("search"),
    q: searchParams.get("q"),
    serviceId: searchParams.get("serviceId") ?? searchParams.get("service_id"),
    customerId: searchParams.get("customerId") ?? searchParams.get("customer_id"),
    model: searchParams.get("model"),
    state: searchParams.get("state"),
    serial: searchParams.get("serial"),
    from: searchParams.get("from"),
    to: searchParams.get("to"),
    itemType: searchParams.get("itemType") ?? searchParams.get("item_type"),
    assignedTo: searchParams.get("assignedTo") ?? searchParams.get("assigned_to"),
    serviceStatus: searchParams.get("serviceStatus") ?? searchParams.get("service_status"),
    salesPerson: searchParams.get("salesPerson") ?? searchParams.get("sales_person"),
    serviceEngineer: searchParams.get("serviceEngineer") ?? searchParams.get("service_engineer"),
    thirdPartyEngineer:
      searchParams.get("thirdPartyEngineer") ?? searchParams.get("third_party_engineer"),
    instCompletedBy:
      searchParams.get("instCompletedBy") ??
      searchParams.get("inst_completed_by") ??
      searchParams.get("installationCompletedBy"),
    registeredInstallation:
      searchParams.get("registeredInstallation") ?? searchParams.get("registered_installation"),
    openInstallationBucket:
      searchParams.get("openInstallationBucket") ?? searchParams.get("open_installation_bucket"),
    openCompletionsBucket:
      searchParams.get("openCompletionsBucket") ?? searchParams.get("open_completions_bucket"),
    incompleteServiceReportsBucket:
      searchParams.get("incompleteServiceReportsBucket") ??
      searchParams.get("incomplete_service_reports_bucket"),
    warrantyBucket: searchParams.get("warrantyBucket") ?? searchParams.get("warranty_bucket"),
    amcBucket: searchParams.get("amcBucket") ?? searchParams.get("amc_bucket"),
    warrantyRegistration:
      searchParams.get("warrantyRegistration") ??
      searchParams.get("warranty_registration") ??
      searchParams.get("registration"),
    orderDeliveryStatus:
      searchParams.get("orderDeliveryStatus") ?? searchParams.get("order_delivery_status"),
    dispatchStatus: "",
    assignedBy: searchParams.get("assignedBy") ?? searchParams.get("assigned_by"),
    registeredBy: searchParams.get("registeredBy") ?? searchParams.get("registered_by"),
    mfNoFollowup15d:
      searchParams.get("mf_no_followup_15d") ?? searchParams.get("machineFollowupStaleOnly"),
  });
}

function normalizeOrderDeliveryStatus(raw) {
  const v = String(raw ?? "")
    .trim()
    .toLowerCase();
  if (v === "delivered") return "delivered";
  if (v === "not_delivered" || v === "not-delivered" || v === "pending") {
    return "not_delivered";
  }
  return "";
}

function normalizeWarrantyRegistration(raw) {
  const v = String(raw ?? "")
    .trim()
    .toLowerCase();
  if (v === "registered" || v === "yes" || v === "1") return "registered";
  if (v === "not_registered" || v === "unregistered" || v === "no" || v === "0") {
    return "not_registered";
  }
  return "";
}

export function normalizeAmcBucket(raw) {
  const v = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/-/g, "_");
  if (v === "expiring30" || v === "expiring_30_days") return "expiring_30";
  if (v === "active" || v === "expiring_30" || v === "expired") return v;
  return "";
}

export function normalizeWarrantyBucket(raw) {
  const v = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/-/g, "_");
  if (v === "expiring30" || v === "expiring_30_days") return "expiring_30";
  if (v === "active" || v === "expiring_30" || v === "expired") return v;
  return "";
}

export function normalizeOpenCompletionsBucket(raw) {
  const v = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/-/g, "_");
  const allowed = new Set([
    "total_registered",
    "pending",
    "planned",
    "completed",
    "pending_by_customer",
    "pending_for_spares",
    "pending_over_48h_no_plan",
    "google_feedback",
    "feedback_collected",
  ]);
  if (v === "feedback_collected") return "google_feedback";
  if (allowed.has(v)) return v;
  return "";
}

export function normalizeOpenInstallationBucket(raw) {
  const v = String(raw ?? "")
    .trim()
    .toLowerCase();
  if (
    v === "delivered_pending" ||
    v === "overdue_delayed" ||
    v === "delivery_pending" ||
    v === "installation_planned" ||
    v === "completed" ||
    v === "feedback_collected" ||
    v === "no_feedback"
  ) {
    if (v === "no_feedback") return "feedback_collected";
    return v;
  }
  return "";
}

function normalizeOrderItemType(raw) {
  const v = String(raw ?? "")
    .trim()
    .toLowerCase();
  if (v === "products" || v === "product") return "products";
  if (v === "spares" || v === "spare") return "spares";
  return "";
}

/** Open Installation list/KPI — products only (no spares). */
export function forceOpenInstallationProductsOnly(filters) {
  const f = parseSbiFilters(filters);
  if (f.itemType === "products") return f;
  return { ...f, itemType: "products" };
}

/** KPI strip + breakdown — same filters as list but never scoped to one bucket card. */
export function sbiFiltersForOpenInstallationKpi(filters) {
  const f = forceOpenInstallationProductsOnly(filters);
  return { ...f, openInstallationBucket: "" };
}

export function hasActiveSbiFilters(filters) {
  const f = parseSbiFilters(filters);
  return Object.values(f).some(Boolean);
}

export function sbiFiltersToQueryString(filters) {
  const f = parseSbiFilters(filters);
  const p = new URLSearchParams();
  for (const [key, val] of Object.entries(f)) {
    if (val) p.set(key, val);
  }
  const s = p.toString();
  return s ? `?${s}` : "";
}

/** Active Customer ID filter for the explicit total-registered field only. */
export function effectiveTotalRegisteredCustomerId(filters) {
  const f = parseSbiFilters(filters);
  return f.customerId;
}

/** Total Registered list — search, reg. date range, customer ID, serial, model, state. */
export function normalizeTotalRegisteredFilters(draft) {
  const f = parseSbiFilters(draft || {});
  return {
    ...defaultSbiSelectFilters(),
    search: f.search,
    from: f.from,
    to: f.to,
    customerId: f.customerId,
    model: f.model,
    serial: f.serial,
    state: f.state,
    registeredInstallation: f.registeredInstallation,
  };
}
