/** Checkout address when system applies auto checkout (no GPS). */
export const AUTO_CHECKOUT_ATTENDANCE_ADDRESS = "Automatic";

/** Auto check-out when employee had a check-in (IST). */
export const AUTO_CHECKOUT_WALL_TIME = "21:00:00";

/** @deprecated Absent days no longer get automatic check-in. */
export const AUTO_CHECKIN_ABSENT_WALL_TIME = "09:30:00";

/** @deprecated */
export const AUTO_CHECKOUT_NO_CHECKIN_WALL_TIME = AUTO_CHECKIN_ABSENT_WALL_TIME;

export function isAutomaticCheckoutAddress(address) {
  return String(address ?? "").trim().toLowerCase() === "automatic";
}

/** Check-in marked system automatic (e.g. no check-in auto check-out day). */
export function isAutomaticCheckinAddress(address) {
  return isAutomaticCheckoutAddress(address);
}

/** Automatic CRM rows are revealed only after this clock time on that date (IST). */
export function automaticAttendanceRevealDateTime(dateYmd) {
  const s = String(dateYmd ?? "").trim();
  const dk = /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : "";
  if (!dk) return null;
  return `${dk} ${AUTO_CHECKOUT_WALL_TIME}`;
}

export function isAutomaticAttendanceVisible(
  dateYmd,
  nowIst,
) {
  const revealAt = automaticAttendanceRevealDateTime(dateYmd);
  if (!revealAt) return true;
  const now = nowIst != null ? String(nowIst).trim() : "";
  if (!now) return true;
  return now >= revealAt;
}
