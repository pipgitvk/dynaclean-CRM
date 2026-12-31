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
    const gstin = String(body?.gstin || "").trim().toUpperCase();
    const companyName = String(body?.company_name || "").trim();
    const registeredAddress = String(body?.registered_address || "").trim();
    const regDateRaw = String(body?.registration_date || "").trim();
    const companyRegDate = /^\d{4}-\d{2}-\d{2}$/.test(regDateRaw)
      ? regDateRaw
      : null;

    if (!customerId) {
      return NextResponse.json(
        { success: false, error: "Customer ID is required." },
        { status: 400 }
      );
    }

    if (!/^[0-9A-Z]{15}$/.test(gstin)) {
      return NextResponse.json(
        { success: false, error: "Please enter a valid 15-character GSTIN." },
        { status: 400 }
      );
    }

    const conn = await getDbConnection();

    const [regDateCols] = await conn.execute(
      `SHOW COLUMNS FROM customers LIKE 'company_reg_date'`
    );
    if (!regDateCols || regDateCols.length === 0) {
      await conn.execute(
        `ALTER TABLE customers ADD COLUMN company_reg_date DATE NULL AFTER gstin`
      );
    }

    await conn.execute(
      `UPDATE customers
       SET gstin = ?,
           company = COALESCE(NULLIF(?, ''), company),
           address = COALESCE(NULLIF(?, ''), address),
           company_reg_date = COALESCE(?, company_reg_date)
       WHERE customer_id = ?`,
      [gstin, companyName, registeredAddress, companyRegDate, customerId]
    );

    return NextResponse.json({
      success: true,
      gstin,
      company: companyName || null,
      address: registeredAddress || null,
      company_reg_date: companyRegDate,
    });
  } catch (err) {
    console.error("[customer/update-gstin] error:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to save GSTIN details." },
      { status: 500 }
    );
  }
}
