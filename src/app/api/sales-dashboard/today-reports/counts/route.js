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

  const followedParams = [];
  const followedConds = [];
  if (!isAllTime) {
    followedConds.push("cf.followed_date >= ?", "cf.followed_date <= ?");
    followedParams.push(startDate, endDate);
  }
  if (!isAll) {
    followedConds.push("c.lead_source = ?");
    followedParams.push(selectedEmployee);
  }
  const followedSql = `
    SELECT COUNT(DISTINCT cf.customer_id) AS c
    FROM customers_followup cf
    INNER JOIN customers c ON cf.customer_id = c.customer_id
    ${followedConds.length ? `WHERE ${followedConds.join(" AND ")}` : ""}
  `;

  const demoParams = [];
  const demoConds = [
    "LOWER(TRIM(COALESCE(demo_status, ''))) IN ('complete', 'completed')",
  ];
  if (!isAllTime) {
    demoConds.push(
      "COALESCE(demo_date_time, created_at) >= ?",
      "COALESCE(demo_date_time, created_at) <= ?"
    );
    demoParams.push(startDate, endDate);
  }
  if (!isAll) {
    demoConds.push("TRIM(username) = TRIM(?)");
    demoParams.push(selectedEmployee);
  }
  const demoSql = `
    SELECT COUNT(*) AS c
    FROM demoregistration
    WHERE ${demoConds.join(" AND ")}
  `;

  const visitParams = [];
  const visitConds = [
    "LOWER(TRIM(COALESCE(visit_status, ''))) IN ('completed', 'visited', 'complete')",
  ];
  if (!isAllTime) {
    visitConds.push(
      "COALESCE(visit_date, updated_at, scheduled_date) >= ?",
      "COALESCE(visit_date, updated_at, scheduled_date) <= ?"
    );
    visitParams.push(startDate, endDate);
  }
  if (!isAll) {
    visitConds.push("(TRIM(created_by) = TRIM(?) OR TRIM(assigned_to) = TRIM(?))");
    visitParams.push(selectedEmployee, selectedEmployee);
  }
  const visitSql = `
    SELECT COUNT(*) AS c
    FROM schedule_visit
    WHERE ${visitConds.join(" AND ")}
  `;

  const quoteParams = [];
  const quoteConds = [];
  if (!isAllTime) {
    quoteConds.push("created_at >= ?", "created_at <= ?");
    quoteParams.push(startDate, endDate);
  }
  if (!isAll) {
    quoteConds.push("emp_name = ?");
    quoteParams.push(selectedEmployee);
  }
  const quoteSql = `
    SELECT COUNT(*) AS c
    FROM quotations_records
    ${quoteConds.length ? `WHERE ${quoteConds.join(" AND ")}` : ""}
  `;

  const orderParams = [];
  const orderConds = [
    "COALESCE(is_cancelled, 0) = 0",
    "(approval_status IS NULL OR approval_status <> 'rejected')",
  ];
  if (!isAllTime) {
    orderConds.push("created_at >= ?", "created_at <= ?");
    orderParams.push(startDate, endDate);
  }
  if (!isAll) {
    orderConds.push("created_by = ?");
    orderParams.push(selectedEmployee);
  }
  const orderSql = `
    SELECT COUNT(*) AS c
    FROM neworder
    WHERE ${orderConds.join(" AND ")}
  `;

  try {
    const [followedRes, demoRes, visitRes, quoteRes, orderRes] =
      await Promise.all([
        conn.execute(followedSql, followedParams).catch(() => [[{ c: 0 }]]),
        conn.execute(demoSql, demoParams).catch(() => [[{ c: 0 }]]),
        conn.execute(visitSql, visitParams).catch(() => [[{ c: 0 }]]),
        conn.execute(quoteSql, quoteParams).catch(() => [[{ c: 0 }]]),
        conn.execute(orderSql, orderParams).catch(() => [[{ c: 0 }]]),
      ]);

    return NextResponse.json({
      success: true,
      counts: {
        followed: Number(followedRes?.[0]?.[0]?.c || 0),
        demos: Number(demoRes?.[0]?.[0]?.c || 0),
        visits: Number(visitRes?.[0]?.[0]?.c || 0),
        quotations: Number(quoteRes?.[0]?.[0]?.c || 0),
        orders: Number(orderRes?.[0]?.[0]?.c || 0),
      },
    });
  } catch (error) {
    console.error("[today-reports/counts] error:", error);
    return NextResponse.json(
      { error: "Failed to fetch counts" },
      { status: 500 }
    );
  }
}
