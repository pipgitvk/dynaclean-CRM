import { pickBestOrderForInvoice } from "@/lib/invoiceOrderMatch";

/**
 * Whether invoice should show as cancelled in UI (matches invoice list rules).
 */
export function isInvoiceCancelledDisplay(invoice) {
  if (!invoice) return false;
  if (String(invoice.status || "").trim().toUpperCase() === "CANCELLED") {
    return true;
  }
  if (invoice.is_cancelled_display === true) return true;
  return false;
}

function orderIsTerminated(row) {
  return (
    row &&
    (row.is_cancelled === 1 ||
      String(row.approval_status || "").trim().toLowerCase() === "rejected")
  );
}

/** Latest linked order row (same match keys as invoice list). */
async function fetchLatestLinkedOrder(conn, invoice) {
  const invNo = String(invoice.invoice_number || "").trim();
  const buyersOrderNo = String(invoice.buyers_order_no || "").trim();
  const quotationId =
    invoice.quotation_id != null ? String(invoice.quotation_id).trim() : "";

  if (!invNo && !buyersOrderNo && !quotationId) return null;

  const [rows] = await conn.execute(
    `SELECT
       no.id,
       no.order_id,
       no.invoice_number,
       no.invoice_date,
       no.created_at,
       no.is_cancelled,
       no.approval_status,
       no.quote_number,
       CAST(qr.\`S.No.\` AS CHAR) AS qr_sno
     FROM neworder no
     LEFT JOIN quotations_records qr
       ON qr.quote_number = no.quote_number
     WHERE (
       (CHAR_LENGTH(?) > 0 AND TRIM(no.invoice_number) COLLATE utf8mb4_unicode_ci = ?)
       OR (
         CHAR_LENGTH(?) > 0
         AND TRIM(CAST(no.order_id AS CHAR)) COLLATE utf8mb4_unicode_ci = ?
       )
       OR (CHAR_LENGTH(?) > 0 AND TRIM(no.quote_number) COLLATE utf8mb4_unicode_ci = ?)
       OR (CHAR_LENGTH(?) > 0 AND CAST(qr.\`S.No.\` AS CHAR) COLLATE utf8mb4_unicode_ci = ?)
     )`,
    [
      invNo,
      invNo,
      buyersOrderNo,
      buyersOrderNo,
      quotationId,
      quotationId,
      quotationId,
      quotationId,
    ],
  );
  return pickBestOrderForInvoice(invoice, rows || []);
}

/** Set is_cancelled_display from linked order when row status is not CANCELLED. */
export async function attachInvoiceCancelledDisplay(conn, invoice) {
  if (!invoice) return invoice;
  if (isInvoiceCancelledDisplay(invoice)) {
    return { ...invoice, is_cancelled_display: true };
  }

  try {
    const order = await fetchLatestLinkedOrder(conn, invoice);
    if (!orderIsTerminated(order)) return invoice;
    return { ...invoice, is_cancelled_display: true };
  } catch (err) {
    console.warn("[attachInvoiceCancelledDisplay]", err?.message);
    return invoice;
  }
}
