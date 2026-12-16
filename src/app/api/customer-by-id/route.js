import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { cookies } from "next/headers";
import jwt from "jsonwebtoken";
import { buildGemCustomerScopeWhere } from "@/lib/dataScope";
import { isGemRole } from "@/lib/isGemRole";

export async function POST(req) {
  try {
    const { customer_id } = await req.json();

    // Extract username from JWT in cookies
    const cookieStore = await cookies();
    const token = cookieStore.get("token")?.value || cookieStore.get("impersonation_token")?.value;
    let username = "Unknown";
    let role = null;

    if (token) {
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        username = decoded.username || "Unknown";
        role = decoded.role;
      } catch (error) {
        console.error("JWT decode failed", error);
        return NextResponse.json(
          { success: false, error: "Invalid token" },
          { status: 401 }
        );
      }
    }

    if (!customer_id || customer_id.trim() === "") {
      return NextResponse.json(
        { success: false, error: "Customer ID is required" },
        { status: 400 }
      );
    }

    const pool = await getDbConnection();

    let query, params;

    // Privileged roles can access any customer
    const privilegedRoles = new Set(["SUPERADMIN", "ADMIN", "DIRECTOR", "SERVICE HEAD", "SERVICE SUPPORT", "SALES CUM BACKOFFICE", "SALES", "SALES HEAD", "TEAM LEADER"]);
    if (privilegedRoles.has(role)) {
      query = `
        SELECT customer_id, company, first_name, last_name, phone, address, gstin, state, lead_source
        FROM customers
        WHERE customer_id = ?
        LIMIT 1
      `;
      params = [customer_id];
    } else if (isGemRole(role)) {
      const gemScope = buildGemCustomerScopeWhere({ username });
      query = `
        SELECT customer_id, company, first_name, last_name, phone, address, gstin, state, lead_source
        FROM customers
        WHERE customer_id = ? AND ${gemScope.sql}
        LIMIT 1
      `;
      params = [customer_id, ...gemScope.params];
    } else {
      // Regular users can access customers where they are the lead_source OR assigned_to
      query = `
        SELECT customer_id, company, first_name, last_name, phone, address, gstin, state, lead_source
        FROM customers
        WHERE customer_id = ? AND (lead_source = ? OR assigned_to = ?)
        LIMIT 1
      `;
      params = [customer_id, username, username];
    }

    const [rows] = await pool.execute(query, params);

    if (rows.length === 0) {
      return NextResponse.json(
        { success: false, error: "Customer not found or you don't have access" },
        { status: 404 }
      );
    }

    const customer = rows[0];

    return NextResponse.json({
      success: true,
      customer: {
        customer_id: customer.customer_id,
        company: customer.company || "",
        first_name: customer.first_name || "",
        last_name: customer.last_name || "",
        phone: customer.phone || "",
        location: customer.address || "",
        gstin: customer.gstin || "",
        state: customer.state || "",
        lead_source: customer.lead_source || "",
      },
    });
  } catch (error) {
    console.error("❌ Error fetching customer:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch customer" },
      { status: 500 }
    );
  }
}
