import { NextResponse } from "next/server";
import { assertSuperAdminApiAccess } from "@/lib/serviceBeforeInstallationAccess";
import { parseSbiFiltersFromSearchParams } from "@/lib/serviceBeforeInstallationFilters";
import {
  countOpenInstallationKpiBucket,
  withDefaultOpenInstallationItemType,
} from "@/lib/serviceBeforeInstallationQueries";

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
    const { count } = await countOpenInstallationKpiBucket(filters, "planned");

    return NextResponse.json({
      success: true,
      installation_planned: count,
      field: "installation_planned",
      count,
    });
  } catch (error) {
    const msg = String(error?.sqlMessage || error?.message || "");
    const timedOut =
      msg.toLowerCase().includes("max_statement_time") ||
      msg.toLowerCase().includes("query execution was interrupted") ||
      msg.toLowerCase().includes("execution time limit") ||
      Number(error?.errno) === 1969 ||
      Number(error?.errno) === 3024;
    console.error("[open-installation/kpi/planned]", error);
    return NextResponse.json(
      {
        success: false,
        error: timedOut
          ? "Planned installation count is temporarily busy. Retry in a moment."
          : error.message || "Server error",
        retryable: timedOut,
      },
      { status: timedOut ? 503 : 500 },
    );
  }
}