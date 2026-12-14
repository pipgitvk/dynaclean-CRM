import { getDbConnection } from "@/lib/db";
import { sqlTrimUtf8EqColumns } from "@/lib/sqlUtf8Compare";
import { normalizeRoleKey } from "@/lib/roleKeyUtils";
import { enrichOrderDeliveryAddress } from "@/lib/serviceBeforeInstallationWpList";
import {
  formatSbiExpenseServiceOptionLabel,
  sbiExpenseServiceTypeLabel,
} from "@/lib/sbiExpenseFilterOptions";

export async function fetchSbiExpenseServiceOptions({
  username,
  serviceType,
  viewerRole = "",
  search = "",
}) {
  const type = String(serviceType || "")
    .trim()
    .toUpperCase();
  const filterByType = type === "INSTALLATION" || type === "COMPLAINT";

  const engineer = String(username || "").trim();
  const roleKey = normalizeRoleKey(viewerRole);
  const assigneeOnly = roleKey === "SERVICE ENGINEER";
  if (assigneeOnly && !engineer) return [];

  const conn = await getDbConnection();
  const assigneeSql = assigneeOnly
    ? `AND TRIM(COALESCE(sr.assigned_to, '')) = ?`
    : "";
  const params = [];
  const typeSql = filterByType
    ? `UPPER(TRIM(COALESCE(sr.service_type, ''))) = ?`
    : `UPPER(TRIM(COALESCE(sr.service_type, ''))) IN ('INSTALLATION', 'COMPLAINT')`;
  if (filterByType) params.push(type);
  if (assigneeOnly) params.push(engineer);

  const q = String(search || "").trim();
  let searchSql = "";
  if (q) {
    const term = `%${q}%`;
    searchSql = ` AND (
      CAST(sr.service_id AS CHAR) LIKE ?
      OR TRIM(COALESCE(sr.serial_number, '')) LIKE ?
      OR TRIM(COALESCE(wp.customer_name, '')) LIKE ?
      OR TRIM(COALESCE(wp.product_name, '')) LIKE ?
      OR TRIM(COALESCE(sr.assigned_to, '')) LIKE ?
      OR UPPER(TRIM(COALESCE(sr.service_type, ''))) LIKE ?
    )`;
    params.push(term, term, term, term, term, term);
  }

  const limit = assigneeOnly ? (q ? 500 : 3000) : q ? 800 : 8000;

  const [rows] = await conn.execute(
    `SELECT
       sr.service_id,
       sr.serial_number,
       sr.service_type,
       sr.status,
       sr.assigned_to,
       wp.customer_name,
       wp.product_name,
       wp.model,
       wp.customer_address,
       wp.invoice_number
     FROM service_records sr
     LEFT JOIN warranty_products wp
       ON ${sqlTrimUtf8EqColumns("wp.serial_number", "sr.serial_number")}
     WHERE ${typeSql}
       ${assigneeSql}
       ${searchSql}
     ORDER BY sr.service_id DESC
     LIMIT ${limit}`,
    params,
  );

  await enrichOrderDeliveryAddress(conn, rows);

  return (rows || []).map((row) => ({
    service_id: row.service_id,
    serial_number: row.serial_number,
    service_type: row.service_type,
    service_type_label: sbiExpenseServiceTypeLabel(row.service_type),
    status: row.status,
    customer_name: row.customer_name,
    product_name: row.product_name,
    model: row.model,
    customer_address: row.customer_address,
    delivery_address: row.delivery_address,
    label: formatSbiExpenseServiceOptionLabel(row),
  }));
}