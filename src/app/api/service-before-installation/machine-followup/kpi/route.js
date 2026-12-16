import { NextResponse } from "next/server";
import { assertSuperAdminApiAccess } from "@/lib/serviceBeforeInstallationAccess";
import { parseSbiFiltersFromSearchParams } from "@/lib/serviceBeforeInstallationFilters";
import {
  countMachineFollowupCustomers,
  countMachineFollowupNoFollowupOver15Days,
} from "@/lib/machineFollowupQueries";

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
    let noFollowupOver15Days = 0;
    try {
      noFollowupOver15Days = await countMachineFollowupNoFollowupOver15Days(filters);
    } catch (staleErr) {
      console.error("[machine-followup/kpi] no_followup_over_15_days", staleErr);
    }

    return NextResponse.json({
      success: true,
      total,
      breakdown: {
        machine_followup: total,
        no_followup_over_15_days: noFollowupOver15Days,
      },
    });
  } catch (error) {
    console.error("[machine-followup/kpi]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Server error" },
      { status: 500 },
    );
  }
}
