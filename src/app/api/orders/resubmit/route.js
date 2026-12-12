import { NextResponse } from "next/server";
import { jwtVerify } from "jose";
import fs from "fs/promises";
import path from "path";
import { parseFormData } from "@/lib/parseForm";
import { getDbConnection } from "@/lib/db";
import { sendTemplatedEmail } from "@/lib/template-utils";
import { canEditRejectedOrder } from "@/lib/orderRejectedResubmit";
import {
  orderPoDateToMysqlDateTime,
  parseOrderPoDateInput,
} from "@/lib/orderPoDatePermissions";
import { derivePaymentStatus } from "@/lib/paymentOrderStatus";
import { ensureNeworderBookingPaymentColumns } from "@/lib/ensureNeworderBookingPaymentColumns";
import { ensureNeworderPunchDateColumn } from "@/lib/ensureNeworderPunchDateColumn";
import {
  hideGstBreakdownFromRow,
  neworderLineTaxFieldsForDb,
} from "@/lib/ensureQuotationHideGstColumn";
import {
  ensureOrderLastRejectionRemarkColumns,
  lastRejectionRemarkToPersist,
} from "@/lib/orderLastRejectionRemark";

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads");

function sanitizeFilename(filename) {
  if (!filename) return "unnamed";
  const ext = path.extname(filename);
  let base = filename.slice(0, -ext.length) || "unnamed";
  base = base.replace(/[#?[\]{}<>|\\^`~:;@&=+$,"'/*\s]+/g, "_").replace(/^_+|_+$/g, "");
  if (!base) base = "file";
  return base + ext;
}

async function saveFileLocally(file, subfolder) {
  if (!file?.filepath || !file?.originalFilename) {
    throw new Error("File is missing or invalid");
  }
  const targetSubfolder = path.join(UPLOAD_DIR, subfolder);
  await fs.mkdir(targetSubfolder, { recursive: true });
  const safeName = sanitizeFilename(file.originalFilename);
  const fileName = `${Date.now()}-${safeName}`;
  const targetPath = path.join(targetSubfolder, fileName);
  try {
    const fileContent = await fs.readFile(file.filepath);
    await fs.writeFile(targetPath, fileContent);
    return `/uploads/${subfolder}/${fileName}`;
  } finally {
    await fs.unlink(file.filepath).catch(() => {});
  }
}

export async function POST(req) {
  try {
    const token = req.cookies.get("token")?.value;
    if (!token) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { payload } = await jwtVerify(
      token,
      new TextEncoder().encode(process.env.JWT_SECRET),
    );
    const username = payload.username;

    const { fields, files } = await parseFormData(req);
    for (const key in fields) {
      if (Array.isArray(fields[key])) fields[key] = fields[key][0];
    }

    const orderId = String(fields.order_id || "").trim();
    if (!orderId) {
      return NextResponse.json({ error: "order_id is required" }, { status: 400 });
    }

    const conn = await getDbConnection();
    await ensureNeworderBookingPaymentColumns(conn);
    await ensureNeworderPunchDateColumn(conn);
    await ensureOrderLastRejectionRemarkColumns(conn);

    const [orderRows] = await conn.execute(
      `SELECT * FROM neworder WHERE order_id = ? LIMIT 1`,
      [orderId],
    );
    const existing = orderRows[0];
    if (!existing) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }
    if (!canEditRejectedOrder(existing, username)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const salesRemark = String(fields.salesRemark ?? "").trim();
    const paymentDate = String(fields.paymentDate ?? "").trim();
    const transactionId = String(fields.transactionId ?? "").trim();
    const paymentAmount = String(fields.paymentAmount ?? "").trim();
    const clientDeliveryDate = String(fields.clientDeliveryDate ?? "").trim() || null;
    const poNumber = String(fields.poNumber ?? "").trim() || null;
    const client_name = fields.client_name ?? existing.client_name;
    const phone = fields.phone ?? fields.contact ?? existing.contact;
    const email = fields.email ?? existing.email;
    const delivery_location = fields.delivery_location ?? existing.delivery_location;

    if (!salesRemark) {
      return NextResponse.json({ error: "Remark is required" }, { status: 400 });
    }
    if (!paymentDate) {
      return NextResponse.json({ error: "Payment Date is required" }, { status: 400 });
    }
    if (!transactionId) {
      return NextResponse.json({ error: "Transaction ID is required" }, { status: 400 });
    }
    if (!paymentAmount) {
      return NextResponse.json({ error: "Payment Amount is required" }, { status: 400 });
    }

    let paymentProofUrl = String(existing.payment_proof || "").trim();
    if (files.paymentProofFiles?.length) {
      const urls = [];
      for (const file of files.paymentProofFiles) {
        urls.push(await saveFileLocally(file, "payment_files"));
      }
      paymentProofUrl = urls.join(", ");
    }
    if (!paymentProofUrl) {
      return NextResponse.json({ error: "Payment Proof is required" }, { status: 400 });
    }

    let poFileUrl = String(existing.po_file || "").trim();
    if (files.poFiles?.length) {
      const urls = [];
      for (const file of files.poFiles) {
        urls.push(await saveFileLocally(file, "po_files"));
      }
      poFileUrl = urls.join(", ");
    }

    const orderPoDateRaw =
      fields.order_date ?? fields.orderDate ?? fields.po_date ?? fields.poDate ?? "";
    const orderPoDateParsed = parseOrderPoDateInput(orderPoDateRaw);
    const orderPoDateMysql = orderPoDateParsed
      ? orderPoDateToMysqlDateTime(orderPoDateParsed)
      : existing.created_at;

    const quote_number = existing.quote_number;
    const [quotationRows] = await conn.execute(
      `SELECT payment_term_days, grand_total, hide_gst_breakdown FROM quotations_records WHERE quote_number = ? LIMIT 1`,
      [quote_number],
    );
    const quotationRecord = quotationRows?.[0] || {};
    const hideQuoteGst = hideGstBreakdownFromRow(quotationRecord);
    const neworderTax = neworderLineTaxFieldsForDb(hideQuoteGst, {
      taxable_price: fields.taxable_price ?? existing.taxable_price,
      gst: fields.gst ?? existing.gst,
    });

    const orderTotalForPayment =
      Number(quotationRecord.grand_total) || Number(existing.total_price) || 0;
    const requestedAdvance = Number(paymentAmount) || 0;
    const advanceRequested =
      Number.isFinite(requestedAdvance) && requestedAdvance > 0 ? requestedAdvance : null;
    const paymentStatusAtBooking = derivePaymentStatus({
      total: orderTotalForPayment,
      paidAmount: 0,
      deductionAmount: 0,
      isOverdue: false,
    });

    const persistedLastRejection = lastRejectionRemarkToPersist(existing);

    await conn.execute(
      `UPDATE neworder SET
        po_file = ?,
        payment_proof = ?,
        client_name = ?,
        contact = ?,
        email = ?,
        delivery_location = ?,
        sales_remark = ?,
        client_delivery_date = ?,
        approval_status = 'pending',
        is_cancelled = 0,
        sales_status = 0,
        approval_remark = NULL,
        approval_date = NULL,
        last_rejection_remark = ?,
        po_number = ?,
        payment_date = ?,
        transaction_id = ?,
        payment_id = ?,
        advance_requested = ?,
        payment_status = ?,
        taxable_price = ?,
        gst = ?,
        created_at = ?
       WHERE order_id = ?`,
      [
        poFileUrl || null,
        paymentProofUrl,
        client_name,
        phone,
        email,
        delivery_location,
        salesRemark,
        clientDeliveryDate,
        persistedLastRejection,
        poNumber,
        paymentDate,
        transactionId,
        transactionId,
        advanceRequested,
        paymentStatusAtBooking,
        neworderTax.taxable_price,
        neworderTax.gst,
        orderPoDateMysql,
        orderId,
      ],
    );

    try {
      const adminEmail = "piptrade8@gmail.com";
      if (adminEmail) {
        await sendTemplatedEmail(
          "ORDER_APPROVAL",
          {
            order_id: orderId,
            quote_number,
            company_name: existing.company_name,
            delivery_location,
            client_name,
            created_by: username,
            status: "Pending Approval (resubmitted)",
          },
          {
            to: adminEmail,
            auth: {
              user: "neha.s",
              pass: "tl~{9gBU^1ysVTXW",
            },
          },
        );
      }
    } catch (emailErr) {
      console.error("[orders/resubmit] approval email failed:", emailErr);
    }

    return NextResponse.json({
      success: true,
      orderId,
      message: "Order updated and sent for approval.",
    });
  } catch (err) {
    console.error("[orders/resubmit]", err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to resubmit order" },
      { status: 500 },
    );
  }
}