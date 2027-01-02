import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import {
  calculateAdjustedOrderTotal,
  computeOrderPaymentRemaining,
  roundInr,
} from "@/lib/paymentOrderStatus";
import { sumOrderPaymentAmounts } from "@/lib/orderPaymentHistory";

export async function GET(request) {
    try {
        const payload = await getSessionPayload();
        if (!payload) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const { role, username } = payload;
        const roleNorm = String(role ?? "").trim().toUpperCase();

        // Check if user has access to this report
        const allowedRoles = ["SUPERADMIN", "ADMIN", "ACCOUNTANT", "HR HEAD", "SALES", "SALES CUM BACKOFFICE", "SALES HEAD", "TEAM LEADER", "DIRECTOR"];
        if (!allowedRoles.includes(roleNorm)) {
            return NextResponse.json({ error: "Access denied" }, { status: 403 });
        }

        const { searchParams } = new URL(request.url);
        const from = searchParams.get("from");
        const to = searchParams.get("to");
        const employeeParam = searchParams.get("employee");
        const employeeFilter =
            employeeParam != null ? String(employeeParam).trim() : "";

        const pool = await getDbConnection();
        const queryParams = [];

        const buildBaseWhere = () => {
            let where = `(o.is_cancelled = 0 OR o.is_cancelled IS NULL)`;
            if (roleNorm === "SALES") {
                where += ` AND o.created_by = ?`;
                queryParams.push(username);
            } else if (employeeFilter) {
                where += ` AND o.created_by = ?`;
                queryParams.push(employeeFilter);
            }
            if (from && to) {
                where += ` AND DATE(o.created_at) BETWEEN ? AND ?`;
                queryParams.push(from, to);
            } else if (from) {
                where += ` AND DATE(o.created_at) >= ?`;
                queryParams.push(from);
            }
            return where;
        };

        // Employee dropdown: distinct creators in date range (before employee filter)
        const employeeListParams = [];
        let employeeSql = `
      SELECT DISTINCT TRIM(created_by) AS username
      FROM neworder
      WHERE (is_cancelled = 0 OR is_cancelled IS NULL)
        AND created_by IS NOT NULL
        AND TRIM(created_by) != ''`;
        if (roleNorm === "SALES") {
            employeeSql += ` AND created_by = ?`;
            employeeListParams.push(username);
        }
        if (from && to) {
            employeeSql += ` AND DATE(created_at) BETWEEN ? AND ?`;
            employeeListParams.push(from, to);
        } else if (from) {
            employeeSql += ` AND DATE(created_at) >= ?`;
            employeeListParams.push(from);
        }
        employeeSql += ` ORDER BY username ASC`;

        const [employeeRows] = await pool.query(employeeSql, employeeListParams);
        const employees = (employeeRows || [])
            .map((r) => (r.username != null ? String(r.username).trim() : ""))
            .filter(Boolean);

        queryParams.length = 0;
        const whereClause = buildBaseWhere();

        let sql = `
      SELECT 
        o.order_id,
        o.quote_number,
        o.customer_id,
        o.client_name,
        o.company_name,
        o.contact,
        o.created_by,
        o.totalamt,
        o.baseAmount,
        o.taxamt,
        o.payment_amount,
        o.payment_id,
        o.payment_date,
        o.transaction_id,
        o.linked_payments_json,
        o.payment_status,
        o.duedate,
        o.created_at,
        o.is_returned,
        o.invoice_date,
        qr.grand_total AS quotation_grand_total
      FROM neworder o
      LEFT JOIN quotations_records qr ON qr.quote_number = o.quote_number
      WHERE ${whereClause}
      ORDER BY o.duedate DESC`;

        const [rows] = await pool.query(sql, queryParams);

        // Analyze payment behavior for each order
        const orders = await Promise.all(rows.map(async (order) => {
            const totalAmt = roundInr(await calculateAdjustedOrderTotal(pool, order));
            const paidAmount = roundInr(sumOrderPaymentAmounts(order));
            const { remaining } = computeOrderPaymentRemaining(
              totalAmt,
              paidAmount,
              0,
            );

            // Parse payment_date which might be comma-separated values
            const paymentDates = (order.payment_date || "")
                .toString()
                .split(",")
                .map(s => s.trim())
                .filter(s => s && s !== '');

            // Get the latest payment date
            const latestPaymentDate = paymentDates.length > 0
                ? paymentDates[paymentDates.length - 1]
                : null;

            // Determine payment behavior status
            let paymentBehavior = 'unknown';
            let daysOverdue = 0;
            let warningLevel = 'none'; // none, info, warning, danger

            const dueDate = order.duedate ? new Date(order.duedate) : null;
            const lastPaymentDate = latestPaymentDate ? new Date(latestPaymentDate) : null;
            const today = new Date();
            today.setHours(0, 0, 0, 0);

            if (dueDate) {
                dueDate.setHours(0, 0, 0, 0);

                // Calculate days overdue
                if (today > dueDate) {
                    daysOverdue = Math.floor((today - dueDate) / (1000 * 60 * 60 * 24));
                }

                if (remaining <= 0) {
                    // Fully paid - check if payment was late
                    if (lastPaymentDate) {
                        lastPaymentDate.setHours(0, 0, 0, 0);
                        if (lastPaymentDate > dueDate) {
                            paymentBehavior = 'late_payment';
                            warningLevel = 'warning';
                            daysOverdue = Math.floor((lastPaymentDate - dueDate) / (1000 * 60 * 60 * 24));
                        } else {
                            paymentBehavior = 'on_time';
                            warningLevel = 'none';
                            daysOverdue = 0; // On time payments show 0 days
                        }
                    } else {
                        // Paid but no payment date recorded
                        paymentBehavior = 'paid_no_date';
                        warningLevel = 'info';
                        daysOverdue = 0; // Paid orders show 0 days
                    }
                } else if (paidAmount > 0) {
                    // Partial payment
                    if (today > dueDate) {
                        paymentBehavior = 'partial_overdue';
                        warningLevel = 'danger';
                    } else {
                        paymentBehavior = 'partial_payment';
                        warningLevel = 'info';
                    }
                } else {
                    // No payment
                    if (today > dueDate) {
                        paymentBehavior = 'missing_payment';
                        warningLevel = 'danger';
                    } else {
                        paymentBehavior = 'pending';
                        warningLevel = 'info';
                    }
                }
            } else {
                // No due date specified
                if (remaining <= 0) {
                    paymentBehavior = 'paid_no_due_date';
                    warningLevel = 'none';
                    daysOverdue = 0; // Paid orders show 0 days
                } else {
                    paymentBehavior = 'no_due_date';
                    warningLevel = 'info';
                }
            }

            return {
                order_id: order.order_id,
                quote_number: order.quote_number || null,
                customer_id: order.customer_id || null,
                client_name: order.client_name,
                company_name: order.company_name,
                contact: order.contact,
                created_by: order.created_by,
                total_amount: totalAmt,
                paid_amount: paidAmount,
                remaining_amount: remaining,
                due_date: order.duedate,
                payment_date: latestPaymentDate,
                payment_status: order.payment_status || 'pending',
                payment_behavior: paymentBehavior,
                warning_level: warningLevel,
                days_overdue: daysOverdue,
                created_at: order.created_at,
                is_partially_returned: order.is_returned === 2
            };
        }));

        // Calculate summary statistics
        const latePayments = orders.filter(o => o.payment_behavior === 'late_payment');
        const missingPayments = orders.filter(o =>
            o.payment_behavior === 'missing_payment' || o.payment_behavior === 'partial_overdue'
        );
        const totalOverdue = missingPayments.reduce((sum, o) => sum + o.remaining_amount, 0);

        return NextResponse.json({
            success: true,
            orders: orders,
            employees,
            filters: { from, to, employee: employeeFilter || null },
            summary: {
                total_orders: orders.length,
                late_payments_count: latePayments.length,
                missing_payments_count: missingPayments.length,
                total_overdue_amount: totalOverdue,
                avg_days_overdue: missingPayments.length > 0
                    ? missingPayments.reduce((sum, o) => sum + o.days_overdue, 0) / missingPayments.length
                    : 0
            },
            userRole: role
        });

    } catch (error) {
        console.error("Error fetching customer payment behavior report:", error);
        return NextResponse.json(
            { error: "Internal server error", details: error.message },
            { status: 500 }
        );
    }
}
