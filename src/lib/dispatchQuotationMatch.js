import { isNonDispatchQuotationLine } from "@/lib/dispatchSerialRules";

function norm(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/** Match a dispatch row to a quotation line (code/name aliases). */
export function dispatchRowMatchesQuotationLine(dispatchRow, qiRow) {
  const dCode = norm(dispatchRow.item_code);
  const dName = norm(dispatchRow.item_name);
  const qCode = norm(qiRow.item_code);
  const qName = norm(qiRow.item_name);

  if (dCode && qCode && dCode === qCode) return true;
  if (dName && qName && dName === qName) return true;

  // Never cross-match a service/AMC/CAMC/installation/charges line with a physical product
  // via substring matching (e.g. "DRO-100T" inside "CAMC CHARGES FOR DRO-100T").
  const dIsService = isNonDispatchQuotationLine(dispatchRow.item_name, dispatchRow.item_code);
  const qIsService = isNonDispatchQuotationLine(qiRow.item_name, qiRow.item_code);
  if (dIsService !== qIsService) return false;

  if (dCode && qName && (dCode === qName || qName.includes(dCode) || dCode.includes(qName))) {
    return true;
  }
  if (dName && qCode && (dName === qCode || dName.includes(qCode) || qCode.includes(dName))) {
    return true;
  }
  return false;
}

/**
 * Seeded dispatch rows default dispatch_active=1 before first prepare.
 * Do not treat them as allocated / open batch until prepare or dispatch starts.
 */
export function isLegacyUnpreparedDispatchState(dispatchRows) {
  const rows = dispatchRows || [];
  const undispatched = rows.filter((d) => !dispatchRowIsShipped(d));
  if (undispatched.length === 0) return false;
  const hasDeferred = undispatched.some((d) => Number(d.dispatch_active) === 0);
  const hasShipped = rows.some((d) => dispatchRowIsShipped(d));
  if (hasDeferred || hasShipped) return false;
  return undispatched.every((d) => Number(d.dispatch_active) === 1);
}

/** Row already left warehouse (saved serial / stock deducted). */
export function dispatchRowIsShipped(dispatchRow) {
  if (Number(dispatchRow?.stock_deducted) === 1) return true;
  const serial = String(dispatchRow?.serial_no ?? "").trim();
  return serial !== "";
}

/** @param {object} dispatchRow @param {object[]} dispatchRows */
export function dispatchRowAllocatesUnit(dispatchRow, dispatchRows) {
  if (dispatchRowIsShipped(dispatchRow)) return true;
  if (Number(dispatchRow.dispatch_active) !== 1) return false;
  return !isLegacyUnpreparedDispatchState(dispatchRows);
}

/**
 * @param {object[]} quotationItems
 * @param {object[]} dispatchRows
 */
export function computeDispatchPendingFromRows(quotationItems, dispatchRows) {
  let pendingUnits = 0;
  let openDispatchUnits = 0;
  let shippedUnits = 0;
  const rows = dispatchRows || [];
  const qiList = quotationItems || [];
  const legacyUnprepared = isLegacyUnpreparedDispatchState(rows);

  // Raw shipped count for physical rows only — excludes auto-completed service/AMC rows
  let rawShipped = 0;
  let physicalRowCount = 0;
  for (const row of rows) {
    if (isNonDispatchQuotationLine(row.item_name, row.item_code)) continue;
    if (String(row.remarks || "").trim() === "Auto-completed (service/AMC)") continue;
    physicalRowCount += 1;
    if (dispatchRowIsShipped(row)) rawShipped += 1;
  }

  if (!legacyUnprepared) {
    for (const row of rows) {
      if (dispatchRowIsShipped(row)) continue;
      if (Number(row.dispatch_active) !== 1) continue;
      if (isNonDispatchQuotationLine(row.item_name, row.item_code)) continue;
      const matchesOrderLine =
        qiList.length === 0 ||
        qiList.some((qi) => dispatchRowMatchesQuotationLine(row, qi));
      if (matchesOrderLine) openDispatchUnits += 1;
    }
  }

  if (qiList.length === 0) {
    return {
      pending_units: Math.max(0, physicalRowCount - rawShipped),
      open_dispatch_units: openDispatchUnits,
      shipped_units: rawShipped,
    };
  }

  const usedShippedIdx = new Set();
  const usedAllocatedIdx = new Set();

  for (const qi of qiList) {
    if (isNonDispatchQuotationLine(qi.item_name, qi.item_code)) {
      continue;
    }
    const orderQty = Math.max(1, Number(qi.quantity) || 1);
    let allocated = 0;
    let deducted = 0;
    for (let i = 0; i < rows.length; i++) {
      const d = rows[i];
      if (String(d.remarks || "").trim() === "Auto-completed (service/AMC)") continue;
      if (!dispatchRowMatchesQuotationLine(d, qi)) continue;
      if (deducted < orderQty && dispatchRowIsShipped(d) && !usedShippedIdx.has(i)) {
        usedShippedIdx.add(i);
        deducted += 1;
      }
      if (
        allocated < orderQty &&
        dispatchRowAllocatesUnit(d, rows) &&
        !usedAllocatedIdx.has(i)
      ) {
        usedAllocatedIdx.add(i);
        allocated += 1;
      }
    }
    shippedUnits += Math.min(orderQty, deducted);
    pendingUnits += Math.max(0, orderQty - deducted);
  }

  // Prefer quotation-matched shipped; fall back to raw if match missed
  if (shippedUnits <= 0 && rawShipped > 0) {
    shippedUnits = rawShipped;
  }

  return {
    pending_units: pendingUnits,
    open_dispatch_units: openDispatchUnits,
    shipped_units: shippedUnits,
  };
}
