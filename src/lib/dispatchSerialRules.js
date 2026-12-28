/** Shared dispatch form / complete rules for serial numbers. */

export function isProductItem(itemCode) {
  return /[a-zA-Z]/.test(String(itemCode || ""));
}

export function isServiceCharge(itemName, itemCode) {
  if (!itemName && !itemCode) return false;
  const name = String(itemName || "").toLowerCase();
  const code = String(itemCode || "").toLowerCase();
  return (
    name.includes("camc") ||
    name.includes("amc") ||
    name.includes("cmc") ||
    name.includes("charges") ||
    name.includes("service") ||
    name.includes("labour") ||
    name.includes("labor") ||
    name.includes("installation") ||
    name.includes("maintenance") ||
    name.includes("inst.") ||
    code.includes("camc") ||
    code.includes("amc") ||
    code.includes("cmc") ||
    code.includes("charges") ||
    code.includes("service") ||
    code.includes("maintenance")
  );
}

/** AMC/CAMC/installation/service/maintenance lines — never warehouse dispatch. */
export function isNonDispatchQuotationLine(itemName, itemCode) {
  return isServiceCharge(itemName, itemCode);
}

/** SQL condition matching non-service/AMC quotation_items rows (no remarks column). */
export function sqlIsPhysicalQuotationLine(alias = "") {
  const p = alias ? `${alias}.` : "";
  return `NOT (
    LOWER(COALESCE(${p}item_name, '')) LIKE '%camc%'
    OR LOWER(COALESCE(${p}item_name, '')) LIKE '%amc%'
    OR LOWER(COALESCE(${p}item_name, '')) LIKE '%cmc%'
    OR LOWER(COALESCE(${p}item_name, '')) LIKE '%charges%'
    OR LOWER(COALESCE(${p}item_name, '')) LIKE '%service%'
    OR LOWER(COALESCE(${p}item_name, '')) LIKE '%labour%'
    OR LOWER(COALESCE(${p}item_name, '')) LIKE '%labor%'
    OR LOWER(COALESCE(${p}item_name, '')) LIKE '%installation%'
    OR LOWER(COALESCE(${p}item_name, '')) LIKE '%maintenance%'
    OR LOWER(COALESCE(${p}item_name, '')) LIKE '%inst.%'
    OR LOWER(COALESCE(${p}item_code, '')) LIKE '%camc%'
    OR LOWER(COALESCE(${p}item_code, '')) LIKE '%amc%'
    OR LOWER(COALESCE(${p}item_code, '')) LIKE '%cmc%'
    OR LOWER(COALESCE(${p}item_code, '')) LIKE '%charges%'
    OR LOWER(COALESCE(${p}item_code, '')) LIKE '%service%'
    OR LOWER(COALESCE(${p}item_code, '')) LIKE '%maintenance%'
  )`;
}

/** SQL condition matching real physical dispatch rows (excludes service/AMC auto-completed rows). */
export function sqlIsPhysicalDispatchRow(alias = "") {
  const p = alias ? `${alias}.` : "";
  return `(
    COALESCE(${p}remarks, '') <> 'Auto-completed (service/AMC)'
    AND ${sqlIsPhysicalQuotationLine(alias)}
  )`;
}

/** Physical product rows that need a serial before dispatch complete. */
export function dispatchRowRequiresSerial(row) {
  if (!row) return false;
  if (!isProductItem(row.item_code)) return false;
  if (isServiceCharge(row.item_name, row.item_code)) return false;
  return true;
}

export function rowsMissingSerial(rows) {
  return (rows || []).filter(
    (r) =>
      dispatchRowRequiresSerial(r) &&
      !String(r.serial_no || "").trim(),
  );
}

export function formatMissingSerialError(rows) {
  const missing = rowsMissingSerial(rows);
  if (!missing.length) return null;
  const labels = missing.map(
    (r, i) => r.item_name || r.item_code || `Item ${i + 1}`,
  );
  if (labels.length === 1) {
    return `Please fill serial number for: ${labels[0]}`;
  }
  return `Please fill serial numbers for all product items (${labels.length} pending): ${labels.join(", ")}`;
}
