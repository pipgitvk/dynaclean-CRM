import { NextResponse } from "next/server";
import { getSessionPayload } from "@/lib/auth";
import { getAllSparesQrData } from "@/lib/spareQrData";

export const dynamic = "force-dynamic";

const ALLOWED_ROLES = new Set(["SUPERADMIN", "ADMIN", "WAREHOUSE INCHARGE"]);

export async function GET() {
  try {
    const payload = await getSessionPayload();
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const roleNorm = String(payload.role ?? "").trim().toUpperCase();
    if (!ALLOWED_ROLES.has(roleNorm)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const spares = await getAllSparesQrData();
    return NextResponse.json(spares, {
      status: 200,
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (error) {
    console.error("Failed to fetch all spare QR data:", error);
    return NextResponse.json(
      { error: "Failed to fetch spare QR list" },
      { status: 500 }
    );
  }
}
