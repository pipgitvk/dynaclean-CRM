import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { canEditRejectedOrder } from "@/lib/orderRejectedResubmit";
import OrderForm from "@/app/admin-dashboard/order/new/OrderForm";

export const dynamic = "force-dynamic";

async function loadResubmitContext(orderId, username) {
  const conn = await getDbConnection();
  const [orderRows] = await conn.execute(
    `SELECT * FROM neworder WHERE order_id = ? LIMIT 1`,
    [orderId],
  );
  const order = orderRows[0];
  if (!order) return null;
  if (!canEditRejectedOrder(order, username)) return { forbidden: true, order };

  const [quoteRows] = await conn.execute(
    `SELECT * FROM quotations_records WHERE quote_number = ? LIMIT 1`,
    [order.quote_number],
  );
  const [items] = await conn.execute(
    `SELECT * FROM quotation_items WHERE quote_number = ?`,
    [order.quote_number],
  );

  return {
    order,
    quotation: {
      ...quoteRows[0],
      items: items || [],
    },
  };
}

export default async function SalesEditRejectedOrderPage({ params }) {
  const payload = await getSessionPayload();
  if (!payload?.username) {
    redirect("/login");
  }

  const { order_id: orderIdRaw } = await params;
  const orderId = decodeURIComponent(String(orderIdRaw || "").trim());
  if (!orderId) notFound();

  const ctx = await loadResubmitContext(orderId, payload.username);
  if (!ctx) notFound();
  if (ctx.forbidden) {
    return (
      <div className="mx-auto max-w-lg p-6 text-center">
        <p className="text-red-600 font-semibold">
          You can only edit orders you created after they were rejected.
        </p>
        <Link href="/sales-dashboard/order" className="mt-4 inline-block text-blue-600 underline">
          Back to orders
        </Link>
      </div>
    );
  }

  const { order, quotation } = ctx;

  return (
    <div className="mx-auto max-w-4xl p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Edit rejected order</h1>
        <Link href="/sales-dashboard/order" className="text-sm text-blue-600 underline">
          ← Back to orders
        </Link>
      </div>
      {order.approval_remark ? (
        <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
          <p className="font-semibold">Rejection remark</p>
          <p className="mt-1 whitespace-pre-wrap">{order.approval_remark}</p>
        </div>
      ) : null}
      <OrderForm
        quotation={quotation}
        resubmitOrderId={order.order_id}
        initialOrder={order}
        afterResubmitPath="/sales-dashboard/order"
      />
    </div>
  );
}