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
    const conds = [
      "LOWER(TRIM(COALESCE(visit_status, ''))) IN ('completed', 'visited', 'complete')",
    ];
    const params = [];
    if (!isAllTime) {
      conds.push(
        "COALESCE(visit_date, updated_at, scheduled_date) >= ?",
        "COALESCE(visit_date, updated_at, scheduled_date) <= ?"
      );
      params.push(startDate, endDate);
    }
    if (!isAll) {
      conds.push("(TRIM(created_by) = TRIM(?) OR TRIM(assigned_to) = TRIM(?))");
      params.push(selectedEmployee, selectedEmployee);
    }

    const sql = `
      SELECT
        id,
        customer_id,
        customer_name,
        contact,
        location,
        model,
        visit_status,
        scheduled_date,
        visit_date,
        created_by,
        assigned_to
      FROM schedule_visit
      WHERE ${conds.join(" AND ")}
      ORDER BY COALESCE(visit_date, updated_at, scheduled_date) DESC
    `;
    const [rows] = await conn.execute(sql, params);

    return NextResponse.json({
      success: true,
      items: rows || [],
    });
  } catch (error) {
    console.error("[today-reports/visits] error:", error);
    return NextResponse.json(
      { error: "Failed to fetch completed visits" },
      { status: 500 }
    );
  }
}
