import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import HotLeadsTable from "./HotLeadsTable";

export const dynamic = "force-dynamic";

export default async function HotLeadsPage() {
  const payload = await getSessionPayload();
  if (!payload?.username) {
    return (
      <div className="p-6 text-center text-red-600 font-semibold">
        Unauthorized
      </div>
    );
  }

  const username = String(payload.username).trim();
  const isExactSales =
    String(payload.role || "").trim().toUpperCase() === "SALES";
  const conn = await getDbConnection();

  // Exact same query as /api/sales-dashboard/quick-cards hot_leads
  const [rows] = await conn.execute(
    `SELECT
       c.customer_id,
       c.first_name,
       c.last_name,
       c.company,
       c.phone,
       c.email,
       c.status,
       c.stage,
       c.products_interest,
       c.lead_campaign,
       cf.multi_tag,
       cf.followed_date,
       cf.next_followup_date,
       cf.time_stamp AS last_followup_at
     FROM customers c
     INNER JOIN (
       SELECT t1.customer_id, t1.multi_tag, t1.followed_date, t1.next_followup_date, t1.time_stamp
       FROM customers_followup t1
       INNER JOIN (
         SELECT customer_id, MAX(s_no) AS max_sno
         FROM customers_followup
         GROUP BY customer_id
       ) t2 ON t1.s_no = t2.max_sno
     ) cf ON cf.customer_id = c.customer_id
     WHERE (c.lead_source = ? OR c.assigned_to = ?)
       AND (
         LOWER(COALESCE(cf.multi_tag, '')) LIKE '%running order%'
         OR LOWER(COALESCE(cf.multi_tag, '')) LIKE '%repeat order%'
       )
     ORDER BY cf.time_stamp DESC
     LIMIT 200`,
    [username, username]
  );

  const items = rows.map((row) => {
    const tagLower = String(row.multi_tag || "").toLowerCase();
    return {
      customer_id: row.customer_id,
      name:
        [row.first_name, row.last_name].filter(Boolean).join(" ").trim() ||
        row.company ||
        `Customer #${row.customer_id}`,
      company: row.company || "",
      phone: row.phone || "",
      email: row.email || "",
      status: row.status || "",
      stage: row.stage || "",
      products_interest: row.products_interest || "",
      lead_campaign: row.lead_campaign || "",
      multi_tag: row.multi_tag || "",
      is_running: tagLower.includes("running order"),
      is_repeat: tagLower.includes("repeat order"),
      followed_date: row.followed_date
        ? new Date(row.followed_date).toISOString()
        : null,
      next_followup_date: row.next_followup_date
        ? new Date(row.next_followup_date).toISOString()
        : null,
    };
  });

  return <HotLeadsTable items={items} isExactSales={isExactSales} />;
}
