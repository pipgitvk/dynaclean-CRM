import { NextResponse } from "next/server";
import { assertSuperAdminApiAccess } from "@/lib/serviceBeforeInstallationAccess";
import { applyIncompleteServiceReportStatusUpdate } from "@/lib/incompleteServiceReportsStatusUpdate";

export async function POST(request) {
  try {
    const auth = await assertSuperAdminApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const body = await request.json();
    const serviceId = body?.serviceId ?? body?.service_id ?? body?.serviceID;
    const status = body?.status ?? body?.statusKey ?? body?.status_key;

    const result = await applyIncompleteServiceReportStatusUpdate(serviceId, status, {
      decidedBy: auth.payload?.name || auth.payload?.username || auth.payload?.role || "Admin",
    });

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    console.error("[incomplete-service-reports/status-update]", error);
    const msg = error.message || "Server error";
    const status = /not found|invalid|must be/i.test(msg) ? 400 : 500;
    return NextResponse.json({ success: false, error: msg }, { status });
  }
}