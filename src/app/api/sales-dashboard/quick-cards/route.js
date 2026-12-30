import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { ensureGemSalesL1LinksTables } from "@/lib/gemSalesL1Links";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await getSessionPayload();
    if (!session?.username) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const username = String(session.username).trim();
    const conn = await getDbConnection();

    // Run independent queries in parallel
    const [custResult, hotResult, l1Result, visitResult, demoResult] = await Promise.all([
      // 1) Total customers + today's leads created in ONE single scan
      conn.execute(
        `SELECT
           COUNT(*) AS total,
           SUM(CASE WHEN DATE(date_created) = CURDATE() THEN 1 ELSE 0 END) AS today_count
         FROM customers
         WHERE lead_source = ? OR assigned_to = ?`,
        [username, username]
      ),
      // 2) Hot Leads: latest follow-up multi_tag via MAX(s_no) join (much faster than correlated subquery)
      conn.execute(
        `SELECT
           c.customer_id,
           c.first_name,
           c.last_name,
           c.company,
           c.phone,
           c.status,
           c.stage,
           cf.multi_tag,
           cf.next_followup_date,
           cf.time_stamp AS last_followup_at
         FROM customers c
         INNER JOIN (
           SELECT t1.customer_id, t1.multi_tag, t1.next_followup_date, t1.time_stamp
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
      ),
      // 3) L1 Orders (assigned to this sales user)
      (async () => {
        try {
          await ensureGemSalesL1LinksTables(conn);
          const [[l1Row]] = await conn.execute(
            `SELECT
               COUNT(*) AS total,
               SUM(CASE WHEN LOWER(COALESCE(status, '')) = 'won' THEN 1 ELSE 0 END) AS won
             FROM gem_sales_l1_links
             WHERE LOWER(TRIM(sales_executive)) = LOWER(?)`,
            [username]
          );
          return {
            total: Number(l1Row?.total || 0),
            won: Number(l1Row?.won || 0),
          };
        } catch {
          return { total: 0, won: 0 };
        }
      })(),
      // 4) Upcoming Visits (pending / approved, not visited or rejected)
      conn
        .execute(
          `SELECT COUNT(*) AS total
           FROM schedule_visit
           WHERE (
             LOWER(TRIM(COALESCE(created_by, ''))) = LOWER(?)
             OR LOWER(TRIM(COALESCE(assigned_to, ''))) = LOWER(?)
             OR LOWER(TRIM(COALESCE(visited_by, ''))) = LOWER(?)
           )
             AND LOWER(TRIM(COALESCE(visit_status, 'pending'))) NOT IN ('visited', 'rejected', 'cancelled', 'completed')`,
          [username, username, username]
        )
        .then(([r]) => Number(r?.[0]?.total || 0))
        .catch(() => 0),
      // 5) Online Demo Scheduled (demoregistration pending/scheduled, not Complete/Canceled)
      conn
        .execute(
          `SELECT COUNT(*) AS total
           FROM demoregistration
           WHERE LOWER(TRIM(COALESCE(username, ''))) = LOWER(?)
             AND LOWER(TRIM(COALESCE(demo_status, ''))) NOT IN ('complete', 'completed', 'canceled', 'cancelled')`,
          [username]
        )
        .then(([r]) => Number(r?.[0]?.total || 0))
        .catch(() => 0),
    ]);

    const custRow = custResult?.[0]?.[0] || {};
    const totalCustomers = Number(custRow?.total || 0);
    const todayLeads = Number(custRow?.today_count || 0);
    const hotRows = hotResult?.[0] || [];

    let runningCount = 0;
    let repeatCount = 0;
    const hotItems = hotRows.map((row) => {
      const tagLower = String(row.multi_tag || "").toLowerCase();
      const isRunning = tagLower.includes("running order");
      const isRepeat = tagLower.includes("repeat order");
      if (isRunning) runningCount += 1;
      if (isRepeat) repeatCount += 1;
      return {
        customer_id: row.customer_id,
        name:
          [row.first_name, row.last_name].filter(Boolean).join(" ").trim() ||
          row.company ||
          `Customer #${row.customer_id}`,
        company: row.company || "",
        phone: row.phone || "",
        status: row.status || "",
        stage: row.stage || "",
        multi_tag: row.multi_tag || "",
        is_running: isRunning,
        is_repeat: isRepeat,
        next_followup_date: row.next_followup_date || null,
        last_followup_at: row.last_followup_at || null,
      };
    });

    return NextResponse.json({
      success: true,
      total_customers: totalCustomers,
      hot_leads: {
        count: hotItems.length,
        running_count: runningCount,
        repeat_count: repeatCount,
        items: hotItems,
      },
      l1_orders: l1Result,
      lead_report: {
        total: totalCustomers,
        today: todayLeads,
      },
      upcoming_visits: Number(visitResult || 0),
      online_demos: Number(demoResult || 0),
    });
  } catch (error) {
    console.error("[sales-dashboard/quick-cards] error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to load quick cards" },
      { status: 500 }
    );
  }
}
