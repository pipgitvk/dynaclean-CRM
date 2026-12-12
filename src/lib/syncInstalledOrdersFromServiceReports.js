import {
  sqlTrimUtf8Eq,
  sqlTrimUtf8EqColumns,
} from "@/lib/sqlUtf8Compare";

const INSTALLATION_COMPLETED_WITH_REPORT_SQL = `
  SELECT DISTINCT d.quote_number AS quote_number
  FROM dispatch d
  INNER JOIN service_records sr
    ON ${sqlTrimUtf8EqColumns("sr.serial_number", "d.serial_no")}
  INNER JOIN service_reports srep
    ON srep.service_id = sr.service_id
  WHERE d.serial_no IS NOT NULL
    AND TRIM(d.serial_no) <> ''
    AND UPPER(TRIM(sr.service_type)) = 'INSTALLATION'
    AND UPPER(TRIM(sr.status)) = 'COMPLETED'
`;

/** Mark orders installed when linked service is COMPLETED and service_reports exists. */
export async function syncInstalledOrdersFromCompletedInstallationReports(db) {
  const quoteJoin = sqlTrimUtf8EqColumns("no.quote_number", "done.quote_number");
  const [result] = await db.query(`
    UPDATE neworder no
    INNER JOIN (
      ${INSTALLATION_COMPLETED_WITH_REPORT_SQL}
    ) done ON ${quoteJoin}
    SET no.installation_status = 1
    WHERE no.installation_status = 0
  `);
  return result?.affectedRows ?? 0;
}

/** Re-show on upcoming when condition no longer met (e.g. status back to PENDING). */
export async function reopenOrdersWithoutCompletedServiceReport(db) {
  const quoteJoin = sqlTrimUtf8EqColumns("no.quote_number", "done.quote_number");
  const quoteEq = sqlTrimUtf8EqColumns("d.quote_number", "no.quote_number");

  const [result] = await db.query(`
    UPDATE neworder no
    SET no.installation_status = 0
    WHERE no.installation_status = 1
      AND EXISTS (
        SELECT 1
        FROM dispatch d
        INNER JOIN service_records sr
          ON ${sqlTrimUtf8EqColumns("sr.serial_number", "d.serial_no")}
        WHERE ${quoteEq}
          AND UPPER(TRIM(sr.service_type)) = 'INSTALLATION'
        LIMIT 1
      )
      AND NOT EXISTS (
        SELECT 1
        FROM (
          ${INSTALLATION_COMPLETED_WITH_REPORT_SQL}
        ) done
        WHERE ${quoteJoin}
        LIMIT 1
      )
  `);
  return result?.affectedRows ?? 0;
}

export async function syncInstallationOrderStatusFromServiceReports(db) {
  const marked = await syncInstalledOrdersFromCompletedInstallationReports(db);
  const reopened = await reopenOrdersWithoutCompletedServiceReport(db);
  return { marked, reopened };
}

/** Fast path for list page: mark newly completed only (skip expensive reopen). */
export async function syncInstallationOrderStatusMarkOnly(db) {
  return syncInstalledOrdersFromCompletedInstallationReports(db);
}

/**
 * After one installation completes, update only quotes that include this serial
 * (avoids loading all dispatch + all completed installations on every save).
 */
export async function syncInstallationOrderStatusForSerial(db, serialNumber) {
  const sn = serialNumber != null ? String(serialNumber).trim() : "";
  if (!sn) return { marked: 0 };

  const serialOnDispatch = sqlTrimUtf8Eq("d.serial_no", "?");
  const [quoteRows] = await db.execute(
    `SELECT DISTINCT TRIM(CONVERT(d.quote_number USING utf8mb4)) AS quote_number
     FROM dispatch d
     WHERE d.serial_no IS NOT NULL
       AND TRIM(d.serial_no) <> ''
       AND ${serialOnDispatch}`,
    [sn]
  );

  let marked = 0;
  const quoteEq = sqlTrimUtf8EqColumns("d.quote_number", "?");
  const serialEq = sqlTrimUtf8EqColumns("sr.serial_number", "d.serial_no");

  for (const row of quoteRows) {
    const q = row.quote_number;
    if (!q) continue;

    const [pending] = await db.execute(
      `SELECT 1
       FROM dispatch d
       WHERE ${quoteEq}
         AND d.serial_no IS NOT NULL
         AND TRIM(d.serial_no) <> ''
         AND NOT EXISTS (
           SELECT 1
           FROM service_records sr
           INNER JOIN service_reports srep ON srep.service_id = sr.service_id
           WHERE ${serialEq}
             AND UPPER(TRIM(sr.service_type)) = 'INSTALLATION'
             AND UPPER(TRIM(sr.status)) = 'COMPLETED'
           LIMIT 1
         )
       LIMIT 1`,
      [q]
    );

    if (pending.length > 0) continue;

    const orderQuoteEq = sqlTrimUtf8Eq("no.quote_number", "?");
    const [result] = await db.execute(
      `UPDATE neworder no
       SET no.installation_status = 1
       WHERE ${orderQuoteEq}
         AND no.installation_status = 0`,
      [q]
    );
    marked += result?.affectedRows ?? 0;
  }

  return { marked };
}

function addQuoteKeys(set, rows) {
  for (const row of rows || []) {
    const q = String(row?.quote_number || "").trim();
    if (q) set.add(q);
  }
}

/**
 * After report removal — reopen quotes for this serial/service when no INSTALLATION
 * SR on the quote is still COMPLETED (status or installation_reports).
 */
export async function reopenInstallationOrderStatusForSerial(
  db,
  serialNumber,
  { serviceId } = {},
) {
  const sn = serialNumber != null ? String(serialNumber).trim() : "";
  const sid = serviceId != null ? String(serviceId).trim() : "";
  if (!sn && !sid) return { reopened: 0 };

  const quotes = new Set();
  if (sn) {
    const serialOnDispatch = sqlTrimUtf8Eq("d.serial_no", "?");
    const [quoteRows] = await db.execute(
      `SELECT DISTINCT TRIM(CONVERT(d.quote_number USING utf8mb4)) AS quote_number
       FROM dispatch d
       WHERE d.serial_no IS NOT NULL
         AND TRIM(d.serial_no) <> ''
         AND ${serialOnDispatch}`,
      [sn],
    );
    addQuoteKeys(quotes, quoteRows);
  }
  if (sid) {
    const [byService] = await db.execute(
      `SELECT DISTINCT TRIM(CONVERT(d.quote_number USING utf8mb4)) AS quote_number
       FROM service_records sr
       INNER JOIN dispatch d
         ON ${sqlTrimUtf8EqColumns("d.serial_no", "sr.serial_number")}
       WHERE sr.service_id = ?
         AND d.quote_number IS NOT NULL
         AND TRIM(d.quote_number) <> ''`,
      [sid],
    );
    addQuoteKeys(quotes, byService);
  }

  let reopened = 0;
  const quoteEq = sqlTrimUtf8EqColumns("d.quote_number", "?");
  const serialEq = sqlTrimUtf8EqColumns("sr.serial_number", "d.serial_no");

  for (const q of quotes) {
    const [stillComplete] = await db.execute(
      `SELECT 1
       FROM dispatch d
       INNER JOIN service_records sr
         ON ${serialEq}
       WHERE ${quoteEq}
         AND d.serial_no IS NOT NULL
         AND TRIM(d.serial_no) <> ''
         AND UPPER(TRIM(COALESCE(sr.service_type, ''))) = 'INSTALLATION'
         AND (
           UPPER(TRIM(COALESCE(sr.status, ''))) IN ('COMPLETED', 'WORKED')
           OR EXISTS (
             SELECT 1
             FROM installation_reports ir
             WHERE ir.service_id = sr.service_id
               AND UPPER(TRIM(COALESCE(ir.status, ''))) = 'COMPLETED'
           )
         )
       LIMIT 1`,
      [q],
    );

    if (stillComplete.length > 0) continue;

    const orderQuoteEq = sqlTrimUtf8Eq("no.quote_number", "?");
    const [result] = await db.execute(
      `UPDATE neworder no
       SET no.installation_status = 0
       WHERE ${orderQuoteEq}
         AND no.installation_status = 1`,
      [q],
    );
    reopened += result?.affectedRows ?? 0;
  }

  return { reopened };
}
