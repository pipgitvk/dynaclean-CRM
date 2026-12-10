import { NextResponse } from "next/server";
import { assertSuperAdminApiAccess } from "@/lib/serviceBeforeInstallationAccess";
import { fetchServiceBeforeInstallationSegmentPage } from "@/lib/serviceBeforeInstallationQueries";

const MIN_QUERY_LEN = 2;
const MAX_ROWS = 15;

export async function GET(request) {
  try {
    const auth = await assertSuperAdminApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const { searchParams } = new URL(request.url);
    const q = String(searchParams.get("q") ?? searchParams.get("search") ?? "").trim();
    if (q.length < MIN_QUERY_LEN) {
      return NextResponse.json({ success: true, data: [] });
    }

    const result = await fetchServiceBeforeInstallationSegmentPage("total-registered", {
      search: q,
      limit: MAX_ROWS,
      skip: 0,
      deferTotal: true,
    });

    return NextResponse.json({
      success: true,
      data: Array.isArray(result.data) ? result.data : [],
    });
  } catch (error) {
    console.error("[total-registered/search-suggestions]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Server error" },
      { status: 500 },
    );
  }
}