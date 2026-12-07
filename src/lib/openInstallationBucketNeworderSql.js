import {
  NO_ACTUALLY_DELIVERED_SQL,
  NO_DELIVERY_PENDING_AFTER_DISPATCH_SQL,
  NO_TEMP_DISPATCH_SERIAL_SQL,
} from "@/lib/openInstallationKpiSql";
import { NO_OVERDUE_DELAYED_INSTALLATION_SQL } from "@/lib/openInstallationOverdueDelayedSql";

/**
 * Narrow {@code neworder} before dispatch/service aggregates when a KPI bucket is active.
 * Google-feedback YES is NOT applied here — only the dedicated Google Feedback card API
 * may filter google_feedback_collected = yes.
 */
export function buildNeworderOpenInstallationBucketWhereSql(openInstallationBucket) {
  const b = String(openInstallationBucket || "").trim().toLowerCase();
  if (!b) return "";

  if (b === "delivery_pending") {
    return `AND ${NO_DELIVERY_PENDING_AFTER_DISPATCH_SQL}`;
  }
  if (b === "delivered_pending") {
    return `AND COALESCE(no.installation_status, 0) = 0 AND (${NO_ACTUALLY_DELIVERED_SQL}) AND ${NO_TEMP_DISPATCH_SERIAL_SQL}`;
  }
  if (b === "overdue_delayed") {
    return `AND ${NO_OVERDUE_DELAYED_INSTALLATION_SQL}`;
  }
  if (b === "installation_planned") {
    // Quote list resolved from PLANNED INSTALLATION service_records (see quote prefilter).
    return "";
  }
  if (b === "completed") {
    // Quote set comes from INSTALLATION COMPLETED service_records join/prefilter.
    return "";
  }
  return "";
}