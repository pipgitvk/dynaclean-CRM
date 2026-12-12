import { NextResponse } from "next/server";
import { assertSuperAdminApiAccess } from "@/lib/serviceBeforeInstallationAccess";
import { applyIncompleteServiceReportRescheduleDecision } from "@/lib/incompleteServiceReportsReschedule";

export async function POST(request) {
  try {
    const auth = await assertSuperAdminApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const body = await request.json();
    const reportId = body?.id ?? body?.reportId ?? body?.report_id;
    const action = body?.action ?? body?.decision;

    const result = await applyIncompleteServiceReportRescheduleDecision(reportId, action, {
      decidedBy: auth.payload?.name || auth.payload?.username || auth.payload?.role || "Admin",
    });

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    console.error("[incomplete-service-reports/reschedule-decision]", error);
    const msg = error.message || "Server error";
    const status = /not found|invalid|not pending|only the latest/i.test(msg) ? 400 : 500;
    return NextResponse.json({ success: false, error: msg }, { status });
  }
}