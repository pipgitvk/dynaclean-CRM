import { getDbConnection } from "@/lib/db";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import jwt from "jsonwebtoken";

// Only the columns the UI actually uses — avoids pulling large text/blob columns.
const CUSTOMER_COLS = `
  c.customer_id, c.first_name, c.last_name, c.email, c.phone,
  c.company, c.address, c.lead_source, c.lead_campaign,
  c.status, c.assigned_to, c.stage, c.date_created, c.next_follow_date
`;

const QUOTE_COLS = `
  q.quote_number, q.quote_date, q.grand_total AS quotation_amount, q.emp_name AS created_by
`;

const ORDER_COLS = `
  o.order_id, o.invoice_number, o.invoice_date, o.totalamt AS order_amount,
  o.installation_status, o.account_status, o.dispatch_status
`;

/**
 * Single JOIN query replacing the previous 3 sequential queries + nested IN subqueries.
 *
 * LEFT JOIN quotations so customers with no quote still appear.
 * LEFT JOIN neworder (account_status = 1 only) so quotes with no order still appear.
 *
 * The WHERE clause is passed as a parameterised fragment so this works for
 * all three branches (social_media, privileged-all, own-leads).
 */
async function fetchLeadRows(db, whereClause, params = []) {
  const sql = `
    SELECT
      ${CUSTOMER_COLS},
      ${QUOTE_COLS},
      ${ORDER_COLS}
    FROM customers c
    LEFT JOIN quotations_records q ON q.customer_id = c.customer_id
    LEFT JOIN neworder o
      ON o.quote_number = q.quote_number
      AND o.account_status = 1
    WHERE ${whereClause}
    ORDER BY c.date_created DESC, q.quote_date DESC
  `;
  const [rows] = await db.execute(sql, params);
  return rows;
}

function buildResult(rows) {
  return rows.map((row) => {
    let current_stage = "Customer Created";
    let order_processed = 0;

    if (row.quote_number) {
      current_stage = "Quotation Created";
    }
    if (row.order_id) {
      if (row.account_status === 1 && row.dispatch_status === 1) {
        current_stage = "Order Processed";
        order_processed = 1;
      } else if (row.account_status === 1) {
        current_stage = "Order Created";
      }
    }

    return {
      customer_id: row.customer_id,
      first_name: row.first_name,
      last_name: row.last_name,
      email: row.email,
      phone: row.phone,
      company: row.company,
      address: row.address,
      lead_source: row.lead_source,
      lead_campaign: row.lead_campaign,
      status: row.status,
      assigned_to: row.assigned_to,
      stage: row.stage,
      date_created: row.date_created,
      next_follow_date: row.next_follow_date,

      quote_number: row.quote_number ?? null,
      quote_date: row.quote_date ?? null,
      quotation_amount: row.quotation_amount ?? null,
      created_by: row.created_by ?? null,

      order_id: row.order_id ?? null,
      invoice_number: row.invoice_number ?? null,
      invoice_date: row.invoice_date ?? null,
      order_amount: row.order_amount ?? null,
      installation_status: row.installation_status ?? null,
      account_status: row.account_status ?? null,
      dispatch_status: row.dispatch_status ?? null,

      current_stage,
      order_processed,
    };
  });
}

export async function GET(req) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get("token")?.value;

    if (!token) {
      return NextResponse.json(
        { error: "Authentication token missing." },
        { status: 401 },
      );
    }

    let username;
    let userRole = "";
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      username = decoded.username;
      userRole = String(decoded.role ?? "").toUpperCase();
    } catch {
      return NextResponse.json(
        { error: "Invalid or expired token." },
        { status: 401 },
      );
    }

    const isPrivilegedRole = ["SUPERADMIN", "ADMIN", "DIRECTOR"].includes(userRole);
    const { searchParams } = new URL(req.url);
    const campaign = searchParams.get("campaign");

    const db = await getDbConnection();

    let rows;

    if (campaign === "social_media") {
      rows = await fetchLeadRows(db, "c.lead_campaign = 'social_media'");
    } else if (isPrivilegedRole) {
      rows = await fetchLeadRows(db, "1 = 1");
    } else {
      rows = await fetchLeadRows(
        db,
        "(c.assigned_to = ? OR c.lead_source = ?)",
        [username, username],
      );
    }

    const result = buildResult(rows);

    return NextResponse.json({
      success: true,
      data: result,
      count: result.length,
    });
  } catch (error) {
    console.error("/api/employee-leads error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch employee leads." },
      { status: 500 },
    );
  }
}
