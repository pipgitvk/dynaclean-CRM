import { getDbConnection } from "@/lib/db";
import { notFound } from "next/navigation";
import OrderDetailsClient from "./OrderDetailsClient";
import dayjs from "dayjs";
import { getSessionPayload } from "@/lib/auth";
import { isOrderVisibleToViewer } from "@/lib/orderApprovalVisibility";
import { ensureOrderShipmentTrackingColumns } from "@/lib/ensureOrderShipmentTrackingColumns";
import { attachActiveInvoiceFieldsToOrder } from "@/lib/activeInvoiceForOrder";
import {
  attachBookingBatchesToOrders,
} from "@/lib/orderBookingBatches";
import { fetchOrderDelhiveryLrs } from "@/lib/fetchOrderDelhiveryLrs";
import { roleShowsDualOrderAmountFields } from "@/lib/orderPaymentHistory";
import { ensureQuotationHideGstColumn } from "@/lib/ensureQuotationHideGstColumn";
import { deriveOrderPaymentStatus } from "@/lib/paymentOrderStatus";
import { fetchInstallationReportsForOrderQuote } from "@/lib/fetchOrderInstallationReports";

export const dynamic = "force-dynamic";

async function fetchOrderData(orderId, { withDelhiveryTracking = false } = {}) {
  console.log("order id", orderId);
  const conn = await getDbConnection();
  await ensureOrderShipmentTrackingColumns(conn);
  await ensureQuotationHideGstColumn(conn);

  const [orderRows] = await conn.execute(
    `SELECT no.*,
            qr.grand_total AS quotation_grand_total,
            qr.subtotal AS quotation_subtotal,
            qr.round_off AS quotation_round_off,
            qr.hide_gst_breakdown AS quotation_hide_gst_breakdown
     FROM neworder no
     LEFT JOIN quotations_records qr ON qr.quote_number = no.quote_number
     WHERE no.order_id = ?`,
    [orderId],
  );

  if (orderRows.length === 0) return { orderDetails: null };

  let orderDetails = orderRows[0];
  orderDetails = await attachActiveInvoiceFieldsToOrder(conn, orderDetails);
  [orderDetails] = await attachBookingBatchesToOrders(conn, [orderDetails]);
  orderDetails.payment_status = deriveOrderPaymentStatus(orderDetails);

  const [items] = await conn.execute(
    "SELECT * FROM quotation_items WHERE quote_number = ?",
    [orderDetails.quote_number],
  );

  const [statusRows] = await conn.execute(
    "SELECT sales_status, account_status, admin_status, dispatch_status, delivery_status, installation_status FROM neworder WHERE order_id = ?",
    [orderId],
  );

  const statuses = statusRows[0];

  // Fetch GSTIN from quotations_records using quote_number
  let gstin = null;
  let quotationHideGst = null;
  try {
    const [quoteRows] = await conn.execute(
      "SELECT gstin, hide_gst_breakdown FROM quotations_records WHERE quote_number = ?",
      [orderDetails.quote_number],
    );
    gstin = quoteRows?.[0]?.gstin || null;
    quotationHideGst = quoteRows?.[0]?.hide_gst_breakdown ?? null;
  } catch (_) {
    gstin = null;
  }

  const { delhiveryLr, returnDelhiveryLr } = withDelhiveryTracking
    ? await fetchOrderDelhiveryLrs(conn, orderId, orderDetails)
    : { delhiveryLr: null, returnDelhiveryLr: null };

  const installationReports = await fetchInstallationReportsForOrderQuote(
    conn,
    orderDetails.quote_number,
  );

  return {
    orderDetails,
    items,
    statuses,
    gstin,
    quotationHideGst,
    delhiveryLr,
    returnDelhiveryLr,
    installationReports,
  };
}

export default async function Page({ params }) {
  const { order_id } = await params;
  const orderId = String(order_id ?? "").trim();
  if (!orderId) notFound();

  let userRole = "";
  const payload = await getSessionPayload();
  if (payload?.username) {
    const connAuth = await getDbConnection();
    const [roleRows] = await connAuth.execute(
      "SELECT userRole FROM emplist WHERE username = ?",
      [payload.username]
    );
    userRole = roleRows[0]?.userRole || "";
  }

  const showDualPaymentAmountFields = roleShowsDualOrderAmountFields(
    userRole || payload?.role || payload?.userRole,
  );

  const {
    orderDetails,
    items,
    statuses,
    gstin,
    quotationHideGst,
    delhiveryLr,
    returnDelhiveryLr,
    installationReports,
  } =
    await fetchOrderData(orderId, {
      withDelhiveryTracking: true,
    });

  if (
    !orderDetails ||
    !isOrderVisibleToViewer(
      orderDetails.approval_status,
      userRole || payload?.role || payload?.userRole || "",
      { order: orderDetails, username: payload?.username || "" },
    )
  ) {
    notFound();
  }

  return (
    <div className="container mx-auto px-4 py-6">
      <h1 className="text-2xl font-bold mb-4">View Order by Quotation</h1>
      <div className="mb-4 space-y-2">
        <div>
          <span className="font-medium">Client Delivery Date: </span>
          <span>
            {orderDetails.client_delivery_date
              ? dayjs(orderDetails.client_delivery_date).format("DD-MM-YYYY")
              : "NA"}
          </span>
        </div>
        <div>
          <span className="font-medium">Expected Delivery Date: </span>
          <span>
            {orderDetails.delivery_date
              ? dayjs(orderDetails.delivery_date).format("DD-MM-YYYY")
              : "NA"}
          </span>
        </div>
      </div>
      <OrderDetailsClient
        orderDetails={orderDetails}
        items={items}
        statuses={statuses}
        orderId={orderId}
        gstin={gstin}
        quotationHideGst={quotationHideGst}
        userRole={userRole || payload?.role || payload?.userRole || ""}
        showDualPaymentAmountFields={showDualPaymentAmountFields}
        delhiveryLr={delhiveryLr}
        returnDelhiveryLr={returnDelhiveryLr}
        installationReports={installationReports}
      />
    </div>
  );
}
