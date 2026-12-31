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
    const productsInterest = String(body?.products_interest || "").trim();

    if (!customerId) {
      return NextResponse.json(
        { success: false, error: "Customer ID is required." },
        { status: 400 }
      );
    }

    if (!productsInterest) {
      return NextResponse.json(
        { success: false, error: "Please select at least one product." },
        { status: 400 }
      );
    }

    const conn = await getDbConnection();

    // Ensure products_interest can hold multiple selected products without truncation
    const [cols] = await conn.execute(
      `SHOW COLUMNS FROM customers LIKE 'products_interest'`
    );
    if (cols?.[0]?.Type && /^varchar/i.test(String(cols[0].Type))) {
      await conn.execute(
        `ALTER TABLE customers MODIFY COLUMN products_interest TEXT NULL`
      );
    }

    await conn.execute(
      `UPDATE customers SET products_interest = ? WHERE customer_id = ?`,
      [productsInterest, customerId]
    );

    return NextResponse.json({
      success: true,
      products_interest: productsInterest,
    });
  } catch (err) {
    console.error("[customer/update-products] error:", err);
    return NextResponse.json(
      {
        success: false,
        error: err?.message || "Failed to update interested products.",
      },
      { status: 500 }
    );
  }
}
