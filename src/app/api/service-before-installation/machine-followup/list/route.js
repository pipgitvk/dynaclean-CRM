import { NextResponse } from "next/server";
import { assertSuperAdminApiAccess } from "@/lib/serviceBeforeInstallationAccess";
import { parseSbiFiltersFromSearchParams } from "@/lib/serviceBeforeInstallationFilters";
import { fetchMachineFollowupPageStandalone } from "@/lib/machineFollowupQueries";

/**
 * Machine Followup table rows — never runs the full customer count.
 * Total belongs to GET /machine-followup/kpi.
 */
export async function GET(request) {
  try {
    const auth = await assertSuperAdminApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const { searchParams } = new URL(request.url);
    const limit = Math.min(parseInt(searchParams.get("limit") || "50", 10) || 50, 200);
    const skip = parseInt(searchParams.get("skip") || "0", 10) || 0;
    const filters = parseSbiFiltersFromSearchParams(searchParams);

    const result = await fetchMachineFollowupPageStandalone(filters, limit, skip, {
      skipTotal: true,
    });

    const data = result.data || [];
    const hasMore = Boolean(result.hasMore) || data.length >= limit;

    return NextResponse.json({
      success: true,
      data,
      pagination: {
        total: null,
        limit,
        skip,
        hasMore,
        totalPending: true,
      },
    });
  } catch (error) {
    console.error("[machine-followup/list]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Server error" },
      { status: 500 },
    );
  }
}
