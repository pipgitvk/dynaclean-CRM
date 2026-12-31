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
      "LOWER(TRIM(COALESCE(demo_status, ''))) IN ('complete', 'completed')",
    ];
    const params = [];
    if (!isAllTime) {
      conds.push(
        "COALESCE(demo_date_time, created_at) >= ?",
        "COALESCE(demo_date_time, created_at) <= ?"
      );
      params.push(startDate, endDate);
    }
    if (!isAll) {
      conds.push("TRIM(username) = TRIM(?)");
      params.push(selectedEmployee);
    }

    const sql = `
      SELECT
        \`S.No.\` AS id,
        customer_id,
        customer_name,
        mobile,
        email,
        company,
        demo_date_time,
        demo_address,
        username,
        demo_status,
        machine1,
        model1,
        machine2,
        model2,
        machine3,
        model3
      FROM demoregistration
      WHERE ${conds.join(" AND ")}
      ORDER BY COALESCE(demo_date_time, created_at) DESC
    `;
    const [rows] = await conn.execute(sql, params);

    return NextResponse.json({
      success: true,
      items: rows || [],
    });
  } catch (error) {
    console.error("[today-reports/demos] error:", error);
    return NextResponse.json(
      { error: "Failed to fetch completed demos" },
      { status: 500 }
    );
  }
}
