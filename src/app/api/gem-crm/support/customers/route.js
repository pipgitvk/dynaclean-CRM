import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { getScopedUsername } from "@/lib/dataScope";
import { normalizePhone } from "@/lib/phone-check";
import {
  ensureGemCustomersTable,
  formatGemCustomerCode,
  upsertGemCustomer,
} from "@/lib/gemCustomers";

/**
 * GET — paginated GEM customers list.
 * Query: page, limit, search
 */
export async function GET(req) {
  try {
    const payload = await getSessionPayload();
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const page = Math.max(1, parseInt(searchParams.get("page"), 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit"), 10) || 25));
    const search = (searchParams.get("search") || "").trim();
    const offset = (page - 1) * limit;

    const conn = await getDbConnection();
    await ensureGemCustomersTable(conn);

    const conditions = [];
    const params = [];

    if (search) {
      const pattern = `%${search}%`;
      conditions.push(`(
        CONCAT('GEM-', LPAD(gem_customer_id, 3, '0')) LIKE ?
        OR CAST(gem_customer_id AS CHAR) LIKE ?
        OR company_name LIKE ?
        OR person_name LIKE ?
        OR designation LIKE ?
        OR contact LIKE ?
        OR email LIKE ?
      )`);
      params.push(pattern, pattern, pattern, pattern, pattern, pattern, pattern);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

    const [countRows] = await conn.execute(
      `SELECT COUNT(*) AS total FROM gem_customers ${whereClause}`,
      params,
    );
    const total = Number(countRows[0]?.total || 0);
    const totalPages = total === 0 ? 1 : Math.ceil(total / limit);

    const [rows] = await conn.execute(
      `SELECT
        gem_customer_id,
        CONCAT('GEM-', LPAD(gem_customer_id, 3, '0')) AS customer_code,
        company_name,
        person_name,
        designation,
        contact,
        email,
        created_at
      FROM gem_customers
      ${whereClause}
      ORDER BY gem_customer_id ASC
      LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    );

    return NextResponse.json({
      success: true,
      data: rows,
      pagination: { page, limit, total, totalPages },
    });
  } catch (error) {
    console.error("[gem-crm/support/customers] GET error:", error);
    return NextResponse.json({ error: "Failed to load customers" }, { status: 500 });
  }
}

/**
 * POST — create a GEM customer from the Department Information fields.
 * Matches on company + contact: if an identical customer exists it is reused
 * instead of being created again.
 * Body (JSON): company, client_name, designation, contact, email
 */
export async function POST(req) {
  try {
    const payload = await getSessionPayload();
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const username = getScopedUsername(payload) || "";

    const body = await req.json();
    const company = String(body.company || "").trim();
    const clientName = String(body.client_name || "").trim();
    const designation = String(body.designation || "").trim();
    const contactRaw = String(body.contact || "").trim();
    const email = String(body.email || "").trim();

    if (!company) {
      return NextResponse.json({ error: "Company name is required" }, { status: 400 });
    }
    if (!clientName) {
      return NextResponse.json({ error: "Person name is required" }, { status: 400 });
    }
    if (!designation) {
      return NextResponse.json({ error: "Designation is required" }, { status: 400 });
    }
    if (!contactRaw) {
      return NextResponse.json({ error: "Contact is required" }, { status: 400 });
    }
    if (!email) {
      return NextResponse.json({ error: "Email is required" }, { status: 400 });
    }

    const contact = normalizePhone(contactRaw);
    if (contact.length !== 10) {
      return NextResponse.json(
        { error: "Invalid contact number (must be 10 digits)" },
        { status: 400 },
      );
    }

    const conn = await getDbConnection();
    await ensureGemCustomersTable(conn);

    const { customerId, customerCode, created } = await upsertGemCustomer(conn, {
      company,
      personName: clientName,
      designation,
      contact,
      email,
      createdBy: username,
    });

    return NextResponse.json({
      success: true,
      customerId,
      customerCode: customerCode || formatGemCustomerCode(customerId),
      created,
    });
  } catch (error) {
    console.error("[gem-crm/support/customers] POST error:", error);
    return NextResponse.json({ error: "Failed to add customer" }, { status: 500 });
  }
}
