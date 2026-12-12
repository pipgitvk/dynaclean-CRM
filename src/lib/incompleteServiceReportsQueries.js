import { getDbConnection } from "@/lib/db";
import { parseSbiFilters } from "@/lib/serviceBeforeInstallationFilters";
import {
  INCOMPLETE_SERVICE_REPORTS_BUCKETS,
  normalizeIncompleteServiceReportsBucket,
} from "@/lib/incompleteServiceReportsHub";

const TABLE = "incomplete_service_reports";

function normStatusSql(column) {
  return `UPPER(TRIM(REPLACE(COALESCE(${column}, ''), '_', ' ')))`;
}

/**
 * One KPI bucket per service — derived from the latest incomplete_service_reports row only.
 */
export function incompleteServiceReportsLatestBucketExpr(alias = "isr") {
  const pending = normStatusSql(`${alias}.pending_status`);
  const engineer = normStatusSql(`${alias}.engineer_status`);
  const recordStatus = normStatusSql(`${alias}.service_record_status`);
  return `CASE
    WHEN ${pending} IN ('REQUIRES THE SPARES', 'PENDING FOR SPARES', 'PENDING BY US')
      OR ${engineer} IN ('REQUIRES THE SPARES', 'PENDING FOR SPARES', 'PENDING BY US')
    THEN 'pending_for_spares'
    WHEN ${pending} = 'RESCHEDULE REQUEST' OR ${engineer} = 'RESCHEDULE REQUEST'
    THEN 'reschedule_requests'
    WHEN ${pending} = 'ACCEPTED REQUEST' OR ${engineer} = 'ACCEPTED REQUEST'
    THEN 'accepted_request'
    WHEN ${alias}.service_engineer_status = 1
    THEN 'followup_by_service_engineer'
    WHEN ${recordStatus} NOT IN ('COMPLETED', '')
      OR ${pending} IN ('NOT COMPLETED', 'NOT COMPLETE', 'INCOMPLETE')
      OR ${engineer} IN ('NOT COMPLETED', 'NOT COMPLETE', 'INCOMPLETE')
    THEN 'not_completed'
    ELSE 'not_completed'
  END`;
}

/** Latest row per service_id (by created_at, then id). */
const LATEST_ISR_SUBQUERY = `
  (
    SELECT isr_l.*
    FROM (
      SELECT isr_inner.*,
        ROW_NUMBER() OVER (
          PARTITION BY isr_inner.service_id
          ORDER BY isr_inner.created_at DESC, isr_inner.id DESC
        ) AS _isr_rn
      FROM \`${TABLE}\` isr_inner
    ) isr_l
    WHERE isr_l._isr_rn = 1
  ) isr
`;

function dateWhereClause(filters) {
  const f = parseSbiFilters(filters);
  const parts = [];
  const params = [];
  if (f.from) {
    parts.push(` AND DATE(COALESCE(isr.service_date, isr.created_at)) >= ?`);
    params.push(f.from);
  }
  if (f.to) {
    parts.push(` AND DATE(COALESCE(isr.service_date, isr.created_at)) <= ?`);
    params.push(f.to);
  }
  return { sql: parts.join(""), params };
}

/** Filter latest rows whose current bucket matches the selected KPI card. */
export function incompleteServiceReportsBucketSql(bucket) {
  const b = normalizeIncompleteServiceReportsBucket(bucket) || "not_completed";
  const allowed = new Set(INCOMPLETE_SERVICE_REPORTS_BUCKETS);
  const key = allowed.has(b) ? b : "not_completed";
  return {
    sql: ` AND (${incompleteServiceReportsLatestBucketExpr("isr")}) = ?`,
    params: [key],
  };
}

/**
 * KPI counts — one row per service (latest snapshot only).
 */
export async function fetchIncompleteServiceReportsKpiBreakdown(filters = {}, conn) {
  const db = conn || (await getDbConnection());
  const { sql: dateSql, params: dateParams } = dateWhereClause(filters);
  const bucketExpr = incompleteServiceReportsLatestBucketExpr("isr");

  const [rows] = await db.query(
    `
    SELECT
      SUM(CASE WHEN (${bucketExpr}) = 'followup_by_service_engineer' THEN 1 ELSE 0 END) AS followup_by_service_engineer,
      SUM(CASE WHEN (${bucketExpr}) = 'reschedule_requests' THEN 1 ELSE 0 END) AS reschedule_requests,
      SUM(CASE WHEN (${bucketExpr}) = 'not_completed' THEN 1 ELSE 0 END) AS not_completed,
      SUM(CASE WHEN (${bucketExpr}) = 'accepted_request' THEN 1 ELSE 0 END) AS accepted_request,
      SUM(CASE WHEN (${bucketExpr}) = 'pending_for_spares' THEN 1 ELSE 0 END) AS pending_for_spares,
      COUNT(*) AS total
    FROM ${LATEST_ISR_SUBQUERY}
    WHERE 1=1
    ${dateSql}
    `,
    dateParams,
  );

  const row = rows?.[0] || {};
  return {
    followup_by_service_engineer: Number(row.followup_by_service_engineer || 0),
    reschedule_requests: Number(row.reschedule_requests || 0),
    not_completed: Number(row.not_completed || 0),
    accepted_request: Number(row.accepted_request || 0),
    pending_for_spares: Number(row.pending_for_spares || 0),
    total: Number(row.total || 0),
  };
}

export async function countIncompleteServiceReportsForBucket(filters = {}, conn) {
  const db = conn || (await getDbConnection());
  const f = parseSbiFilters(filters);
  const bucket = normalizeIncompleteServiceReportsBucket(f.incompleteServiceReportsBucket) || "not_completed";
  const { sql: dateSql, params: dateParams } = dateWhereClause(filters);
  const { sql: bucketSql, params: bucketParams } = incompleteServiceReportsBucketSql(bucket);

  const [rows] = await db.query(
    `SELECT COUNT(*) AS cnt FROM ${LATEST_ISR_SUBQUERY} WHERE 1=1 ${dateSql} ${bucketSql}`,
    [...dateParams, ...bucketParams],
  );
  return Number(rows?.[0]?.cnt || 0);
}

export async function fetchIncompleteServiceReportsPage(
  filters = {},
  limit = 50,
  skip = 0,
  { skipTotal = false } = {},
  conn,
) {
  const db = conn || (await getDbConnection());
  const f = parseSbiFilters(filters);
  const bucket = normalizeIncompleteServiceReportsBucket(f.incompleteServiceReportsBucket) || "not_completed";
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
  const safeSkip = Math.max(Number(skip) || 0, 0);
  const { sql: dateSql, params: dateParams } = dateWhereClause(filters);
  const { sql: bucketSql, params: bucketParams } = incompleteServiceReportsBucketSql(bucket);
  const where = `WHERE 1=1 ${dateSql} ${bucketSql}`;
  const baseParams = [...dateParams, ...bucketParams];
  const bucketExpr = incompleteServiceReportsLatestBucketExpr("isr");

  let total = 0;
  if (!skipTotal) {
    const [countRows] = await db.query(
      `SELECT COUNT(*) AS cnt FROM ${LATEST_ISR_SUBQUERY} ${where}`,
      baseParams,
    );
    total = Number(countRows?.[0]?.cnt || 0);
  }

  const [rows] = await db.query(
    `
    SELECT
      isr.id,
      isr.service_id,
      isr.service_type,
      isr.service_record_status,
      isr.pending_status,
      isr.engineer_status,
      isr.service_engineer_status,
      isr.service_date,
      isr.reschedule_date,
      isr.reschedule_note,
      isr.status_note,
      isr.created_at,
      (${bucketExpr}) AS latest_bucket,
      COALESCE(
        NULLIF(TRIM(isr.engineer_status), ''),
        NULLIF(TRIM(isr.pending_status), ''),
        NULLIF(TRIM(isr.service_record_status), '')
      ) AS latest_status,
      sr.serial_number,
      COALESCE(NULLIF(TRIM(sr.customer_name), ''), wp.customer_name) AS customer_name,
      COALESCE(NULLIF(TRIM(wp.model), ''), NULLIF(TRIM(wp.product_name), '')) AS model,
      sr.status AS current_service_status,
      sr.assigned_to,
      sr.planned_date,
      sr.complaint_date,
      (
        SELECT GROUP_CONCAT(ir.id ORDER BY ir.id SEPARATOR ',')
        FROM installation_reports ir
        WHERE ir.service_id = isr.service_id
      ) AS installation_report_ids
    FROM ${LATEST_ISR_SUBQUERY}
    LEFT JOIN service_records sr ON sr.service_id = isr.service_id
    LEFT JOIN warranty_products wp
      ON TRIM(sr.serial_number) COLLATE utf8mb4_unicode_ci = TRIM(wp.serial_number) COLLATE utf8mb4_unicode_ci
    ${where}
    ORDER BY isr.created_at DESC, isr.id DESC
    LIMIT ? OFFSET ?
    `,
    [...baseParams, safeLimit, safeSkip],
  );

  const data = rows || [];
  const hasMore = skipTotal ? data.length >= safeLimit : safeSkip + data.length < total;

  return { total, data, hasMore };
}