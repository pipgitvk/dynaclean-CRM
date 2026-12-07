import { NextResponse } from "next/server";
import { assertSuperAdminApiAccess } from "@/lib/serviceBeforeInstallationAccess";
import {
  forceOpenInstallationProductsOnly,
  parseSbiFiltersFromSearchParams,
} from "@/lib/serviceBeforeInstallationFilters";
import {
  countOpenInstallationNotRegistered,
  fetchOpenInstallationNotRegisteredPage,
} from "@/lib/serviceBeforeInstallationQueries";

/**
 * Dedicated Open Installation — Not registered card
 * (completed install, warranty pending). Same quote set as the 117 header count.
 *
 * GET /api/service-before-installation/open-installation/not-registered?countOnly=1
 * GET /api/service-before-installation/open-installation/not-registered?limit=&skip=
 */
export async function GET(request) {
  try {
    const auth = await assertSuperAdminApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const { searchParams } = new URL(request.url);
    const filters = forceOpenInstallationProductsOnly(
      parseSbiFiltersFromSearchParams(searchParams),
    );
    const limit = Math.min(parseInt(searchParams.get("limit") || "50", 10) || 50, 200);
    const skip = Math.max(parseInt(searchParams.get("skip") || "0", 10) || 0, 0);
    const countOnly = String(searchParams.get("countOnly") || "").trim() === "1";
    const skipTotal = String(searchParams.get("skipTotal") || "1").trim() !== "0";
    const deferServiceEnrich =
      String(searchParams.get("deferServiceEnrich") || "1").trim() !== "0";

    if (countOnly) {
      const total = await countOpenInstallationNotRegistered(filters);
      return NextResponse.json({
        success: true,
        data: [],
        bucket: "completed_not_registered",
        field: "completed_not_registered",
        count: total,
        completed_not_registered: total,
        pagination: { total, limit, skip, hasMore: skip + limit < total },
      });
    }

    const page = await fetchOpenInstallationNotRegisteredPage(filters, limit, skip, {
      skipTotal,
      deferServiceEnrich,
    });
    const data = page.data || [];
    const total =
      page.completed_not_registered != null
        ? Number(page.completed_not_registered)
        : page.total != null
          ? Number(page.total)
          : null;

    return NextResponse.json({
      success: true,
      data,
      bucket: "completed_not_registered",
      field: "completed_not_registered",
      count: total,
      completed_not_registered: total,
      pagination: {
        total,
        limit,
        skip,
        hasMore: Boolean(page.hasMore) || (total != null && skip + data.length < total),
        totalPending: total == null,
      },
    });
  } catch (error) {
    console.error("[open-installation/not-registered]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Server error" },
      { status: 500 },
    );
  }
}
