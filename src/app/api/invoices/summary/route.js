import { getDbConnection } from "@/lib/db";
import { NextResponse } from "next/server";
import { getSessionPayload } from "@/lib/auth";
import {
  OWN_INVOICE_CREATOR_SQL,
  canSeeAllPerformaInvoices,
  isAccountantRole,
} from "@/lib/performaInvoiceAccess";
import { appendInvoiceTableSearchWhere } from "@/lib/invoiceTableSearch";

/**
 * Summary aggregates for the invoice list cards.
 * Mirrors the same filters & role-based access as /api/invoice-table so the
 * totals reflect the full result set (not just the currently loaded page).
 */
export async function GET(req) {
  try {
    const payload = await getSessionPayload();
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);

    const search = searchParams.get("search");
    const fromDate = searchParams.get("fromDate");
    const toDate = searchParams.get("toDate");
    const invoiceType = searchParams.get("invoiceType");
    const statusFilter = searchParams.get("status");
    const employeeNameFilter = searchParams.get("employeeName");

    const conn = await getDbConnection();

    let where = "WHERE 1=1";
    const values = [];

    if (search) {
      where = appendInvoiceTableSearchWhere(search, where, values);
    }

    if (fromDate) {
      where += " AND invoice_date >= ?";
      values.push(fromDate);
    }

    if (toDate) {
      where += " AND invoice_date <= ?";
      values.push(toDate);
    }

    if (invoiceType) {
      where += " AND type = ?";
      values.push(invoiceType);
    }

    if (employeeNameFilter) {
      where += " AND employee_name = ?";
      values.push(employeeNameFilter);
    }

    // Role-based access: non-privileged users can only see invoices they created
    const userRole = String(payload?.role || "").toUpperCase().trim();
    const sessionUsername = payload?.username || null;
    const PRIVILEGED_ROLES = [
      "SUPERADMIN",
      "ADMIN",
      "EA",
      "DIRECTOR",
      "SERVICE HEAD",
      "TEAM LEADER",
      "SALES HEAD",
      "HR HEAD",
      "HR MANAGER",
    ];
    const hasAccountant = isAccountantRole(userRole);
    const isPrivileged = PRIVILEGED_ROLES.includes(userRole) || hasAccountant;
    const seeAllPerforma = canSeeAllPerformaInvoices(payload);
    const isPerformaOnly =
      String(invoiceType || "").trim().toLowerCase() === "performa";

    if (isPerformaOnly) {
      if (!seeAllPerforma && sessionUsername) {
        where += ` AND ${OWN_INVOICE_CREATOR_SQL}`;
        values.push(sessionUsername, sessionUsername);
      }
    } else if (!isPrivileged && sessionUsername) {
      where += ` AND ${OWN_INVOICE_CREATOR_SQL}`;
      values.push(sessionUsername, sessionUsername);
    } else if (isPrivileged && !seeAllPerforma && sessionUsername) {
      where += ` AND ((type IS NULL OR LOWER(TRIM(type)) <> 'performa') OR ${OWN_INVOICE_CREATOR_SQL})`;
      values.push(sessionUsername, sessionUsername);
    }

    // Cards always exclude performa invoices (unless explicitly filtered to performa)
    // and exclude cancelled invoices.
    if (!isPerformaOnly) {
      where += " AND (type IS NULL OR LOWER(TRIM(type)) <> 'performa')";
    }
    where += " AND (status IS NULL OR LOWER(TRIM(status)) <> 'cancelled')";

    // Approximate status filter using stored balance/payment values.
    // (Full status derivation needs linked-statement + order enrichment which is
    //  expensive across the whole table; this matches the common cases.)
    const balanceExpr = "COALESCE(balance_amount, grand_total - COALESCE(amount_paid, 0))";
    if (statusFilter) {
      const sf = String(statusFilter).trim().toUpperCase();
      if (sf === "PAID") {
        where += ` AND (${balanceExpr}) <= 0.01 AND grand_total > 0`;
      } else if (sf === "PARTIAL PAID") {
        where += ` AND (${balanceExpr}) > 0.01 AND (${balanceExpr}) < grand_total - 0.01`;
      } else if (sf === "UNPAID") {
        where += ` AND (${balanceExpr}) >= grand_total - 0.01 AND COALESCE(amount_paid, 0) <= 0.01`;
      } else if (sf === "CANCELLED") {
        // Override the general exclusion above.
        where = where.replace(
          " AND (status IS NULL OR LOWER(TRIM(status)) <> 'cancelled')",
          " AND LOWER(TRIM(status)) = 'cancelled'",
        );
      }
    }

    const [rows] = await conn.execute(
      `
      SELECT
        COUNT(*) AS totalInvoices,
        COALESCE(SUM(grand_total), 0) AS grandTotal,
        COALESCE(SUM(${balanceExpr}), 0) AS balanceAmount,
        COALESCE(SUM(cgst + sgst + igst), 0) AS taxAmount
      FROM invoices
      ${where}
      `,
      values,
    );

    const row = rows[0] || {};

    return NextResponse.json({
      success: true,
      summary: {
        grandTotal: Number(row.grandTotal) || 0,
        balanceAmount: Number(row.balanceAmount) || 0,
        taxAmount: Number(row.taxAmount) || 0,
        totalInvoices: Number(row.totalInvoices) || 0,
      },
    });
  } catch (err) {
    console.error("Invoice summary error:", err);
    return NextResponse.json(
      {
        error: "Failed to fetch invoice summary",
        detail: err?.message || String(err),
      },
      { status: 500 },
    );
  }
}
