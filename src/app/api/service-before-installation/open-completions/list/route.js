import { NextResponse } from "next/server";
import { assertSuperAdminApiAccess } from "@/lib/serviceBeforeInstallationAccess";
import {
  normalizeOpenCompletionsBucket,
  parseSbiFiltersFromSearchParams,
} from "@/lib/serviceBeforeInstallationFilters";
import { fetchServiceBeforeInstallationSegmentPage } from "@/lib/serviceBeforeInstallationQueries";

/**
 * Table rows for one Open Complaints KPI card (bucket via query `openCompletionsBucket`).
 * Per-slug /list/{bucket} paths are not registered under Turbopack when this route exists.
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
    const parsed = parseSbiFiltersFromSearchParams(searchParams);
    const filterBucket = normalizeOpenCompletionsBucket(parsed.openCompletionsBucket) || "total_registered";
    const filters = {
      ...parsed,
      openCompletionsBucket: filterBucket,
      serviceStatus: "",
    };

    const result = await fetchServiceBeforeInstallationSegmentPage("open-completions", {
      ...filters,
      limit,
      skip,
      skipTotal: true,
    });

    const data = result.data || [];
    return NextResponse.json({
      success: true,
      bucket: filterBucket,
      data,
      pagination: {
        total: null,
        limit,
        skip,
        hasMore: result.hasMore ?? data.length >= limit,
        totalPending: true,
      },
    });
  } catch (error) {
    console.error("[open-completions/list]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Server error" },
      { status: 500 },
    );
  }
}