import {
  parseAttendanceClockMinutes,
  parseAttendanceDateTime,
} from "@/lib/istDateTime";

/** Punches at or after 3:00 PM IST count as check-out, not check-in. */
export const MACHINE_CHECKOUT_AFTER_IST_MINUTES = 15 * 60;

/**
 * Punch at/after 3:00 PM IST is check-out (not morning scan / lunch).
 */
export function machinePunchIsEligibleAsCheckout(punchDatetime) {
  const mins = parseAttendanceClockMinutes(punchDatetime);
  if (mins == null) return false;
  return mins >= MACHINE_CHECKOUT_AFTER_IST_MINUTES;
}

/**
 * @param {string[]} punchDatetimes human punches, any order
 */
export function resolveMachineDailyCheckInOut(punchDatetimes) {
  const sorted = (punchDatetimes || [])
    .map((raw) => {
      const d = parseAttendanceDateTime(raw);
      return d ? { raw, t: d.getTime() } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.t - b.t);

  if (!sorted.length) {
    return { checkInDatetime: null, checkOutDatetime: null };
  }

  let checkInDatetime = null;
  let checkOutDatetime = null;

  for (const { raw } of sorted) {
    if (machinePunchIsEligibleAsCheckout(raw)) {
      checkOutDatetime = raw;
    } else if (!checkInDatetime) {
      checkInDatetime = raw;
    }
  }

  return { checkInDatetime, checkOutDatetime };
}