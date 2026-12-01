import { NextResponse } from "next/server";
import { getSessionPayload } from "@/lib/auth";
import { getDbConnection } from "@/lib/db";
import {
  limitExpenseRowsToServiceEngineers,
  resolveExpenseViewerRole,
} from "@/lib/expenseViewerScope";

/** Active usernames from rep_list — SBI room expense employee picker. */
export async function GET(req) {
  try {
    const payload = await getSessionPayload();
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const onlyServiceEngineers = limitExpenseRowsToServiceEngineers(
      resolveExpenseViewerRole(payload),
    );

    const conn = await getDbConnection();
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim();

    let sql = `
      SELECT DISTINCT TRIM(username) AS username
      FROM rep_list
      WHERE COALESCE(status, 1) = 1
        AND username IS NOT NULL
        AND TRIM(username) != ''
    `;
    const params = [];

    if (onlyServiceEngineers) {
      sql += ` AND UPPER(TRIM(COALESCE(userRole, ''))) = 'SERVICE ENGINEER'`;
    }

    if (q) {
      sql += ` AND TRIM(username) LIKE ?`;
      params.push(`%${q}%`);
    }

    sql += ` ORDER BY username ASC`;

    const [rows] = await conn.execute(sql, params);
    const data = (rows || [])
      .map((r) => String(r.username || "").trim())
      .filter(Boolean);

    return NextResponse.json({
      success: true,
      data,
      serviceEngineersOnly: onlyServiceEngineers,
    });
  } catch (error) {
    console.error("[expenses/active-rep-employees]", error);
    return NextResponse.json(
      { error: error.message || "Failed to load employees" },
      { status: 500 },
    );
  }
}