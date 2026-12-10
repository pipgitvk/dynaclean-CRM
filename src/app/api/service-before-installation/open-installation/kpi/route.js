import { NextResponse } from "next/server";
import { assertSuperAdminApiAccess } from "@/lib/serviceBeforeInstallationAccess";
import { parseSbiFiltersFromSearchParams } from "@/lib/serviceBeforeInstallationFilters";
import {
  countOpenInstallationKpiBucket,
  fetchOpenInstallationCardsBreakdown,
  fetchOpenInstallationCompletedRegistrationCounts,
  withDefaultOpenInstallationItemType,
} from "@/lib/serviceBeforeInstallationQueries";

/**
 * Fast 3-card KPI (one neworder scan). Planned + Google Feedback stay on their own APIs.
 */
export async function GET(request) {
  try {
    const auth = await assertSuperAdminApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const { searchParams } = new URL(request.url);
    const filters = withDefaultOpenInstallationItemType(
      parseSbiFiltersFromSearchParams(searchParams),
    );
    const { openInstallationBucket: _b, ...kpiFilters } = filters;

    if (searchParams.get("completedRegistration") === "1") {
      const counts = await fetchOpenInstallationCompletedRegistrationCounts(kpiFilters);
      return NextResponse.json({
        success: true,
        completed_not_registered: counts.completed_not_registered,
        completed_installation: counts.completed_installation,
      });
    }

    const kpiBucket = String(
      searchParams.get("kpiBucket") || searchParams.get("bucket") || "",
    ).trim();
    if (kpiBucket) {
      const { field, count } = await countOpenInstallationKpiBucket(kpiFilters, kpiBucket);
      return NextResponse.json({
        success: true,
        bucket: kpiBucket,
        field,
        count,
        ...(field ? { [field]: count } : {}),
      });
    }

    const breakdown = await fetchOpenInstallationCardsBreakdown(kpiFilters);

    return NextResponse.json({
      success: true,
      openInstallationBreakdown: breakdown,
    });
  } catch (error) {
    const msg = String(error?.sqlMessage || error?.message || "");
    const timedOut =
      msg.toLowerCase().includes("max_statement_time") ||
      msg.toLowerCase().includes("query execution was interrupted") ||
      msg.toLowerCase().includes("execution time limit") ||
      Number(error?.errno) === 1969 ||
      Number(error?.errno) === 3024;
    console.error("[open-installation/kpi]", error);
    return NextResponse.json(
      {
        success: false,
        error: timedOut
          ? "Open installation counts are temporarily busy. Retry in a moment."
          : error.message || "Server error",
        retryable: timedOut,
      },
      { status: timedOut ? 503 : 500 },
    );
  }
}
