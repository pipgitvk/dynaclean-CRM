import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { ensureCustomerHideFromTlReportColumn } from "@/lib/tlReportVisibility";

const ALLOWED_TOGGLE_ROLES = new Set([
  "ADMIN",
  "SUPERADMIN",
  "DIRECTOR",
  "TEAM LEADER",
  "EA",
]);

export async function POST(req) {
  try {
    const payload = await getSessionPayload();
    if (!payload) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }
    const role = String(payload.role || "").trim().toUpperCase();
    if (!ALLOWED_TOGGLE_ROLES.has(role)) {
      return NextResponse.json(
        { success: false, error: "Forbidden" },
        { status: 403 }
      );
    }

    const body = await req.json();
    const customerId = String(body?.customerId || "").trim();
    const hideFromTlReport = Boolean(body?.hideFromTlReport);

    if (!customerId) {
      return NextResponse.json(
        { success: false, error: "Customer ID is required." },
        { status: 400 }
      );
    }

    const conn = await getDbConnection();
    await ensureCustomerHideFromTlReportColumn(conn);
    await conn.execute(
      `UPDATE customers SET hide_from_tl_report = ? WHERE customer_id = ?`,
      [hideFromTlReport ? 1 : 0, customerId]
    );

    return NextResponse.json({
      success: true,
      customerId,
      hideFromTlReport,
    });
  } catch (err) {
    console.error("[tl-report-visibility POST] error:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to update setting" },
      { status: 500 }
    );
  }
}
