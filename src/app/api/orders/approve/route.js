
import { getDbConnection } from "@/lib/db";
import { NextResponse } from "next/server";
import { jwtVerify } from "jose";
import { syncPreBookingsForOrder } from "@/lib/syncPreBookingsForOrder";
import { cancelActiveInvoiceForOrder } from "@/lib/cancelInvoiceForOrder";
import { ensureOrderLastRejectionRemarkColumns } from "@/lib/orderLastRejectionRemark";

export async function POST(req) {
    try {
        // 1. Authenticate
        const token = req.cookies.get("token")?.value;
        if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        const { payload } = await jwtVerify(token, new TextEncoder().encode(process.env.JWT_SECRET));
        const userRole = payload.role;

        if (!['SUPERADMIN', 'DIRECTOR'].includes(String(userRole).toUpperCase())) {
            return NextResponse.json({ error: "Forbidden: Super Admin only" }, { status: 403 });
        }

        const { orderId, action, remark } = await req.json(); // action: 'approve', 'reject', or 'pending'

        if (!orderId || !['approve', 'reject', 'pending'].includes(action)) {
            return NextResponse.json({ error: "Invalid request data" }, { status: 400 });
        }

        const conn = await getDbConnection();

        // Ensure approval_remark and approval_date columns exist
        try {
            await conn.execute(
                "ALTER TABLE neworder ADD COLUMN approval_remark TEXT NULL DEFAULT NULL"
            );
        } catch (_) {}
        try {
            await conn.execute(
                "ALTER TABLE neworder ADD COLUMN approval_date DATETIME NULL DEFAULT NULL"
            );
        } catch (_) {}
        await ensureOrderLastRejectionRemarkColumns(conn);

        const remarkVal = typeof remark === "string" ? remark.trim() || null : null;

        if (action === 'approve') {
            await conn.execute(
                "UPDATE neworder SET approval_status = 'approved', sales_status = 1, approval_remark = ?, approval_date = NOW() WHERE order_id = ?",
                [remarkVal, orderId]
            );

            const [orderRows] = await conn.execute(
                `SELECT quote_number, customer_id, client_delivery_date, duedate
                 FROM neworder WHERE order_id = ? LIMIT 1`,
                [orderId],
            );
            const order = orderRows[0];
            if (order?.quote_number) {
                const deliveryDate =
                    order.client_delivery_date ||
                    (order.duedate
                        ? new Date(order.duedate).toISOString().slice(0, 10)
                        : new Date().toISOString().slice(0, 10));
                try {
                    await syncPreBookingsForOrder(conn, {
                        orderId,
                        quoteNumber: order.quote_number,
                        customerId: order.customer_id,
                        deliveryDate,
                    });
                } catch (syncErr) {
                    console.error("⚠️ Pre-booking sync on approve failed:", syncErr);
                }
            }
        } else if (action === 'reject') {
            const [rejectOrderRows] = await conn.execute(
                `SELECT order_id, quote_number, invoice_number, report_file
                 FROM neworder WHERE order_id = ? LIMIT 1`,
                [orderId],
            );
            await conn.execute(
                `UPDATE neworder SET approval_status = 'rejected', is_cancelled = 1,
                 approval_remark = ?, approval_date = NOW(),
                 last_rejection_remark = ?, last_rejection_date = NOW()
                 WHERE order_id = ?`,
                [remarkVal, remarkVal, orderId]
            );
            const rejectOrder = rejectOrderRows?.[0];
            if (rejectOrder) {
                try {
                    await cancelActiveInvoiceForOrder(conn, rejectOrder);
                } catch (invErr) {
                    console.error("[orders/approve reject] invoice cancel:", invErr);
                }
            }
        } else {
            // Reset to pending (undo approve/reject) - only if not dispatched
            const [orderRows] = await conn.execute(
                "SELECT dispatch_status FROM neworder WHERE order_id = ?",
                [orderId]
            );
            const order = orderRows[0];
            const dispatchStatus = Number(order?.dispatch_status);
            if (dispatchStatus === 1 || dispatchStatus === 2) {
                return NextResponse.json(
                    { success: false, error: "Cannot revert: Order is already dispatched." },
                    { status: 400 }
                );
            }
            await conn.execute(
                "UPDATE neworder SET approval_status = 'pending', is_cancelled = 0, sales_status = 0, approval_remark = NULL, approval_date = NULL WHERE order_id = ?",
                [orderId]
            );
        }

        const msg = action === 'pending' ? 'Order reset to pending' : `Order ${action}d successfully`;
        return NextResponse.json({ success: true, message: msg });
    } catch (err) {
        console.error("❌ Approval API error:", err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}
