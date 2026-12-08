import { NextResponse } from "next/server";
import { assertSuperAdminApiAccess } from "@/lib/serviceBeforeInstallationAccess";
import { parseSbiFiltersFromSearchParams } from "@/lib/serviceBeforeInstallationFilters";
import { countMachineFollowupCustomers } from "@/lib/machineFollowupQueries";

/**
 * Machine Followup KPI — unique customers with a valid customer_id.
 * Separate from the list API so the card can load without waiting for rows.
 */
export async function GET(request) {
  try {
    const auth = await assertSuperAdminApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const { searchParams } = new URL(request.url);
    const filters = parseSbiFiltersFromSearchParams(searchParams);
    const total = await countMachineFollowupCustomers(filters);

    return NextResponse.json({
      success: true,
      total,
      breakdown: { machine_followup: total },
    });
  } catch (error) {
    console.error("[machine-followup/kpi]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Server error" },
      { status: 500 },
    );
  }
}
