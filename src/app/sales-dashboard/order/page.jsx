import { getDbConnection } from "@/lib/db";
import OrderTable from "./OrderTable";
import SalesOrderMonthlyTarget from "./SalesOrderMonthlyTarget";
import { getSessionPayload } from "@/lib/auth";
import { canViewAllOrders } from "@/lib/dataScope";
import { appendSqlWhereClause, orderListApprovalWhereSql } from "@/lib/orderApprovalVisibility";
import { enrichOrderListPaymentContext } from "@/lib/orderListPaymentEnrichment";

// Secret for verifying JWT
const JWT_SECRET = process.env.JWT_SECRET;

export default async function OrdersPage() {
  const payload = await getSessionPayload();
  if (!payload) {
    // You can handle unauthorized access here, e.g., redirect or return an error
    return null;
  }

  const username = payload.username;
  if (!username) {
    return (
      <div className="text-center mt-20 text-red-600 font-semibold">
        Unauthorized access
      </div>
    );
  }

  const conn = await getDbConnection();

  // 1. Fetch the user role
  const [roleRows] = await conn.execute(
    "SELECT userRole FROM rep_list WHERE username = ?",
    [username]
  );
  const userRole = roleRows[0]?.userRole || "";

  // 2. Fetch orders based on role
  let sql = `SELECT
                no.order_id, no.report_file, no.po_file, no.payment_proof, no.booking_url,
                no.client_name, no.contact, no.is_cancelled, no.dispatch_status,
                no.created_at, no.created_by , no.einvoice_file, no.booking_id, no.quote_number, no.duedate,
                no.invoice_number, no.invoice_date , no.account_by ,no.booking_by , no.dispatch_person,
                no.payment_id, no.payment_date, no.payment_amount, no.advance_requested,
                no.payment_status,no.totalamt, no.baseAmount, no.taxamt, no.transaction_id,
                no.amount_received, no.payment_received_date, no.linked_payments_json,
                no.delivery_date, no.delivered_on, no.delivery_status,no.delivery_proof,
                no.installation_status, no.is_returned, no.approval_status, no.approval_remark, no.approval_date,
                qr.company_name, qr.emp_name, qr.state, qr.grand_total AS quotation_grand_total,
                GROUP_CONCAT(DISTINCT qi.item_name SEPARATOR ', ') as item_name,
                GROUP_CONCAT(DISTINCT qi.item_code SEPARATOR ', ') as item_code
            FROM
                neworder no
            LEFT JOIN
                quotations_records qr ON no.quote_number = qr.quote_number
            LEFT JOIN
                quotation_items qi ON no.quote_number = qi.quote_number`;

  const params = [];

  if (userRole === "SERVICE HEAD") {
    sql += `
    WHERE 
      no.created_by COLLATE utf8mb4_unicode_ci = ?
      OR no.created_by COLLATE utf8mb4_unicode_ci NOT IN (
        SELECT username COLLATE utf8mb4_unicode_ci 
        FROM rep_list 
        WHERE userRole LIKE '%SALES%'
      )`;
    params.push(username);
  } else if (!canViewAllOrders(userRole)) {
    sql += " WHERE no.created_by = ?";
    params.push(username);
  }

  sql = appendSqlWhereClause(sql, orderListApprovalWhereSql(userRole));

  sql += " GROUP BY no.order_id ORDER BY no.created_at DESC";

  const [orders] = await conn.execute(sql, params);
  const ordersWithPayment = await enrichOrderListPaymentContext(conn, orders);

  // await conn.end();

  const isExactSales =
    String(userRole || "").trim().toUpperCase() === "SALES";

  if (isExactSales) {
    return (
      <div className="w-full space-y-4">
        <SalesOrderMonthlyTarget />
        <OrderTable
          orders={ordersWithPayment}
          userRole={userRole}
          username={username}
          salesThemeView
        />
      </div>
    );
  }

  return (
    <div className=" mx-auto p-6">
      <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-4 mb-4">
        <h3 className="text-xl font-bold">Your Orders</h3>

        <div className="flex flex-wrap gap-2">
          <a
            href="/user-dashboard/order/delivery-status"
            className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition"
          >
            📦 Delivery Status
          </a>

          <a
            href="/user-dashboard/estimate-delivery"
            className="px-4 py-2 bg-purple-600 text-white rounded hover:bg-purple-700 transition"
          >
            ⏱ Estimate Delivery
          </a>

          <a
            href="/user-dashboard/order/new"
            className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 transition"
          >
            + New Order
          </a>
        </div>
      </div>

      <SalesOrderMonthlyTarget />

      <OrderTable
        orders={ordersWithPayment}
        userRole={userRole}
        username={username}
      />
    </div>
  );
}
