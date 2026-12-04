import { NextResponse } from "next/server";
import { assertSuperAdminApiAccess } from "@/lib/serviceBeforeInstallationAccess";
import { fetchSerialComplaintsHistory } from "@/lib/serviceBeforeInstallationQueries";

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
      return NextResponse.json({ success: false, error: "serial_number is required" }, { status: 400 });
    }

    const result = await fetchSerialComplaintsHistory(serial_number);
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    console.error("[serial-complaints]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Server error" },
      { status: 500 },
    );
  }
}