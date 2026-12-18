import { getDbConnection } from "@/lib/db";
import {
  attachExpensesToServiceRows,
  countExpensePendingApproval,
  fetchExpensesByServiceIds,
  limitExpenseRowsToServiceEngineers,
} from "@/lib/fetchExpenseDashboardRows";
import {
  UTF8_COLLATE,
  sqlTrimCollateEqColumns,
  sqlTrimUtf8Eq,
  sqlTrimUtf8EqColumns,
  sqlUtf8HasText,
  sqlUtf8TrimExpr,
} from "@/lib/sqlUtf8Compare";
import {
  buildOpenInstallationKpiInnerQuery,
  buildUpcomingInstallationsQuery,
  dispatchTypeJoin,
  resolveUpcomingInstallationType,
  upcomingInstallationQuoteKeyParams,
} from "@/lib/upcomingInstallationsQuery";
import { buildNeworderOpenInstallationBucketWhereSql } from "@/lib/openInstallationBucketNeworderSql";
import { buildOpenCompletionsBucketWhereSql } from "@/lib/openCompletionsBucketSql";
import { activeWarrantyBucketBaseSql } from "@/lib/activeWarrantyBucketSql";
import {
  ACTIVE_AMC_SQL,
  AMC_EXPIRING_30_DAYS_SQL,
  activeAmcBucketBaseSql,
  DUE_AMC_SQL,
  EXPIRED_AMC_SQL,
} from "@/lib/activeAmcSql";
import { ensureServiceReportStepsTable } from "@/lib/ensureServiceReportStepsTable";
import { ensureServiceQuickReportsTable } from "@/lib/ensureServiceQuickReportsTable";
import { ensureServiceVideoTable } from "@/lib/ensureServiceVideoTable";
import { ensureServiceRecordsCreatedByColumn } from "@/lib/ensureServiceRecordsCreatedByColumn";
import { ensureWarrantyProductRelocateAddressColumn } from "@/lib/ensureWarrantyProductRelocateAddressColumn";
import {
  dispatchSerialEligibleForInstallation,
  pendingNeworderPredicates,
} from "@/lib/upcomingInstallationOrderEligibility";
import { isServiceBeforeInstallationSegment } from "@/lib/serviceBeforeInstallationHub";
import {
  effectiveTotalRegisteredCustomerId,
  forceOpenInstallationProductsOnly,
  normalizeOpenCompletionsBucket,
  parseSbiFilters,
  sbiFiltersForOpenInstallationKpi,
} from "@/lib/serviceBeforeInstallationFilters";
import {
  buildAmcFilterSql,
  buildServiceRecordFilterSql,
  buildUpcomingInstallationListFilterSql,
  buildWpFilterSql,
  resolveCustomerIdWpMatchKeys,
} from "@/lib/serviceBeforeInstallationFilterSql";
import {
  enrichOrderDeliveryAddress,
  enrichOpenInstallationRowsWithWarrantySiteContact,
  enrichWarrantyRowsRelocationHistory,
  enrichTotalRegisteredRows,
  fetchSimpleWarrantyProductPage,
  fetchTotalRegisteredBasePage,
} from "@/lib/serviceBeforeInstallationWpList";
import {
  NO_DELIVERED_INSTALLATION_PENDING_SQL,
  U_DELIVERED_INSTALLATION_PENDING_SQL,
  U_DELIVERY_PENDING_AFTER_DISPATCH_SQL,
  U_OPEN_INSTALLATION_MARKED_COMPLETE_SQL,
  U_INSTALLATION_PLANNED_SQL,
  U_NO_FEEDBACK_COLLECTED_SQL,
  SQL_SERVICE_RECORD_INSTALLATION_PLANNED,
  SQL_SERVICE_RECORD_INSTALLATION_PLANNED_LINE,
  SQL_SERVICE_RECORD_INSTALLATION_PENDING,
  sqlDispatchSerialIsTemp,
  openInstallationBucketRecordCount,
} from "@/lib/openInstallationKpiSql";
import {
  INSTALLED_AFTER_REGISTERED_SQL,
  INSTALLATION_PENDING_AFTER_REGISTERED_SQL,
} from "@/lib/serviceBeforeInstallationWpExpressions";
import { enrichOpenInstallationRowsWithServices } from "@/lib/openInstallationServiceEnrich";
import { openInstallationRowHasDeliveredPendingWork } from "@/lib/openInstallationEffectiveServiceStatus";
import { mergeOpenInstallationParallelEnrichment } from "@/lib/openInstallationListEnrich";
import { enrichRowsWithLastMachineFollowup } from "@/lib/enrichSbiLastFollowup";
import { fetchMachineFollowupPage } from "@/lib/machineFollowupQueries";
import {
  OVERDUE_DELAYED_INSTALLATION_DAYS,
  OVERDUE_DELAYED_QUOTE_SCAN_LIMIT,
  filterOrdersWithoutPostDeliveryFollowup,
} from "@/lib/openInstallationOverdueDelayedSql";

export { OVERDUE_DELAYED_INSTALLATION_DAYS };

const OVERDUE_NO_FOLLOWUP_KEYS_CACHE = new Map();
const OVERDUE_NO_FOLLOWUP_KEYS_INFLIGHT = new Map();
const OVERDUE_NO_FOLLOWUP_KEYS_TTL_MS = 45_000;

const PLANNED_QUOTE_KEYS_CACHE = new Map();
const PLANNED_QUOTE_KEYS_INFLIGHT = new Map();
const PLANNED_QUOTE_KEYS_TTL_MS = 60_000;
const PLANNED_SR_SERIAL_LIMIT = 8000;
const PLANNED_DISPATCH_SERIAL_CHUNK = 200;
let pendingSrQuoteKeysCache = { at: 0, keys: null };
let pendingSrQuoteKeysInflight = null;

const HUB_COUNTS_CACHE = new Map();
const HUB_COUNTS_INFLIGHT = new Map();
const HUB_COUNTS_TTL_MS = 120_000;
const HUB_COUNTS_STALE_MS = 10 * 60_000;
const OPEN_INSTALLATION_KPI_CACHE = new Map();
const OPEN_INSTALLATION_KPI_INFLIGHT = new Map();
const OPEN_INSTALLATION_KPI_TTL_MS = 90_000;
/** Bump when count semantics change so stale under-counts (e.g. forced products) are dropped. */
const OPEN_INSTALLATION_KPI_CACHE_VER = "v39-delivered-pending-sr";

/** Drop list/KPI caches after SR status or report changes (remove-report / revert). */
export function invalidateOpenInstallationListCaches() {
  OPEN_INSTALLATION_KPI_CACHE.clear();
  OPEN_INSTALLATION_KPI_INFLIGHT.clear();
  PLANNED_QUOTE_KEYS_CACHE.clear();
  PLANNED_QUOTE_KEYS_INFLIGHT.clear();
  OVERDUE_NO_FOLLOWUP_KEYS_CACHE.clear();
  OVERDUE_NO_FOLLOWUP_KEYS_INFLIGHT.clear();
  HUB_COUNTS_CACHE.clear();
  HUB_COUNTS_INFLIGHT.clear();
  pendingSrQuoteKeysCache = { at: 0, keys: null };
  pendingSrQuoteKeysInflight = null;
  mixedPendingQuoteKeysCache = { at: 0, keys: null };
  mixedPendingQuoteKeysInflight = null;
  completedQuoteKeysCache = { at: 0, keys: null };
  completedQuoteKeysInflight = null;
}

const DELIVERED_ON_SQL = `(
  no.delivered_on IS NOT NULL
  AND TRIM(CAST(no.delivered_on AS CHAR)) NOT IN ('', '0000-00-00', '0000-00-00 00:00:00')
  AND no.delivered_on > '1970-01-01'
)`;

function openInstallationNeedsFullListShape(filters) {
  const f = parseSbiFilters(filters);
  return Boolean(
    f.serviceEngineer ||
      f.thirdPartyEngineer ||
      f.orderDeliveryStatus ||
      f.assignedBy ||
      f.registeredBy ||
      f.serviceStatus,
  );
}

/** Search / reg status / model etc. apply on neworder fast path via appendOpenInstallationNeworderExtraFilters. */
function openInstallationKpiNeedsFullBreakdown(filters) {
  return openInstallationNeedsFullListShape(filters);
}

function sqlQuoteHasAnyWarrantyRegistration(quoteNoColumn) {
  return `EXISTS (
    SELECT 1
    FROM dispatch d_wr
    INNER JOIN warranty_products wp_wr
      ON ${sqlTrimUtf8EqColumns("wp_wr.serial_number", "d_wr.serial_no")}
    WHERE ${sqlTrimUtf8EqColumns("d_wr.quote_number", quoteNoColumn)}
      AND d_wr.serial_no IS NOT NULL
      AND ${sqlUtf8HasText("d_wr.serial_no")}
  )`;
}

/** Warranty registered / not — per-row EXISTS (faster than DISTINCT subquery JOIN). */
function sqlOpenInstallationWarrantyJoin(warrantyRegistration) {
  if (warrantyRegistration !== "registered" && warrantyRegistration !== "not_registered") {
    return { joinSql: "", extraWhere: "" };
  }
  const reg = sqlQuoteHasAnyWarrantyRegistration("no.quote_number");
  if (warrantyRegistration === "registered") {
    return { joinSql: "", extraWhere: ` AND ${reg}` };
  }
  return { joinSql: "", extraWhere: ` AND NOT ${reg}` };
}

function openInstallationWarrantyFilterApplied(wr) {
  return Boolean(wr?.joinSql || wr?.extraWhere);
}

function sqlQuoteHasProductOnQuotation(quoteColumn) {
  return `EXISTS (
    SELECT 1
    FROM quotation_items qi_ds
    INNER JOIN products_list pl_ds
      ON ${sqlTrimUtf8EqColumns("pl_ds.item_code", "qi_ds.item_code")}
    WHERE ${sqlTrimUtf8EqColumns("qi_ds.quote_number", quoteColumn)}
  )`;
}

function sqlNeworderDispatchStatusWhere(dispatchStatus) {
  if (dispatchStatus === "not_completed") {
    return ` AND COALESCE(no.dispatch_status, 0) = 0`;
  }
  if (dispatchStatus === "completed") {
    return ` AND COALESCE(no.dispatch_status, 0) = 1`;
  }
  return "";
}

function sqlOpenInstallationQuotationProductsJoin() {
  return `INNER JOIN (
    SELECT DISTINCT ${sqlUtf8TrimExpr("qi.quote_number")} AS quote_key
    FROM quotation_items qi
    INNER JOIN products_list pl
      ON ${sqlTrimUtf8EqColumns("pl.item_code", "qi.item_code")}
    WHERE qi.quote_number IS NOT NULL
      AND ${sqlUtf8TrimExpr("qi.quote_number")} <> ''
  ) oi_qi_prod ON oi_qi_prod.quote_key = ${sqlUtf8TrimExpr("no.quote_number")}`;
}

function sqlOpenInstallationProductsJoin(dispatchStatus) {
  if (dispatchStatus === "completed") {
    return sqlOpenInstallationItemTypeJoin("products");
  }
  // All + not_completed: product quotes only (no dispatch row required; spare-only excluded).
  return sqlOpenInstallationQuotationProductsJoin();
}

/**
 * Open Installation list/KPI joins. Always products-only; dispatch All does not require a dispatch row.
 */
function openInstallationNeworderJoinPlan(filters) {
  const f = parseSbiFilters(forceOpenInstallationProductsOnly(filters));
  const bucket = String(f.openInstallationBucket || "").trim().toLowerCase();
  let joinSql = "";
  let extraWhere = sqlNeworderDispatchStatusWhere(f.dispatchStatus);
  const skipDispatchStatus = Boolean(extraWhere);
  const skipProdJoin =
    bucket === "delivered_pending" ||
    bucket === "delivery_pending" ||
    bucket === "completed" ||
    bucket === "overdue_delayed";
  const prodJoin = skipProdJoin ? "" : sqlOpenInstallationProductsJoin(f.dispatchStatus);
  if (prodJoin) joinSql += `\n    ${prodJoin}`;
  if (bucket === "completed") {
    // Completed quote set comes from resolveInstallationCompletedQuoteKeys (prefilter).
  }
  const wr = sqlOpenInstallationWarrantyJoin(f.warrantyRegistration);
  if (wr.joinSql) joinSql += wr.joinSql;
  if (wr.extraWhere) extraWhere += wr.extraWhere;

  return {
    joinSql,
    extraWhere,
    skipItemType: Boolean(prodJoin) || skipProdJoin,
    skipDispatchStatus,
    skipWarrantyRegistration: openInstallationWarrantyFilterApplied(wr),
  };
}

/** One-shot product/spare quote set — avoids correlated EXISTS per neworder row. */
function sqlOpenInstallationItemTypeJoin(itemType, alias = "oi_item_q") {
  const type = resolveUpcomingInstallationType(itemType);
  if (type === "products") {
    return `INNER JOIN (
      SELECT DISTINCT ${sqlUtf8TrimExpr("d_it.quote_number")} AS quote_key
      FROM dispatch d_it
      INNER JOIN products_list pl
        ON ${sqlTrimUtf8EqColumns("pl.item_code", "d_it.item_code")}
      WHERE d_it.quote_number IS NOT NULL
        AND ${sqlUtf8TrimExpr("d_it.quote_number")} <> ''
    ) ${alias} ON ${alias}.quote_key = ${sqlUtf8TrimExpr("no.quote_number")}`;
  }
  if (type === "spares") {
    return `INNER JOIN (
      SELECT DISTINCT ${sqlUtf8TrimExpr("d_it.quote_number")} AS quote_key
      FROM dispatch d_it
      INNER JOIN spare_list sl
        ON ${sqlTrimUtf8EqColumns("sl.spare_number", "d_it.item_code")}
      WHERE d_it.quote_number IS NOT NULL
        AND ${sqlUtf8TrimExpr("d_it.quote_number")} <> ''
    ) ${alias} ON ${alias}.quote_key = ${sqlUtf8TrimExpr("no.quote_number")}`;
  }
  return "";
}

function appendOpenInstallationNeworderExtraFilters(
  filters,
  sql,
  params,
  {
    overdueDelayedOnly = false,
    skipItemType = false,
    skipDispatchStatus = false,
    skipWarrantyRegistration = false,
  } = {},
) {
  const f = parseSbiFilters(filters);

  if (f.from) {
    sql += ` AND DATE(no.delivery_date) >= ?`;
    params.push(f.from);
  }
  if (f.to) {
    sql += ` AND DATE(no.delivery_date) <= ?`;
    params.push(f.to);
  }
  if (f.search) {
    const term = `%${f.search}%`;
    sql += ` AND (
      no.order_id LIKE ? OR no.quote_number LIKE ? OR no.company_name LIKE ?
      OR no.contact LIKE ? OR no.invoice_number LIKE ? OR no.delivery_location LIKE ?
      OR no.state LIKE ? OR no.created_by LIKE ?
      OR EXISTS (
        SELECT 1
        FROM dispatch d_srch
        INNER JOIN service_records sr_srch
          ON ${sqlTrimUtf8EqColumns("sr_srch.serial_number", "d_srch.serial_no")}
        WHERE ${sqlTrimUtf8EqColumns("d_srch.quote_number", "no.quote_number")}
          AND UPPER(TRIM(COALESCE(sr_srch.service_type, ''))) = 'INSTALLATION'
          AND CAST(sr_srch.service_id AS CHAR) LIKE ?
      )
    )`;
    params.push(...Array(8).fill(term), term);
  }
  if (f.serviceId) {
    const bucket = String(f.openInstallationBucket || "").trim().toLowerCase();
    let srStatusSql = "";
    if (bucket === "completed") {
      srStatusSql = `AND (
        UPPER(TRIM(COALESCE(sr_sid.status, ''))) IN ('COMPLETED', 'WORKED')
        OR EXISTS (
          SELECT 1
          FROM installation_reports ir_sid
          WHERE ir_sid.service_id = sr_sid.service_id
            AND UPPER(TRIM(COALESCE(ir_sid.status, ''))) = 'COMPLETED'
        )
      )`;
    } else if (bucket === "installation_planned") {
      srStatusSql = `AND UPPER(TRIM(COALESCE(sr_sid.status, ''))) IN ('PLANNED', 'IN PROGRESS')
        AND NOT EXISTS (
          SELECT 1
          FROM installation_reports ir_sid
          WHERE ir_sid.service_id = sr_sid.service_id
            AND UPPER(TRIM(COALESCE(ir_sid.status, ''))) = 'COMPLETED'
        )`;
    } else if (bucket === "delivered_pending") {
      srStatusSql = `AND UPPER(TRIM(COALESCE(sr_sid.status, ''))) = 'PENDING'
        AND NOT EXISTS (
          SELECT 1
          FROM installation_reports ir_sid
          WHERE ir_sid.service_id = sr_sid.service_id
            AND UPPER(TRIM(COALESCE(ir_sid.status, ''))) = 'COMPLETED'
        )`;
    }
    sql += ` AND EXISTS (
      SELECT 1
      FROM dispatch d_sid
      INNER JOIN service_records sr_sid
        ON ${sqlTrimUtf8EqColumns("sr_sid.serial_number", "d_sid.serial_no")}
      WHERE ${sqlTrimUtf8EqColumns("d_sid.quote_number", "no.quote_number")}
        AND UPPER(TRIM(COALESCE(sr_sid.service_type, ''))) = 'INSTALLATION'
        AND CAST(sr_sid.service_id AS CHAR) = ?
        ${srStatusSql}
    )`;
    params.push(f.serviceId);
  }
  if (f.state) {
    sql += ` AND no.state LIKE ?`;
    params.push(`%${f.state}%`);
  }
  if (f.serial) {
    sql += ` AND (no.invoice_number LIKE ? OR no.order_id LIKE ? OR no.quote_number LIKE ?)`;
    params.push(`%${f.serial}%`, `%${f.serial}%`, `%${f.serial}%`);
  }
  if (f.salesPerson) {
    sql += ` AND TRIM(no.created_by) = TRIM(?)`;
    params.push(f.salesPerson);
  }
  if (f.model) {
    sql += ` AND EXISTS (
      SELECT 1
      FROM dispatch d_m
      WHERE ${sqlTrimUtf8EqColumns("d_m.quote_number", "no.quote_number")}
        AND d_m.item_code LIKE ?
    )`;
    params.push(`%${f.model}%`);
  }
  if (!skipDispatchStatus) {
    sql += sqlNeworderDispatchStatusWhere(f.dispatchStatus);
  }

  const itemType = resolveUpcomingInstallationType(f.itemType);
  if (!skipItemType && itemType === "products") {
    if (f.dispatchStatus === "completed") {
      sql += ` AND EXISTS (
      SELECT 1
      FROM dispatch d_it
      INNER JOIN products_list pl
        ON ${sqlTrimUtf8EqColumns("pl.item_code", "d_it.item_code")}
      WHERE ${sqlTrimUtf8EqColumns("d_it.quote_number", "no.quote_number")}
    )`;
    } else {
      sql += ` AND ${sqlQuoteHasProductOnQuotation("no.quote_number")}`;
    }
  } else if (!skipItemType && itemType === "spares") {
    sql += ` AND EXISTS (
      SELECT 1
      FROM dispatch d_it
      INNER JOIN spare_list sl
        ON ${sqlTrimUtf8EqColumns("sl.spare_number", "d_it.item_code")}
      WHERE ${sqlTrimUtf8EqColumns("d_it.quote_number", "no.quote_number")}
    )`;
  }
  if (!skipWarrantyRegistration) {
    if (f.warrantyRegistration === "registered") {
      sql += ` AND ${sqlQuoteHasAnyWarrantyRegistration("no.quote_number")}`;
    } else if (f.warrantyRegistration === "not_registered") {
      sql += ` AND NOT ${sqlQuoteHasAnyWarrantyRegistration("no.quote_number")}`;
    }
  }
  if (f.registeredBy) {
    sql += ` AND ${sqlOpenInstallationQuoteLatestRegisteredByEquals("no.quote_number")}`;
    params.push(f.registeredBy);
  }
  return { sql, params };
}

function openInstallationNeedsInstalledOrders(bucket) {
  const b = String(bucket || "").trim().toLowerCase();
  return (
    b === "completed" ||
    b === "feedback_collected" ||
    b === "no_feedback" ||
    b === "installation_planned"
  );
}

function buildOpenInstallationInnerQuery(
  filters,
  { forList = false, quoteKeys = null } = {},
) {
  const parsed = parseSbiFilters(filters);
  const type = resolveUpcomingInstallationType(parsed.itemType);
  const bucket = parsed.openInstallationBucket;
  // Default open list = pending only. Installed orders only for completed / no-feedback buckets
  // (and KPI breakdown always includes them via includeInstalledOrders below).
  const includeInstalledOrders = forList
    ? openInstallationNeedsInstalledOrders(bucket)
    : true;
  const shared = {
    type,
    registration: null,
    includeInstalledOrders,
    openInstallationBucket: bucket,
    // Skip order_delivery_batches correlated subquery — main win on ~1k orders.
    lite: true,
  };
  if (forList) {
    return buildUpcomingInstallationsQuery({
      ...shared,
      includeQuoteTotals: false,
      includeServiceDetails: false,
      includeInnerOrderBy: false,
      quoteKeys,
    });
  }
  if (openInstallationNeedsFullListShape(filters)) {
    return buildUpcomingInstallationsQuery({
      ...shared,
      includeQuoteTotals: false,
      includeServiceDetails: false,
      includeInnerOrderBy: false,
    });
  }
  return buildOpenInstallationKpiInnerQuery({
    ...shared,
    slim: true,
  });
}

async function withOverdueNoFollowupUpcomingFilter(conn, filters, listFilter, overdueDelayedOnly) {
  const parsed = parseSbiFilters(filters);
  if (!overdueDelayedOnly && parsed.openInstallationBucket !== "overdue_delayed") {
    return listFilter;
  }
  const keys = await resolveOverdueDelayedNoFollowupQuoteKeys(conn, filters);
  return appendUpcomingQuoteKeyInSql(listFilter.sql, listFilter.params, keys);
}

async function countUpcomingInstallations(conn, filters, { overdueDelayedOnly = false } = {}) {
  const inner = buildOpenInstallationInnerQuery(filters, { forList: false });
  const listFilter = await withOverdueNoFollowupUpcomingFilter(
    conn,
    filters,
    buildUpcomingInstallationListFilterSql(filters),
    overdueDelayedOnly,
  );
  const [[row]] = await conn.execute(
    `SELECT COUNT(*) AS cnt FROM (${inner}) u WHERE 1=1 ${listFilter.sql}`,
    listFilter.params,
  );
  return Number(row?.cnt || 0);
}

/**
 * Hub KPI counts — skip GROUP_CONCAT / service_records / quotation_items
 * (full list query). Only pending orders with an eligible dispatch serial.
 */
async function countUpcomingInstallationHubTotals(conn, filters) {
  const f = parseSbiFilters(filters);
  const needsFullListShape = Boolean(f.search || f.model || f.state || f.serial);

  if (needsFullListShape) {
    const type = resolveUpcomingInstallationType(f.itemType);
    const inner = buildUpcomingInstallationsQuery({ type, registration: null });
    const listFilter = buildUpcomingInstallationListFilterSql(filters);
    const [[row]] = await conn.execute(
      `SELECT COUNT(*) AS open_installation
       FROM (${inner}) u WHERE 1=1 ${listFilter.sql}`,
      listFilter.params,
    );
    return {
      open_installation: Number(row?.open_installation || 0),
      overdue_delayed_installation: 0,
    };
  }

  const type = resolveUpcomingInstallationType(f.itemType);
  const typeJoin = dispatchTypeJoin(type === "all" ? null : type);
  const quoteKey = sqlUtf8TrimExpr("d.quote_number");

  let dateSql = "";
  const params = [];
  if (f.from) {
    dateSql += ` AND DATE(no.delivery_date) >= ?`;
    params.push(f.from);
  }
  if (f.to) {
    dateSql += ` AND DATE(no.delivery_date) <= ?`;
    params.push(f.to);
  }

  const [[row]] = await conn.execute(
    `SELECT COUNT(*) AS open_installation
     FROM neworder no
     INNER JOIN (
       SELECT ${quoteKey} AS quote_key
       FROM dispatch d
       INNER JOIN neworder no_p
         ON ${sqlTrimUtf8EqColumns("no_p.quote_number", "d.quote_number")}
         AND ${pendingNeworderPredicates("no_p")}
       ${typeJoin}
       WHERE 1=1
         ${dispatchSerialEligibleForInstallation("d", "no_p")}
       GROUP BY quote_key
     ) agg ON ${sqlTrimUtf8EqColumns("agg.quote_key", "no.quote_number")}
     WHERE ${pendingNeworderPredicates("no")}
       ${dateSql}`,
    params,
  );

  return {
    open_installation: Number(row?.open_installation || 0),
    overdue_delayed_installation: 0,
  };
}

function openInstallationBreakdownAggregateSql(inner, listFilter, extraSql) {
  return `SELECT
    SUM(CASE WHEN COALESCE(u.order_installation_status, 0) = 0 THEN 1 ELSE 0 END) AS total,
    SUM(CASE WHEN ${U_DELIVERED_INSTALLATION_PENDING_SQL} THEN 1 ELSE 0 END) AS delivered_installation_pending,
    0 AS overdue_delayed_installation,
    SUM(CASE WHEN ${U_DELIVERY_PENDING_AFTER_DISPATCH_SQL} THEN 1 ELSE 0 END) AS delivery_pending_after_dispatch,
    SUM(CASE WHEN ${U_INSTALLATION_PLANNED_SQL} THEN 1 ELSE 0 END) AS installation_planned,
    SUM(CASE WHEN ${U_OPEN_INSTALLATION_MARKED_COMPLETE_SQL} THEN 1 ELSE 0 END) AS completed_installation,
    SUM(CASE WHEN ${U_NO_FEEDBACK_COLLECTED_SQL} THEN 1 ELSE 0 END) AS no_feedback_collected
  FROM (${inner}) u WHERE 1=1 ${listFilter.sql}${extraSql}`;
}

function parseOpenInstallationBreakdownRow(row) {
  return {
    total: Number(row?.total || 0),
    delivered_installation_pending: Number(row?.delivered_installation_pending || 0),
    overdue_delayed_installation: Number(row?.overdue_delayed_installation || 0),
    delivery_pending_after_dispatch: Number(row?.delivery_pending_after_dispatch || 0),
    installation_planned: Number(row?.installation_planned || 0),
    completed_installation: Number(row?.completed_installation || 0),
    no_feedback_collected: Number(row?.no_feedback_collected || 0),
    feedback_collected: Number(row?.feedback_collected || 0),
  };
}

function openInstallationKpiCacheKey(filters, overdueDelayedOnly) {
  const f = parseSbiFilters(filters);
  // Bucket is omitted — breakdown always covers all four cards.
  return JSON.stringify({
    v: OPEN_INSTALLATION_KPI_CACHE_VER,
    overdueDelayedOnly: Boolean(overdueDelayedOnly),
    search: f.search,
    serviceId: f.serviceId,
    model: f.model,
    state: f.state,
    serial: f.serial,
    from: f.from,
    to: f.to,
    itemType: f.itemType,
    serviceStatus: f.serviceStatus,
    warrantyRegistration: f.warrantyRegistration,
    orderDeliveryStatus: f.orderDeliveryStatus,
    dispatchStatus: f.dispatchStatus,
    salesPerson: f.salesPerson,
    serviceEngineer: f.serviceEngineer,
    thirdPartyEngineer: f.thirdPartyEngineer,
    instCompletedBy: f.instCompletedBy,
    assignedBy: f.assignedBy,
    registeredBy: f.registeredBy,
  });
}

/**
 * Fast KPI from neworder only (no products_list / heavy eligibility).
 * Delivery-pending uses the same dedicated counter as the list.
 */
async function fetchOpenInstallationBreakdownLite(
  conn,
  filters,
  { overdueDelayedOnly = false, deferInstallationPlanned = false } = {},
) {
  const kpiFilters = sbiFiltersForOpenInstallationKpi(filters);
  const f = parseSbiFilters(kpiFilters);

  let filterSql = `
    (no.is_cancelled = 0 OR no.is_cancelled IS NULL)
    AND (no.is_returned = 0 OR no.is_returned = 2 OR no.is_returned IS NULL)
  `;
  const params = [];
  if (f.instCompletedBy) {
    const quoteKeys = await resolveInstCompletedByQuoteKeys(conn, f.instCompletedBy);
    if (!quoteKeys.length) {
      return parseOpenInstallationBreakdownRow(null);
    }
    filterSql += ` AND ${sqlUtf8TrimExpr("no.quote_number")} IN (${quoteKeys.map(() => "?").join(",")})`;
    params.push(...quoteKeys);
  }

  const merged = appendOpenInstallationNeworderExtraFilters(kpiFilters, filterSql, params, {
    overdueDelayedOnly,
    skipItemType: true,
    skipWarrantyRegistration: true,
    skipDispatchStatus: false,
  });

  async function countMatching(extraSql, extraParams = []) {
    const [[row]] = await executeSqlCollationFallback(conn, (mode) => {
      const scoped = applyProductAndTempQuoteFilters(
        `${merged.sql} ${extraSql}`,
        [...merged.params, ...extraParams],
        mode,
      );
      return {
        sql: `SELECT COUNT(*) AS cnt FROM neworder no WHERE ${scoped.sql}`,
        params: scoped.params,
      };
    });
    return Number(row?.cnt || 0);
  }

  const data = parseOpenInstallationBreakdownRow({
    total: await countMatching(
      `AND COALESCE(no.installation_status, 0) = 0 AND no.delivery_date IS NOT NULL`,
    ),
    delivered_installation_pending: await countInstallationPendingServiceRecords(
      conn,
      kpiFilters,
    ),
    delivery_pending_after_dispatch: await countMatching(`
      AND COALESCE(no.delivery_status, 0) = 0
      AND COALESCE(no.dispatch_status, 0) IN (1, 2)`),
  });
  const overdueKeys = await resolveOverdueDelayedNoFollowupQuoteKeys(conn, kpiFilters);
  data.overdue_delayed_installation = overdueKeys.length;
  if (!deferInstallationPlanned) {
    data.installation_planned = await countInstallationPlannedServiceRecords(conn, kpiFilters);
  }
  return data;
}

/** One lite scan for 3 neworder cards — coalesces parallel KPI HTTP requests onto one query. */
async function loadOpenInstallationLiteBreakdown(filters, { overdueDelayedOnly = false } = {}) {
  const kpiFilters = sbiFiltersForOpenInstallationKpi(
    withDefaultOpenInstallationItemType(filters),
  );
  const cacheKey = openInstallationKpiCacheKey(kpiFilters, overdueDelayedOnly);
  const cached = OPEN_INSTALLATION_KPI_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.at < OPEN_INSTALLATION_KPI_TTL_MS) {
    return cached.data;
  }
  const inflightKey = `${cacheKey}|lite`;
  const existing = OPEN_INSTALLATION_KPI_INFLIGHT.get(inflightKey);
  if (existing) return existing;

  const promise = (async () => {
    const conn = await getDbConnection();
    const data = await fetchOpenInstallationBreakdownLite(conn, kpiFilters, {
      overdueDelayedOnly,
      deferInstallationPlanned: true,
    });
    const allZero =
      !data.total &&
      !data.delivered_installation_pending &&
      !data.delivery_pending_after_dispatch &&
      !data.completed_installation;
    if (!allZero) {
      OPEN_INSTALLATION_KPI_CACHE.set(cacheKey, { at: Date.now(), data });
    }
    return data;
  })().finally(() => {
    OPEN_INSTALLATION_KPI_INFLIGHT.delete(inflightKey);
  });

  OPEN_INSTALLATION_KPI_INFLIGHT.set(inflightKey, promise);
  return promise;
}

export async function countOpenInstallationPlannedKpi(filters = {}) {
  const conn = await getDbConnection();
  return countOpenInstallationNeworder(conn, {
    ...filters,
    openInstallationBucket: "installation_planned",
  });
}

/** Not registered + registered completed installs — one request, cached (header orange/green cards). */
function emptyCompletedWarrantySplit() {
  return {
    completed_not_registered: 0,
    completed_installation: 0,
    notRegisteredKeys: [],
  };
}

/** Same split as the 117 / 383 header cards — completed quotes vs warranty_products. */
async function loadCompletedWarrantyQuoteSplit(filters = {}) {
  const kpiFilters = sbiFiltersForOpenInstallationKpi(
    withDefaultOpenInstallationItemType({
      ...filters,
      warrantyRegistration: "",
    }),
  );
  const cacheKey = `${openInstallationKpiCacheKey(kpiFilters, false)}:completed-warranty-split`;
  const cached = OPEN_INSTALLATION_KPI_CACHE.get(cacheKey);
  if (
    cached &&
    Date.now() - cached.at < OPEN_INSTALLATION_KPI_TTL_MS &&
    Array.isArray(cached.data?.notRegisteredKeys)
  ) {
    return cached.data;
  }
  const inflightKey = `${cacheKey}|inflight`;
  const existing = OPEN_INSTALLATION_KPI_INFLIGHT.get(inflightKey);
  if (existing) return existing;

  const promise = (async () => {
    const conn = await getDbConnection();
    let quoteKeys = await resolveInstallationCompletedQuoteKeys(conn);
    const productKeys = new Set(
      (await resolveQuotationProductQuoteKeys(conn)).map((k) => k.toLowerCase()),
    );
    quoteKeys = quoteKeys.filter((k) => productKeys.has(k.toLowerCase()));
    if (!quoteKeys.length) {
      const data = emptyCompletedWarrantySplit();
      OPEN_INSTALLATION_KPI_CACHE.set(cacheKey, { at: Date.now(), data });
      return data;
    }

    const where = buildOpenInstallationNeworderWhereSql(
      { ...kpiFilters, openInstallationBucket: "completed" },
      { skipItemType: true, skipWarrantyRegistration: true, skipDispatchStatus: false },
    );
    const scoped = appendNeworderQuoteKeyInSql(where.sql, where.params, quoteKeys);
    const [orderRows] = await conn.execute(
      `SELECT TRIM(no.quote_number) AS quote_key
       FROM neworder no
       ${scoped.sql}`,
      scoped.params,
    );
    const scopedKeys = quoteKeyList(orderRows);
    if (!scopedKeys.length) {
      const data = emptyCompletedWarrantySplit();
      OPEN_INSTALLATION_KPI_CACHE.set(cacheKey, { at: Date.now(), data });
      return data;
    }

    const registered = new Set();
    const ph = scopedKeys.map(() => "?").join(",");
    try {
      const [rows] = await conn.execute(
        `SELECT DISTINCT TRIM(d.quote_number) AS quote_key
         FROM dispatch d
         INNER JOIN warranty_products wp ON wp.serial_number = d.serial_no
         WHERE TRIM(d.quote_number) IN (${ph})
           AND d.serial_no IS NOT NULL
           AND TRIM(d.serial_no) <> ''`,
        scopedKeys,
      );
      for (const r of rows || []) {
        const k = String(r.quote_key || "").trim().toLowerCase();
        if (k) registered.add(k);
      }
    } catch (err) {
      if (!isMysqlCollationError(err)) throw err;
      const [rows] = await conn.execute(
        `SELECT DISTINCT ${sqlUtf8TrimExpr("d.quote_number")} AS quote_key
         FROM dispatch d
         INNER JOIN warranty_products wp
           ON ${sqlTrimUtf8EqColumns("wp.serial_number", "d.serial_no")}
         WHERE ${sqlUtf8TrimExpr("d.quote_number")} IN (${ph})
           AND d.serial_no IS NOT NULL
           AND ${sqlUtf8HasText("d.serial_no")}`,
        scopedKeys,
      );
      for (const r of rows || []) {
        const k = String(r.quote_key || "").trim().toLowerCase();
        if (k) registered.add(k);
      }
    }

    const notRegisteredKeys = [];
    let completed_installation = 0;
    for (const key of scopedKeys) {
      if (registered.has(key.toLowerCase())) completed_installation += 1;
      else notRegisteredKeys.push(key);
    }
    const data = {
      completed_not_registered: notRegisteredKeys.length,
      completed_installation,
      notRegisteredKeys,
    };
    OPEN_INSTALLATION_KPI_CACHE.set(cacheKey, { at: Date.now(), data });
    return data;
  })().finally(() => {
    OPEN_INSTALLATION_KPI_INFLIGHT.delete(inflightKey);
  });

  OPEN_INSTALLATION_KPI_INFLIGHT.set(inflightKey, promise);
  return promise;
}

export async function fetchOpenInstallationCompletedRegistrationCounts(filters = {}) {
  const split = await loadCompletedWarrantyQuoteSplit(filters);
  return {
    completed_not_registered: Number(split.completed_not_registered || 0),
    completed_installation: Number(split.completed_installation || 0),
  };
}

export async function countOpenInstallationNotRegistered(filters = {}) {
  const split = await loadCompletedWarrantyQuoteSplit(filters);
  return Number(split.completed_not_registered || 0);
}

/** Table for the header "Not registered" card — same quote set as the 117 count. */
export async function fetchOpenInstallationNotRegisteredPage(
  filters = {},
  limit = 50,
  skip = 0,
  { skipTotal: _skipTotal = true, deferServiceEnrich = true } = {},
) {
  const conn = await getDbConnection();
  const split = await loadCompletedWarrantyQuoteSplit(filters);
  const keys = split.notRegisteredKeys || [];
  const total = keys.length;
  const pageFilters = {
    ...withDefaultOpenInstallationItemType(filters),
    openInstallationBucket: "completed",
    warrantyRegistration: "",
  };
  const where = buildOpenInstallationNeworderWhereSql(pageFilters, {
    skipItemType: true,
    skipWarrantyRegistration: true,
    skipDispatchStatus: false,
  });
  const scoped = appendNeworderQuoteKeyInSql(where.sql, where.params, keys);
  const page = await fetchOpenInstallationNeworderPage(
    conn,
    pageFilters,
    Math.min(Math.max(Number(limit) || 50, 1), 200),
    Math.max(Number(skip) || 0, 0),
    {
      skipTotal: true,
      where: scoped,
      deferServiceEnrich,
      deferDispatchEnrich: deferServiceEnrich,
    },
  );
  const data = jsonSafeOpenInstallationRows(page.data);
  return {
    ...page,
    total,
    hasMore: skip + data.length < total,
    data,
    completed_not_registered: total,
  };
}

export async function fetchOpenInstallationBreakdown(
  conn,
  filters,
  { overdueDelayedOnly = false, deferInstallationPlanned = false, skipCache = false } = {},
) {
  const kpiFilters = sbiFiltersForOpenInstallationKpi(filters);
  const cacheKey = openInstallationKpiCacheKey(kpiFilters, overdueDelayedOnly);
  const cached = OPEN_INSTALLATION_KPI_CACHE.get(cacheKey);
  if (!skipCache && cached && Date.now() - cached.at < OPEN_INSTALLATION_KPI_TTL_MS) {
    return cached.data;
  }

  let data;
  if (
    !openInstallationKpiNeedsFullBreakdown(kpiFilters) &&
    !parseSbiFilters(kpiFilters).serviceStatus
  ) {
    data = await fetchOpenInstallationBreakdownLite(conn, kpiFilters, {
      overdueDelayedOnly,
      deferInstallationPlanned,
    });
  } else {
    const inner = buildOpenInstallationInnerQuery(kpiFilters, { forList: false });
    const listFilter = buildUpcomingInstallationListFilterSql(kpiFilters, {
      omitOpenInstallationBucket: true,
    });
    const [[row]] = await conn.execute(
      openInstallationBreakdownAggregateSql(inner, listFilter, ""),
      listFilter.params,
    );
    data = parseOpenInstallationBreakdownRow(row);
    data.overdue_delayed_installation = (
      await resolveOverdueDelayedNoFollowupQuoteKeys(conn, kpiFilters)
    ).length;
  }
  if (!deferInstallationPlanned) {
    data.installation_planned = await countInstallationPlannedServiceRecords(conn, kpiFilters);
  }
  const allZero =
    !data.total &&
    !data.delivered_installation_pending &&
    !data.delivery_pending_after_dispatch &&
    !data.installation_planned &&
    !data.completed_installation;
  // Cache even when planned is deferred — cards must hit cache on repeat loads.
  if (!skipCache && !allZero) {
    OPEN_INSTALLATION_KPI_CACHE.set(cacheKey, { at: Date.now(), data });
  }
  return data;
}

/**
 * Quotes where this user appears as installation assignee / completed-by / report engineer.
 * Start from service_records (selective) — avoids full open-installation join for table load.
 */
function plannedQuoteKeysCacheKey(filters = {}) {
  const f = parseSbiFilters(filters);
  return JSON.stringify({
    from: f.from || "",
    to: f.to || "",
    serviceId: f.serviceId || "",
  });
}

async function fetchDispatchQuoteKeysForPlannedSerials(conn, serials) {
  const quoteKeys = new Set();
  if (!serials.length) return quoteKeys;

  for (let i = 0; i < serials.length; i += PLANNED_DISPATCH_SERIAL_CHUNK) {
    const chunk = serials.slice(i, i + PLANNED_DISPATCH_SERIAL_CHUNK);
    const placeholders = chunk.map(() => "?").join(",");
    try {
      const [rows] = await conn.execute(
        `SELECT DISTINCT TRIM(d.quote_number) AS quote_key
         FROM dispatch d
         WHERE TRIM(d.serial_no) IN (${placeholders})
           AND d.quote_number IS NOT NULL
           AND TRIM(d.quote_number) <> ''`,
        chunk,
      );
      for (const row of rows || []) {
        const k = String(row.quote_key || "").trim();
        if (k) quoteKeys.add(k);
      }
    } catch (err) {
      if (!isMysqlCollationError(err)) throw err;
      const serialJoin = sqlTrimUtf8EqColumns("d.serial_no", "sr.serial_number");
      const [rows] = await conn.execute(
        `SELECT DISTINCT ${sqlUtf8TrimExpr("d.quote_number")} AS quote_key
         FROM dispatch d
         INNER JOIN (
           SELECT DISTINCT TRIM(sr.serial_number) AS serial_number
           FROM service_records sr
           WHERE ${SQL_SERVICE_RECORD_INSTALLATION_PLANNED}
             AND TRIM(sr.serial_number) IN (${placeholders})
         ) sr ON ${serialJoin}
         WHERE d.quote_number IS NOT NULL
           AND ${sqlUtf8TrimExpr("d.quote_number")} <> ''`,
        chunk,
      );
      for (const row of rows || []) {
        const k = String(row.quote_key || "").trim();
        if (k) quoteKeys.add(k);
      }
    }
  }
  return quoteKeys;
}

/** Quote numbers for orders tied to PLANNED INSTALLATION SRs (view_service_reports parity). */
async function resolveInstallationPlannedQuoteKeys(conn, filters = {}) {
  const cacheKey = plannedQuoteKeysCacheKey(filters);
  const cached = PLANNED_QUOTE_KEYS_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.at < PLANNED_QUOTE_KEYS_TTL_MS) {
    return cached.keys;
  }
  const inflight = PLANNED_QUOTE_KEYS_INFLIGHT.get(cacheKey);
  if (inflight) return inflight;

  const pending = (async () => {
    const f = parseSbiFilters(filters);
    let dateSql = "";
    const dateParams = [];
    if (f.from) {
      dateSql += ` AND DATE(COALESCE(sr.planned_date, sr.complaint_date)) >= ?`;
      dateParams.push(f.from);
    }
    if (f.to) {
      dateSql += ` AND DATE(COALESCE(sr.planned_date, sr.complaint_date)) <= ?`;
      dateParams.push(f.to);
    }
    if (f.serviceId) {
      dateSql += ` AND CAST(sr.service_id AS CHAR) = ?`;
      dateParams.push(f.serviceId);
    }

    const [srRows] = await conn.execute(
      `SELECT DISTINCT TRIM(sr.serial_number) AS serial
       FROM service_records sr
       WHERE ${SQL_SERVICE_RECORD_INSTALLATION_PLANNED}
         AND sr.serial_number IS NOT NULL
         AND TRIM(sr.serial_number) <> ''
         ${dateSql}
       LIMIT ${PLANNED_SR_SERIAL_LIMIT}`,
      dateParams,
    );
    const serials = (srRows || [])
      .map((r) => String(r.serial || "").trim())
      .filter(Boolean);
    const keys = [...await fetchDispatchQuoteKeysForPlannedSerials(conn, serials)];
    PLANNED_QUOTE_KEYS_CACHE.set(cacheKey, { at: Date.now(), keys });
    return keys;
  })().finally(() => {
    PLANNED_QUOTE_KEYS_INFLIGHT.delete(cacheKey);
  });

  PLANNED_QUOTE_KEYS_INFLIGHT.set(cacheKey, pending);
  return pending;
}

/** Quotes with an INSTALLATION SR still PENDING (not completed via report). */
async function resolveInstallationPendingSrQuoteKeys(conn) {
  if (
    pendingSrQuoteKeysCache.keys &&
    Date.now() - pendingSrQuoteKeysCache.at < PLANNED_QUOTE_KEYS_TTL_MS
  ) {
    return pendingSrQuoteKeysCache.keys;
  }
  if (pendingSrQuoteKeysInflight) return pendingSrQuoteKeysInflight;

  pendingSrQuoteKeysInflight = (async () => {
    const [srRows] = await conn.execute(
      `SELECT DISTINCT TRIM(sr.serial_number) AS serial
       FROM service_records sr
       WHERE ${SQL_SERVICE_RECORD_INSTALLATION_PENDING}
         AND sr.serial_number IS NOT NULL
         AND TRIM(sr.serial_number) <> ''
       LIMIT ${PLANNED_SR_SERIAL_LIMIT}`,
    );
    const serials = (srRows || [])
      .map((r) => String(r.serial || "").trim())
      .filter(Boolean);
    const keys = [...await fetchDispatchQuoteKeysForSerials(conn, serials)];
    pendingSrQuoteKeysCache = { at: Date.now(), keys };
    return keys;
  })().finally(() => {
    pendingSrQuoteKeysInflight = null;
  });

  return pendingSrQuoteKeysInflight;
}

/**
 * Pending card + table: quotes that still have a PENDING INSTALLATION SR.
 * Matches the table, which only expands PENDING lines (planned-only is the Planned card).
 */
async function resolveDeliveredPendingIncludeQuoteKeys(conn) {
  return resolveInstallationPendingSrQuoteKeys(conn);
}

const MIXED_PENDING_QUOTE_KEYS_TTL_MS = 60_000;
let mixedPendingQuoteKeysCache = { at: 0, keys: null };
let mixedPendingQuoteKeysInflight = null;

function isMysqlCollationError(err) {
  const code = String(err?.code || "");
  const errno = Number(err?.errno || 0);
  const msg = String(err?.message || "").toLowerCase();
  return (
    code === "ER_CANT_AGGREGATE_2COLLATIONS" ||
    code === "ER_CANT_AGGREGATE_3COLLATIONS" ||
    code === "ER_COLLATION_CHARSET_MISMATCH" ||
    errno === 1253 ||
    errno === 1267 ||
    errno === 1271 ||
    msg.includes("illegal mix of collations") ||
    msg.includes("is not valid for character set")
  );
}

function sqlEqColumns(leftExpr, rightExpr, mode = "native") {
  if (mode === "convert") return sqlTrimUtf8EqColumns(leftExpr, rightExpr);
  if (mode === "collate") return sqlTrimCollateEqColumns(leftExpr, rightExpr);
  return `${leftExpr} = ${rightExpr}`;
}

function sqlQuoteHasProductItem(quoteColumn, mode = "native") {
  const itemJoin = sqlEqColumns("pl.item_code", "qi.item_code", mode);
  const quoteEq = sqlEqColumns("qi.quote_number", quoteColumn, mode);
  return `EXISTS (
    SELECT 1
    FROM quotation_items qi
    INNER JOIN products_list pl ON ${itemJoin}
    WHERE ${quoteEq}
  )`;
}

function sqlQuoteHasTempSerial(quoteColumn, mode = "native") {
  const quoteEq = sqlEqColumns("d_tmp_sn.quote_number", quoteColumn, mode);
  const serialPred =
    mode === "native"
      ? `LOWER(TRIM(d_tmp_sn.serial_no)) LIKE 'temp%'`
      : sqlDispatchSerialIsTemp("d_tmp_sn.serial_no");
  return `EXISTS (
    SELECT 1
    FROM dispatch d_tmp_sn
    WHERE ${quoteEq}
      AND d_tmp_sn.serial_no IS NOT NULL
      AND TRIM(d_tmp_sn.serial_no) <> ''
      AND ${serialPred}
  )`;
}

function applyProductAndTempQuoteFilters(sql, params, mode = "native") {
  return {
    sql: `${sql}
      AND ${sqlQuoteHasProductItem("no.quote_number", mode)}
      AND NOT ${sqlQuoteHasTempSerial("no.quote_number", mode)}`,
    params,
  };
}

async function executeSqlCollationFallback(conn, makeQuery, options = {}) {
  const modes = options.modes || ["native", "collate", "convert"];
  let lastErr;
  for (const mode of modes) {
    const query = makeQuery(mode);
    try {
      return await conn.execute(query.sql, query.params);
    } catch (err) {
      lastErr = err;
      if (isMysqlQueryInterrupted(err)) throw err;
      if (!isMysqlCollationError(err)) throw err;
      console.warn(
        `[sbi open-installation] ${mode} collation fallback:`,
        err?.message || err,
      );
    }
  }
  throw lastErr;
}

function mixedPendingQuoteKeysSql({ convert } = {}) {
  const mode = convert ? "convert" : "collate";
  const serialJoin = sqlEqColumns("d.serial_no", "sr.serial_number", mode);
  const quoteJoin = sqlEqColumns("no_p.quote_number", "d.quote_number", mode);
  const quoteSelect = convert
    ? `${sqlUtf8TrimExpr("no_p.quote_number")} AS quote_key`
    : "TRIM(no_p.quote_number) AS quote_key";
  return `SELECT DISTINCT ${quoteSelect}
     FROM service_records sr
     INNER JOIN dispatch d ON ${serialJoin}
     INNER JOIN neworder no_p ON ${quoteJoin}
     WHERE UPPER(TRIM(COALESCE(sr.service_type, ''))) = 'INSTALLATION'
       AND UPPER(TRIM(COALESCE(sr.status, ''))) = 'PENDING'
       AND COALESCE(no_p.installation_status, 0) = 1
       AND (no_p.is_cancelled = 0 OR no_p.is_cancelled IS NULL)
       AND (no_p.is_returned = 0 OR no_p.is_returned = 2 OR no_p.is_returned IS NULL)
       AND no_p.delivered_on IS NOT NULL
       AND no_p.delivered_on > '1970-01-01'
     LIMIT 4000`;
}

async function queryMixedPendingQuoteKeys(conn, { convert } = {}) {
  const [rows] = await conn.execute(mixedPendingQuoteKeysSql({ convert }));
  return [...new Set((rows || []).map((r) => String(r.quote_key || "").trim()).filter(Boolean))];
}

/**
 * Delivered orders marked installed on neworder that still have a PENDING INSTALLATION SR.
 * Native joins (~30ms) — TRIM(CONVERT) on dispatch/service_records was ~8s for the same 1 quote.
 */
async function resolveInstallationPendingOnInstalledQuoteKeys(conn) {
  if (
    mixedPendingQuoteKeysCache.keys &&
    Date.now() - mixedPendingQuoteKeysCache.at < MIXED_PENDING_QUOTE_KEYS_TTL_MS
  ) {
    return mixedPendingQuoteKeysCache.keys;
  }
  if (mixedPendingQuoteKeysInflight) return mixedPendingQuoteKeysInflight;

  mixedPendingQuoteKeysInflight = (async () => {
    let keys;
    try {
      keys = await queryMixedPendingQuoteKeys(conn, { convert: false });
    } catch (err) {
      if (!isMysqlCollationError(err)) throw err;
      console.warn(
        "[sbi mixed pending] native join collation fallback:",
        err?.message || err,
      );
      keys = await queryMixedPendingQuoteKeys(conn, { convert: true });
    }
    mixedPendingQuoteKeysCache = { at: Date.now(), keys };
    return keys;
  })().finally(() => {
    mixedPendingQuoteKeysInflight = null;
  });

  return mixedPendingQuoteKeysInflight;
}

const QUOTE_SET_TTL_MS = 60_000;
let tempDispatchQuoteKeysCache = { at: 0, keys: null };
let tempDispatchQuoteKeysInflight = null;
let quotationProductQuoteKeysCache = { at: 0, keys: null };
let quotationProductQuoteKeysInflight = null;

function quoteKeyList(rows) {
  return [...new Set((rows || []).map((r) => String(r.quote_key || "").trim()).filter(Boolean))];
}

function appendQuoteKeysNotInSql(whereSql, whereParams, quoteKeys) {
  if (!quoteKeys?.length) return { sql: whereSql, params: whereParams };
  const placeholders = quoteKeys.map(() => "?").join(",");
  return {
    sql: `${whereSql} AND ${sqlUtf8TrimExpr("no.quote_number")} NOT IN (${placeholders})`,
    params: [...whereParams, ...quoteKeys],
  };
}

async function resolveTempDispatchQuoteKeys(conn) {
  if (
    tempDispatchQuoteKeysCache.keys &&
    Date.now() - tempDispatchQuoteKeysCache.at < QUOTE_SET_TTL_MS
  ) {
    return tempDispatchQuoteKeysCache.keys;
  }
  if (tempDispatchQuoteKeysInflight) return tempDispatchQuoteKeysInflight;

  tempDispatchQuoteKeysInflight = (async () => {
    const [rows] = await conn.execute(
      `SELECT DISTINCT ${sqlUtf8TrimExpr("d.quote_number")} AS quote_key
       FROM dispatch d
       WHERE d.serial_no IS NOT NULL
         AND ${sqlUtf8HasText("d.serial_no")}
         AND ${sqlDispatchSerialIsTemp("d.serial_no")}`,
    );
    const keys = quoteKeyList(rows);
    tempDispatchQuoteKeysCache = { at: Date.now(), keys };
    return keys;
  })().finally(() => {
    tempDispatchQuoteKeysInflight = null;
  });

  return tempDispatchQuoteKeysInflight;
}

async function resolveQuotationProductQuoteKeys(conn) {
  if (
    quotationProductQuoteKeysCache.keys &&
    Date.now() - quotationProductQuoteKeysCache.at < QUOTE_SET_TTL_MS
  ) {
    return quotationProductQuoteKeysCache.keys;
  }
  if (quotationProductQuoteKeysInflight) return quotationProductQuoteKeysInflight;

  quotationProductQuoteKeysInflight = (async () => {
    const [rows] = await executeSqlCollationFallback(conn, (mode) => ({
      sql: `SELECT DISTINCT TRIM(qi.quote_number) AS quote_key
       FROM quotation_items qi
       INNER JOIN products_list pl
         ON ${sqlEqColumns("pl.item_code", "qi.item_code", mode)}
       WHERE qi.quote_number IS NOT NULL
         AND TRIM(qi.quote_number) <> ''`,
      params: [],
    }));
    const keys = quoteKeyList(rows);
    quotationProductQuoteKeysCache = { at: Date.now(), keys };
    return keys;
  })().finally(() => {
    quotationProductQuoteKeysInflight = null;
  });

  return quotationProductQuoteKeysInflight;
}

const COMPLETED_QUOTE_KEYS_TTL_MS = 300_000;
const COMPLETED_SR_SERIAL_LIMIT = 8000;
const COMPLETED_QUOTE_LOOKUP_CHUNK = 200;
let completedQuoteKeysCache = { at: 0, keys: null };
let completedQuoteKeysInflight = null;

function isMysqlQueryInterrupted(err) {
  const errno = Number(err?.errno || 0);
  const msg = String(err?.sqlMessage || err?.message || "").toLowerCase();
  return (
    errno === 1969 ||
    errno === 3024 ||
    msg.includes("max_statement_time") ||
    msg.includes("query execution was interrupted")
  );
}

const COMPLETED_INSTALLATION_SR_WHERE = `UPPER(TRIM(COALESCE(sr.service_type, ''))) = 'INSTALLATION'
       AND sr.serial_number IS NOT NULL
       AND TRIM(sr.serial_number) <> ''
       AND (
         UPPER(TRIM(COALESCE(sr.status, ''))) = 'COMPLETED'
         OR EXISTS (
           SELECT 1
           FROM installation_reports ir
           WHERE ir.service_id = sr.service_id
             AND UPPER(TRIM(COALESCE(ir.status, ''))) = 'COMPLETED'
         )
       )`;

async function fetchCompletedInstallationSerials(conn) {
  const [rows] = await conn.execute(
    `SELECT DISTINCT TRIM(sr.serial_number) AS serial
     FROM service_records sr
     WHERE ${COMPLETED_INSTALLATION_SR_WHERE}
     LIMIT ${COMPLETED_SR_SERIAL_LIMIT}`,
  );
  return (rows || [])
    .map((r) => String(r.serial || "").trim())
    .filter(Boolean);
}

async function fetchDispatchQuoteKeysForSerials(conn, serials) {
  const quoteKeys = new Set();
  if (!serials.length) return quoteKeys;

  for (let i = 0; i < serials.length; i += COMPLETED_QUOTE_LOOKUP_CHUNK) {
    const chunk = serials.slice(i, i + COMPLETED_QUOTE_LOOKUP_CHUNK);
    const placeholders = chunk.map(() => "?").join(",");
    try {
      const [rows] = await conn.execute(
        `SELECT DISTINCT TRIM(d.quote_number) AS quote_key
         FROM dispatch d
         WHERE TRIM(d.serial_no) IN (${placeholders})
           AND d.quote_number IS NOT NULL
           AND TRIM(d.quote_number) <> ''`,
        chunk,
      );
      for (const row of rows || []) {
        const k = String(row.quote_key || "").trim();
        if (k) quoteKeys.add(k);
      }
    } catch (err) {
      if (!isMysqlCollationError(err)) throw err;
      const serialJoin = sqlTrimUtf8EqColumns("d.serial_no", "sr.serial_number");
      const [rows] = await conn.execute(
        `SELECT DISTINCT ${sqlUtf8TrimExpr("d.quote_number")} AS quote_key
         FROM dispatch d
         INNER JOIN (
           SELECT DISTINCT TRIM(sr.serial_number) AS serial_number
           FROM service_records sr
           WHERE ${COMPLETED_INSTALLATION_SR_WHERE}
             AND TRIM(sr.serial_number) IN (${placeholders})
         ) sr ON ${serialJoin}
         WHERE d.quote_number IS NOT NULL
           AND ${sqlUtf8TrimExpr("d.quote_number")} <> ''`,
        chunk,
      );
      for (const row of rows || []) {
        const k = String(row.quote_key || "").trim();
        if (k) quoteKeys.add(k);
      }
    }
  }
  return quoteKeys;
}

async function filterActiveOpenOrderQuoteKeys(conn, quoteKeys) {
  if (!quoteKeys.length) return [];
  const active = new Set();
  const list = [...quoteKeys];
  for (let i = 0; i < list.length; i += COMPLETED_QUOTE_LOOKUP_CHUNK) {
    const chunk = list.slice(i, i + COMPLETED_QUOTE_LOOKUP_CHUNK);
    const placeholders = chunk.map(() => "?").join(",");
    const [rows] = await conn.execute(
      `SELECT DISTINCT TRIM(quote_number) AS quote_key
       FROM neworder
       WHERE TRIM(quote_number) IN (${placeholders})
         AND (is_cancelled = 0 OR is_cancelled IS NULL)
         AND (is_returned = 0 OR is_returned = 2 OR is_returned IS NULL)`,
      chunk,
    );
    for (const row of rows || []) {
      const k = String(row.quote_key || "").trim();
      if (k) active.add(k);
    }
  }
  return [...active];
}

/**
 * Quotes that still have a COMPLETED INSTALLATION SR (status or installation_reports).
 * Stale neworder.installation_status=1 after report-remove is ignored so the Installed
 * card matches the completed table.
 */
async function resolveInstallationCompletedQuoteKeys(conn) {
  if (
    completedQuoteKeysCache.keys &&
    Date.now() - completedQuoteKeysCache.at < COMPLETED_QUOTE_KEYS_TTL_MS
  ) {
    return completedQuoteKeysCache.keys;
  }
  if (completedQuoteKeysInflight) return completedQuoteKeysInflight;

  completedQuoteKeysInflight = (async () => {
    try {
      const serials = await fetchCompletedInstallationSerials(conn);
      const dispatchQuotes = await fetchDispatchQuoteKeysForSerials(conn, serials);
      const keys = await filterActiveOpenOrderQuoteKeys(conn, [...dispatchQuotes]);
      completedQuoteKeysCache = { at: Date.now(), keys };
      return keys;
    } catch (err) {
      if (completedQuoteKeysCache.keys && isMysqlQueryInterrupted(err)) {
        console.warn(
          "[sbi completed quotes] query interrupted — serving stale cache:",
          err?.sqlMessage || err?.message,
        );
        return completedQuoteKeysCache.keys;
      }
      throw err;
    }
  })().finally(() => {
    completedQuoteKeysInflight = null;
  });

  return completedQuoteKeysInflight;
}

/** Planned card = same neworder COUNT as the Installation planned table. */
async function countInstallationPlannedServiceRecords(conn, filters = {}) {
  const quoteKeys = await resolveInstallationPlannedQuoteKeys(conn, filters);
  if (!quoteKeys.length) return 0;

  const plannedFilters = withDefaultOpenInstallationItemType({
    ...filters,
    openInstallationBucket: "installation_planned",
  });
  const plan = openInstallationNeworderJoinPlan(plannedFilters);
  const base = buildOpenInstallationNeworderWhereSql(plannedFilters, {
    skipItemType: plan.skipItemType,
    skipWarrantyRegistration: plan.skipWarrantyRegistration,
    skipDispatchStatus: plan.skipDispatchStatus,
  });
  const withKeys = appendNeworderQuoteKeyInSql(base.sql, base.params, quoteKeys);
  if (plan.extraWhere) withKeys.sql += plan.extraWhere;
  const serviceId = String(parseSbiFilters(filters).serviceId || "").trim();
  if (serviceId) {
    withKeys.sql += ` AND CAST(sr.service_id AS CHAR) = ?`;
    withKeys.params = [...withKeys.params, serviceId];
  }
  const [[row]] = await executeSqlCollationFallback(
    conn,
    () => ({
      sql: `SELECT COUNT(DISTINCT sr.service_id) AS cnt
       FROM neworder no
       ${plan.joinSql}
       INNER JOIN dispatch d_pl_cnt
         ON ${sqlTrimUtf8EqColumns("d_pl_cnt.quote_number", "no.quote_number")}
       INNER JOIN service_records sr
         ON ${sqlTrimUtf8EqColumns("sr.serial_number", "d_pl_cnt.serial_no")}
       ${withKeys.sql}
         AND ${SQL_SERVICE_RECORD_INSTALLATION_PLANNED_LINE}`,
      params: withKeys.params,
    }),
    { modes: ["native", "collate"] },
  );
  return Number(row?.cnt || 0);
}

/** Same grain as the Delivered table: PENDING INSTALLATION SRs on delivered orders. */
async function countInstallationPendingServiceRecords(conn, filters = {}) {
  const quoteKeys = await resolveDeliveredPendingIncludeQuoteKeys(conn);
  if (!quoteKeys.length) return 0;

  const pendingFilters = withDefaultOpenInstallationItemType({
    ...filters,
    openInstallationBucket: "delivered_pending",
  });
  const plan = openInstallationNeworderJoinPlan(pendingFilters);
  const base = buildOpenInstallationNeworderWhereSql(pendingFilters, {
    skipItemType: plan.skipItemType,
    skipWarrantyRegistration: plan.skipWarrantyRegistration,
    skipDispatchStatus: plan.skipDispatchStatus,
  });
  const withKeys = appendNeworderQuoteKeyInSql(base.sql, base.params, quoteKeys);
  if (plan.extraWhere) withKeys.sql += plan.extraWhere;
  const serviceId = String(parseSbiFilters(filters).serviceId || "").trim();
  if (serviceId) {
    withKeys.sql += ` AND CAST(sr.service_id AS CHAR) = ?`;
    withKeys.params = [...withKeys.params, serviceId];
  }
  const [[row]] = await executeSqlCollationFallback(
    conn,
    () => ({
      sql: `SELECT COUNT(DISTINCT sr.service_id) AS cnt
       FROM neworder no
       ${plan.joinSql}
       INNER JOIN dispatch d_pd_cnt
         ON ${sqlTrimUtf8EqColumns("d_pd_cnt.quote_number", "no.quote_number")}
       INNER JOIN service_records sr
         ON ${sqlTrimUtf8EqColumns("sr.serial_number", "d_pd_cnt.serial_no")}
       ${withKeys.sql}
         AND ${SQL_SERVICE_RECORD_INSTALLATION_PENDING}`,
      params: withKeys.params,
    }),
    { modes: ["native", "collate"] },
  );
  return Number(row?.cnt || 0);
}

async function resolveInstCompletedByQuoteKeys(conn, name) {
  const who = String(name || "").trim();
  if (!who) return [];

  const [rows] = await conn.execute(
    `SELECT DISTINCT ${sqlUtf8TrimExpr("d.quote_number")} AS quote_key
     FROM service_records sr
     INNER JOIN dispatch d
       ON ${sqlTrimUtf8EqColumns("d.serial_no", "sr.serial_number")}
     WHERE UPPER(TRIM(COALESCE(sr.service_type, ''))) = 'INSTALLATION'
       AND d.quote_number IS NOT NULL
       AND ${sqlUtf8TrimExpr("d.quote_number")} <> ''
       AND (
         TRIM(COALESCE(sr.assigned_to, '')) = TRIM(?)
         OR TRIM(COALESCE(sr.completed_by_service_engineer, '')) = TRIM(?)
         OR EXISTS (
           SELECT 1
           FROM installation_reports ir
           WHERE ir.service_id = sr.service_id
             AND TRIM(COALESCE(ir.authorized_person_name, '')) = TRIM(?)
         )
       )
     LIMIT 5000`,
    [who, who, who],
  );

  return [...new Set((rows || []).map((r) => String(r.quote_key || "").trim()).filter(Boolean))];
}

function appendNeworderQuoteKeyInSql(whereSql, whereParams, quoteKeys) {
  if (!quoteKeys?.length) {
    return { sql: `${whereSql} AND 1=0`, params: whereParams };
  }
  const placeholders = quoteKeys.map(() => "?").join(",");
  return {
    sql: `${whereSql} AND ${sqlUtf8TrimExpr("no.quote_number")} IN (${placeholders})`,
    params: [...whereParams, ...quoteKeys],
  };
}

function appendUpcomingQuoteKeyInSql(sql, params, quoteKeys) {
  if (!quoteKeys?.length) {
    return { sql: `${sql} AND 1=0`, params };
  }
  const placeholders = quoteKeys.map(() => "?").join(",");
  return {
    sql: `${sql} AND ${sqlUtf8TrimExpr("u.quote_number")} IN (${placeholders})`,
    params: [...params, ...quoteKeys],
  };
}

/**
 * Overdue (2+ days) quotes with zero follow-up after delivery.
 * First-pass is cheap date SQL; follow-up exclusion is batched IN lookups.
 */
async function resolveOverdueDelayedNoFollowupQuoteKeys(conn, filters) {
  const kpiFilters = sbiFiltersForOpenInstallationKpi(
    withDefaultOpenInstallationItemType(filters),
  );
  const cacheKey = `${openInstallationKpiCacheKey(kpiFilters, false)}:nofu`;
  const cached = OVERDUE_NO_FOLLOWUP_KEYS_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.at < OVERDUE_NO_FOLLOWUP_KEYS_TTL_MS) {
    return cached.keys;
  }
  const inflight = OVERDUE_NO_FOLLOWUP_KEYS_INFLIGHT.get(cacheKey);
  if (inflight) return inflight;

  const pending = (async () => {
    const where = buildOpenInstallationNeworderWhereSql(
      { ...kpiFilters, openInstallationBucket: "" },
      {
        overdueDelayedOnly: false,
        skipItemType: true,
        skipDispatchStatus: true,
        skipWarrantyRegistration: true,
      },
    );
    where.sql += `
      AND COALESCE(no.installation_status, 0) = 0
      AND no.delivery_date IS NOT NULL
      AND no.delivery_date < DATE_SUB(CURDATE(), INTERVAL ${OVERDUE_DELAYED_INSTALLATION_DAYS} DAY)`;
    const [rows] = await executeSqlCollationFallback(conn, (mode) => {
      const scoped = applyProductAndTempQuoteFilters(where.sql, where.params, mode);
      return {
        sql: `SELECT no.quote_number, no.delivered_on, no.delivery_date, no.contact, no.email
       FROM neworder no
       ${scoped.sql}
       LIMIT ${OVERDUE_DELAYED_QUOTE_SCAN_LIMIT}`,
        params: scoped.params,
      };
    });

    const kept = await filterOrdersWithoutPostDeliveryFollowup(conn, rows || []);
    const keys = [
      ...new Set(kept.map((r) => String(r.quote_number || "").trim()).filter(Boolean)),
    ];
    OVERDUE_NO_FOLLOWUP_KEYS_CACHE.set(cacheKey, { at: Date.now(), keys });
    return keys;
  })();

  OVERDUE_NO_FOLLOWUP_KEYS_INFLIGHT.set(cacheKey, pending);
  try {
    return await pending;
  } finally {
    OVERDUE_NO_FOLLOWUP_KEYS_INFLIGHT.delete(cacheKey);
  }
}

async function buildOpenInstallationNeworderWhereWithQuotePrefilters(
  conn,
  filters,
  {
    overdueDelayedOnly = false,
    skipItemType = false,
    skipDispatchStatus = false,
    skipWarrantyRegistration = false,
  } = {},
) {
  const parsed = parseSbiFilters(filters);
  const base = buildOpenInstallationNeworderWhereSql(filters, {
    overdueDelayedOnly,
    skipItemType,
    skipDispatchStatus,
    skipWarrantyRegistration,
  });

  if (parsed.instCompletedBy) {
    const quoteKeys = await resolveInstCompletedByQuoteKeys(conn, parsed.instCompletedBy);
    return { ...appendNeworderQuoteKeyInSql(base.sql, base.params, quoteKeys), quoteKeys };
  }
  if (parsed.openInstallationBucket === "installation_planned") {
    const quoteKeys = await resolveInstallationPlannedQuoteKeys(conn, filters);
    return { ...appendNeworderQuoteKeyInSql(base.sql, base.params, quoteKeys), quoteKeys };
  }
  if (parsed.openInstallationBucket === "completed") {
    let quoteKeys = await resolveInstallationCompletedQuoteKeys(conn);
    const productKeys = new Set(
      (await resolveQuotationProductQuoteKeys(conn)).map((k) => k.toLowerCase()),
    );
    quoteKeys = quoteKeys.filter((k) => productKeys.has(k.toLowerCase()));
    return { ...appendNeworderQuoteKeyInSql(base.sql, base.params, quoteKeys), quoteKeys };
  }
  if (parsed.openInstallationBucket === "delivery_pending") {
    return {
      sql: base.sql,
      params: base.params,
      quoteKeys: null,
      productTempExists: true,
    };
  }
  if (parsed.openInstallationBucket === "delivered_pending") {
    const includeKeys = await resolveDeliveredPendingIncludeQuoteKeys(conn);
    return {
      ...appendNeworderQuoteKeyInSql(base.sql, base.params, includeKeys),
      quoteKeys: includeKeys,
      productTempExists: true,
    };
  }
  if (overdueDelayedOnly || parsed.openInstallationBucket === "overdue_delayed") {
    const quoteKeys = await resolveOverdueDelayedNoFollowupQuoteKeys(conn, filters);
    return { ...appendNeworderQuoteKeyInSql(base.sql, base.params, quoteKeys), quoteKeys };
  }
  return { ...base, quoteKeys: null };
}

/** Same latest registration creator as list column u.registered_by / enrich GROUP_CONCAT. */
function sqlOpenInstallationQuoteLatestRegisteredByEquals(quoteNoColumn) {
  return `EXISTS (
    SELECT 1
    FROM dispatch d_reg
    LEFT JOIN warranty_products wp_reg
      ON ${sqlTrimUtf8EqColumns("wp_reg.serial_number", "d_reg.serial_no")}
    WHERE ${sqlTrimUtf8EqColumns("d_reg.quote_number", quoteNoColumn)}
      AND d_reg.serial_no IS NOT NULL
      AND ${sqlUtf8TrimExpr("d_reg.serial_no")} <> ''
    GROUP BY ${sqlUtf8TrimExpr("d_reg.quote_number")}
    HAVING TRIM(
      NULLIF(
        SUBSTRING_INDEX(
          SUBSTRING_INDEX(
            GROUP_CONCAT(
              CASE
                WHEN wp_reg.serial_number IS NOT NULL
                THEN CONCAT(
                  LPAD(wp_reg.id, 20, '0'),
                  '||',
                  DATE_FORMAT(COALESCE(wp_reg.created_at, wp_reg.invoice_date), '%Y-%m-%d'),
                  '||',
                  TRIM(COALESCE(wp_reg.created_by, ''))
                )
              END
              ORDER BY wp_reg.id DESC
              SEPARATOR ','
            ),
            ',',
            1
          ),
          '||',
          -1
        ),
        ''
      )
    ) = TRIM(?)
  )`;
}

/**
 * Open-installation bucket WHERE. Products join lives on the FROM clause (join plan).
 */
function buildOpenInstallationNeworderWhereSql(
  filters,
  {
    overdueDelayedOnly = false,
    skipItemType = false,
    skipDispatchStatus = false,
    skipWarrantyRegistration = false,
  } = {},
) {
  const f = parseSbiFilters(filters);
  const bucket = String(f.openInstallationBucket || "").trim().toLowerCase();

  let sql = `
    WHERE (no.is_cancelled = 0 OR no.is_cancelled IS NULL)
      AND (no.is_returned = 0 OR no.is_returned = 2 OR no.is_returned IS NULL)
  `;
  const params = [];

  const bucketWhere =
    bucket === "completed" ||
    bucket === "installation_planned" ||
    bucket === "delivered_pending" ||
    bucket === "delivery_pending"
      ? ""
      : buildNeworderOpenInstallationBucketWhereSql(bucket);
  if (bucketWhere) {
    sql += ` ${bucketWhere}`;
  } else if (bucket === "delivered_pending") {
    sql += ` AND ${NO_DELIVERED_INSTALLATION_PENDING_SQL}`;
  } else if (bucket === "delivery_pending") {
    sql += ` AND COALESCE(no.delivery_status, 0) = 0
      AND COALESCE(no.dispatch_status, 0) IN (1, 2)`;
  } else if (bucket === "overdue_delayed") {
    // Quote keys from no-follow-up resolver (see buildOpenInstallationNeworderWhereWithQuotePrefilters).
  } else if (bucket === "completed" || bucket === "installation_planned") {
    // Completed: INNER JOIN INSTALLATION COMPLETED SRs. Planned: quote-key prefilter.
  } else if (!bucket) {
    sql += ` AND COALESCE(no.installation_status, 0) = 0 AND no.delivery_date IS NOT NULL`;
  }

  return appendOpenInstallationNeworderExtraFilters(filters, sql, params, {
    overdueDelayedOnly,
    skipItemType,
    skipDispatchStatus,
    skipWarrantyRegistration,
  });
}

function buildDeliveryStatusPendingWhereSql(filters) {
  return buildOpenInstallationNeworderWhereSql({
    ...filters,
    openInstallationBucket: "delivery_pending",
  });
}

async function enrichOpenInstallationRowsWithDispatch(conn, rows) {
  if (!rows?.length) return rows || [];
  const quotes = [
    ...new Set(rows.map((r) => String(r.quote_number || "").trim()).filter(Boolean)),
  ];
  if (!quotes.length) return rows;

  const placeholders = quotes.map(() => "?").join(",");
  // Page quotes only (~10): dispatch + warranty_products for Registered badge.
  const [aggRows] = await conn.execute(
    `SELECT
       ${sqlUtf8TrimExpr("d.quote_number")} AS quote_key,
       GROUP_CONCAT(DISTINCT d.serial_no ORDER BY d.serial_no SEPARATOR ', ') AS serial_number,
       GROUP_CONCAT(DISTINCT d.item_code ORDER BY d.item_code SEPARATOR ', ') AS model,
       GROUP_CONCAT(DISTINCT d.item_name ORDER BY d.item_name SEPARATOR ', ') AS name,
       DATE_FORMAT(MAX(COALESCE(d.updated_at, d.created_at)), '%Y-%m-%d') AS dispatch_date,
       MAX(DATE_FORMAT(wp.installation_date, '%Y-%m-%d')) AS installed_date,
       MAX(CASE WHEN wp.serial_number IS NOT NULL THEN 1 ELSE 0 END) AS warranty_registered,
       NULLIF(
         SUBSTRING_INDEX(
           SUBSTRING_INDEX(
             SUBSTRING_INDEX(
               GROUP_CONCAT(
                 CASE
                   WHEN wp.serial_number IS NOT NULL
                   THEN CONCAT(
                     LPAD(wp.id, 20, '0'),
                     '||',
                     DATE_FORMAT(COALESCE(wp.created_at, wp.invoice_date), '%Y-%m-%d'),
                     '||',
                     TRIM(COALESCE(wp.created_by, ''))
                   )
                 END
                 ORDER BY wp.id DESC
                 SEPARATOR ','
               ),
               ',',
               1
             ),
             '||',
             2
           ),
           '||',
           -1
         ),
         ''
       ) AS registered_at,
       NULLIF(
         SUBSTRING_INDEX(
           SUBSTRING_INDEX(
             GROUP_CONCAT(
               CASE
                 WHEN wp.serial_number IS NOT NULL
                 THEN CONCAT(
                   LPAD(wp.id, 20, '0'),
                   '||',
                   DATE_FORMAT(COALESCE(wp.created_at, wp.invoice_date), '%Y-%m-%d'),
                   '||',
                   TRIM(COALESCE(wp.created_by, ''))
                 )
               END
               ORDER BY wp.id DESC
               SEPARATOR ','
             ),
             ',',
             1
           ),
           '||',
           -1
         ),
         ''
       ) AS registered_by
     FROM dispatch d
     INNER JOIN products_list pl_disp
       ON ${sqlTrimUtf8EqColumns("pl_disp.item_code", "d.item_code")}
     LEFT JOIN warranty_products wp
       ON ${sqlTrimUtf8EqColumns("wp.serial_number", "d.serial_no")}
     WHERE ${sqlUtf8TrimExpr("d.quote_number")} IN (${placeholders})
       AND d.serial_no IS NOT NULL
       AND ${sqlUtf8TrimExpr("d.serial_no")} <> ''
     GROUP BY ${sqlUtf8TrimExpr("d.quote_number")}`,
    quotes,
  );
  const byQuote = new Map(
    (aggRows || []).map((r) => [String(r.quote_key || "").trim().toLowerCase(), r]),
  );
  return rows.map((row) => {
    const hit = byQuote.get(String(row.quote_number || "").trim().toLowerCase());
    if (!hit) return row;
    const registered = Number(hit.warranty_registered) === 1;
    return {
      ...row,
      serial_number: hit.serial_number || row.serial_number || "",
      model: hit.model || row.model || "",
      name: hit.name || row.name || "",
      dispatch_date: hit.dispatch_date || row.dispatch_date || null,
      installed_date: hit.installed_date || row.installed_date || null,
      warranty_registered: registered ? 1 : 0,
      registered_at: registered ? hit.registered_at || null : null,
      registered_by: registered ? hit.registered_by || null : null,
    };
  });
}

const OPEN_INSTALLATION_LIST_SELECT = `
       no.id,
       no.order_id,
       no.quote_number,
       no.invoice_number,
       '' AS serial_number,
       NULL AS service_id,
       NULL AS service_details,
       '' AS model,
       '' AS name,
       no.delivery_location AS delivery_address,
       no.company_name,
       CASE
         WHEN ${sqlUtf8HasText("no.client_name")} THEN ${sqlUtf8TrimExpr("no.client_name")}
         ELSE NULL
       END AS contact_person,
       no.contact,
       no.email,
       no.state,
       no.created_by AS emp_name,
       no.created_by AS order_sales_person,
       NULL AS assigned_by,
       COALESCE(no.installation_status, 0) AS order_installation_status,
       COALESCE(no.dispatch_status, 0) AS order_dispatch_status,
       COALESCE(no.delivery_status, 0) AS order_delivery_status,
       DATE_FORMAT(NULLIF(no.delivery_date, '0000-00-00'), '%Y-%m-%d') AS delivery_date,
       DATE_FORMAT(NULLIF(no.delivered_on, '0000-00-00'), '%Y-%m-%d') AS delivered_on,
       0 AS pricing_total,
       0 AS total_qty,
       CASE
         WHEN no.delivery_date IS NULL OR no.delivery_date <= '1970-01-01' THEN 'scheduled'
         WHEN no.delivery_date < CURDATE() THEN 'overdue'
         WHEN no.delivery_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 10 DAY) THEN 'upcoming'
         ELSE 'scheduled'
       END AS installation_status,
       CASE
         WHEN no.delivered_on IS NOT NULL AND no.delivered_on > '1970-01-01'
         THEN DATEDIFF(no.delivered_on, CURDATE())
         ELSE DATEDIFF(NULLIF(no.delivery_date, '0000-00-00'), CURDATE())
       END AS days_until_installation,
       0 AS warranty_registered,
       NULL AS registered_at,
       NULL AS registered_by,
       NULL AS dispatch_date,
       NULL AS service_engineer,
       NULL AS third_party_engineer,
       CASE WHEN COALESCE(no.installation_status, 0) = 1 THEN 1 ELSE 0 END AS installation_completed,
       0 AS no_feedback_collected`;

async function excludeOpenInstallationTempSerialRows(conn, rows) {
  if (!rows?.length) return rows || [];
  const quotes = [
    ...new Set(rows.map((r) => String(r.quote_number || "").trim()).filter(Boolean)),
  ];
  if (!quotes.length) return rows;
  const placeholders = quotes.map(() => "?").join(",");
  const [hits] = await conn.execute(
    `SELECT DISTINCT ${sqlUtf8TrimExpr("d.quote_number")} AS quote_key
     FROM dispatch d
     WHERE ${sqlUtf8TrimExpr("d.quote_number")} IN (${placeholders})
       AND d.serial_no IS NOT NULL
       AND ${sqlUtf8HasText("d.serial_no")}
       AND ${sqlDispatchSerialIsTemp("d.serial_no")}`,
    quotes,
  );
  if (!hits?.length) return rows;
  const hide = new Set(
    hits.map((r) => String(r.quote_key || "").trim().toLowerCase()).filter(Boolean),
  );
  return rows.filter(
    (r) => !hide.has(String(r.quote_number || "").trim().toLowerCase()),
  );
}

async function filterOpenInstallationRowsToProductQuotes(conn, rows) {
  const quotes = [
    ...new Set(rows.map((r) => String(r.quote_number || "").trim()).filter(Boolean)),
  ];
  if (!quotes.length) return rows;
  const ph = quotes.map(() => "?").join(",");
  let keys = new Set();
  try {
    const [found] = await conn.execute(
      `SELECT DISTINCT TRIM(qi.quote_number) AS quote_key
       FROM quotation_items qi
       INNER JOIN products_list pl ON pl.item_code = qi.item_code
       WHERE TRIM(qi.quote_number) IN (${ph})`,
      quotes,
    );
    keys = new Set(
      (found || []).map((r) => String(r.quote_key || "").trim().toLowerCase()).filter(Boolean),
    );
  } catch (err) {
    if (!isMysqlCollationError(err)) throw err;
    const [found] = await conn.execute(
      `SELECT DISTINCT ${sqlUtf8TrimExpr("qi.quote_number")} AS quote_key
       FROM quotation_items qi
       INNER JOIN products_list pl ON ${sqlTrimUtf8EqColumns("pl.item_code", "qi.item_code")}
       WHERE ${sqlUtf8TrimExpr("qi.quote_number")} IN (${ph})`,
      quotes,
    );
    keys = new Set(
      (found || []).map((r) => String(r.quote_key || "").trim().toLowerCase()).filter(Boolean),
    );
  }
  return rows.filter((r) =>
    keys.has(String(r.quote_number || "").trim().toLowerCase()),
  );
}

/** First pages of Delivered: neworder only — no thousand-key IN() / mixed-pending CONVERT join. */
async function fetchDeliveredPendingFastPage(
  conn,
  filters,
  limit,
  skip,
  { deferServiceEnrich = true, deferDispatchEnrich = true } = {},
) {
  let sql = `
    WHERE (no.is_cancelled = 0 OR no.is_cancelled IS NULL)
      AND (no.is_returned = 0 OR no.is_returned = 2 OR no.is_returned IS NULL)
      AND ${NO_DELIVERED_INSTALLATION_PENDING_SQL}
  `;
  let extra = appendOpenInstallationNeworderExtraFilters(filters, sql, [], {
    skipItemType: true,
    skipDispatchStatus: true,
    skipWarrantyRegistration: true,
  });
  extra = appendNeworderQuoteKeyInSql(
    extra.sql,
    extra.params,
    await resolveDeliveredPendingIncludeQuoteKeys(conn),
  );
  const need = skip + limit;
  const overscan = Math.min(250, Math.max(need * 5, need + 20));
  const [rows] = await conn.execute(
    `SELECT ${OPEN_INSTALLATION_LIST_SELECT}
     FROM neworder no
     ${extra.sql}
     ORDER BY no.id DESC
     LIMIT ?`,
    [...extra.params, overscan],
  );
  let filtered = await excludeOpenInstallationTempSerialRows(conn, rows);
  filtered = await filterOpenInstallationRowsToProductQuotes(conn, filtered);
  const pageRows = filtered.slice(skip, skip + limit);
  let enriched = pageRows;
  if (!deferDispatchEnrich) {
    enriched = await enrichOpenInstallationRowsWithDispatch(conn, enriched);
  }
  if (!deferServiceEnrich) {
    enriched = await enrichOpenInstallationRowsWithServices(conn, enriched);
    enriched = enriched.filter(openInstallationRowHasDeliveredPendingWork);
  }
  return {
    total: undefined,
    hasMore: filtered.length > skip + limit || rows.length >= overscan,
    data: enriched,
  };
}

async function fetchOpenInstallationNeworderPage(
  conn,
  filters,
  limit,
  skip,
  {
    skipTotal = true,
    overdueDelayedOnly = false,
    where: prebuiltWhere = null,
    parallelEnrich = false,
    enrichConn = null,
    deferServiceEnrich = false,
    deferDispatchEnrich = false,
  } = {},
) {
  const parsed = parseSbiFilters(withDefaultOpenInstallationItemType(filters));
  const listBucket = String(parsed.openInstallationBucket || "").trim().toLowerCase();
  if (
    listBucket === "delivered_pending" &&
    skipTotal &&
    skip < 80 &&
    !overdueDelayedOnly &&
    !prebuiltWhere &&
    !openInstallationNeedsFullListShape(filters)
  ) {
    return fetchDeliveredPendingFastPage(conn, filters, limit, skip, {
      deferServiceEnrich,
      deferDispatchEnrich,
    });
  }
  const plan = prebuiltWhere
    ? {
        joinSql: "",
        extraWhere: "",
        skipItemType: false,
        skipDispatchStatus: false,
        skipWarrantyRegistration: false,
      }
    : openInstallationNeworderJoinPlan(parsed);
  const where =
    prebuiltWhere ??
    (await buildOpenInstallationNeworderWhereWithQuotePrefilters(
      conn,
      filters,
      {
        overdueDelayedOnly,
        skipItemType: plan.skipItemType,
        skipDispatchStatus: plan.skipDispatchStatus,
        skipWarrantyRegistration: plan.skipWarrantyRegistration,
      },
    ));
  if (!prebuiltWhere && plan.extraWhere) {
    where.sql += plan.extraWhere;
  }

  const [rows] = await executeSqlCollationFallback(conn, (mode) => {
    const scoped = where.productTempExists
      ? applyProductAndTempQuoteFilters(where.sql, where.params, mode)
      : where;
    return {
      sql: `SELECT
       ${OPEN_INSTALLATION_LIST_SELECT}
     FROM neworder no
     ${plan.joinSql}
     ${scoped.sql}
     ORDER BY no.id DESC
     LIMIT ? OFFSET ?`,
      params: [...scoped.params, limit, skip],
    };
  });

  const withoutTemp =
    listBucket === "delivery_pending" ||
    listBucket === "delivered_pending" ||
    listBucket === "overdue_delayed"
      ? await excludeOpenInstallationTempSerialRows(conn, rows)
      : rows;

  let enriched = withoutTemp;
  if (!deferDispatchEnrich || !deferServiceEnrich) {
    if (parallelEnrich && withoutTemp.length && !deferDispatchEnrich && !deferServiceEnrich) {
      const c2 = enrichConn ?? (await getDbConnection());
      const [dispatchRows, serviceRows] = await Promise.all([
        enrichOpenInstallationRowsWithDispatch(conn, withoutTemp),
        enrichOpenInstallationRowsWithServices(c2, withoutTemp),
      ]);
      enriched = mergeOpenInstallationParallelEnrichment(dispatchRows, serviceRows);
    } else {
      if (!deferDispatchEnrich) {
        enriched = await enrichOpenInstallationRowsWithDispatch(conn, enriched);
      }
      if (!deferServiceEnrich) {
        enriched = await enrichOpenInstallationRowsWithServices(conn, enriched);
      }
    }
    if (!deferServiceEnrich && enriched.length) {
      try {
        enriched = await enrichOpenInstallationRowsWithWarrantySiteContact(conn, enriched);
      } catch (err) {
        console.warn("[sbi open-installation] warranty site contact skipped:", err?.message || err);
      }
    }
  }

  if (
    listBucket === "delivered_pending" &&
    !deferServiceEnrich &&
    enriched.length
  ) {
    enriched = enriched.filter(openInstallationRowHasDeliveredPendingWork);
  }

  if (enriched.length && !deferServiceEnrich) {
    try {
      await enrichRowsWithLastMachineFollowup(conn, enriched, {
        machineIdField: null,
      });
    } catch (err) {
      console.warn("[sbi open-installation] last followup enrich skipped:", err?.message || err);
    }
  }

  let total;
  if (!skipTotal) {
    const [[countRow]] = await executeSqlCollationFallback(conn, (mode) => {
      const scoped = where.productTempExists
        ? applyProductAndTempQuoteFilters(where.sql, where.params, mode)
        : where;
      return {
        sql: `SELECT COUNT(*) AS cnt FROM neworder no ${plan.joinSql} ${scoped.sql}`,
        params: scoped.params,
      };
    });
    total = Number(countRow?.cnt || 0);
  }

  return {
    total,
    hasMore:
      total != null ? skip + enriched.length < total : enriched.length >= limit,
    data: enriched,
  };
}

async function countDeliveryStatusPending(conn, filters) {
  const where = buildDeliveryStatusPendingWhereSql(filters);
  const [[row]] = await conn.execute(
    `SELECT COUNT(*) AS cnt FROM neworder no ${where.sql}`,
    where.params,
  );
  return Number(row?.cnt || 0);
}

function jsonSafeOpenInstallationRows(rows) {
  return (rows || []).map((row) => {
    const out = {};
    for (const [key, value] of Object.entries(row)) {
      out[key] = typeof value === "bigint" ? Number(value) : value;
    }
    return out;
  });
}

/** Same WHERE as KPI/count — used by per-card table APIs so rows cannot go empty while cards show totals. */
export async function fetchOpenInstallationBucketList(
  filters = {},
  limit = 10,
  skip = 0,
  { deferServiceEnrich = true } = {},
) {
  const conn = await getDbConnection();
  const parsed = parseSbiFilters(withDefaultOpenInstallationItemType(filters));
  const page = await fetchOpenInstallationNeworderPage(
    conn,
    withDefaultOpenInstallationItemType(filters),
    Math.min(Math.max(Number(limit) || 10, 1), 200),
    Math.max(Number(skip) || 0, 0),
    {
      skipTotal: true,
      overdueDelayedOnly: parsed.openInstallationBucket === "overdue_delayed",
      deferServiceEnrich,
      deferDispatchEnrich: deferServiceEnrich,
    },
  );
  return {
    ...page,
    data: jsonSafeOpenInstallationRows(page.data),
  };
}

async function countOpenInstallationNeworder(conn, filters, { overdueDelayedOnly = false } = {}) {
  const parsed = parseSbiFilters(withDefaultOpenInstallationItemType(filters));
  if (parsed.openInstallationBucket === "delivered_pending") {
    return countInstallationPendingServiceRecords(conn, filters);
  }
  const plan = openInstallationNeworderJoinPlan(parsed);
  const where = await buildOpenInstallationNeworderWhereWithQuotePrefilters(conn, filters, {
    overdueDelayedOnly,
    skipItemType: plan.skipItemType,
    skipDispatchStatus: plan.skipDispatchStatus,
    skipWarrantyRegistration: plan.skipWarrantyRegistration,
  });
  if (plan.extraWhere) where.sql += plan.extraWhere;
  const [[row]] = await executeSqlCollationFallback(conn, (mode) => {
    const scoped = where.productTempExists
      ? applyProductAndTempQuoteFilters(where.sql, where.params, mode)
      : where;
    return {
      sql: `SELECT COUNT(*) AS cnt FROM neworder no ${plan.joinSql} ${scoped.sql}`,
      params: scoped.params,
    };
  });
  return Number(row?.cnt || 0);
}

/**
 * KPI cards — same COUNT(*) as the table per bucket (accurate).
 * Sequential on one connection (mysql2 cannot multiplex one conn).
 * Products only (spare-only quotes excluded).
 */
async function fetchOpenInstallationBreakdownByBuckets(conn, filters) {
  const kpiFilters = sbiFiltersForOpenInstallationKpi(
    withDefaultOpenInstallationItemType(filters),
  );
  const cacheKey = openInstallationKpiCacheKey(kpiFilters, false);
  const cached = OPEN_INSTALLATION_KPI_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.at < OPEN_INSTALLATION_KPI_TTL_MS) {
    const plannedReady = Number(cached.data?.installation_planned) > 0;
    const othersReady =
      Number(cached.data?.delivered_installation_pending) > 0 ||
      Number(cached.data?.delivery_pending_after_dispatch) > 0 ||
      Number(cached.data?.completed_installation) > 0 ||
      Number(cached.data?.total) > 0;
    if (plannedReady || !othersReady) return cached.data;
  }

  const data = parseOpenInstallationBreakdownRow(null);
  data.feedback_collected = 0;

  data.delivered_installation_pending = await countOpenInstallationNeworder(conn, {
    ...kpiFilters,
    openInstallationBucket: "delivered_pending",
  });
  data.delivery_pending_after_dispatch = await countOpenInstallationNeworder(conn, {
    ...kpiFilters,
    openInstallationBucket: "delivery_pending",
  });
  data.completed_installation = await countOpenInstallationNeworder(conn, {
    ...kpiFilters,
    openInstallationBucket: "completed",
  });
  data.total = await countOpenInstallationNeworder(conn, {
    ...kpiFilters,
    openInstallationBucket: "",
  });
  data.installation_planned = await countOpenInstallationNeworder(conn, {
    ...kpiFilters,
    openInstallationBucket: "installation_planned",
  });
  data.overdue_delayed_installation = (
    await resolveOverdueDelayedNoFollowupQuoteKeys(conn, kpiFilters)
  ).length;

  const allZero =
    !data.total &&
    !data.delivered_installation_pending &&
    !data.delivery_pending_after_dispatch &&
    !data.installation_planned &&
    !data.completed_installation;
  if (!allZero) {
    OPEN_INSTALLATION_KPI_CACHE.set(cacheKey, { at: Date.now(), data });
  }
  return data;
}

/** Public cards breakdown — list-accurate bucket counts (not lite SUM). */
export async function fetchOpenInstallationCardsBreakdown(filters = {}) {
  return loadOpenInstallationLiteBreakdown(filters);
}

const OPEN_INSTALLATION_KPI_CARD_SPEC = {
  "delivered-pending": {
    field: "delivered_installation_pending",
    openInstallationBucket: "delivered_pending",
  },
  delivered_pending: {
    field: "delivered_installation_pending",
    openInstallationBucket: "delivered_pending",
  },
  "overdue-delayed": {
    field: "overdue_delayed_installation",
    openInstallationBucket: "overdue_delayed",
  },
  overdue_delayed: {
    field: "overdue_delayed_installation",
    openInstallationBucket: "overdue_delayed",
  },
  "delivery-pending": {
    field: "delivery_pending_after_dispatch",
    openInstallationBucket: "delivery_pending",
  },
  delivery_pending: {
    field: "delivery_pending_after_dispatch",
    openInstallationBucket: "delivery_pending",
  },
  completed: {
    field: "completed_installation",
    openInstallationBucket: "completed",
  },
  planned: {
    field: "installation_planned",
    openInstallationBucket: "installation_planned",
  },
  "installation-planned": {
    field: "installation_planned",
    openInstallationBucket: "installation_planned",
  },
};

/**
 * One KPI card. Neworder cards share a single lite scan (cache / in-flight).
 */
export async function countOpenInstallationKpiBucket(filters, bucket) {
  const key = String(bucket || "")
    .trim()
    .toLowerCase()
    .replace(/_/g, "-");
  const spec =
    OPEN_INSTALLATION_KPI_CARD_SPEC[key] ||
    OPEN_INSTALLATION_KPI_CARD_SPEC[key.replace(/-/g, "_")];
  if (!spec) {
    return { field: null, count: 0 };
  }

  const kpiFilters = sbiFiltersForOpenInstallationKpi(
    withDefaultOpenInstallationItemType(filters),
  );

  if (spec.field === "installation_planned") {
    const conn = await getDbConnection();
    const count = await countOpenInstallationNeworder(conn, {
      ...kpiFilters,
      openInstallationBucket: "installation_planned",
    });
    return { field: spec.field, count };
  }

  if (spec.field === "overdue_delayed_installation") {
    const conn = await getDbConnection();
    const count = await countOpenInstallationNeworder(conn, {
      ...kpiFilters,
      openInstallationBucket: "overdue_delayed",
    });
    return { field: spec.field, count };
  }

  const data = await loadOpenInstallationLiteBreakdown(kpiFilters);
  return { field: spec.field, count: Number(data[spec.field] || 0) };
}

/** Fast total for open-installation list (separate API from rows). */
export async function countOpenInstallationSegment(segment, filters = {}) {
  const conn = await getDbConnection();
  if (segment === "open-installation" || segment === "overdue-delayed-installation") {
    const overdueDelayedOnly =
      segment === "overdue-delayed-installation" ||
      parseSbiFilters(filters).openInstallationBucket === "overdue_delayed";
    if (openInstallationNeedsFullListShape(filters)) {
      return countUpcomingInstallations(conn, filters, { overdueDelayedOnly });
    }
    return countOpenInstallationNeworder(
      conn,
      withDefaultOpenInstallationItemType(filters),
      { overdueDelayedOnly },
    );
  }
  return 0;
}

/** Open Installation is products-only (no spare-only quotes). */
export function withDefaultOpenInstallationItemType(filters) {
  return forceOpenInstallationProductsOnly(filters);
}

/**
 * One round-trip: list + bucket total + KPI breakdown (parallel DB work, shared WHERE once).
 */
export async function fetchOpenInstallationPageBundle(
  filters,
  limit,
  skip,
  { overdueDelayedOnly = false } = {},
) {
  if (openInstallationNeedsFullListShape(filters)) {
    const conn = await getDbConnection();
    const page = await fetchUpcomingInstallationsPage(conn, filters, limit, skip, {
      overdueDelayedOnly,
      includeBreakdown: true,
      skipTotal: false,
    });
    return {
      total: page.total,
      hasMore: page.hasMore,
      data: page.data,
      openInstallationBreakdown: page.openInstallationBreakdown,
    };
  }

  const withProducts = withDefaultOpenInstallationItemType(filters);
  const connList = await getDbConnection();
  const connKpi = await getDbConnection();
  const connEnrich = await getDbConnection();

  const where = await buildOpenInstallationNeworderWhereWithQuotePrefilters(connList, withProducts, {
    overdueDelayedOnly,
  });

  const [pageResult, breakdown] = await Promise.all([
    fetchOpenInstallationNeworderPage(connList, withProducts, limit, skip, {
      skipTotal: true,
      overdueDelayedOnly,
      where,
      parallelEnrich: true,
      enrichConn: connEnrich,
    }),
    fetchOpenInstallationBreakdown(connKpi, withProducts, { overdueDelayedOnly }),
  ]);

  const bucket = String(parseSbiFilters(withProducts).openInstallationBucket || "").trim();
  let total = bucket
    ? openInstallationBucketRecordCount(bucket, breakdown)
    : Number(breakdown?.total || 0);
  if (total <= 0) {
    const [[countRow]] = await connList.execute(
      `SELECT COUNT(*) AS cnt FROM neworder no ${where.sql}`,
      where.params,
    );
    total = Number(countRow?.cnt || 0);
  }

  const data = pageResult.data || [];
  return {
    total,
    hasMore: skip + data.length < total,
    data,
    openInstallationBreakdown: breakdown,
  };
}

async function fetchOpenInstallationQuotePageKeys(
  conn,
  filters,
  limit,
  skip,
  { overdueDelayedOnly = false } = {},
) {
  const parsed = parseSbiFilters(filters);
  if (overdueDelayedOnly || parsed.openInstallationBucket === "overdue_delayed") {
    const keys = await resolveOverdueDelayedNoFollowupQuoteKeys(conn, filters);
    return keys.slice(skip, skip + limit);
  }
  const type = resolveUpcomingInstallationType(parsed.itemType);
  const includeInstalledOrders = openInstallationNeedsInstalledOrders(
    parsed.openInstallationBucket,
  );
  const orderEligibility = { includeInstalledOrders, lite: true };
  const typeJoin = dispatchTypeJoin(type === "all" ? null : type);
  const quoteKey = sqlUtf8TrimExpr("d.quote_number");
  const bucketWhere = buildNeworderOpenInstallationBucketWhereSql(parsed.openInstallationBucket);

  const [rows] = await conn.execute(
    `SELECT no.quote_number
     FROM neworder no
     INNER JOIN (
       SELECT ${quoteKey} AS quote_key
       FROM dispatch d
       INNER JOIN neworder no_p
         ON ${sqlTrimUtf8EqColumns("no_p.quote_number", "d.quote_number")}
         AND ${pendingNeworderPredicates("no_p", orderEligibility)}
       ${typeJoin}
       WHERE 1=1
         ${dispatchSerialEligibleForInstallation("d", "no_p", { lite: true })}
       GROUP BY quote_key
     ) agg ON ${sqlTrimUtf8EqColumns("agg.quote_key", "no.quote_number")}
     WHERE ${pendingNeworderPredicates("no", orderEligibility)}
       ${bucketWhere}
     ORDER BY no.delivery_date ASC
     LIMIT ? OFFSET ?`,
    [limit, skip],
  );
  return rows.map((r) => String(r.quote_number || "").trim()).filter(Boolean);
}

/** Dispatch + service columns — second paint after raw list. */
export async function enrichOpenInstallationListServices(rows) {
  if (!rows?.length) return rows || [];
  const conn = await getDbConnection();
  const withDispatch = await enrichOpenInstallationRowsWithDispatch(conn, rows);
  const withServices = await enrichOpenInstallationRowsWithServices(conn, withDispatch);
  const merged = mergeOpenInstallationParallelEnrichment(withDispatch, withServices);
  let withSiteContact = merged;
  try {
    withSiteContact = await enrichOpenInstallationRowsWithWarrantySiteContact(conn, merged);
  } catch (err) {
    console.warn("[sbi open-installation enrich] warranty site contact skipped:", err?.message || err);
  }
  try {
    await enrichRowsWithLastMachineFollowup(conn, withSiteContact, { machineIdField: null });
  } catch (err) {
    console.warn("[sbi open-installation enrich] last followup skipped:", err?.message || err);
  }
  return withSiteContact;
}

async function fetchUpcomingInstallationsPage(
  conn,
  filters,
  limit,
  skip,
  {
    overdueDelayedOnly = false,
    includeBreakdown = false,
    skipTotal = false,
    deferServiceEnrich = false,
  } = {},
) {
  const parsed = parseSbiFilters(filters);

  // Default open-installation path: neworder page + tiny dispatch enrich (no full-table joins).
  // instCompletedBy is handled inside neworder WHERE via quote-key prefilter (still fast).
  const useNeworderFastPath =
    !parsed.serviceStatus &&
    !parsed.serviceEngineer &&
    !parsed.thirdPartyEngineer &&
    !parsed.assignedBy &&
    !parsed.registeredBy &&
    !parsed.orderDeliveryStatus &&
    !openInstallationNeedsFullListShape(filters);

  if (useNeworderFastPath) {
    const page = await fetchOpenInstallationNeworderPage(conn, filters, limit, skip, {
      skipTotal,
      overdueDelayedOnly,
      deferServiceEnrich,
      deferDispatchEnrich: deferServiceEnrich,
    });
    const breakdown = includeBreakdown
      ? await fetchOpenInstallationBreakdown(conn, filters, { overdueDelayedOnly })
      : undefined;
    return { ...page, openInstallationBreakdown: breakdown };
  }

  const listFilter = await withOverdueNoFollowupUpcomingFilter(
    conn,
    filters,
    buildUpcomingInstallationListFilterSql(filters),
    overdueDelayedOnly,
  );
  const baseParams = [...listFilter.params];
  const hasBucket = Boolean(parsed.openInstallationBucket);
  const orderBy = overdueDelayedOnly ? "u.delivery_date ASC" : "u.days_until_installation ASC";

  const useFastPage =
    !openInstallationNeedsFullListShape(filters) && !parsed.serviceStatus;

  let rows;
  if (useFastPage) {
    const quoteKeys = await fetchOpenInstallationQuotePageKeys(conn, filters, limit, skip, {
      overdueDelayedOnly,
    });
    if (!quoteKeys.length) {
      rows = [];
    } else {
      const listInner = buildOpenInstallationInnerQuery(filters, {
        forList: true,
        quoteKeys,
      });
      const keyParams = upcomingInstallationQuoteKeyParams(quoteKeys);
      const [enriched] = await conn.execute(
        `SELECT u.* FROM (${listInner}) u WHERE 1=1 ${listFilter.sql}
         ORDER BY ${orderBy}`,
        [...keyParams, ...baseParams],
      );
      rows = enriched;
    }
  } else {
    const listInner = buildOpenInstallationInnerQuery(filters, { forList: true });
    const [fullRows] = await conn.execute(
      `SELECT u.* FROM (${listInner}) u WHERE 1=1 ${listFilter.sql}
       ORDER BY ${orderBy}
       LIMIT ? OFFSET ?`,
      [...baseParams, limit, skip],
    );
    rows = fullRows;
  }

  const breakdownPromise = includeBreakdown
    ? fetchOpenInstallationBreakdown(conn, filters, { overdueDelayedOnly })
    : Promise.resolve(null);

  const countPromise =
    skipTotal || (includeBreakdown && !hasBucket)
      ? Promise.resolve(null)
      : conn.execute(
          `SELECT COUNT(*) AS cnt FROM (${buildOpenInstallationInnerQuery(filters, {
            forList: false,
          })}) u WHERE 1=1 ${listFilter.sql}`,
          baseParams,
        );

  const [openInstallationBreakdown, countExec] = await Promise.all([
    breakdownPromise,
    countPromise,
  ]);

  let total;
  let hasMore;
  if (skipTotal) {
    total = undefined;
    hasMore = rows.length >= limit;
  } else if (includeBreakdown && !hasBucket) {
    total = Number(openInstallationBreakdown?.total || 0);
    hasMore = skip + rows.length < total;
  } else {
    total = Number(countExec?.[0]?.[0]?.cnt || 0);
    hasMore = skip + rows.length < total;
  }

  return {
    total,
    hasMore,
    data: rows,
    openInstallationBreakdown: openInstallationBreakdown ?? undefined,
  };
}

export const NOT_INSTALLED_SQL = `(
  wp.installed_address IS NULL OR TRIM(wp.installed_address) = ''
)`;

export { INSTALLED_AFTER_REGISTERED_SQL, INSTALLATION_PENDING_AFTER_REGISTERED_SQL };

function wpTotalRegisteredAggregateSql(where) {
  return `SELECT
    COUNT(*) AS cnt,
    SUM(CASE WHEN ${INSTALLED_AFTER_REGISTERED_SQL} THEN 1 ELSE 0 END) AS installation_completed,
    SUM(CASE WHEN ${INSTALLATION_PENDING_AFTER_REGISTERED_SQL} THEN 1 ELSE 0 END) AS installation_pending
  FROM warranty_products wp ${where}`;
}

function parseTotalRegisteredAggregateRow(row) {
  return {
    total: Number(row?.cnt || 0),
    installation_completed: Number(row?.installation_completed || 0),
    installation_pending: Number(row?.installation_pending || 0),
  };
}

export const WARRANTY_END_DATE_SQL = `DATE_ADD(DATE(wp.installation_date), INTERVAL CAST(wp.warranty_period AS UNSIGNED) MONTH)`;

export const IN_WARRANTY_SQL = `(
  wp.installation_date IS NOT NULL
  AND wp.warranty_period IS NOT NULL
  AND TRIM(CAST(wp.warranty_period AS CHAR)) <> ''
  AND ${WARRANTY_END_DATE_SQL} >= CURDATE()
)`;

export const EXPIRED_WARRANTY_SQL = `(
  wp.installation_date IS NOT NULL
  AND wp.warranty_period IS NOT NULL
  AND TRIM(CAST(wp.warranty_period AS CHAR)) <> ''
  AND ${WARRANTY_END_DATE_SQL} < CURDATE()
)`;

export const WARRANTY_EXPIRING_30_DAYS_SQL = `(
  wp.installation_date IS NOT NULL
  AND wp.warranty_period IS NOT NULL
  AND TRIM(CAST(wp.warranty_period AS CHAR)) <> ''
  AND ${WARRANTY_END_DATE_SQL} >= CURDATE()
  AND ${WARRANTY_END_DATE_SQL} <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)
)`;

export const DUE_WARRANTY_EXPIRY_SQL = `(
  wp.installation_date IS NOT NULL
  AND wp.warranty_period IS NOT NULL
  AND TRIM(CAST(wp.warranty_period AS CHAR)) <> ''
  AND (
    ${WARRANTY_END_DATE_SQL} < CURDATE()
    OR ${WARRANTY_END_DATE_SQL} <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)
  )
)`;

export const PENDING_SERVICE_SQL = `(
  UPPER(TRIM(COALESCE(sr.status, ''))) NOT IN ('COMPLETED', 'CANCELLED')
)`;

/** Open Complaints card — pending complaint service records only (not installation, etc.). */
export const OPEN_COMPLAINTS_SQL = `(
  UPPER(TRIM(COALESCE(sr.service_type, ''))) = 'COMPLAINT'
)`;

const OPEN_COMPLAINTS_SR_JOIN = `FROM service_records sr
  LEFT JOIN warranty_products wp
    ON TRIM(sr.serial_number) COLLATE utf8mb4_unicode_ci = TRIM(wp.serial_number) COLLATE utf8mb4_unicode_ci`;

/** Open-completions table: one row per serial; extra complaints only on serial-reports. */
function openComplaintsListSerialPartitionSql() {
  return `CASE
    WHEN ${sqlUtf8HasText("sr.serial_number")} THEN ${sqlUtf8TrimExpr("sr.serial_number")}
    ELSE CONCAT('__empty__', CAST(sr.service_id AS CHAR))
  END`;
}

function openComplaintsListDedupRowNumberSql() {
  return `ROW_NUMBER() OVER (
    PARTITION BY ${openComplaintsListSerialPartitionSql()}
    ORDER BY COALESCE(sr.complaint_date, sr.reg_date) DESC, sr.service_id DESC
  )`;
}

const OPEN_COMPLAINTS_DEDUP_COUNT_JOIN = `FROM service_records sr
  LEFT JOIN warranty_products wp
    ON TRIM(sr.serial_number) COLLATE utf8mb4_unicode_ci = TRIM(wp.serial_number) COLLATE utf8mb4_unicode_ci`;

async function countOpenComplaintsDedupedInWhere(conn, where, params) {
  const dedupRn = openComplaintsListDedupRowNumberSql();
  const [[countRow]] = await conn.execute(
    `SELECT COUNT(*) AS cnt
     FROM (
       SELECT ${dedupRn} AS _oc_serial_rn
       ${OPEN_COMPLAINTS_DEDUP_COUNT_JOIN}
       ${where}
     ) oc_dedup
     WHERE oc_dedup._oc_serial_rn = 1`,
    params,
  );
  return Number(countRow?.cnt || 0);
}

function parseOpenCompletionsComplaintKpiRow(row) {
  return {
    total_complaints_registered: Number(row?.total_complaints_registered || 0),
    pending_complaint: Number(row?.pending_complaint || 0),
    planned_complaint: Number(row?.planned_complaint || 0),
    completed_complaint: Number(row?.completed_complaint || 0),
    pending_by_customer: Number(row?.pending_by_customer || 0),
    pending_for_spares: Number(row?.pending_for_spares || 0),
    pending_over_48h_no_plan: Number(row?.pending_over_48h_no_plan || 0),
    google_feedback: Number(row?.google_feedback || 0),
  };
}

/** Complaint KPI cards — all statuses; respects filters except status (pass kpi filters without serviceStatus). */
function openCompletionsListFilters(filters) {
  const f = parseSbiFilters(filters);
  const bucket = normalizeOpenCompletionsBucket(f.openCompletionsBucket) || "total_registered";
  return {
    ...f,
    openCompletionsBucket: bucket,
    serviceStatus: "",
  };
}

async function fetchOpenCompletionsComplaintsPage(conn, filters, limit, skip, { skipTotal = false } = {}) {
  await ensureServiceReportStepsTable();
  await ensureServiceRecordsCreatedByColumn(conn);
  await ensureWarrantyProductRelocateAddressColumn(conn);
  const f = openCompletionsListFilters(filters);
  const bucketSql = buildOpenCompletionsBucketWhereSql(f.openCompletionsBucket);
  const srFilter = buildServiceRecordFilterSql(f, {
    dateExpr: "COALESCE(sr.planned_date, sr.complaint_date, sr.reg_date)",
  });
  const where = `WHERE ${OPEN_COMPLAINTS_SQL} ${bucketSql.sql} ${srFilter.sql}`;
  const baseParams = [...bucketSql.params, ...srFilter.params];
  const join = `FROM service_records sr
    LEFT JOIN warranty_products wp
      ON TRIM(sr.serial_number) COLLATE utf8mb4_unicode_ci = TRIM(wp.serial_number) COLLATE utf8mb4_unicode_ci
    LEFT JOIN service_report_steps srs ON srs.service_id = sr.service_id`;

  const dedupRn = openComplaintsListDedupRowNumberSql();

  let total = 0;
  if (!skipTotal) {
    const [[countRow]] = await conn.execute(
      `SELECT COUNT(*) AS cnt
       FROM (
         SELECT ${dedupRn} AS _oc_serial_rn
         ${join}
         ${where}
       ) oc_dedup
       WHERE oc_dedup._oc_serial_rn = 1`,
      baseParams,
    );
    total = Number(countRow?.cnt || 0);
  }

  const [rows] = await conn.execute(
    `SELECT
       oc.service_id,
       oc.serial_number,
       oc.service_type,
       oc.status,
       oc.status_description,
       oc.complaint_date,
       oc.reg_date,
       oc.planned_date,
       oc.complaint_summary,
       oc.assigned_to,
       oc.assigned_to_type,
       oc.assigned_to_id,
       oc.third_party_engineer_id,
       oc.engineer_assigned_by,
       oc.created_by,
       oc.completed_date,
       oc.completed_by_service_engineer,
       oc.pre_completion,
       oc.after_completion,
       oc.mail_sent,
       oc.service_rating,
       oc.final_feedback_on_call,
       oc.service_followup_at,
       oc.google_feedback_collected,
       oc.google_feedback_collection,
       oc.google_feedback_proof,
       oc.machine_id,
       oc.customer_name,
       oc.model,
       oc.contact,
       oc.email,
       oc.state,
       oc.invoice_number,
       oc.invoice_file,
       oc.relocate_address,
       oc.original_installed_address,
       oc.site_person,
       oc.site_contact,
       oc.site_email,
       oc.site_person_designation,
       oc.contact_person,
       oc.product_name,
       oc.video_360,
       oc.video_problem,
       oc.video_damaged,
       oc.video_completion,
       oc.serial_complaint_count
     FROM (
       SELECT
         sr.service_id,
         sr.serial_number,
         sr.service_type,
         sr.status,
         sr.status_description,
         sr.complaint_date,
         sr.reg_date,
         sr.planned_date,
         sr.complaint_summary,
         sr.assigned_to,
         sr.assigned_to_type,
         sr.assigned_to_id,
         sr.third_party_engineer_id,
         sr.engineer_assigned_by,
         sr.created_by,
         sr.completed_date,
         sr.completed_by_service_engineer,
         sr.pre_completion,
         sr.after_completion,
         sr.mail_sent,
         sr.service_rating,
         sr.final_feedback_on_call,
         sr.service_followup_at,
         sr.google_feedback_collected,
         sr.google_feedback_collection,
         sr.google_feedback_proof,
         wp.id AS machine_id,
         wp.customer_name,
         wp.model,
         wp.contact,
         wp.email,
         wp.state,
         wp.invoice_number,
         wp.invoice_file,
         wp.relocate_address,
         wp.installed_address AS original_installed_address,
         wp.site_person,
         COALESCE(NULLIF(TRIM(wp.site_contact), ''), NULLIF(TRIM(wp.contact), '')) AS site_contact,
         wp.site_email,
         wp.site_person_designation,
         wp.contact_person,
         wp.product_name,
         srs.video_360,
         srs.video_problem,
         srs.video_damaged,
         srs.video_completion,
         (
           SELECT COUNT(*)
           FROM service_records sr_sc
           WHERE UPPER(TRIM(COALESCE(sr_sc.service_type, ''))) = 'COMPLAINT'
             AND CHAR_LENGTH(TRIM(CONVERT(sr_sc.serial_number USING utf8mb4))) > 0
             AND TRIM(CONVERT(sr_sc.serial_number USING utf8mb4))
               = TRIM(CONVERT(sr.serial_number USING utf8mb4))
         ) AS serial_complaint_count,
         ${dedupRn} AS _oc_serial_rn
       ${join}
       ${where}
     ) oc
     WHERE oc._oc_serial_rn = 1
     ORDER BY COALESCE(oc.complaint_date, oc.reg_date) DESC, oc.service_id DESC
     LIMIT ? OFFSET ?`,
    [...baseParams, limit, skip],
  );

  try {
    await enrichRowsWithLastMachineFollowup(conn, rows);
  } catch (err) {
    console.warn("[sbi open-completions] last followup enrich skipped:", err?.message || err);
  }

  try {
    await enrichOrderDeliveryAddress(conn, rows);
  } catch (err) {
    console.warn("[sbi open-completions] delivery address enrich skipped:", err?.message || err);
  }

  try {
    await enrichWarrantyRowsRelocationHistory(conn, rows);
  } catch (err) {
    console.warn("[sbi open-completions] relocation history enrich skipped:", err?.message || err);
  }

  return {
    total,
    data: rows,
    hasMore: rows.length >= limit,
  };
}

const SERIAL_COMPLAINTS_COMPLETED_ONLY_SQL = `AND UPPER(TRIM(COALESCE(sr.status, ''))) = 'COMPLETED'`;

/** Serial-reports page: completed complaints + installations for one serial. */
const SERIAL_REPORTS_SERVICE_TYPES_SQL = `(
  UPPER(TRIM(COALESCE(sr.service_type, ''))) IN ('COMPLAINT', 'INSTALLATION')
)`;

const SERIAL_COMPLAINTS_HISTORY_SELECT = `SELECT
       sr.service_id,
       sr.serial_number,
       sr.service_type,
       sr.status,
       CASE
         WHEN EXISTS (
           SELECT 1 FROM service_quick_reports sqr
           WHERE sqr.service_id = sr.service_id
         ) THEN 'Service Report'
         WHEN EXISTS (
           SELECT 1 FROM service_video sv
           WHERE sv.service_id = sr.service_id
         ) THEN 'Video Call'
         ELSE 'Manual'
       END AS report_type,
       sr.status_description,
       sr.complaint_date,
       sr.reg_date,
       sr.planned_date,
       sr.complaint_summary,
       sr.assigned_to,
       sr.assigned_to_type,
       sr.assigned_to_id,
       sr.third_party_engineer_id,
       sr.engineer_assigned_by,
       sr.created_by,
       sr.completed_date,
       sr.completed_by_service_engineer,
       sr.pre_completion,
       sr.after_completion,
       sr.mail_sent,
       sr.service_rating,
       sr.final_feedback_on_call,
       sr.service_followup_at,
       sr.google_feedback_collected,
       sr.google_feedback_collection,
       sr.google_feedback_proof,
       wp.id AS machine_id,
       wp.customer_name,
       wp.customer_address,
       wp.model,
       wp.contact,
       wp.email,
       wp.state,
       wp.invoice_number,
       wp.relocate_address,
       wp.installed_address AS original_installed_address,
       wp.site_person,
       COALESCE(NULLIF(TRIM(wp.site_contact), ''), NULLIF(TRIM(wp.contact), '')) AS site_contact,
       wp.site_email,
       wp.site_person_designation,
       wp.contact_person,
       wp.product_name,
       wp.created_by AS registered_by,
       srs.video_360,
       srs.video_problem,
       srs.video_damaged,
       srs.video_completion,
       0 AS serial_complaint_count`;

const SERIAL_COMPLAINTS_HISTORY_JOIN = `FROM service_records sr
    LEFT JOIN warranty_products wp
      ON ${sqlTrimUtf8EqColumns("sr.serial_number", "wp.serial_number")}
    LEFT JOIN service_report_steps srs ON srs.service_id = sr.service_id`;

/** Complaints + installations for many serials (machine-reports customer view). */
export async function fetchComplaintInstallationHistoryForSerials(
  conn,
  serialNumbers,
  { completedOnly = true, limit = 200 } = {},
) {
  const serials = [
    ...new Set(
      (serialNumbers || []).map((s) => String(s || "").trim()).filter(Boolean),
    ),
  ];
  if (!serials.length) return [];

  const statusSql = completedOnly ? SERIAL_COMPLAINTS_COMPLETED_ONLY_SQL : "";
  const serialCol = `${sqlUtf8TrimExpr("sr.serial_number")} COLLATE ${UTF8_COLLATE}`;
  const ph = serials
    .map(() => `TRIM(CONVERT(? USING utf8mb4)) COLLATE ${UTF8_COLLATE}`)
    .join(", ");
  const where = `WHERE ${SERIAL_REPORTS_SERVICE_TYPES_SQL} ${statusSql}
    AND ${serialCol} IN (${ph})`;

  const [rows] = await conn.execute(
    `${SERIAL_COMPLAINTS_HISTORY_SELECT}
     ${SERIAL_COMPLAINTS_HISTORY_JOIN}
     ${where}
     ORDER BY COALESCE(sr.completed_date, sr.complaint_date, sr.reg_date) DESC, sr.service_id DESC
     LIMIT ?`,
    [...serials, Math.min(Math.max(Number(limit) || 200, 1), 1000)],
  );
  return rows || [];
}

/** Completed complaints + installations for one serial (serial-reports page). */
export async function fetchSerialComplaintsHistory(serialNumber) {
  const serial = String(serialNumber || "").trim();
  if (!serial) {
    return { meta: { serial_number: "", model: null, customer_name: null, product_name: null }, data: [] };
  }

  const conn = await getDbConnection();
  await ensureServiceReportStepsTable();
  await ensureServiceQuickReportsTable();
  await ensureServiceVideoTable(conn);
  await ensureServiceRecordsCreatedByColumn(conn);
  await ensureWarrantyProductRelocateAddressColumn(conn);

  const rows = await fetchComplaintInstallationHistoryForSerials(conn, [serial], {
    completedOnly: true,
    limit: 200,
  });

  try {
    await enrichRowsWithLastMachineFollowup(conn, rows);
  } catch (err) {
    console.warn("[sbi serial-reports] last followup enrich skipped:", err?.message || err);
  }
  try {
    await enrichOrderDeliveryAddress(conn, rows);
  } catch (err) {
    console.warn("[sbi serial-complaints] delivery address enrich skipped:", err?.message || err);
  }
  try {
    await enrichWarrantyRowsRelocationHistory(conn, rows);
  } catch (err) {
    console.warn("[sbi serial-complaints] relocation history enrich skipped:", err?.message || err);
  }

  try {
    const expenseMap = await fetchExpensesByServiceIds(
      conn,
      rows.map((r) => r.service_id),
    );
    attachExpensesToServiceRows(rows, expenseMap);
  } catch (err) {
    console.warn("[sbi serial-reports] expenses enrich skipped:", err?.message || err);
    for (const row of rows) {
      if (!Array.isArray(row.expenses)) row.expenses = [];
    }
  }

  let meta = {
    serial_number: serial,
    model: null,
    customer_name: null,
    product_name: null,
    customer_address: null,
    delivery_address: null,
  };
  const first = rows[0];
  if (first) {
    meta = {
      serial_number: serial,
      model: first.model ?? null,
      customer_name: first.customer_name ?? null,
      product_name: first.product_name ?? null,
      customer_address: first.customer_address ?? null,
      delivery_address: first.delivery_address ?? null,
    };
  } else {
    const [wpRows] = await conn.execute(
      `SELECT serial_number, invoice_number, customer_name, customer_address, model, product_name
       FROM warranty_products wp
       WHERE ${sqlTrimUtf8Eq("wp.serial_number")}
       LIMIT 1`,
      [serial],
    );
    if (wpRows[0]) {
      await enrichOrderDeliveryAddress(conn, wpRows);
      meta = {
        serial_number: serial,
        model: wpRows[0].model ?? null,
        customer_name: wpRows[0].customer_name ?? null,
        product_name: wpRows[0].product_name ?? null,
        customer_address: wpRows[0].customer_address ?? null,
        delivery_address: wpRows[0].delivery_address ?? null,
      };
    }
  }

  return { meta, data: rows };
}

/** Fast total for one open-completions KPI card table. */
export async function countOpenCompletionsComplaintSegment(filters = {}) {
  const conn = await getDbConnection();
  await ensureServiceReportStepsTable();
  const f = openCompletionsListFilters(filters);
  const bucketSql = buildOpenCompletionsBucketWhereSql(f.openCompletionsBucket);
  const srFilter = buildServiceRecordFilterSql(f, {
    dateExpr: "COALESCE(sr.planned_date, sr.complaint_date, sr.reg_date)",
  });
  const where = `WHERE ${OPEN_COMPLAINTS_SQL} ${bucketSql.sql} ${srFilter.sql}`;
  const baseParams = [...bucketSql.params, ...srFilter.params];

  return countOpenComplaintsDedupedInWhere(conn, where, baseParams);
}

const OPEN_COMPLAINTS_KPI_BUCKET_FIELDS = [
  ["total_complaints_registered", "total_registered"],
  ["pending_complaint", "pending"],
  ["planned_complaint", "planned"],
  ["completed_complaint", "completed"],
  ["pending_by_customer", "pending_by_customer"],
  ["pending_for_spares", "pending_for_spares"],
  ["pending_over_48h_no_plan", "pending_over_48h_no_plan"],
  ["google_feedback", "google_feedback"],
];

export async function fetchOpenCompletionsComplaintKpiBreakdown(conn, filters = {}) {
  const f = parseSbiFilters(filters);
  const kpiFilters = { ...f, serviceStatus: "" };
  const srFilter = buildServiceRecordFilterSql(kpiFilters, {
    dateExpr: "COALESCE(sr.planned_date, sr.complaint_date, sr.reg_date)",
  });

  const entries = await Promise.all(
    OPEN_COMPLAINTS_KPI_BUCKET_FIELDS.map(async ([field, bucket]) => {
      try {
        const bucketSql = buildOpenCompletionsBucketWhereSql(bucket);
        const where = `WHERE ${OPEN_COMPLAINTS_SQL} ${bucketSql.sql} ${srFilter.sql}`;
        const params = [...bucketSql.params, ...srFilter.params];
        const cnt = await countOpenComplaintsDedupedInWhere(conn, where, params);
        return [field, cnt];
      } catch (err) {
        console.warn(`[open-completions kpi] ${field} count skipped:`, err?.message || err);
        return [field, 0];
      }
    }),
  );

  return parseOpenCompletionsComplaintKpiRow(Object.fromEntries(entries));
}

/** INSTALLATION SRs with status PLANNED (not IN PROGRESS) — matches user-facing “planned” status. */
async function countInstallationStrictPlannedServiceRecords(conn, filters = {}) {
  const f = parseSbiFilters(filters);
  const kpiFilters = { ...f, serviceStatus: "" };
  const srFilter = buildServiceRecordFilterSql(kpiFilters, {
    dateExpr: "COALESCE(sr.planned_date, sr.complaint_date, sr.reg_date)",
  });
  const needsWp = serviceRecordFilterNeedsWpJoin(f);
  const fromJoin = needsWp
    ? `FROM service_records sr
       LEFT JOIN warranty_products wp
         ON ${sqlTrimUtf8EqColumns("sr.serial_number", "wp.serial_number")}`
    : `FROM service_records sr`;
  const [[row]] = await conn.execute(
    `SELECT COUNT(DISTINCT sr.service_id) AS cnt
     ${fromJoin}
     WHERE ${SQL_SERVICE_RECORD_INSTALLATION_PLANNED} ${srFilter.sql}`,
    srFilter.params,
  );
  return Number(row?.cnt || 0);
}

/** Sum of planned installation SRs + planned complaint SRs (deduped complaint rows). */
export async function fetchPlannedInstallationAndComplaintTotal(filters = {}) {
  const conn = await getDbConnection();
  const [installationPlanned, ocBreakdown] = await Promise.all([
    countInstallationStrictPlannedServiceRecords(conn, filters),
    fetchOpenCompletionsComplaintKpiBreakdown(conn, filters),
  ]);
  const complaintPlanned = Number(ocBreakdown.planned_complaint || 0);
  return Number(installationPlanned || 0) + complaintPlanned;
}

/** Open Installation — pending installation jobs from Service Records (view_service_reports). */
export const OPEN_INSTALLATIONS_SQL = `(
  UPPER(TRIM(COALESCE(sr.service_type, ''))) = 'INSTALLATION'
)`;

function serviceRecordFilterNeedsWpJoin(f) {
  return Boolean(f.search || f.model || f.serial || (f.state && !f.assignedTo));
}

export async function fetchActiveAmcKpiBreakdown(conn, filters = {}) {
  const f = parseSbiFilters(filters);
  const amcFilter = buildAmcFilterSql(f);
  const [rows] = await conn.execute(
    `SELECT
       SUM(CASE WHEN ${ACTIVE_AMC_SQL} THEN 1 ELSE 0 END) AS active_amc,
       SUM(CASE WHEN ${AMC_EXPIRING_30_DAYS_SQL} THEN 1 ELSE 0 END) AS expiring_30_days,
       SUM(CASE WHEN ${EXPIRED_AMC_SQL} THEN 1 ELSE 0 END) AS expired_amc
     FROM amc_cmc
     WHERE 1=1 ${amcFilter.sql}`,
    amcFilter.params,
  );
  const row = rows?.[0] || {};
  return {
    active_amc: Number(row.active_amc || 0),
    expiring_30_days: Number(row.expiring_30_days || 0),
    expired_amc: Number(row.expired_amc || 0),
  };
}

export async function fetchActiveWarrantyKpiBreakdown(conn, filters = {}) {
  const f = parseSbiFilters(filters);
  const wpFilter = buildWpFilterSql(f);
  const [rows] = await conn.execute(
    `SELECT
       SUM(CASE WHEN ${IN_WARRANTY_SQL} THEN 1 ELSE 0 END) AS active_warranty,
       SUM(CASE WHEN ${WARRANTY_EXPIRING_30_DAYS_SQL} THEN 1 ELSE 0 END) AS expiring_30_days,
       SUM(CASE WHEN ${EXPIRED_WARRANTY_SQL} THEN 1 ELSE 0 END) AS expired_warranty
     FROM warranty_products wp
     WHERE 1=1 ${wpFilter.sql}`,
    wpFilter.params,
  );
  const row = rows?.[0] || {};
  return {
    active_warranty: Number(row.active_warranty || 0),
    expiring_30_days: Number(row.expiring_30_days || 0),
    expired_warranty: Number(row.expired_warranty || 0),
  };
}

async function computeServiceBeforeInstallationHubCounts(filters, { viewerRole } = {}) {
  const f = parseSbiFilters(filters);
  const serviceEngineersOnly = limitExpenseRowsToServiceEngineers(viewerRole);
  const pool = await getDbConnection();
  const wpFilter = buildWpFilterSql(f);
  const srFilter = buildServiceRecordFilterSql(f, {
    dateExpr: "COALESCE(sr.planned_date, sr.complaint_date)",
  });
  const amcFilter = buildAmcFilterSql(f);
  const needsWp = serviceRecordFilterNeedsWpJoin(f);

  const wpSql = `SELECT
       COUNT(*) AS total_registered,
       SUM(CASE WHEN ${IN_WARRANTY_SQL} THEN 1 ELSE 0 END) AS active_warranty,
       SUM(CASE WHEN ${DUE_WARRANTY_EXPIRY_SQL} THEN 1 ELSE 0 END) AS due_warranty_expiry
     FROM warranty_products wp
     WHERE 1=1 ${wpFilter.sql}`;

  const srSql = needsWp
    ? `SELECT COUNT(*) AS open_completions
       FROM service_records sr
       LEFT JOIN warranty_products wp
         ON ${sqlTrimUtf8EqColumns("sr.serial_number", "wp.serial_number")}
       WHERE ${PENDING_SERVICE_SQL}
         AND ${OPEN_COMPLAINTS_SQL}
         ${srFilter.sql}`
    : `SELECT COUNT(*) AS open_completions
       FROM service_records sr
       WHERE ${PENDING_SERVICE_SQL}
         AND ${OPEN_COMPLAINTS_SQL}
         ${srFilter.sql}`;

  const amcSql = `SELECT
       SUM(CASE WHEN ${ACTIVE_AMC_SQL} THEN 1 ELSE 0 END) AS active_amc,
       SUM(CASE WHEN ${DUE_AMC_SQL} THEN 1 ELSE 0 END) AS due_amc_expiring
     FROM amc_cmc
     WHERE 1=1 ${amcFilter.sql}`;

  const t0 = Date.now();
  const [wpResult, srResult, amcResult, expensePendingApproval] = await Promise.all([
    pool.execute(wpSql, wpFilter.params),
    pool.execute(srSql, srFilter.params),
    pool.execute(amcSql, amcFilter.params),
    countExpensePendingApproval(pool, {
      from: f.from,
      to: f.to,
      serviceEngineersOnly,
    }),
  ]);

  const wpRow = wpResult[0]?.[0];
  const srRow = srResult[0]?.[0];
  const amcRow = amcResult[0]?.[0];
  const oiCached = OPEN_INSTALLATION_KPI_CACHE.get(openInstallationKpiCacheKey(
    sbiFiltersForOpenInstallationKpi(withDefaultOpenInstallationItemType(f)),
    false,
  ));

  const data = {
    total_registered: Number(wpRow?.total_registered || 0),
    open_installation: null,
    delivered_installation_pending:
      oiCached?.data?.delivered_installation_pending != null
        ? Number(oiCached.data.delivered_installation_pending)
        : null,
    open_completions: Number(srRow?.open_completions || 0),
    overdue_delayed_installation: null,
    active_warranty: Number(wpRow?.active_warranty || 0),
    due_warranty_expiry: Number(wpRow?.due_warranty_expiry || 0),
    active_amc: Number(amcRow?.active_amc || 0),
    due_amc_expiring: Number(amcRow?.due_amc_expiring || 0),
    expense_pending_approval: Number(expensePendingApproval || 0),
    machine_followup: null,
  };

  if (Date.now() - t0 > 800) {
    console.warn(`[sbi hub] fast counts ${Date.now() - t0}ms`);
  }
  return data;
}

export async function fetchServiceBeforeInstallationHubCounts(
  filters = {},
  { viewerRole } = {},
) {
  const f = parseSbiFilters(filters);
  const serviceEngineersOnly = limitExpenseRowsToServiceEngineers(viewerRole);
  const cacheKey = JSON.stringify({ f, serviceEngineersOnly });
  const now = Date.now();
  const cached = HUB_COUNTS_CACHE.get(cacheKey);
  if (cached && now - cached.at < HUB_COUNTS_TTL_MS) {
    return cached.data;
  }

  const run = () => {
    const pending = computeServiceBeforeInstallationHubCounts(filters, { viewerRole })
      .then((data) => {
        HUB_COUNTS_CACHE.set(cacheKey, { at: Date.now(), data });
        HUB_COUNTS_INFLIGHT.delete(cacheKey);
        return data;
      })
      .catch((err) => {
        HUB_COUNTS_INFLIGHT.delete(cacheKey);
        throw err;
      });
    HUB_COUNTS_INFLIGHT.set(cacheKey, pending);
    return pending;
  };

  if (cached && now - cached.at < HUB_COUNTS_STALE_MS) {
    if (!HUB_COUNTS_INFLIGHT.has(cacheKey)) void run().catch(() => {});
    return cached.data;
  }
  if (HUB_COUNTS_INFLIGHT.has(cacheKey)) return HUB_COUNTS_INFLIGHT.get(cacheKey);
  return run();
}

export async function fetchServiceBeforeInstallationSegmentPage(segment, options = {}) {
  if (!isServiceBeforeInstallationSegment(segment)) {
    throw new Error("Invalid segment");
  }

  const filters = parseSbiFilters(options);
  const limit = Math.min(Math.max(Number(options.limit) || 50, 1), 200);
  const skip = Math.max(Number(options.skip) || 0, 0);
  const deferTotal = Boolean(options.deferTotal);

  const conn = await getDbConnection();
  const safeLimit = limit;
  const safeSkip = skip;

  if (segment === "open-installation") {
    if (options.breakdownOnly) {
      const openInstallationBreakdown = await fetchOpenInstallationBreakdownByBuckets(
        conn,
        filters,
      );
      return {
        total: openInstallationBreakdown.total,
        data: [],
        openInstallationBreakdown,
      };
    }
    return fetchUpcomingInstallationsPage(conn, filters, safeLimit, safeSkip, {
      overdueDelayedOnly: false,
      includeBreakdown: options.includeOpenInstallationBreakdown !== false,
      skipTotal: Boolean(options.skipTotal),
      deferServiceEnrich: options.deferServiceEnrich !== false,
    });
  }

  if (segment === "machine-followup") {
    return fetchMachineFollowupPage(conn, filters, safeLimit, safeSkip, {
      skipTotal: Boolean(options.skipTotal),
    });
  }

  if (segment === "open-completions") {
    return fetchOpenCompletionsComplaintsPage(conn, filters, safeLimit, safeSkip, {
      skipTotal: Boolean(options.skipTotal),
    });
  }

  if (segment === "overdue-delayed-installation") {
    return fetchUpcomingInstallationsPage(conn, filters, safeLimit, safeSkip, {
      overdueDelayedOnly: true,
      includeBreakdown: options.includeOpenInstallationBreakdown !== false,
      skipTotal: Boolean(options.skipTotal),
      deferServiceEnrich: options.deferServiceEnrich !== false,
    });
  }

  if (segment === "active-amc" || segment === "due-amc-expiring") {
    const filterSql =
      segment === "due-amc-expiring"
        ? DUE_AMC_SQL
        : activeAmcBucketBaseSql(parseSbiFilters(filters).amcBucket);
    const amcFilter = buildAmcFilterSql(filters);
    const where = `WHERE ${filterSql} ${amcFilter.sql}`;
    const baseParams = [...amcFilter.params];

    const [[countRow]] = await conn.execute(
      `SELECT COUNT(*) AS cnt FROM amc_cmc ${where}`,
      baseParams,
    );

    const [rows] = await conn.execute(
      `SELECT
         id,
         serial_number,
         company_name,
         contact,
         email,
         model,
         status,
         amc_start_datetime,
         amc_end_datetime,
         created_by
       FROM amc_cmc
       ${where}
       ORDER BY amc_end_datetime ASC
       LIMIT ? OFFSET ?`,
      [...baseParams, safeLimit, safeSkip],
    );

    try {
      await enrichRowsWithLastMachineFollowup(conn, rows);
    } catch (err) {
      console.warn("[sbi amc] last followup enrich skipped:", err?.message || err);
    }

    return {
      total: Number(countRow?.cnt || 0),
      data: rows,
    };
  }

  let filterSql = "1=1";
  await ensureWarrantyProductRelocateAddressColumn(conn);
  if (segment === "total-registered") filterSql = "1=1";
  else if (segment === "active-warranty") {
    filterSql = activeWarrantyBucketBaseSql(parseSbiFilters(filters).warrantyBucket);
  }
  else if (segment === "due-warranty-expiry") filterSql = DUE_WARRANTY_EXPIRY_SQL;

  let customerIdMatchKeys = null;
  if (segment === "total-registered") {
    const customerId = effectiveTotalRegisteredCustomerId(filters);
    if (customerId) {
      customerIdMatchKeys = await resolveCustomerIdWpMatchKeys(conn, customerId);
    }
  }
  const wpListOpts =
    segment === "total-registered"
      ? { totalRegisteredList: true, customerIdMatchKeys, omitTeamFilters: true }
      : undefined;
  const wpFilter = buildWpFilterSql(filters, wpListOpts);
  const breakdownWpFilter =
    segment === "total-registered"
      ? buildWpFilterSql(filters, {
          omitRegisteredInstallation: true,
          totalRegisteredList: true,
          customerIdMatchKeys,
          omitTeamFilters: true,
        })
      : wpFilter;
  const where = `WHERE ${filterSql} ${wpFilter.sql}`;
  const breakdownWhere = `WHERE ${filterSql} ${breakdownWpFilter.sql}`;
  const baseParams = [...wpFilter.params];
  const breakdownParams = [...breakdownWpFilter.params];

  const fetchLimit = deferTotal ? safeLimit + 1 : safeLimit;

  const loadRows = async () => {
    let rows;
    if (segment === "total-registered") {
      const t0 = Date.now();
      rows = await fetchTotalRegisteredBasePage(conn, where, baseParams, fetchLimit, safeSkip);
      const tBase = Date.now();
      const pageRows = deferTotal ? rows.slice(0, safeLimit) : rows;
      await enrichTotalRegisteredRows(conn, pageRows, {
        matchRegisteredFollowupHistory: true,
      });
      const tEnrich = Date.now();
      if (tEnrich - t0 > 800) {
        console.warn(
          `[sbi total-registered] base=${tBase - t0}ms enrich=${tEnrich - tBase}ms rows=${pageRows.length}`,
        );
      }
      return { rows: pageRows, hasExtra: deferTotal && rows.length > safeLimit };
    }
    rows = await fetchSimpleWarrantyProductPage(conn, where, baseParams, fetchLimit, safeSkip);
    const pageRows = deferTotal ? rows.slice(0, safeLimit) : rows;
    if (segment === "active-warranty" && pageRows.length) {
      await enrichTotalRegisteredRows(conn, pageRows);
    } else if (pageRows.length) {
      try {
        await enrichRowsWithLastMachineFollowup(conn, pageRows);
      } catch (err) {
        console.warn("[sbi warranty list] last followup enrich skipped:", err?.message || err);
      }
    }
    return { rows: pageRows, hasExtra: deferTotal && rows.length > safeLimit };
  };

  const runBreakdownAgg = async () => {
    if (segment !== "total-registered") return null;
    const [result] = await conn.execute(wpTotalRegisteredAggregateSql(breakdownWhere), breakdownParams);
    const agg = parseTotalRegisteredAggregateRow(result[0]);
    return {
      total_registered: agg.total,
      installation_pending: agg.installation_pending,
      installation_completed: agg.installation_completed,
    };
  };

  if (deferTotal) {
    const countPromise = conn.execute(`SELECT COUNT(*) AS cnt FROM warranty_products wp ${where}`, baseParams);
    const [{ rows, hasExtra }, countResult, installationBreakdown] = await Promise.all([
      loadRows(),
      countPromise,
      runBreakdownAgg(),
    ]);
    const countRow = countResult[0]?.[0];
    return {
      total: null,
      data: rows,
      hasMore: hasExtra,
      installationBreakdown: installationBreakdown ?? undefined,
      listTotal: Number(countRow?.cnt || 0),
    };
  }

  const [countResult, loaded, installationBreakdown] = await Promise.all([
    conn.execute(`SELECT COUNT(*) AS cnt FROM warranty_products wp ${where}`, baseParams),
    loadRows(),
    runBreakdownAgg(),
  ]);
  const countRow = countResult[0]?.[0];
  const listTotal = Number(countRow?.cnt || 0);

  return {
    total: listTotal,
    data: loaded.rows,
    hasMore: safeSkip + loaded.rows.length < listTotal,
    installationBreakdown: installationBreakdown ?? undefined,
  };
}

export async function countWarrantyProductsSegment(conn, segment, filters = {}) {
  let filterSql = "1=1";
  if (segment === "active-warranty") {
    filterSql = activeWarrantyBucketBaseSql(parseSbiFilters(filters).warrantyBucket);
  } else if (segment === "due-warranty-expiry") filterSql = DUE_WARRANTY_EXPIRY_SQL;
  else if (segment !== "total-registered") return 0;

  let customerIdMatchKeys = null;
  if (segment === "total-registered") {
    const customerId = effectiveTotalRegisteredCustomerId(filters);
    if (customerId) {
      customerIdMatchKeys = await resolveCustomerIdWpMatchKeys(conn, customerId);
    }
  }
  const wpFilter = buildWpFilterSql(filters, {
    totalRegisteredList: segment === "total-registered",
    customerIdMatchKeys,
    omitTeamFilters: segment === "total-registered",
  });
  const where = `WHERE ${filterSql} ${wpFilter.sql}`;
  const [[row]] = await conn.execute(wpTotalRegisteredAggregateSql(where), [...wpFilter.params]);
  return parseTotalRegisteredAggregateRow(row).total;
}

function wpSegmentBaseFilterSql(segment) {
  if (segment === "total-registered") return "1=1";
  if (segment === "active-warranty") return IN_WARRANTY_SQL;
  if (segment === "due-warranty-expiry") return DUE_WARRANTY_EXPIRY_SQL;
  return null;
}

const WP_FILTER_OPTIONS_CACHE = new Map();
const OPEN_FILTER_OPTIONS_CACHE = new Map();
const TOTAL_REGISTERED_FILTER_OPTIONS_CACHE = new Map();
const FILTER_OPTIONS_INFLIGHT = new Map();
/** Name lists change rarely — long TTL + segment-only key keeps dropdown opens cheap. */
const FILTER_OPTIONS_TTL_MS = 10 * 60 * 1000;
const FILTER_OPTIONS_NAME_LIMIT = 250;

function mapDistinctNameRows(rows, limit = FILTER_OPTIONS_NAME_LIMIT) {
  const out = [];
  const seen = new Set();
  for (const r of rows || []) {
    const name = String(r?.name || "").trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  out.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
  return out.slice(0, limit);
}

function getCachedFilterOptions(cache, cacheKey) {
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.at < FILTER_OPTIONS_TTL_MS) {
    return cached.data;
  }
  return null;
}

async function withFilterOptionsInflight(cacheKey, cache, loader) {
  const hit = getCachedFilterOptions(cache, cacheKey);
  if (hit) return hit;

  const existing = FILTER_OPTIONS_INFLIGHT.get(cacheKey);
  if (existing) return existing;

  const promise = (async () => {
    const data = await loader();
    cache.set(cacheKey, { at: Date.now(), data });
    return data;
  })().finally(() => {
    FILTER_OPTIONS_INFLIGHT.delete(cacheKey);
  });

  FILTER_OPTIONS_INFLIGHT.set(cacheKey, promise);
  return promise;
}

/**
 * Total Registered dropdowns only.
 * Names come from small master tables (rep_list / third_party_service_engineers),
 * not a DISTINCT scan of warranty_products.
 *
 * GET /api/service-before-installation/total-registered/filters
 */
const TOTAL_REGISTERED_SUGGESTION_LIMIT = 5000;

function mapDistinctValueRows(rows, valueKey = "value", limit = TOTAL_REGISTERED_SUGGESTION_LIMIT) {
  const out = [];
  const seen = new Set();
  for (const r of rows || []) {
    const val = String(r?.[valueKey] ?? r?.name ?? "").trim();
    if (!val) continue;
    const key = val.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(val);
  }
  out.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true }));
  return out.slice(0, limit);
}

export async function fetchTotalRegisteredFilterOptions() {
  const cacheKey = "total-registered";
  return withFilterOptionsInflight(cacheKey, TOTAL_REGISTERED_FILTER_OPTIONS_CACHE, async () => {
    const conn = await getDbConnection();
    const limit = TOTAL_REGISTERED_SUGGESTION_LIMIT;

    const [[serialRows], [modelRows], [stateRows], [customerRows]] = await Promise.all([
      conn.execute(
        `SELECT DISTINCT TRIM(wp.serial_number) AS value
         FROM warranty_products wp
         WHERE wp.serial_number IS NOT NULL
           AND TRIM(wp.serial_number) <> ''
         ORDER BY value ASC
         LIMIT ${limit}`,
      ),
      conn.execute(
        `SELECT DISTINCT TRIM(wp.model) AS value
         FROM warranty_products wp
         WHERE wp.model IS NOT NULL
           AND TRIM(wp.model) <> ''
         ORDER BY value ASC
         LIMIT ${limit}`,
      ),
      conn.execute(
        `SELECT DISTINCT TRIM(wp.state) AS value
         FROM warranty_products wp
         WHERE wp.state IS NOT NULL
           AND TRIM(wp.state) <> ''
         ORDER BY value ASC
         LIMIT ${limit}`,
      ),
      conn.execute(
        `SELECT DISTINCT CAST(c.customer_id AS CHAR) AS value
         FROM customers c
         WHERE c.customer_id IS NOT NULL
           AND (
             (
               TRIM(COALESCE(c.phone, '')) <> ''
               AND EXISTS (
                 SELECT 1 FROM warranty_products wp
                 WHERE TRIM(COALESCE(wp.contact, '')) <> ''
                   AND TRIM(wp.contact) = TRIM(c.phone)
               )
             )
             OR (
               TRIM(COALESCE(c.email, '')) <> ''
               AND EXISTS (
                 SELECT 1 FROM warranty_products wp
                 WHERE TRIM(COALESCE(wp.email, '')) <> ''
                   AND LOWER(TRIM(wp.email)) = LOWER(TRIM(c.email))
               )
             )
           )
         ORDER BY CAST(c.customer_id AS UNSIGNED) ASC
         LIMIT ${limit}`,
      ),
    ]);

    return {
      customerIds: mapDistinctValueRows(customerRows),
      serials: mapDistinctValueRows(serialRows),
      models: mapDistinctValueRows(modelRows),
      states: mapDistinctValueRows(stateRows),
    };
  });
}

/**
 * Lightweight name lists for warranty segments.
 * Avoids wp⋈dispatch⋈neworder UNION and window-ranked joins (those timed out the pool).
 */
export async function fetchServiceBeforeInstallationWpFilterOptions(segment, _filters = {}) {
  const base = wpSegmentBaseFilterSql(segment);
  if (!base) return null;

  const cacheKey = `wp:${segment}`;
  return withFilterOptionsInflight(cacheKey, WP_FILTER_OPTIONS_CACHE, async () => {
    const conn = await getDbConnection();
    const limit = FILTER_OPTIONS_NAME_LIMIT;

    // Sales: one light DISTINCT on warranty_products only (no neworder / dispatch joins).
    const [salesRows] = await conn.execute(
      `SELECT DISTINCT wp.created_by AS name
       FROM warranty_products wp
       WHERE ${base}
         AND wp.created_by IS NOT NULL
         AND TRIM(wp.created_by) <> ''
       ORDER BY name ASC
       LIMIT ${limit}`,
    );

    let repSalesRows = [];
    if (segment === "active-warranty") {
      const [repRows] = await conn.execute(
        `SELECT username AS name
         FROM rep_list
         WHERE status = 1
           AND UPPER(TRIM(COALESCE(userRole, ''))) LIKE '%SALES%'
           AND TRIM(username) <> ''
         ORDER BY username ASC
         LIMIT ${limit}`,
      );
      repSalesRows = repRows || [];
    }

    // Engineers: master tables (same as assignment dropdowns) — not service_records scan.
    const [internalRows] = await conn.execute(
      `SELECT username AS name
       FROM rep_list
       WHERE status = 1 AND TRIM(userRole) = 'SERVICE ENGINEER'
       ORDER BY username ASC
       LIMIT ${limit}`,
    );

    let thirdRows = [];
    try {
      const [rows] = await conn.execute(
        `SELECT name
         FROM third_party_service_engineers
         WHERE status = 'active'
           AND name IS NOT NULL
           AND TRIM(name) <> ''
         ORDER BY name ASC
         LIMIT ${limit}`,
      );
      thirdRows = rows || [];
    } catch {
      thirdRows = [];
    }

    return {
      salesPersons: mapDistinctNameRows([...(salesRows || []), ...(repSalesRows || [])]),
      serviceEngineers: mapDistinctNameRows(internalRows),
      thirdPartyEngineers: mapDistinctNameRows(thirdRows),
    };
  });
}

/**
 * Fast open-installation dropdown names.
 * Uses small engineer master tables (same as assignment dropdowns) — no service_records /
 * neworder / warranty DISTINCT scans.
 */
const SBI_MODEL_SUGGESTION_LIMIT = 2000;

async function fetchSbiModelFilterSuggestions(conn) {
  const limit = SBI_MODEL_SUGGESTION_LIMIT;
  const [wpRows] = await conn.execute(
    `SELECT DISTINCT TRIM(wp.model) AS value
     FROM warranty_products wp
     WHERE wp.model IS NOT NULL
       AND TRIM(wp.model) <> ''
     ORDER BY value ASC
     LIMIT ${limit}`,
  );
  let dispatchRows = [];
  try {
    const [rows] = await conn.execute(
      `SELECT DISTINCT TRIM(d.item_code) AS value
       FROM dispatch d
       WHERE d.item_code IS NOT NULL
         AND TRIM(d.item_code) <> ''
         AND COALESCE(d.stock_deducted, 0) = 1
       ORDER BY value ASC
       LIMIT ${limit}`,
    );
    dispatchRows = rows || [];
  } catch {
    dispatchRows = [];
  }
  const merged = mapDistinctValueRows([...(wpRows || []), ...dispatchRows]);
  return merged;
}

async function fetchOpenInstallationFilterOptions(conn) {
  const models = await fetchSbiModelFilterSuggestions(conn);
  const [salesRows] = await conn.execute(
    `SELECT username AS name
     FROM rep_list
     WHERE status = 1
       AND TRIM(userRole) IN (
         'SALES', 'ADMIN', 'BACK OFFICE', 'SALES CUM BACKOFFICE', 'SALES HEAD', 'GEM PORTAL'
       )
     ORDER BY username ASC
     LIMIT ${FILTER_OPTIONS_NAME_LIMIT}`,
  );

  const [internalRows] = await conn.execute(
    `SELECT username AS name
     FROM rep_list
     WHERE status = 1 AND TRIM(userRole) = 'SERVICE ENGINEER'
     ORDER BY username ASC
     LIMIT ${FILTER_OPTIONS_NAME_LIMIT}`,
  );

  let thirdRows = [];
  try {
    const [rows] = await conn.execute(
      `SELECT name
       FROM third_party_service_engineers
       WHERE status = 'active'
         AND name IS NOT NULL
         AND TRIM(name) <> ''
       ORDER BY name ASC
       LIMIT ${FILTER_OPTIONS_NAME_LIMIT}`,
    );
    thirdRows = rows || [];
  } catch {
    thirdRows = [];
  }

  const serviceEngineers = mapDistinctNameRows(internalRows);
  const thirdPartyEngineers = mapDistinctNameRows(thirdRows);
  const instCompletedBys = mapDistinctNameRows([
    ...serviceEngineers.map((name) => ({ name })),
    ...thirdPartyEngineers.map((name) => ({ name })),
  ]);

  return {
    salesPersons: mapDistinctNameRows(salesRows),
    serviceEngineers,
    thirdPartyEngineers,
    instCompletedBys,
    assignedBys: [],
    registeredBys: [],
    models,
  };
}

async function fetchOpenCompletionsFilterOptions(conn) {
  return {
    models: await fetchSbiModelFilterSuggestions(conn),
    salesPersons: [],
    serviceEngineers: [],
    thirdPartyEngineers: [],
    instCompletedBys: [],
    assignedBys: [],
    registeredBys: [],
  };
}

/** Distinct sales / engineer names for open-installation list filters. */
export async function fetchServiceBeforeInstallationSegmentFilterOptions(segment, filters = {}) {
  if (segment === "total-registered" || segment === "machine-followup") {
    return fetchTotalRegisteredFilterOptions();
  }
  if (segment === "active-warranty" || segment === "due-warranty-expiry") {
    return fetchServiceBeforeInstallationWpFilterOptions(segment, filters);
  }
  if (segment === "open-completions") {
    const cacheKey = "open-completions-models";
    return withFilterOptionsInflight(cacheKey, OPEN_FILTER_OPTIONS_CACHE, async () => {
      const conn = await getDbConnection();
      return fetchOpenCompletionsFilterOptions(conn);
    });
  }
  if (segment !== "open-installation" && segment !== "overdue-delayed-installation") {
    return null;
  }

  // Shared cache for both open + overdue — same name universe.
  const cacheKey = "open-installation";
  return withFilterOptionsInflight(cacheKey, OPEN_FILTER_OPTIONS_CACHE, async () => {
    const conn = await getDbConnection();
    return fetchOpenInstallationFilterOptions(conn);
  });
}
