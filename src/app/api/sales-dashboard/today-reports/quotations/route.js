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
      conds.push("created_at >= ?", "created_at <= ?");
      params.push(startDate, endDate);
    }
    if (!isAll) {
      conds.push("emp_name = ?");
      params.push(selectedEmployee);
    }

    const sql = `
      SELECT
        quote_number,
        customer_id,
        company_name,
        emp_name,
        grand_total,
        created_at
      FROM quotations_records
      ${conds.length ? `WHERE ${conds.join(" AND ")}` : ""}
      ORDER BY created_at DESC
    `;
    const [rows] = await conn.execute(sql, params);

    return NextResponse.json({
      success: true,
      items: rows || [],
    });
  } catch (error) {
    console.error("[today-reports/quotations] error:", error);
    return NextResponse.json(
      { error: "Failed to fetch quotations" },
      { status: 500 }
    );
  }
}
