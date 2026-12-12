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
export const INCOMPLETE_SERVICE_REPORTS_DETAIL_API =
  "/api/service-before-installation/incomplete-service-reports/detail";

export const INCOMPLETE_SERVICE_REPORTS_BUCKET_STORAGE_KEY =
  "sbi_incomplete_service_reports_bucket";

export const INCOMPLETE_SERVICE_REPORTS_BUCKET_NO_FOLLOWUP = "no_followup_by_engineer";
export const INCOMPLETE_SERVICE_REPORTS_BUCKET_PLANNED =
  "planned_installation_and_complaint";

export const INCOMPLETE_SERVICE_REPORTS_BUCKETS = [
  INCOMPLETE_SERVICE_REPORTS_BUCKET_NO_FOLLOWUP,
  "reschedule_requests",
  "not_completed",
  "accepted_request",
  "pending_for_spares",
];

export const INCOMPLETE_SERVICE_REPORTS_HUB_KPI_CARDS = [
  {
    id: "isr-planned-install-complaint",
    field: "planned_installation_and_complaint",
    title: "Installation complaints planned to service_engineer",
    subtitle: "Installation & complaint with PLANNED status",
    countCaption: "Installation complaints planned to service_engineer",
    accent: "from-violet-500 to-indigo-600",
    surface:
      "bg-white/90 backdrop-blur-xl border-violet-200/45 shadow-[0_8px_30px_-8px_rgba(139,92,246,0.28)]",
    glow: "bg-violet-400/25",
    iconSurface: "bg-gradient-to-br from-violet-500 to-indigo-600",
    chartColor: "#8b5cf6",
  },
  {
    id: "isr-no-followup-engineer",
    field: "no_followup_by_engineer",
    title: "No follow-up by engineer",
    subtitle: "Not completed · no installation report · planned date with no accept/reschedule",
    countCaption: "Incomplete, no installation_reports row, no engineer update on planned date",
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
  INCOMPLETE_SERVICE_REPORTS_HUB_KPI_CARDS.filter((c) => !c.displayOnly).map((c) => [
    c.field,
    c.id,
  ]),
);

export function normalizeIncompleteServiceReportsBucket(raw) {
  const v = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/-/g, "_");
  if (v === "followup_by_service_engineer") return INCOMPLETE_SERVICE_REPORTS_BUCKET_NO_FOLLOWUP;
  if (
    v === "planned_installation_and_complaint" ||
    v === "planned_install_complaint" ||
    v === "planned_installation_complaint"
  ) {
    return INCOMPLETE_SERVICE_REPORTS_BUCKET_PLANNED;
  }
  if (INCOMPLETE_SERVICE_REPORTS_BUCKETS.includes(v)) return v;
  if (v === "all" || v === "total") return INCOMPLETE_SERVICE_REPORTS_BUCKET_NO_FOLLOWUP;
  return "";
}

export function incompleteServiceReportsKpiCardIdFromFilter(bucket) {
  const v =
    normalizeIncompleteServiceReportsBucket(bucket) || INCOMPLETE_SERVICE_REPORTS_BUCKET_NO_FOLLOWUP;
  return BUCKET_TO_CARD_ID[v] || "isr-no-followup-engineer";
}

export function incompleteServiceReportsBucketFromKpiCardId(cardId) {
  return CARD_ID_TO_BUCKET[String(cardId || "").trim()] || "";
}

export function incompleteServiceReportsBucketRecordCount(bucket, breakdown = {}) {
  const key =
    normalizeIncompleteServiceReportsBucket(bucket) || INCOMPLETE_SERVICE_REPORTS_BUCKET_NO_FOLLOWUP;
  const n = Number(breakdown[key]);
  return Number.isFinite(n) ? n : 0;
}

export function incompleteServiceReportsBucketIsNoFollowup(bucket) {
  return (
    normalizeIncompleteServiceReportsBucket(bucket) === INCOMPLETE_SERVICE_REPORTS_BUCKET_NO_FOLLOWUP
  );
}

export function incompleteServiceReportsBucketIsPlannedInstallationAndComplaint(bucket) {
  return (
    normalizeIncompleteServiceReportsBucket(bucket) ===
    INCOMPLETE_SERVICE_REPORTS_BUCKET_PLANNED
  );
}

export function incompleteServiceReportsShowsChecklistColumn(bucket) {
  return normalizeIncompleteServiceReportsBucket(bucket) === "pending_for_spares";
}

export function incompleteServiceReportsShowsRescheduleApprovalColumn(bucket) {
  return normalizeIncompleteServiceReportsBucket(bucket) === "reschedule_requests";
}

/** Reschedule tab uses Reschedule column only — hide visit service date. */
export function incompleteServiceReportsShowsServiceDateColumn(bucket) {
  return normalizeIncompleteServiceReportsBucket(bucket) !== "reschedule_requests";
}

export function incompleteServiceReportsTableColumnCount(bucket) {
  let cols = 13;
  if (!incompleteServiceReportsShowsServiceDateColumn(bucket)) cols -= 1;
  if (incompleteServiceReportsShowsChecklistColumn(bucket)) cols += 1;
  if (incompleteServiceReportsShowsRescheduleApprovalColumn(bucket)) cols += 1;
  return cols;
}

function normIsrStatusText(raw) {
  return String(raw ?? "")
    .trim()
    .toUpperCase()
    .replace(/_/g, " ");
}

/** Approve column: Pending | Approved | Rejected (`reschedule_approval_status`). */
export function incompleteServiceReportsRescheduleApprovalLabel(row = {}) {
  const saved = String(row.reschedule_approval_status ?? "")
    .trim()
    .toLowerCase();
  if (saved === "approved") return "Approved";
  if (saved === "rejected") return "Rejected";

  const eng = normIsrStatusText(row.engineer_status);
  const pend = normIsrStatusText(row.pending_status);
  const note = String(row.status_note ?? "").toLowerCase();
  if (eng === "RESCHEDULE REJECTED" || pend === "RESCHEDULE REJECTED") {
    return "Rejected";
  }
  if (
    (eng === "ACCEPTED REQUEST" || pend === "ACCEPTED REQUEST") &&
    note.includes("reschedule approved")
  ) {
    return "Approved";
  }
  if (String(row.latest_bucket || "").trim() === "reschedule_requests") {
    return "Pending";
  }
  return "";
}

/** Tick marks saved in `incomplete_service_reports.checklist` (shown as Spares column). */
export function parseIncompleteServiceReportSparesList(raw) {
  const s = String(raw ?? "").trim();
  if (!s) return [];
  if (s.startsWith("[")) {
    try {
      const parsed = JSON.parse(s);
      if (Array.isArray(parsed)) {
        return parsed.map((x) => String(x ?? "").trim()).filter(Boolean);
      }
    } catch {
      /* fall through */
    }
  }
  return s
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}