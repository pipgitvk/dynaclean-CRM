import { NextResponse } from "next/server";
import { assertSuperAdminApiAccess } from "@/lib/serviceBeforeInstallationAccess";
import { parseSbiFiltersFromSearchParams } from "@/lib/serviceBeforeInstallationFilters";
import { fetchIncompleteServiceReportsKpiBreakdown } from "@/lib/incompleteServiceReportsQueries";
import { fetchPlannedInstallationAndComplaintTotal } from "@/lib/serviceBeforeInstallationQueries";

/**
 * Incomplete service report KPIs — counts from incomplete_service_reports.
 */
export async function GET(request) {
  try {
    const auth = await assertSuperAdminApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const { searchParams } = new URL(request.url);
    const filters = parseSbiFiltersFromSearchParams(searchParams);
    const breakdown = await fetchIncompleteServiceReportsKpiBreakdown(filters);
    let planned_installation_and_complaint = 0;
    try {
      planned_installation_and_complaint = await fetchPlannedInstallationAndComplaintTotal(filters);
    } catch (plannedErr) {
      console.warn(
        "[incomplete-service-reports/kpi] planned install+complaint total skipped:",
        plannedErr?.message || plannedErr,
      );
    }

    return NextResponse.json({
      success: true,
      breakdown: {
        ...breakdown,
        planned_installation_and_complaint,
      },
      total: breakdown.total,
    });
  } catch (error) {
    console.error("[incomplete-service-reports/kpi]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Server error" },
      { status: 500 },
    );
  }
}