import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { assertGemSupportApiAccess } from "@/lib/gemCrmAuth";

/** Sales usernames for L1 link assignment dropdown. */
export async function GET(req) {
  try {
    const auth = await assertGemSupportApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const payload = auth.payload;

    const conn = await getDbConnection();
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim();

    const roles = ["SALES", "SALES CUM BACKOFFICE", "SALES HEAD"];
    const rolePlaceholders = roles.map(() => "?").join(", ");

    let sql = `
      SELECT DISTINCT TRIM(username) AS username
      FROM rep_list
      WHERE status = 1
        AND username IS NOT NULL
        AND TRIM(username) != ''
        AND userRole IN (${rolePlaceholders})
    `;
    const params = [...roles];

    if (q) {
      sql += ` AND TRIM(username) LIKE ?`;
      params.push(`%${q}%`);
    }

    sql += ` ORDER BY username`;

    const [rows] = await conn.execute(sql, params);

    return NextResponse.json({
      success: true,
      data: rows.map((r) => r.username).filter(Boolean),
    });
  } catch (error) {
    console.error("[gem-crm/support/l1-links/sales-executives]", error);
    return NextResponse.json({ error: error.message || "Failed" }, { status: 500 });
  }
}