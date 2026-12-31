import { NextResponse } from "next/server";
import { getSessionPayload } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req) {
  try {
    const payload = await getSessionPayload();
    if (!payload) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const gstin = String(searchParams.get("gstin") || "")
      .trim()
      .toUpperCase();

    if (!/^[0-9A-Z]{15}$/.test(gstin)) {
      return NextResponse.json(
        {
          success: false,
          error: "Please enter a valid 15-character GSTIN.",
        },
        { status: 400 }
      );
    }

    const apiKey = String(process.env.GSTIN_API_KEY || "").trim();
    if (!apiKey) {
      return NextResponse.json(
        {
          success: false,
          error: "GSTIN_API_KEY is not configured in .env",
        },
        { status: 500 }
      );
    }

    const upstreamRes = await fetch(
      `https://www.gstinapi.in/v1/gstin/${encodeURIComponent(gstin)}`,
      {
        method: "GET",
        headers: {
          "x-api-key": apiKey,
        },
        cache: "no-store",
      }
    );

    const json = await upstreamRes.json().catch(() => null);

    if (!upstreamRes.ok || !json?.success || !json?.data) {
      return NextResponse.json(
        {
          success: false,
          error:
            json?.message ||
            json?.error ||
            "Could not fetch details for this GSTIN.",
        },
        { status: upstreamRes.status >= 400 ? upstreamRes.status : 400 }
      );
    }

    const d = json.data;
    const companyName = String(d.legal_name || d.trade_name || "").trim();
    const baseAddress = String(d.address || "").trim();
    const pincode = String(d.pincode || d.address_details?.pincode || "").trim();
    const registeredAddress =
      baseAddress && pincode && !baseAddress.includes(pincode)
        ? `${baseAddress}, ${pincode}`
        : baseAddress;
    const registrationDate = String(d.registration_date || "").trim();

    return NextResponse.json({
      success: true,
      gstin: d.gstin || gstin,
      test: Boolean(json.test),
      company_name: companyName,
      trade_name: String(d.trade_name || "").trim(),
      registered_address: registeredAddress,
      registration_date: registrationDate,
      status: String(d.status || "").trim(),
      state: String(d.address_details?.state || "").trim(),
      credits_remaining:
        typeof json.credits_remaining === "number"
          ? json.credits_remaining
          : null,
    });
  } catch (err) {
    console.error("[gstin-lookup] error:", err);
    return NextResponse.json(
      { success: false, error: "Network error while verifying GSTIN." },
      { status: 500 }
    );
  }
}
