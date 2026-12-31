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
      "COALESCE(is_cancelled, 0) = 0",
      "(approval_status IS NULL OR approval_status <> 'rejected')",
    ];
    const params = [];
    if (!isAllTime) {
      conds.push("created_at >= ?", "created_at <= ?");
      params.push(startDate, endDate);
    }
    if (!isAll) {
      conds.push("created_by = ?");
      params.push(selectedEmployee);
    }

    const sql = `
      SELECT
        order_id,
        client_name,
        contact,
        company_name,
        created_by,
        created_at
      FROM neworder
      WHERE ${conds.join(" AND ")}
      ORDER BY created_at DESC
    `;
    const [rows] = await conn.execute(sql, params);

    return NextResponse.json({
      success: true,
      items: rows || [],
    });
  } catch (error) {
    console.error("[today-reports/orders] error:", error);
    return NextResponse.json(
      { error: "Failed to fetch orders" },
      { status: 500 }
    );
  }
}
