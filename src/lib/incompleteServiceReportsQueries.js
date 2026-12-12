import { getDbConnection } from "@/lib/db";
import { parseSbiFilters } from "@/lib/serviceBeforeInstallationFilters";
import {
  INCOMPLETE_SERVICE_REPORTS_BUCKET_NO_FOLLOWUP,
  INCOMPLETE_SERVICE_REPORTS_BUCKET_PLANNED,
  INCOMPLETE_SERVICE_REPORTS_BUCKETS,
  incompleteServiceReportsBucketIsNoFollowup,
  incompleteServiceReportsBucketIsPlannedInstallationAndComplaint,
  normalizeIncompleteServiceReportsBucket,
} from "@/lib/incompleteServiceReportsHub";
import { SQL_SERVICE_RECORD_INSTALLATION_PLANNED } from "@/lib/openInstallationKpiSql";
import { buildOpenCompletionsBucketWhereSql } from "@/lib/openCompletionsBucketSql";
import {
  UTF8_COLLATE,
  sqlUtf8HasText,
  sqlUtf8TrimComplexExpr,
  sqlUtf8TrimExpr,
} from "@/lib/sqlUtf8Compare";
import { buildServiceRecordFilterSql } from "@/lib/serviceBeforeInstallationFilterSql";
import {
  ensureIncompleteServiceReportsTable,
  INCOMPLETE_SERVICE_REPORTS_TABLE,
} from "@/lib/ensureIncompleteServiceReportsTable";
import { sqlTrimUtf8EqColumns } from "@/lib/sqlUtf8Compare";

const TABLE = INCOMPLETE_SERVICE_REPORTS_TABLE;

const EMPTY_BREAKDOWN = {
  no_followup_by_engineer: 0,
  reschedule_requests: 0,
  not_completed: 0,
  accepted_request: 0,
  pending_for_spares: 0,
  total: 0,
};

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
    WHEN ${recordStatus} NOT IN ('COMPLETED', '')
      OR ${pending} IN ('NOT COMPLETED', 'NOT COMPLETE', 'INCOMPLETE')
      OR ${engineer} IN ('NOT COMPLETED', 'NOT COMPLETE', 'INCOMPLETE')
    THEN 'not_completed'
    ELSE 'not_completed'
  END`;
}

/** Reschedule tab — pending + approved/rejected decisions stay visible. */
export function incompleteServiceReportsRescheduleTabMatchSql(alias = "isr") {
  const pending = normStatusSql(`${alias}.pending_status`);
  const engineer = normStatusSql(`${alias}.engineer_status`);
  const bucketExpr = incompleteServiceReportsLatestBucketExpr(alias);
  return `(
    (${bucketExpr}) = 'reschedule_requests'
    OR LOWER(TRIM(COALESCE(${alias}.reschedule_approval_status, ''))) IN ('approved', 'rejected')
    OR ${engineer} = 'RESCHEDULE REJECTED'
    OR ${pending} = 'RESCHEDULE REJECTED'
    OR (
      (${engineer} = 'ACCEPTED REQUEST' OR ${pending} = 'ACCEPTED REQUEST')
      AND LOWER(COALESCE(${alias}.status_note, '')) LIKE '%reschedule approved%'
    )
  )`;
}

function isrAcceptedOrRescheduleOnDateSql() {
  const pending = normStatusSql("isr_nf.pending_status");
  const engineer = normStatusSql("isr_nf.engineer_status");
  return `(
    ${pending} IN ('ACCEPTED REQUEST', 'RESCHEDULE REQUEST')
    OR ${engineer} IN ('ACCEPTED REQUEST', 'RESCHEDULE REQUEST')
  )`;
}

function sqlServiceRecordNotCompletedStatus(srAlias = "sr") {
  return `UPPER(TRIM(COALESCE(${srAlias}.status, ''))) <> 'COMPLETED'`;
}

/** No row in installation_reports for this service (site report not saved). */
function sqlServiceRecordNoInstallationReport(srAlias = "sr") {
  return `NOT EXISTS (
    SELECT 1
    FROM installation_reports ir_nc
    WHERE ir_nc.service_id = ${srAlias}.service_id
  )`;
}

/** Planned date set & visit day reached — engineer did not accept/reschedule on that date. */
export function sqlServiceRecordNoFollowupOnPlannedDate(srAlias = "sr") {
  return `(
    ${sqlServiceRecordNotCompletedStatus(srAlias)}
    AND ${sqlServiceRecordNoInstallationReport(srAlias)}
    AND ${srAlias}.planned_date IS NOT NULL
    AND DATE(${srAlias}.planned_date) NOT IN ('0000-00-00')
    AND DATE(${srAlias}.planned_date) <= CURDATE()
    AND UPPER(TRIM(COALESCE(${srAlias}.status, ''))) = 'PLANNED'
    AND CHAR_LENGTH(TRIM(COALESCE(${srAlias}.assigned_to, ''))) > 0
    AND NOT EXISTS (
      SELECT 1 FROM \`${TABLE}\` isr_nf
      WHERE isr_nf.service_id = ${srAlias}.service_id
        AND DATE(COALESCE(isr_nf.service_date, DATE(isr_nf.created_at))) = DATE(${srAlias}.planned_date)
        AND ${isrAcceptedOrRescheduleOnDateSql()}
    )
  )`;
}

function noFollowupServiceRecordFilterSql(filters) {
  const f = parseSbiFilters(filters);
  const listFilters = { ...f, serviceStatus: "", incompleteServiceReportsBucket: "" };
  return buildServiceRecordFilterSql(listFilters, {
    dateExpr: "sr.planned_date",
  });
}

const OPEN_COMPLAINTS_SQL = `(
  UPPER(TRIM(COALESCE(sr.service_type, ''))) = 'COMPLAINT'
)`;

function plannedInstallComplaintFilterSql(filters) {
  const f = parseSbiFilters(filters);
  const listFilters = { ...f, serviceStatus: "", incompleteServiceReportsBucket: "" };
  return buildServiceRecordFilterSql(listFilters, {
    dateExpr: "COALESCE(sr.planned_date, sr.complaint_date, sr.reg_date)",
  });
}

function serviceRecordFilterNeedsWpJoin(filters) {
  const f = parseSbiFilters(filters);
  return Boolean(f.search || f.model || f.serial || (f.state && !f.assignedTo));
}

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

function plannedListUtf8Text(exprSql) {
  return `${sqlUtf8TrimComplexExpr(exprSql)} COLLATE ${UTF8_COLLATE}`;
}

const PLANNED_LIST_NULL_UTF8 = `CAST(NULL AS CHAR CHARACTER SET utf8mb4) COLLATE ${UTF8_COLLATE}`;

/** UNION ALL — every text column must share utf8mb4 collation (sr vs wp vs derived sr.*). */
const PLANNED_INSTALL_COMPLAINT_ROW_SQL = `
  sr.service_id AS id,
  sr.service_id,
  ${plannedListUtf8Text("sr.service_type")} AS service_type,
  ${plannedListUtf8Text("sr.status")} AS service_record_status,
  ${plannedListUtf8Text("sr.status")} AS current_service_status,
  sr.planned_date,
  sr.complaint_date AS service_date,
  ${PLANNED_LIST_NULL_UTF8} AS pending_status,
  ${PLANNED_LIST_NULL_UTF8} AS engineer_status,
  ${PLANNED_LIST_NULL_UTF8} AS service_engineer_status,
  ${PLANNED_LIST_NULL_UTF8} AS reschedule_date,
  ${PLANNED_LIST_NULL_UTF8} AS reschedule_note,
  ${PLANNED_LIST_NULL_UTF8} AS status_note,
  ${PLANNED_LIST_NULL_UTF8} AS reschedule_approval_status,
  ${PLANNED_LIST_NULL_UTF8} AS checklist,
  COALESCE(sr.planned_date, sr.complaint_date, sr.reg_date) AS created_at,
  ${plannedListUtf8Text(`'${INCOMPLETE_SERVICE_REPORTS_BUCKET_PLANNED}'`)} AS latest_bucket,
  ${plannedListUtf8Text("UPPER(TRIM(COALESCE(sr.status, '')))")} AS latest_status,
  ${plannedListUtf8Text("sr.serial_number")} AS serial_number,
  ${plannedListUtf8Text(
    "COALESCE(NULLIF(TRIM(sr.customer_name), ''), NULLIF(TRIM(wp.customer_name), ''), '')",
  )} AS customer_name,
  ${plannedListUtf8Text(
    "COALESCE(NULLIF(TRIM(wp.model), ''), NULLIF(TRIM(wp.product_name), ''), '')",
  )} AS model,
  ${plannedListUtf8Text("sr.assigned_to")} AS assigned_to,
  ${plannedListUtf8Text(
    `COALESCE((
    SELECT GROUP_CONCAT(ir.id ORDER BY ir.id SEPARATOR ',')
    FROM installation_reports ir
    WHERE ir.service_id = sr.service_id
  ), '')`,
  )} AS installation_report_ids
`;

async function countPlannedComplaintsDeduped(db, srFilter) {
  const plannedBucket = buildOpenCompletionsBucketWhereSql("planned");
  const where = `WHERE ${OPEN_COMPLAINTS_SQL} ${plannedBucket.sql} ${srFilter.sql}`;
  const params = [...plannedBucket.params, ...srFilter.params];
  const dedupRn = openComplaintsListDedupRowNumberSql();
  const [rows] = await db.query(
    `SELECT COUNT(*) AS cnt
     FROM (
       SELECT ${dedupRn} AS _oc_serial_rn
       FROM service_records sr
       LEFT JOIN warranty_products wp
         ON ${sqlTrimUtf8EqColumns("wp.serial_number", "sr.serial_number")}
       ${where}
     ) oc_dedup
     WHERE oc_dedup._oc_serial_rn = 1`,
    params,
  );
  return Number(rows?.[0]?.cnt || 0);
}

async function countInstallationPlannedServiceRecords(db, filters) {
  const srFilter = plannedInstallComplaintFilterSql(filters);
  const needsWp = serviceRecordFilterNeedsWpJoin(filters);
  const fromJoin = needsWp
    ? `FROM service_records sr
       LEFT JOIN warranty_products wp
         ON ${sqlTrimUtf8EqColumns("sr.serial_number", "wp.serial_number")}`
  : `FROM service_records sr`;
  const [rows] = await db.query(
    `SELECT COUNT(DISTINCT sr.service_id) AS cnt
     ${fromJoin}
     WHERE ${SQL_SERVICE_RECORD_INSTALLATION_PLANNED} ${srFilter.sql}`,
    srFilter.params,
  );
  return Number(rows?.[0]?.cnt || 0);
}

async function countPlannedInstallationAndComplaint(db, filters) {
  const [installation, complaint] = await Promise.all([
    countInstallationPlannedServiceRecords(db, filters),
    countPlannedComplaintsDeduped(db, plannedInstallComplaintFilterSql(filters)),
  ]);
  return installation + complaint;
}

async function fetchPlannedInstallationAndComplaintPage(
  db,
  filters,
  safeLimit,
  safeSkip,
  { skipTotal = false } = {},
) {
  const srFilter = plannedInstallComplaintFilterSql(filters);
  const wpJoin = `LEFT JOIN warranty_products wp
      ON ${sqlTrimUtf8EqColumns("wp.serial_number", "sr.serial_number")}`;
  const installationWhere = `WHERE ${SQL_SERVICE_RECORD_INSTALLATION_PLANNED} ${srFilter.sql}`;
  const plannedBucket = buildOpenCompletionsBucketWhereSql("planned");
  const complaintWhere = `WHERE ${OPEN_COMPLAINTS_SQL} ${plannedBucket.sql} ${srFilter.sql}`;
  const dedupRn = openComplaintsListDedupRowNumberSql();

  let total = 0;
  if (!skipTotal) {
    total = await countPlannedInstallationAndComplaint(db, filters);
  }

  const [rows] = await db.query(
    `
    SELECT * FROM (
      SELECT
        ${PLANNED_INSTALL_COMPLAINT_ROW_SQL},
        COALESCE(sr.planned_date, sr.complaint_date, sr.reg_date) AS sort_key
      FROM service_records sr
      ${wpJoin}
      ${installationWhere}

      UNION ALL

      SELECT
        ${PLANNED_INSTALL_COMPLAINT_ROW_SQL},
        COALESCE(sr.planned_date, sr.complaint_date, sr.reg_date) AS sort_key
      FROM (
        SELECT sr.*, ${dedupRn} AS _oc_serial_rn
        FROM service_records sr
        ${wpJoin}
        ${complaintWhere}
      ) sr
      ${wpJoin}
      WHERE sr._oc_serial_rn = 1
    ) planned_rows
    ORDER BY planned_rows.sort_key DESC, planned_rows.service_id DESC
    LIMIT ? OFFSET ?
    `,
    [...srFilter.params, ...plannedBucket.params, ...srFilter.params, safeLimit, safeSkip],
  );

  const data = (rows || []).map(({ sort_key: _sortKey, ...rest }) => rest);
  const hasMore = skipTotal ? data.length >= safeLimit : safeSkip + data.length < total;
  return { total, data, hasMore };
}

async function countNoFollowupByEngineer(conn, filters) {
  const srFilter = noFollowupServiceRecordFilterSql(filters);
  const [rows] = await conn.query(
    `
    SELECT COUNT(*) AS cnt
    FROM service_records sr
    LEFT JOIN warranty_products wp
      ON ${sqlTrimUtf8EqColumns("wp.serial_number", "sr.serial_number")}
    WHERE ${sqlServiceRecordNoFollowupOnPlannedDate("sr")}
    ${srFilter.sql}
    `,
    srFilter.params,
  );
  return Number(rows?.[0]?.cnt || 0);
}

/**
 * Latest row per service_id (by created_at, then id).
 * Uses GROUP_CONCAT — compatible with MySQL/MariaDB without window functions.
 */
const LATEST_ISR_SUBQUERY = `
  (
    SELECT isr.*
    FROM \`${TABLE}\` isr
    INNER JOIN (
      SELECT
        isr_pick.service_id,
        CAST(
          SUBSTRING_INDEX(
            GROUP_CONCAT(isr_pick.id ORDER BY isr_pick.created_at DESC, isr_pick.id DESC),
            ',',
            1
          ) AS UNSIGNED
        ) AS latest_id
      FROM \`${TABLE}\` isr_pick
      GROUP BY isr_pick.service_id
    ) isr_latest ON isr_latest.latest_id = isr.id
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
  const b =
    normalizeIncompleteServiceReportsBucket(bucket) || INCOMPLETE_SERVICE_REPORTS_BUCKET_NO_FOLLOWUP;
  const allowed = new Set(INCOMPLETE_SERVICE_REPORTS_BUCKETS);
  const key = allowed.has(b) ? b : INCOMPLETE_SERVICE_REPORTS_BUCKET_NO_FOLLOWUP;
  if (key === INCOMPLETE_SERVICE_REPORTS_BUCKET_NO_FOLLOWUP) {
    return { sql: "", params: [] };
  }
  if (key === "reschedule_requests") {
    return {
      sql: ` AND ${incompleteServiceReportsRescheduleTabMatchSql("isr")}`,
      params: [],
    };
  }
  return {
    sql: ` AND (${incompleteServiceReportsLatestBucketExpr("isr")}) = ?`,
    params: [key],
  };
}

/**
 * KPI counts — one row per service (latest snapshot only).
 */
async function prepareIncompleteServiceReportsDb(conn) {
  const db = conn || (await getDbConnection());
  const ok = await ensureIncompleteServiceReportsTable(db);
  return { db, ok };
}

export async function fetchIncompleteServiceReportsKpiBreakdown(filters = {}, conn) {
  const { db, ok } = await prepareIncompleteServiceReportsDb(conn);
  if (!ok) return { ...EMPTY_BREAKDOWN };
  const { sql: dateSql, params: dateParams } = dateWhereClause(filters);
  const bucketExpr = incompleteServiceReportsLatestBucketExpr("isr");
  const rescheduleTabMatch = incompleteServiceReportsRescheduleTabMatchSql("isr");

  const [isrQueryResult, noFollowup] = await Promise.all([
    db.query(
      `
      SELECT
        SUM(CASE WHEN ${rescheduleTabMatch} THEN 1 ELSE 0 END) AS reschedule_requests,
        SUM(CASE WHEN (${bucketExpr}) = 'not_completed' THEN 1 ELSE 0 END) AS not_completed,
        SUM(CASE WHEN (${bucketExpr}) = 'accepted_request' THEN 1 ELSE 0 END) AS accepted_request,
        SUM(CASE WHEN (${bucketExpr}) = 'pending_for_spares' THEN 1 ELSE 0 END) AS pending_for_spares,
        COUNT(*) AS total
      FROM ${LATEST_ISR_SUBQUERY}
      WHERE 1=1
      ${dateSql}
      `,
      dateParams,
    ),
    countNoFollowupByEngineer(db, filters).catch(() => 0),
  ]);

  const row = isrQueryResult?.[0]?.[0] || {};
  return {
    no_followup_by_engineer: Number(noFollowup || 0),
    reschedule_requests: Number(row.reschedule_requests || 0),
    not_completed: Number(row.not_completed || 0),
    accepted_request: Number(row.accepted_request || 0),
    pending_for_spares: Number(row.pending_for_spares || 0),
    total: Number(row.total || 0),
  };
}

export async function countIncompleteServiceReportsForBucket(filters = {}, conn) {
  const { db, ok } = await prepareIncompleteServiceReportsDb(conn);
  if (!ok) return 0;
  const f = parseSbiFilters(filters);
  const bucket =
    normalizeIncompleteServiceReportsBucket(f.incompleteServiceReportsBucket) ||
    INCOMPLETE_SERVICE_REPORTS_BUCKET_NO_FOLLOWUP;
  if (incompleteServiceReportsBucketIsNoFollowup(bucket)) {
    return countNoFollowupByEngineer(db, filters);
  }
  if (incompleteServiceReportsBucketIsPlannedInstallationAndComplaint(bucket)) {
    return countPlannedInstallationAndComplaint(db, filters);
  }
  const { sql: dateSql, params: dateParams } = dateWhereClause(filters);
  const { sql: bucketSql, params: bucketParams } = incompleteServiceReportsBucketSql(bucket);

  const [rows] = await db.query(
    `SELECT COUNT(*) AS cnt FROM ${LATEST_ISR_SUBQUERY} WHERE 1=1 ${dateSql} ${bucketSql}`,
    [...dateParams, ...bucketParams],
  );
  return Number(rows?.[0]?.cnt || 0);
}

async function fetchNoFollowupByEngineerPage(
  db,
  filters,
  safeLimit,
  safeSkip,
  { skipTotal = false } = {},
) {
  const srFilter = noFollowupServiceRecordFilterSql(filters);
  const where = `WHERE ${sqlServiceRecordNoFollowupOnPlannedDate("sr")} ${srFilter.sql}`;
  const baseParams = [...srFilter.params];

  let total = 0;
  if (!skipTotal) {
    const [countRows] = await db.query(
      `
      SELECT COUNT(*) AS cnt
      FROM service_records sr
      LEFT JOIN warranty_products wp
        ON ${sqlTrimUtf8EqColumns("wp.serial_number", "sr.serial_number")}
      ${where}
      `,
      baseParams,
    );
    total = Number(countRows?.[0]?.cnt || 0);
  }

  const [rows] = await db.query(
    `
    SELECT
      sr.service_id AS id,
      sr.service_id,
      sr.service_type,
      sr.status AS service_record_status,
      sr.status AS current_service_status,
      sr.planned_date,
      sr.complaint_date AS service_date,
      NULL AS pending_status,
      NULL AS engineer_status,
      NULL AS service_engineer_status,
      NULL AS reschedule_date,
      NULL AS reschedule_note,
      NULL AS status_note,
      sr.planned_date AS created_at,
      '${INCOMPLETE_SERVICE_REPORTS_BUCKET_NO_FOLLOWUP}' AS latest_bucket,
      UPPER(TRIM(COALESCE(sr.status, ''))) AS latest_status,
      sr.serial_number,
      COALESCE(NULLIF(TRIM(sr.customer_name), ''), wp.customer_name) AS customer_name,
      COALESCE(NULLIF(TRIM(wp.model), ''), NULLIF(TRIM(wp.product_name), '')) AS model,
      sr.assigned_to,
      (
        SELECT GROUP_CONCAT(ir.id ORDER BY ir.id SEPARATOR ',')
        FROM installation_reports ir
        WHERE ir.service_id = sr.service_id
      ) AS installation_report_ids
    FROM service_records sr
    LEFT JOIN warranty_products wp
      ON ${sqlTrimUtf8EqColumns("wp.serial_number", "sr.serial_number")}
    ${where}
    ORDER BY sr.planned_date DESC, sr.service_id DESC
    LIMIT ? OFFSET ?
    `,
    [...baseParams, safeLimit, safeSkip],
  );

  const data = rows || [];
  const hasMore = skipTotal ? data.length >= safeLimit : safeSkip + data.length < total;
  return { total, data, hasMore };
}

export async function fetchIncompleteServiceReportsPage(
  filters = {},
  limit = 50,
  skip = 0,
  { skipTotal = false } = {},
  conn,
) {
  const { db, ok } = await prepareIncompleteServiceReportsDb(conn);
  if (!ok) return { total: 0, data: [], hasMore: false };
  const f = parseSbiFilters(filters);
  const bucket =
    normalizeIncompleteServiceReportsBucket(f.incompleteServiceReportsBucket) ||
    INCOMPLETE_SERVICE_REPORTS_BUCKET_NO_FOLLOWUP;
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
  const safeSkip = Math.max(Number(skip) || 0, 0);

  if (incompleteServiceReportsBucketIsNoFollowup(bucket)) {
    return fetchNoFollowupByEngineerPage(db, filters, safeLimit, safeSkip, { skipTotal });
  }
  if (incompleteServiceReportsBucketIsPlannedInstallationAndComplaint(bucket)) {
    return fetchPlannedInstallationAndComplaintPage(db, filters, safeLimit, safeSkip, {
      skipTotal,
    });
  }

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
      isr.reschedule_approval_status,
      isr.checklist,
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
      ) AS installation_report_ids,
      (
        SELECT GROUP_CONCAT(srep.id ORDER BY srep.id SEPARATOR ',')
        FROM service_reports srep
        WHERE srep.service_id = isr.service_id
      ) AS service_report_ids
    FROM ${LATEST_ISR_SUBQUERY}
    LEFT JOIN service_records sr ON sr.service_id = isr.service_id
    LEFT JOIN warranty_products wp
      ON ${sqlTrimUtf8EqColumns("wp.serial_number", "sr.serial_number")}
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

export async function fetchIncompleteServiceReportById(reportId, conn) {
  const id = Number(reportId);
  if (!Number.isFinite(id) || id <= 0) return null;
  const db = conn || (await getDbConnection());
  const ok = await ensureIncompleteServiceReportsTable(db);
  if (!ok) return null;
  const [rows] = await db.query(`SELECT * FROM \`${TABLE}\` WHERE id = ? LIMIT 1`, [id]);
  return rows?.[0] || null;
}