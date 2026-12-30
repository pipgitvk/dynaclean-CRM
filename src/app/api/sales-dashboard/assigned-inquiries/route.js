import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";

export const dynamic = "force-dynamic";

function mapRow(r) {
  return {
    customer_id: r.customer_id,
    first_name:
      [r.first_name, r.last_name].filter(Boolean).join(" ").trim() ||
      r.company ||
      `Customer #${r.customer_id}`,
    company: r.company || "",
    phone: r.phone || "",
    email: r.email || "",
    date_created: r.date_created || null,
    lead_campaign: r.lead_campaign || "",
    call_status: r.call_status || "",
    products_interest: r.products_interest || "",
    status: r.status || "",
    stage: r.stage || "",
    next_followup_date: r.next_followup_date || null,
  };
}

export async function GET(req) {
  try {
    const session = await getSessionPayload();
    if (!session?.username) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const type = String(searchParams.get("type") || "due_today").toLowerCase();
    const countsOnly = searchParams.get("countsOnly") === "1";
    const username = String(session.username).trim();
    const conn = await getDbConnection();

    // Counts for all 4 cards in parallel
    const [[newRow], [todayRow], [overdueRow], [reassignRow]] =
      await Promise.all([
        conn.execute(
          `SELECT COUNT(*) AS c
           FROM customers c
           WHERE LOWER(TRIM(COALESCE(c.assigned_to, ''))) = LOWER(?)
             AND TRIM(LOWER(COALESCE(c.status, ''))) = 'new'`,
          [username]
        ),
        conn.execute(
          `SELECT COUNT(*) AS c
           FROM customers c
           INNER JOIN customers_followup cf
             ON cf.s_no = (
               SELECT s_no
               FROM customers_followup
               WHERE customer_id = c.customer_id
               ORDER BY time_stamp DESC, s_no DESC
               LIMIT 1
             )
           WHERE LOWER(TRIM(COALESCE(c.assigned_to, ''))) = LOWER(?)
             AND UPPER(COALESCE(c.status, '')) NOT IN ('DENIED', 'INVALID', 'DISQUALIFIED')
             AND DATE(cf.next_followup_date) = CURDATE()`,
          [username]
        ),
        conn.execute(
          `SELECT COUNT(*) AS c
           FROM customers c
           INNER JOIN customers_followup cf
             ON cf.s_no = (
               SELECT s_no
               FROM customers_followup
               WHERE customer_id = c.customer_id
               ORDER BY time_stamp DESC, s_no DESC
               LIMIT 1
             )
           WHERE LOWER(TRIM(COALESCE(c.assigned_to, ''))) = LOWER(?)
             AND UPPER(COALESCE(c.status, '')) NOT IN ('DENIED', 'INVALID', 'DISQUALIFIED')
             AND cf.next_followup_date IS NOT NULL
             AND DATE(cf.next_followup_date) < CURDATE()`,
          [username]
        ),
        conn
          .execute(
            `SELECT COUNT(DISTINCT customer_id) AS c
             FROM bulk_lead_reassign_history
             WHERE LOWER(TRIM(COALESCE(assigned_to, ''))) = LOWER(?)
               AND lead_type = 'sales'`,
            [username]
          )
          .catch(() => [[{ c: 0 }]]),
      ]);

    const counts = {
      new_assigned: Number(newRow?.[0]?.c || 0),
      due_today: Number(todayRow?.[0]?.c || 0),
      overdue: Number(overdueRow?.[0]?.c || 0),
      reassigned: Number(reassignRow?.[0]?.c || 0),
    };

    if (countsOnly) {
      return NextResponse.json({ success: true, counts, items: [] });
    }

    let rows = [];
    if (type === "new_assigned") {
      const [res] = await conn.execute(
        `SELECT
           c.customer_id,
           c.first_name,
           c.last_name,
           c.company,
           c.phone,
           c.email,
           c.date_created,
           c.lead_campaign,
           c.products_interest,
           c.status,
           c.stage,
           cf.call_status,
           cf.next_followup_date
         FROM customers c
         LEFT JOIN customers_followup cf
           ON cf.s_no = (
             SELECT s_no
             FROM customers_followup
             WHERE customer_id = c.customer_id
             ORDER BY time_stamp DESC, s_no DESC
             LIMIT 1
           )
         WHERE LOWER(TRIM(COALESCE(c.assigned_to, ''))) = LOWER(?)
           AND TRIM(LOWER(COALESCE(c.status, ''))) = 'new'
         ORDER BY c.date_created DESC
         LIMIT 500`,
        [username]
      );
      rows = res || [];
    } else if (type === "due_today") {
      const [res] = await conn.execute(
        `SELECT
           c.customer_id,
           c.first_name,
           c.last_name,
           c.company,
           c.phone,
           c.email,
           c.date_created,
           c.lead_campaign,
           c.products_interest,
           c.status,
           c.stage,
           cf.call_status,
           cf.next_followup_date
         FROM customers c
         INNER JOIN customers_followup cf
           ON cf.s_no = (
             SELECT s_no
             FROM customers_followup
             WHERE customer_id = c.customer_id
             ORDER BY time_stamp DESC, s_no DESC
             LIMIT 1
           )
         WHERE LOWER(TRIM(COALESCE(c.assigned_to, ''))) = LOWER(?)
           AND UPPER(COALESCE(c.status, '')) NOT IN ('DENIED', 'INVALID', 'DISQUALIFIED')
           AND DATE(cf.next_followup_date) = CURDATE()
         ORDER BY cf.next_followup_date ASC
         LIMIT 500`,
        [username]
      );
      rows = res || [];
    } else if (type === "overdue") {
      const [res] = await conn.execute(
        `SELECT
           c.customer_id,
           c.first_name,
           c.last_name,
           c.company,
           c.phone,
           c.email,
           c.date_created,
           c.lead_campaign,
           c.products_interest,
           c.status,
           c.stage,
           cf.call_status,
           cf.next_followup_date
         FROM customers c
         INNER JOIN customers_followup cf
           ON cf.s_no = (
             SELECT s_no
             FROM customers_followup
             WHERE customer_id = c.customer_id
             ORDER BY time_stamp DESC, s_no DESC
             LIMIT 1
           )
         WHERE LOWER(TRIM(COALESCE(c.assigned_to, ''))) = LOWER(?)
           AND UPPER(COALESCE(c.status, '')) NOT IN ('DENIED', 'INVALID', 'DISQUALIFIED')
           AND cf.next_followup_date IS NOT NULL
           AND DATE(cf.next_followup_date) < CURDATE()
         ORDER BY cf.next_followup_date ASC
         LIMIT 500`,
        [username]
      );
      rows = res || [];
    } else if (type === "reassigned") {
      const [res] = await conn
        .execute(
          `SELECT
             c.customer_id,
             c.first_name,
             c.last_name,
             c.company,
             c.phone,
             c.email,
             c.date_created,
             c.lead_campaign,
             c.products_interest,
             c.status,
             c.stage,
             cf.call_status,
             cf.next_followup_date
           FROM (
             SELECT customer_id, MAX(id) AS last_id
             FROM bulk_lead_reassign_history
             WHERE LOWER(TRIM(COALESCE(assigned_to, ''))) = LOWER(?)
               AND lead_type = 'sales'
             GROUP BY customer_id
           ) rh
           INNER JOIN customers c ON c.customer_id = rh.customer_id
           LEFT JOIN customers_followup cf
             ON cf.s_no = (
               SELECT s_no
               FROM customers_followup
               WHERE customer_id = c.customer_id
               ORDER BY time_stamp DESC, s_no DESC
               LIMIT 1
             )
           ORDER BY rh.last_id DESC
           LIMIT 500`,
          [username]
        )
        .catch(() => [[]]);
      rows = res || [];
    } else {
      return NextResponse.json({ error: "Invalid type" }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      counts,
      items: rows.map(mapRow),
    });
  } catch (error) {
    console.error("[sales-dashboard/assigned-inquiries] error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to load data" },
      { status: 500 }
    );
  }
}
