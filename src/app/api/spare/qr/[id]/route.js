import { NextResponse } from "next/server";
import { getSpareQrById } from "@/lib/spareQrData";
import { getSessionPayload } from "@/lib/auth";

export const dynamic = "force-dynamic";

const ALLOWED_ROLES = new Set(["SUPERADMIN", "ADMIN", "WAREHOUSE INCHARGE"]);

export async function GET(_req, context) {
  try {
    const payload = await getSessionPayload();
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const roleNorm = String(payload.role ?? "").trim().toUpperCase();
    if (!ALLOWED_ROLES.has(roleNorm)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const params = await context.params;
    const rawId = params?.id;
    const id = Number(rawId);

    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json(
        { error: "Invalid spare_id" },
        { status: 400 }
      );
    }

    const spare = await getSpareQrById(id);
    if (!spare) {
      return NextResponse.json(
        { error: "Spare not found" },
        { status: 404 }
      );
    }

    return NextResponse.json(spare, {
      status: 200,
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (error) {
    console.error("Failed to fetch spare QR data:", error);
    return NextResponse.json(
      { error: "Failed to fetch spare details" },
      { status: 500 }
    );
  }
}
