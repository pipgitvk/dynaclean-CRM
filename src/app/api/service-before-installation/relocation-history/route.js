import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { assertSuperAdminApiAccess } from "@/lib/serviceBeforeInstallationAccess";
import { fetchDeliveryAddressChangeHistory } from "@/lib/serviceBeforeInstallationWpList";

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const auth = await assertSuperAdminApiAccess();
    if (!auth.ok) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const { searchParams } = new URL(request.url);
    const serial_number = String(searchParams.get("serial_number") || "").trim();
    if (!serial_number) {
      return NextResponse.json(
        { success: false, error: "serial_number is required" },
        { status: 400 },
      );
    }

    const conn = await getDbConnection();
    const entries = await fetchDeliveryAddressChangeHistory(conn, serial_number);
    return NextResponse.json({
      success: true,
      serial_number,
      count: entries.length,
      entries,
    });
  } catch (error) {
    console.error("[relocation-history]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Server error" },
      { status: 500 },
    );
  }
}