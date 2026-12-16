import { sqlTrimUtf8Eq, sqlTrimUtf8EqColumns } from "@/lib/sqlUtf8Compare";

const SR_DISPATCH_JOIN = sqlTrimUtf8EqColumns("sr.serial_number", "d.serial_no");
const DISPATCH_QUOTE_EQ = sqlTrimUtf8Eq("d.quote_number");

/**
 * Installation reports for an order (by quotation): digital rows + legacy file paths on SR.
 * service_records link to quotes via dispatch.serial_no ↔ serial_number.
 */
export async function fetchInstallationReportsForOrderQuote(conn, quoteNumber) {
  const quote = String(quoteNumber ?? "").trim();
  if (!quote) {
    return { digital: [], files: [] };
  }

  const [digitalRows] = await conn.execute(
    `SELECT DISTINCT ir.id AS report_id, ir.service_id, ir.installation_date
     FROM installation_reports ir
     INNER JOIN service_records sr ON sr.service_id = ir.service_id
     INNER JOIN dispatch d ON ${SR_DISPATCH_JOIN}
     WHERE ${DISPATCH_QUOTE_EQ}
       AND UPPER(TRIM(COALESCE(sr.service_type, ''))) = 'INSTALLATION'
     ORDER BY ir.id DESC`,
    [quote],
  );

  const [fileRows] = await conn.execute(
    `SELECT DISTINCT sr.service_id, sr.installation_report
     FROM service_records sr
     INNER JOIN dispatch d ON ${SR_DISPATCH_JOIN}
     WHERE ${DISPATCH_QUOTE_EQ}
       AND UPPER(TRIM(COALESCE(sr.service_type, ''))) = 'INSTALLATION'
       AND sr.installation_report IS NOT NULL
       AND TRIM(CAST(sr.installation_report AS CHAR)) <> ''
       AND TRIM(CAST(sr.installation_report AS CHAR)) <> 'uploadFO'`,
    [quote],
  );

  const files = [];
  const seenFiles = new Set();
  for (const row of fileRows) {
    const serviceId = row.service_id;
    const parts = String(row.installation_report || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const filePath of parts) {
      const key = `${serviceId}:${filePath}`;
      if (seenFiles.has(key)) continue;
      seenFiles.add(key);
      files.push({ serviceId, filePath });
    }
  }

  return {
    digital: (digitalRows || []).map((r) => ({
      reportId: Number(r.report_id),
      serviceId: String(r.service_id || "").trim(),
      installationDate: r.installation_date,
    })),
    files,
  };
}