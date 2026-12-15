/** First calendar day of the current month (YYYY-MM-DD, local). */
export function firstDayOfCurrentMonthYmd(now = new Date()) {
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  return `${y}-${String(m).padStart(2, "0")}-01`;
}

function normalizeYmd(value) {
  const s = String(value ?? "").trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

/**
 * Assign / edit allowed only for the current calendar month (not past months).
 * Uses period end date vs current month start.
 */
export function isTargetAssignPeriodEditable(endYmd, now = new Date()) {
  const end = normalizeYmd(endYmd);
  if (!end) return false;
  return end >= firstDayOfCurrentMonthYmd(now);
}

export function isTargetRowInputEditable(_row, periodEndYmd, now = new Date()) {
  return isTargetAssignPeriodEditable(periodEndYmd, now);
}

/** Single target record (monitor list / edit modal). */
export function isTargetRecordEditable(record, now = new Date()) {
  return isTargetAssignPeriodEditable(record?.target_end_date, now);
}