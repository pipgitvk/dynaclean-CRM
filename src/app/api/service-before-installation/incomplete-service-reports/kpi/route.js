import { NextResponse } from "next/server";
import { assertSuperAdminApiAccess } from "@/lib/serviceBeforeInstallationAccess";
import { parseSbiFiltersFromSearchParams } from "@/lib/serviceBeforeInstallationFilters";
import { fetchIncompleteServiceReportsKpiBreakdown } from "@/lib/incompleteServiceReportsQueries";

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

    return NextResponse.json({
      success: true,
      breakdown,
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