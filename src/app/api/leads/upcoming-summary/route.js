import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { sqlServiceSupportCustomerScope } from "@/lib/serviceSupportTeamScope";

export const dynamic = "force-dynamic";

const NOT_CONNECTED_STATUSES = [
  "not contacted",
  "ringing",
  "not response",
  "switch off",
  "language issue",
  "wrong number",
  "not reachable",
];

const COMMON_SELECT = `
  c.customer_id,
  c.first_name,
  c.last_name,
  c.email,
  c.company,
  c.phone,
  c.status,
  c.tags,
  c.stage,
  c.date_created,
  c.lead_campaign,
  c.products_interest,
  cf.multi_tag,
  cf.call_status,
  cf.followed_date,
  cf.notes,
  cf.next_followup_date,
  cf.service_next_followup,
  COALESCE(
    (
      SELECT tlf.next_followup_date
      FROM tl_followups tlf
      WHERE tlf.customer_id = c.customer_id
      ORDER BY tlf.id DESC
      LIMIT 1
    ),
    cf.next_followup_date
  ) AS reporting_date
`;

export async function GET(req) {
  try {
    const session = await getSessionPayload();
    if (!session?.username) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const type = String(searchParams.get("type") || "fresh").toLowerCase();
    const leadSource = String(
      searchParams.get("leadSource") || session.username || ""
    ).trim();
    const roleNorm = String(session.role || "").trim().toUpperCase();
    const isServiceSupport = roleNorm === "SERVICE SUPPORT";

    const conn = await getDbConnection();
    const followupCol = isServiceSupport
      ? "cf.service_next_followup"
      : "cf.next_followup_date";

    const ownerWhere = isServiceSupport
      ? sqlServiceSupportCustomerScope("c")
      : `(c.lead_source = ? OR c.sales_representative = ? OR c.assigned_to = ?)`;
    const ownerParams = isServiceSupport
      ? []
      : [leadSource, leadSource, leadSource];

    const notConnectedPlaceholders = NOT_CONNECTED_STATUSES.map(() => "?").join(", ");

    let rows = [];
    let freshCounts = null;
    if (type === "fresh") {
      const [[res], [notFollowedRows], [notConnectedRows], [notContactedAllRows]] = await Promise.all([
        conn.execute(
          `SELECT ${COMMON_SELECT}
           FROM customers c
           LEFT JOIN customers_followup cf
             ON cf.s_no = (
               SELECT s_no
               FROM customers_followup
               WHERE customer_id = c.customer_id
               ORDER BY time_stamp DESC, s_no DESC
               LIMIT 1
             )
           WHERE ${ownerWhere}
             AND TRIM(LOWER(COALESCE(c.status, ''))) = 'new'
           ORDER BY c.date_created DESC
           LIMIT 1000`,
          ownerParams
        ),
        conn.execute(
          `SELECT COUNT(*) AS count
           FROM customers c
           LEFT JOIN customers_followup cf
             ON cf.s_no = (
               SELECT s_no
               FROM customers_followup
               WHERE customer_id = c.customer_id
               ORDER BY time_stamp DESC, s_no DESC
               LIMIT 1
             )
           WHERE ${ownerWhere}
             AND TRIM(LOWER(COALESCE(c.status, ''))) = 'new'
             AND cf.s_no IS NULL
             AND c.date_created IS NOT NULL
             AND c.date_created <= (NOW() - INTERVAL 12 HOUR)`,
          ownerParams
        ),
        conn.execute(
          `SELECT COUNT(*) AS count
           FROM customers c
           INNER JOIN customers_followup cf
             ON cf.s_no = (
               SELECT s_no
               FROM customers_followup
               WHERE customer_id = c.customer_id
               ORDER BY time_stamp DESC, s_no DESC
               LIMIT 1
             )
           WHERE ${ownerWhere}
             AND UPPER(COALESCE(c.status, '')) NOT IN ('DENIED', 'INVALID', 'DISQUALIFIED')
             AND LOWER(TRIM(COALESCE(cf.call_status, ''))) IN (${notConnectedPlaceholders})`,
          [...ownerParams, ...NOT_CONNECTED_STATUSES]
        ),
        conn.execute(
          `SELECT COUNT(*) AS count
           FROM customers c
           LEFT JOIN customers_followup cf
             ON cf.s_no = (
               SELECT s_no
               FROM customers_followup
               WHERE customer_id = c.customer_id
               ORDER BY time_stamp DESC, s_no DESC
               LIMIT 1
             )
           WHERE ${ownerWhere}
             AND UPPER(COALESCE(c.status, '')) NOT IN ('DENIED', 'INVALID', 'DISQUALIFIED')
             AND LOWER(TRIM(COALESCE(cf.call_status, ''))) <> 'contacted'`,
          ownerParams
        ),
      ]);
      rows = res || [];
      freshCounts = {
        fresh: rows.length,
        notFollowed12h: Number(notFollowedRows[0]?.count || 0),
        notConnected: Number(notConnectedRows[0]?.count || 0),
        notContactedAll: Number(notContactedAllRows[0]?.count || 0),
      };
    } else if (type === "not_contacted_all") {
      const [[res], [freshCountRows]] = await Promise.all([
        conn.execute(
          `SELECT ${COMMON_SELECT}
           FROM customers c
           LEFT JOIN customers_followup cf
             ON cf.s_no = (
               SELECT s_no
               FROM customers_followup
               WHERE customer_id = c.customer_id
               ORDER BY time_stamp DESC, s_no DESC
               LIMIT 1
             )
           WHERE ${ownerWhere}
             AND UPPER(COALESCE(c.status, '')) NOT IN ('DENIED', 'INVALID', 'DISQUALIFIED')
             AND LOWER(TRIM(COALESCE(cf.call_status, ''))) <> 'contacted'
           ORDER BY c.date_created DESC
           LIMIT 1000`,
          ownerParams
        ),
        conn.execute(
          `SELECT COUNT(*) AS count
           FROM customers c
           WHERE ${ownerWhere}
             AND TRIM(LOWER(COALESCE(c.status, ''))) = 'new'`,
          ownerParams
        ),
      ]);
      rows = res || [];
      freshCounts = {
        fresh: Number(freshCountRows[0]?.count || 0),
        notContactedAll: rows.length,
      };
    } else if (type === "fresh_not_followed_12h") {
      const [res] = await conn.execute(
        `SELECT ${COMMON_SELECT}
         FROM customers c
         LEFT JOIN customers_followup cf
           ON cf.s_no = (
             SELECT s_no
             FROM customers_followup
             WHERE customer_id = c.customer_id
             ORDER BY time_stamp DESC, s_no DESC
             LIMIT 1
           )
         WHERE ${ownerWhere}
           AND TRIM(LOWER(COALESCE(c.status, ''))) = 'new'
           AND cf.s_no IS NULL
           AND c.date_created IS NOT NULL
           AND c.date_created <= (NOW() - INTERVAL 12 HOUR)
         ORDER BY c.date_created ASC
         LIMIT 1000`,
        ownerParams
      );
      rows = res || [];
    } else if (type === "not_connected") {
      const [res] = await conn.execute(
        `SELECT ${COMMON_SELECT}
         FROM customers c
         INNER JOIN customers_followup cf
           ON cf.s_no = (
             SELECT s_no
             FROM customers_followup
             WHERE customer_id = c.customer_id
             ORDER BY time_stamp DESC, s_no DESC
             LIMIT 1
           )
         WHERE ${ownerWhere}
           AND UPPER(COALESCE(c.status, '')) NOT IN ('DENIED', 'INVALID', 'DISQUALIFIED')
           AND LOWER(TRIM(COALESCE(cf.call_status, ''))) IN (${notConnectedPlaceholders})
         ORDER BY cf.followed_date DESC
         LIMIT 1000`,
        [...ownerParams, ...NOT_CONNECTED_STATUSES]
      );
      rows = res || [];
    } else if (type === "today") {
      const [res] = await conn.execute(
        `SELECT ${COMMON_SELECT}
         FROM customers c
         INNER JOIN customers_followup cf
           ON cf.s_no = (
             SELECT s_no
             FROM customers_followup
             WHERE customer_id = c.customer_id
             ORDER BY time_stamp DESC, s_no DESC
             LIMIT 1
           )
         WHERE ${ownerWhere}
           AND UPPER(COALESCE(c.status, '')) NOT IN ('DENIED', 'INVALID', 'DISQUALIFIED')
           AND DATE(${followupCol}) = CURDATE()
         ORDER BY ${followupCol} ASC
         LIMIT 1000`,
        ownerParams
      );
      rows = res || [];
    } else if (type === "overdue") {
      const [res] = await conn.execute(
        `SELECT ${COMMON_SELECT}
         FROM customers c
         INNER JOIN customers_followup cf
           ON cf.s_no = (
             SELECT s_no
             FROM customers_followup
             WHERE customer_id = c.customer_id
             ORDER BY time_stamp DESC, s_no DESC
             LIMIT 1
           )
         WHERE ${ownerWhere}
           AND UPPER(COALESCE(c.status, '')) NOT IN ('DENIED', 'INVALID', 'DISQUALIFIED')
           AND ${followupCol} IS NOT NULL
           AND DATE(${followupCol}) < CURDATE()
         ORDER BY ${followupCol} ASC
         LIMIT 1000`,
        ownerParams
      );
      rows = res || [];
    } else {
      return NextResponse.json({ error: "Invalid type" }, { status: 400 });
    }

    const items = rows.map((r) => ({
      customer_id: r.customer_id,
      first_name:
        [r.first_name, r.last_name].filter(Boolean).join(" ").trim() ||
        r.company ||
        `Customer #${r.customer_id}`,
      email: r.email || "",
      phone: r.phone || "",
      company: r.company || "",
      status: r.status || "",
      tags: r.tags || "",
      multi_tag: r.multi_tag || "",
      call_status: r.call_status || "",
      followed_date: r.followed_date || null,
      stage: r.stage || "",
      notes: r.notes || "",
      date_created: r.date_created || null,
      lead_campaign: r.lead_campaign || "",
      products_interest: r.products_interest || "",
      reporting_date: r.reporting_date || null,
      next_followup_date: isServiceSupport
        ? r.service_next_followup || null
        : r.next_followup_date || null,
    }));

    return NextResponse.json({
      success: true,
      items,
      ...(freshCounts ? { counts: freshCounts } : {}),
    });
  } catch (error) {
    console.error("[leads/upcoming-summary] error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to load leads" },
      { status: 500 }
    );
  }
}
