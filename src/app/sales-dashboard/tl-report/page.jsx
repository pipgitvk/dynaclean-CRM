import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { getTodayYmdIST } from "@/lib/prospectCommitmentRules";
import { mysqlUpperBoundIstDayEnd } from "@/lib/timezone";
import { ensureCustomerHideFromTlReportColumn } from "@/lib/tlReportVisibility";
import TlReportTable from "./TlReportTable";

export const dynamic = "force-dynamic";

export default async function TlReportPage() {
  const payload = await getSessionPayload();
  if (!payload) {
    return (
      <div className="p-6 text-center text-red-600 font-semibold">
        Unauthorized
      </div>
    );
  }

  const username = String(payload.username || "").trim();
  const userRole = String(payload.role || "").trim();
  const isExactSales = userRole.toUpperCase() === "SALES";

  const conn = await getDbConnection();
  await ensureCustomerHideFromTlReportColumn(conn);

  const today = getTodayYmdIST();
  const reportingThrough =
    mysqlUpperBoundIstDayEnd(today) ?? `${today} 23:59:59`;

  // Exact same query scope as /api/dashboard/todays-reporting
  const [rows] = await conn.execute(
    `SELECT
       c.customer_id,
       c.first_name,
       c.last_name,
       c.phone,
       c.email,
       c.company,
       c.status,
       c.tags AS customer_tags,
       c.notes AS customer_notes,
       c.products_interest,
       c.lead_campaign,
       tlf.id AS tl_followup_id,
       tlf.next_followup_date AS reporting_date,
       tlf.followed_date,
       tlf.created_at AS tl_created_at,
       tlf.followed_by,
       tlf.notes AS tl_notes,
       tlf.multi_tag AS tl_tags,
       tlf.model AS tl_model,
       cf.next_followup_date AS customer_next_followup_date,
       cf.followed_date AS customer_last_followed_date,
       cf.multi_tag AS customer_multi_tag,
       cf.notes AS customer_followup_notes,
       (
         SELECT MAX(cf_owner.followed_date)
         FROM customers_followup cf_owner
         WHERE cf_owner.customer_id = c.customer_id
           AND LOWER(TRIM(COALESCE(cf_owner.followed_by, ''))) IN (
             LOWER(TRIM(COALESCE(c.lead_source, ''))),
             LOWER(TRIM(COALESCE(c.sales_representative, '')))
           )
       ) AS owner_last_followed_date
     FROM customers c
     INNER JOIN (
       SELECT customer_id, MAX(id) AS latest_id
       FROM TL_followups
       GROUP BY customer_id
     ) tlf_latest ON c.customer_id = tlf_latest.customer_id
     INNER JOIN TL_followups tlf ON tlf.id = tlf_latest.latest_id
     LEFT JOIN (
       SELECT
         customer_id,
         next_followup_date,
         followed_date,
         multi_tag,
         notes,
         ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY time_stamp DESC) AS rn
       FROM customers_followup
     ) cf ON cf.customer_id = c.customer_id AND cf.rn = 1
     WHERE c.sales_representative = ?
       AND COALESCE(c.hide_from_tl_report, 0) = 0
       AND tlf.next_followup_date IS NOT NULL
       AND tlf.next_followup_date <= ?
     ORDER BY tlf.next_followup_date DESC, tlf.id DESC`,
    [username, reportingThrough]
  );

  const items = rows.map((r) => ({
    customer_id: r.customer_id,
    name: [r.first_name, r.last_name].filter(Boolean).join(" ").trim() || "-",
    phone: r.phone || "",
    email: r.email || "",
    company: r.company || "",
    status: r.status || "",
    products_interest: r.products_interest || "",
    lead_campaign: r.lead_campaign || "",
    tl_followup_id: r.tl_followup_id,
    reporting_date: r.reporting_date
      ? new Date(r.reporting_date).toISOString()
      : null,
    followed_date: r.followed_date
      ? new Date(r.followed_date).toISOString()
      : null,
    tl_followed_date: r.followed_date
      ? new Date(r.followed_date).toISOString()
      : r.tl_created_at
        ? new Date(r.tl_created_at).toISOString()
        : null,
    owner_last_followed_date: r.owner_last_followed_date
      ? new Date(r.owner_last_followed_date).toISOString()
      : null,
    followed_by: r.followed_by || "",
    tl_notes: r.tl_notes || "",
    notes: String(r.customer_followup_notes || r.customer_notes || "").trim(),
    tl_tags: r.tl_tags || "",
    customer_tags: [r.customer_tags, r.customer_multi_tag]
      .filter((v) => v && String(v).trim())
      .join(", "),
    tl_model: r.tl_model || "",
    next_followup_date: r.customer_next_followup_date
      ? new Date(r.customer_next_followup_date).toISOString()
      : null,
    last_followed_date: r.customer_last_followed_date
      ? new Date(r.customer_last_followed_date).toISOString()
      : null,
  }));

  return (
    <TlReportTable
      items={items}
      isExactSales={isExactSales}
      serverNowMs={Date.now()}
    />
  );
}
