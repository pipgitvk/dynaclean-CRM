import { NextResponse } from "next/server";
import { assertSuperAdminApiAccess } from "@/lib/serviceBeforeInstallationAccess";
import {
  normalizeOpenCompletionsBucket,
  parseSbiFiltersFromSearchParams,
} from "@/lib/serviceBeforeInstallationFilters";
import { countOpenCompletionsComplaintSegment } from "@/lib/serviceBeforeInstallationQueries";

/**
 * Table total for one Open Complaints KPI card (bucket via query `openCompletionsBucket`).
 */
export async function GET(request) {
  try {
    const auth = await assertSuperAdminApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const { searchParams } = new URL(request.url);
    const parsed = parseSbiFiltersFromSearchParams(searchParams);
    const filterBucket = normalizeOpenCompletionsBucket(parsed.openCompletionsBucket) || "total_registered";
    const filters = {
      ...parsed,
      openCompletionsBucket: filterBucket,
      serviceStatus: "",
    };
    const limit = Math.min(parseInt(searchParams.get("limit") || "50", 10) || 50, 200);
    const skip = parseInt(searchParams.get("skip") || "0", 10) || 0;

    const total = await countOpenCompletionsComplaintSegment(filters);

    return NextResponse.json({
      success: true,
      bucket: filterBucket,
      pagination: {
        total,
        limit,
        skip,
        hasMore: skip + limit < total,
      },
    });
  } catch (error) {
    console.error("[open-completions/count]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Server error" },
      { status: 500 },
    );
  }
}