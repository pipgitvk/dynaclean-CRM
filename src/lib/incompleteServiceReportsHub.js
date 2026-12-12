/**
 * Incomplete service reports segment — hub + detail KPI cards.
 * Data table: `incomplete_service_reports`.
 */

export const INCOMPLETE_SERVICE_REPORTS_KPI_API =
  "/api/service-before-installation/incomplete-service-reports/kpi";
export const INCOMPLETE_SERVICE_REPORTS_LIST_API =
  "/api/service-before-installation/incomplete-service-reports/list";
export const INCOMPLETE_SERVICE_REPORTS_COUNT_API =
  "/api/service-before-installation/incomplete-service-reports/count";
export const INCOMPLETE_SERVICE_REPORTS_RESCHEDULE_DECISION_API =
  "/api/service-before-installation/incomplete-service-reports/reschedule-decision";

export const INCOMPLETE_SERVICE_REPORTS_BUCKET_STORAGE_KEY =
  "sbi_incomplete_service_reports_bucket";

export const INCOMPLETE_SERVICE_REPORTS_BUCKETS = [
  "followup_by_service_engineer",
  "reschedule_requests",
  "not_completed",
  "accepted_request",
  "pending_for_spares",
];

export const INCOMPLETE_SERVICE_REPORTS_HUB_KPI_CARDS = [
  {
    id: "isr-followup-engineer",
    field: "followup_by_service_engineer",
    title: "Follow-up by Service Engineer",
    subtitle: "Engineer marked follow-up on incomplete report",
    countCaption: "Reports with service engineer follow-up",
    accent: "from-cyan-500 to-blue-600",
    surface:
      "bg-white/90 backdrop-blur-xl border-cyan-200/45 shadow-[0_8px_30px_-8px_rgba(6,182,212,0.28)]",
    glow: "bg-cyan-400/25",
    iconSurface: "bg-gradient-to-br from-cyan-500 to-blue-600",
    chartColor: "#06b6d4",
  },
  {
    id: "isr-reschedule",
    field: "reschedule_requests",
    title: "Reschedule Requests",
    subtitle: "Reschedule pending approval",
    countCaption: "Reschedule request cases",
    accent: "from-violet-500 to-indigo-600",
    surface:
      "bg-white/90 backdrop-blur-xl border-violet-200/45 shadow-[0_8px_30px_-8px_rgba(139,92,246,0.28)]",
    glow: "bg-violet-400/25",
    iconSurface: "bg-gradient-to-br from-violet-500 to-indigo-600",
    chartColor: "#8b5cf6",
  },
  {
    id: "isr-not-completed",
    field: "not_completed",
    title: "Not Completed",
    subtitle: "Service not marked completed",
    countCaption: "Incomplete service records",
    accent: "from-rose-500 to-red-600",
    surface:
      "bg-white/80 backdrop-blur-xl border-rose-200/40 shadow-[0_8px_30px_-8px_rgba(244,63,94,0.35)]",
    glow: "bg-rose-400/25",
    iconSurface: "bg-gradient-to-br from-rose-500 to-red-600",
    chartColor: "#e11d48",
  },
  {
    id: "isr-accepted",
    field: "accepted_request",
    title: "Accepted Request",
    subtitle: "Engineer accepted the visit",
    countCaption: "Accepted request cases",
    accent: "from-emerald-500 to-teal-600",
    surface:
      "bg-white/80 backdrop-blur-xl border-emerald-200/40 shadow-[0_8px_30px_-8px_rgba(16,185,129,0.3)]",
    glow: "bg-emerald-400/25",
    iconSurface: "bg-gradient-to-br from-emerald-500 to-teal-600",
    chartColor: "#10b981",
  },
  {
    id: "isr-pending-spares",
    field: "pending_for_spares",
    title: "Pending for Spares",
    subtitle: "Waiting on spare parts",
    countCaption: "Requires spares / pending for spares",
    accent: "from-amber-500 to-orange-600",
    surface:
      "bg-white/80 backdrop-blur-xl border-amber-200/40 shadow-[0_8px_30px_-8px_rgba(245,158,11,0.35)]",
    glow: "bg-amber-400/25",
    iconSurface: "bg-gradient-to-br from-amber-500 to-orange-600",
    chartColor: "#f59e0b",
  },
];

const CARD_ID_TO_BUCKET = Object.fromEntries(
  INCOMPLETE_SERVICE_REPORTS_HUB_KPI_CARDS.map((c) => [c.id, c.field]),
);

const BUCKET_TO_CARD_ID = Object.fromEntries(
  INCOMPLETE_SERVICE_REPORTS_HUB_KPI_CARDS.map((c) => [c.field, c.id]),
);

export function normalizeIncompleteServiceReportsBucket(raw) {
  const v = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/-/g, "_");
  if (INCOMPLETE_SERVICE_REPORTS_BUCKETS.includes(v)) return v;
  if (v === "all" || v === "total") return "not_completed";
  return "";
}

export function incompleteServiceReportsKpiCardIdFromFilter(bucket) {
  const v = normalizeIncompleteServiceReportsBucket(bucket) || "not_completed";
  return BUCKET_TO_CARD_ID[v] || "isr-not-completed";
}

export function incompleteServiceReportsBucketFromKpiCardId(cardId) {
  return CARD_ID_TO_BUCKET[String(cardId || "").trim()] || "";
}

export function incompleteServiceReportsBucketRecordCount(bucket, breakdown = {}) {
  const key = normalizeIncompleteServiceReportsBucket(bucket) || "not_completed";
  const n = Number(breakdown[key]);
  return Number.isFinite(n) ? n : 0;
}