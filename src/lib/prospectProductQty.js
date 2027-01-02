import { isProductItem, isServiceCharge } from "@/lib/dispatchSerialRules";

/**
 * True only for real product/machine lines — excludes CAMC/AMC/service/charges
 * and spare parts (either present in `spare_list` or non-product numeric codes).
 */
export function isProductLineForQty(line) {
  if (!line) return false;
  const itemName = line.item_name;
  const itemCode = line.item_code;
  if (isServiceCharge(itemName, itemCode)) return false;
  if (Number(line.in_spare) === 1 || line.in_spare === true) return false;
  if (Number(line.in_products) === 1 || line.in_products === true) return true;
  // Fallback when item_code isn't in products_list or spare_list:
  // real machine codes contain letters (e.g. DV-30, Dyna-40); spare codes are numeric (e.g. 1441).
  return isProductItem(itemCode);
}

/**
 * Fetches total product-only quantity AND ex-GST taxable amount per quotation number in one batched query.
 * @param {import("mysql2/promise").PoolConnection} conn
 * @param {string[]} quoteNumbers
 * @returns {Promise<Map<string, { qty: number, amountExGst: number }>>} keyed by UPPER(TRIM(quote_number))
 */
export async function getProductMetricsMapForQuotes(conn, quoteNumbers) {
  const result = new Map();
  const uniqueQuotes = [
    ...new Set(
      (quoteNumbers || [])
        .map((q) => String(q ?? "").trim())
        .filter(Boolean)
    ),
  ];
  if (!uniqueQuotes.length) return result;

  const placeholders = uniqueQuotes.map(() => "?").join(", ");

  let rows = [];
  try {
    const [res] = await conn.execute(
      `SELECT
         TRIM(qi.quote_number) AS qn,
         qi.item_name,
         qi.item_code,
         COALESCE(qi.quantity, 0) AS quantity,
         qi.total_taxable_amt,
         qi.taxable_price,
         qi.price_per_unit,
         EXISTS(
           SELECT 1 FROM products_list pl
           WHERE LOWER(TRIM(pl.item_code)) = LOWER(TRIM(qi.item_code))
         ) AS in_products,
         EXISTS(
           SELECT 1 FROM spare_list sl
           WHERE LOWER(TRIM(sl.spare_number)) = LOWER(TRIM(qi.item_code))
         ) AS in_spare
       FROM quotation_items qi
       WHERE TRIM(qi.quote_number) IN (${placeholders})`,
      uniqueQuotes
    );
    rows = res || [];
  } catch {
    // Fallback without spare_list / products_list join if schema differs
    const [res] = await conn.execute(
      `SELECT
         TRIM(qi.quote_number) AS qn,
         qi.item_name,
         qi.item_code,
         COALESCE(qi.quantity, 0) AS quantity,
         qi.total_taxable_amt,
         qi.taxable_price,
         qi.price_per_unit
       FROM quotation_items qi
       WHERE TRIM(qi.quote_number) IN (${placeholders})`,
      uniqueQuotes
    );
    rows = res || [];
  }

  for (const r of rows) {
    const key = String(r.qn ?? "").trim().toUpperCase();
    if (!key) continue;
    if (!result.has(key)) result.set(key, { qty: 0, amountExGst: 0 });
    if (!isProductLineForQty(r)) continue;
    const q = Math.max(0, Number(r.quantity) || 0);
    const taxableTotal = Number(r.total_taxable_amt);
    const lineExGst =
      Number.isFinite(taxableTotal) && taxableTotal > 0
        ? taxableTotal
        : (Number(r.taxable_price || r.price_per_unit || 0) || 0) * q;
    const cur = result.get(key);
    cur.qty += q;
    cur.amountExGst += Number.isFinite(lineExGst) ? lineExGst : 0;
  }

  return result;
}

/**
 * Fetches total product-only quantity per quotation number in one batched query.
 * @param {import("mysql2/promise").PoolConnection} conn
 * @param {string[]} quoteNumbers
 * @returns {Promise<Map<string, number>>} keyed by UPPER(TRIM(quote_number))
 */
export async function getProductQtyMapForQuotes(conn, quoteNumbers) {
  const metricsMap = await getProductMetricsMapForQuotes(conn, quoteNumbers);
  const out = new Map();
  for (const [k, v] of metricsMap.entries()) {
    out.set(k, v.qty);
  }
  return out;
}
