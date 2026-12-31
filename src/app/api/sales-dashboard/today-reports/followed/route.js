import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { resolveTodayReportsRequest } from "@/lib/salesTodayReportsAuth";

export const dynamic = "force-dynamic";

export async function GET(req) {
  const ctx = await resolveTodayReportsRequest(req);
  if (ctx.error) return ctx.error;

  const { selectedEmployee, isAllTime, startDate, endDate } = ctx;
  const conn = await getDbConnection();
  const isAll = selectedEmployee === "all";

  try {
    const conds = [];
    const params = [];
    if (!isAllTime) {
      conds.push("cf.followed_date >= ?", "cf.followed_date <= ?");
      params.push(startDate, endDate);
    }
    if (!isAll) {
      conds.push("c.lead_source = ?");
      params.push(selectedEmployee);
    }

    const sql = `
      SELECT * FROM (
        SELECT
          cf.customer_id,
          c.first_name AS name,
          c.phone,
          c.email,
          c.products_interest,
          COALESCE(c.tags, '') AS tags,
          COALESCE(cf.multi_tag, '') AS multi_tag,
          c.state,
          c.lead_campaign,
          c.date_created,
          c.lead_source,
          c.stage,
          c.status,
          COALESCE(cf.call_status, '') AS call_status,
          cf.notes,
          cf.followed_date,
          cf.next_followup_date,
          ROW_NUMBER() OVER (
            PARTITION BY cf.customer_id
            ORDER BY cf.followed_date DESC, cf.s_no DESC
          ) AS rn
        FROM customers_followup cf
        INNER JOIN customers c ON cf.customer_id = c.customer_id
        ${conds.length ? `WHERE ${conds.join(" AND ")}` : ""}
      ) ranked
      WHERE ranked.rn = 1
      ORDER BY ranked.followed_date DESC
    `;

    const [rows] = await conn.execute(sql, params);

    return NextResponse.json({
      success: true,
      items: rows || [],
    });
  } catch (error) {
    console.error("[today-reports/followed] error:", error);
    return NextResponse.json(
      { error: "Failed to fetch followed clients" },
      { status: 500 }
    );
  }
}
