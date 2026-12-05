import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getMainSessionPayload } from "@/lib/auth";
import {
  ACCOUNTANT_HR_SUMMARY_ACCESS_COLUMN,
  ensureAccountantHrSummaryAccessColumn,
  isAccountantRole,
} from "@/lib/accountantHrSummaryAccess";

export async function PATCH(request) {
  try {
    const actor = await getMainSessionPayload();
    if (String(actor?.role || "").trim().toUpperCase() !== "SUPERADMIN") {
      return NextResponse.json({ message: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const username = String(body?.username || "").trim();
    if (!username || typeof body?.enabled !== "boolean") {
      return NextResponse.json(
        { message: "username and boolean enabled are required" },
        { status: 400 },
      );
    }

    const db = await getDbConnection();
    await ensureAccountantHrSummaryAccessColumn(db);
    const [rows] = await db.execute(
      "SELECT userRole FROM rep_list WHERE username = ? LIMIT 1",
      [username],
    );
    if (!rows.length || !isAccountantRole(rows[0].userRole)) {
      return NextResponse.json(
        { message: "This access toggle is only available for Accountants" },
        { status: 400 },
      );
    }

    await db.execute(
      `UPDATE rep_list
       SET ${ACCOUNTANT_HR_SUMMARY_ACCESS_COLUMN} = ?
       WHERE username = ?`,
      [body.enabled ? 1 : 0, username],
    );

    return NextResponse.json({ success: true, enabled: body.enabled });
  } catch (error) {
    console.error("accountant HR summary access PATCH:", error);
    return NextResponse.json(
      { message: error.message || "Failed to update access" },
      { status: 500 },
    );
  }
}
