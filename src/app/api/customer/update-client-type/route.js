import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";

export async function POST(req) {
  try {
    const payload = await getSessionPayload();
    if (!payload) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const body = await req.json();
    const customerId = String(body?.customerId || "").trim();
    const clientType = String(body?.clientType || "").trim();

    if (!customerId) {
      return NextResponse.json(
        { success: false, error: "Customer ID is required." },
        { status: 400 }
      );
    }

    if (!clientType) {
      return NextResponse.json(
        { success: false, error: "Please select a client type." },
        { status: 400 }
      );
    }

    const conn = await getDbConnection();
    const [existingRows] = await conn.execute(
      `SELECT tags FROM customers WHERE customer_id = ? LIMIT 1`,
      [customerId]
    );
    if (!existingRows.length) {
      return NextResponse.json(
        { success: false, error: "Customer not found." },
        { status: 404 }
      );
    }
    const existingTag = String(existingRows[0]?.tags || "").trim();
    if (existingTag) {
      return NextResponse.json(
        {
          success: false,
          error: "Client type is already set and cannot be changed.",
        },
        { status: 409 }
      );
    }

    await conn.execute(
      `UPDATE customers SET tags = ? WHERE customer_id = ? AND (tags IS NULL OR TRIM(tags) = '')`,
      [clientType, customerId]
    );

    return NextResponse.json({
      success: true,
      tags: clientType,
    });
  } catch (err) {
    console.error("[customer/update-client-type] error:", err);
    return NextResponse.json(
      {
        success: false,
        error: err?.message || "Failed to update client type.",
      },
      { status: 500 }
    );
  }
}
