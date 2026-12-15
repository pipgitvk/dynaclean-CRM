import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { isGemSupportSubmissionsReportingManager } from "@/lib/gemSupportSubmissionManage";
import { isSuperAdminRole } from "@/lib/roleKeyUtils";

export async function GET() {
  try {
    const payload = await getSessionPayload();
    if (!payload) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }
    const role = payload.role ?? payload.userRole;
    if (isSuperAdminRole(role)) {
      return NextResponse.json({
        success: true,
        canManageSubmissions: true,
        isGemSubmissionReportingManager: false,
      });
    }
    const conn = await getDbConnection();
    const isRm = await isGemSupportSubmissionsReportingManager(
      conn,
      payload.username,
    );
    return NextResponse.json({
      success: true,
      canManageSubmissions: isRm,
      isGemSubmissionReportingManager: isRm,
    });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err.message || "Server error" },
      { status: 500 },
    );
  }
}