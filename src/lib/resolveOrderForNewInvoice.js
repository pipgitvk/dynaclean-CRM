import { compareOrdersLatest, orderRowIsTerminated } from "@/lib/invoiceOrderMatch";

/**
 * When creating a tax invoice from quotation only (no buyers_order_no),
 * pick the active order on that quotation that does not yet have an invoice number.
 */
export async function resolveOrderIdForNewInvoice(conn, quotationId) {
  const qid = quotationId != null ? String(quotationId).trim() : "";
  if (!qid) return null;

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
       ON qr.quote_number COLLATE utf8mb4_unicode_ci = no.quote_number COLLATE utf8mb4_unicode_ci
     WHERE TRIM(no.quote_number) COLLATE utf8mb4_unicode_ci = ?
        OR CAST(qr.\`S.No.\` AS CHAR) = ?
     ORDER BY no.created_at DESC, no.id DESC`,
    [qid, qid],
  );

  const eligible = (rows || []).filter((row) => {
    if (orderRowIsTerminated(row)) return false;
    const linkedInv = String(row.invoice_number || "").trim();
    return !linkedInv;
  });

  if (!eligible.length) return null;
  eligible.sort(compareOrdersLatest);
  const pick = eligible[0];
  const oid = pick?.order_id != null ? String(pick.order_id).trim() : "";
  return oid || null;
}