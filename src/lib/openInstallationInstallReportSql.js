/** Latest installation_reports row per service_id (engineer who completed on report). */
export const INSTALLATION_REPORT_LATEST_JOIN_ON_SR = `
  LEFT JOIN (
    SELECT ir.service_id, ir.authorized_person_name, ir.status AS report_status
    FROM installation_reports ir
    INNER JOIN (
      SELECT service_id, MAX(id) AS max_id
      FROM installation_reports
      GROUP BY service_id
    ) ir_max ON ir_max.max_id = ir.id
  ) ir_latest ON ir_latest.service_id = sr2.service_id
`;

const SR2_IS_INSTALLATION_SQL = `UPPER(TRIM(COALESCE(sr2.service_type, ''))) = 'INSTALLATION'`;

/** List/KPI status: COMPLETED when SR is COMPLETED or latest installation report is COMPLETED. */
export function sqlSr2EffectiveInstallationStatus(srAlias = "sr2") {
  const isInstallation = `UPPER(TRIM(COALESCE(${srAlias}.service_type, ''))) = 'INSTALLATION'`;
  return `CASE
    WHEN ${isInstallation}
      AND UPPER(TRIM(COALESCE(ir_latest.report_status, ''))) = 'COMPLETED'
    THEN 'COMPLETED'
    ELSE COALESCE(${srAlias}.status, '')
  END`;
}

/** MAX flag for quote-level installation_completed (requires ir_latest join on sr2). */
export const SR2_INSTALLATION_EFFECTIVELY_COMPLETED_MAX_SQL = `MAX(
  CASE
    WHEN ${SR2_IS_INSTALLATION_SQL}
      AND (
        UPPER(TRIM(COALESCE(sr2.status, ''))) = 'COMPLETED'
        OR UPPER(TRIM(COALESCE(ir_latest.report_status, ''))) = 'COMPLETED'
      )
    THEN 1
    ELSE 0
  END
)`;


/** All installation_reports ids per service (one button per saved report). */
export const INSTALLATION_REPORT_IDS_JOIN_ON_SR = `
  LEFT JOIN (
    SELECT service_id, GROUP_CONCAT(id ORDER BY id SEPARATOR ',') AS report_ids
    FROM installation_reports
    GROUP BY service_id
  ) ir_ids ON ir_ids.service_id = sr2.service_id
`;

/** All service report ids per service (used by the service report viewer). */
export const SERVICE_REPORT_IDS_JOIN_ON_SR = `
  LEFT JOIN (
    SELECT service_id, GROUP_CONCAT(id ORDER BY id SEPARATOR ',') AS report_ids
    FROM service_reports
    GROUP BY service_id
  ) srp_ids ON srp_ids.service_id = sr2.service_id
`;

export function sqlInstallationReportEngineerPick(serviceAlias = "sr2") {
  return `SUBSTRING_INDEX(
    GROUP_CONCAT(
      CASE
        WHEN UPPER(TRIM(COALESCE(${serviceAlias}.service_type, ''))) = 'INSTALLATION'
        THEN NULLIF(TRIM(ir_latest.authorized_person_name), '')
      END
      ORDER BY ${serviceAlias}.service_id DESC
      SEPARATOR '||'
    ),
    '||',
    1
  )`;
}
