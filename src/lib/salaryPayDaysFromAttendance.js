
import {
  classifyAttendanceDayForSalary,
  isHalfDayByRules,
  isHalfDayWithGrace,
} from "@/lib/attendanceRulesEngine";
import { rowHasMeaningfulCheckinOrCheckout } from "@/lib/attendanceMeaningfulPunch";
import { qualifiesOffDayExtraPayCredit } from "@/lib/serviceEngineerSundayPayroll";
import {
  sanitizeAttendanceLogForPayroll,
  isPayrollHalfDayFromUnapprovedAutoCheckout,
} from "@/lib/attendanceLogForPayroll";
import { mergeSameDayAttendanceLogs } from "@/lib/attendanceLogPunchMerge";
import { attendanceRulesForPayrollLog } from "@/lib/attendanceRulesAsOfDateCore";

function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

/** True when calendar month `monthStr` (YYYY-MM) ended before today's month — count every day that month for payroll/cards (not capped at "today"). */
export function isSalaryMonthFullyElapsed(monthStr, todayDate = startOfDay(new Date())) {
  const [yy, mm] = String(monthStr ?? "")
    .split("-")
    .map((n) => Number(n));
  if (!Number.isFinite(yy) || !Number.isFinite(mm)) return false;
  const ty = todayDate.getFullYear();
  const tm = todayDate.getMonth() + 1;
  return yy < ty || (yy === ty && mm < tm);
}

function parseLocalYmd(ymd) {
  const p = String(ymd || "").slice(0, 10).split("-");
  if (p.length < 3) return null;
  const yy = Number(p[0]);
  const mm = Number(p[1]);
  const dd = Number(p[2]);
  if (!Number.isFinite(yy) || !Number.isFinite(mm) || !Number.isFinite(dd)) return null;
  return startOfDay(new Date(yy, mm - 1, dd));
}

function addCalendarDays(date, delta) {
  const x = new Date(date.getTime());
  x.setDate(x.getDate() + delta);
  return startOfDay(x);
}

/** Stable YYYY-MM-DD for a local calendar date (avoids TZ shifts vs ISO date strings). */
function ymdKey(year, month1to12, day) {
  return `${year}-${String(month1to12).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Monthly salary amount is always pro-rated on this many days (even in 31-day months). */
export const SALARY_PAY_DAYS_DENOMINATOR = 30;

/**
 * Salary is always on a 30-day month.
 * Absent = calendar days in the month − days credited.
 * Pay days = 30 − absent.
 * Example: 31-day month, 30 days credited → absent 1 → pay days 29.
 * Extra credits above the calendar (Sunday/holiday work) increase pay days.
 */
export function payDaysOnThirtyDaySalary(creditedDays, calendarDaysInMonth) {
  const credited = Number(creditedDays) || 0;
  const calendar = Number(calendarDaysInMonth) || SALARY_PAY_DAYS_DENOMINATOR;
  const absent = calendar - credited;
  return Math.max(0, SALARY_PAY_DAYS_DENOMINATOR - absent);
}

/** Actual calendar days in month (28–31). Attendance period uses this; salary amount divisor stays 30. */
export function getCalendarDaysInMonth(year, month1to12) {
  return new Date(year, month1to12, 0).getDate();
}

/**
 * Weekly-off Sunday counts as paid (salary + purple card) only if Mon–Sat same week has ≥1
 * in-scope punch on a non-holiday weekday. If the week had expected slots but none punched → false.
 * If there were no expected weekday slots (e.g. whole week holidays / out of scope) → true.
 */
export function weeklyOffSundayCountsAsPaid(sunDateYmd, {
  holidayMap,
  dateMap,
  today = null,
  dateOfJoining = null,
}) {
  const sunDate = parseLocalYmd(sunDateYmd);
  if (!sunDate) return true;
  const todayStart = today != null ? startOfDay(today) : startOfDay(new Date());
  let doj = null;
  let dojValid = false;
  if (dateOfJoining != null && String(dateOfJoining).trim() !== "") {
    const parsed = startOfDay(new Date(dateOfJoining));
    if (!Number.isNaN(parsed.getTime())) {
      doj = parsed;
      dojValid = true;
    }
  }
  const todayCmp = todayStart.getTime();
  let weekHasExpectedWeekdaySlot = false;
  let weekHasAttendancePunch = false;
  for (let delta = -6; delta <= -1; delta++) {
    const wdDate = addCalendarDays(sunDate, delta);
    if (wdDate.getTime() > todayCmp) continue;
    if (dojValid && wdDate.getTime() < doj.getTime()) continue;
    const wk = ymdKey(wdDate.getFullYear(), wdDate.getMonth() + 1, wdDate.getDate());
    if (holidayMap.has(wk)) continue;
    if (wdDate.getDay() === 0) continue;
    weekHasExpectedWeekdaySlot = true;
    const log = dateMap.get(wk);
    if (rowHasMeaningfulCheckinOrCheckout(log)) {
      weekHasAttendancePunch = true;
      break;
    }
  }
  if (weekHasExpectedWeekdaySlot && !weekHasAttendancePunch) return false;
  return true;
}

/**
 * Normalize DB date (MySQL DATE / datetime / JS Date) to YYYY-MM-DD in local calendar.
 * Prefer raw "YYYY-MM-DD" from strings so we never shift a day across timezones.
 */
export function dateToYmdKey(value) {
  if (value == null) return null;
  const s = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return ymdKey(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

function buildLeaveDateMapForUser(leaves, username) {
  const map = new Map();
  const u = String(username ?? "").trim().toLowerCase();
  for (const leave of leaves || []) {
    if (String(leave.username ?? "").trim().toLowerCase() !== u) continue;
    const from = new Date(leave.from_date);
    const to = new Date(leave.to_date);
    for (let x = new Date(from); x <= to; x.setDate(x.getDate() + 1)) {
      const dateKey = ymdKey(x.getFullYear(), x.getMonth() + 1, x.getDate());
      map.set(dateKey, leave.leave_type);
    }
  }
  return map;
}

/**
 * @param {Object} p
 * @param {string} p.monthStr - "YYYY-MM"
 * @param {Array<{date:string|Date, checkin_time?:string, checkout_time?:string}>} p.logs
 * @param {Array<{holiday_date:string|Date}>} p.holidaysAll
 * @param {Array<{username:string, from_date:string, to_date:string}>} p.leavesAll
 * @param {string} p.username
 * @param {string|Date|null|undefined} p.dateOfJoining — skip calendar days before this (exclusive of LOP/present).
 * @param {import("@/lib/attendanceRulesEngine").AttendanceRulesShape} p.rules
 * @param {string|null} [p.workLocation] — profile work_location (Sun/holiday +1 pay day match).
 */
export function computeSalaryPayDaysForUser(p) {
  const {
    monthStr,
    logs,
    holidaysAll,
    leavesAll,
    username,
    rules,
    dateOfJoining,
    workLocation = null,
  } = p;
  const [y, m] = monthStr.split("-").map(Number);
  const monthIndex = m - 1;
  const daysInMonth = getCalendarDaysInMonth(y, m);
  const today = startOfDay(new Date());
  const payrollMonthElapsed = isSalaryMonthFullyElapsed(monthStr, today);
  let dojValid = false;
  let doj = null;
  if (dateOfJoining != null && String(dateOfJoining).trim() !== "") {
    const parsed = startOfDay(new Date(dateOfJoining));
    if (!Number.isNaN(parsed.getTime())) {
      doj = parsed;
      dojValid = true;
    }
  }

  const holidayMap = new Map();
  for (const h of holidaysAll || []) {
    const k = dateToYmdKey(h.holiday_date);
    if (k) holidayMap.set(k, h);
  }

  const dateMap = new Map();
  for (const log of mergeSameDayAttendanceLogs(logs)) {
    const k = dateToYmdKey(log.date);
    if (k) dateMap.set(k, sanitizeAttendanceLogForPayroll(log));
  }

  const leaveMap = buildLeaveDateMapForUser(leavesAll, username);

  // Paid leave map — ALL paid leaves, both full-day and half-day.
  // Per-date we store the full leave record so the day loop can decide:
  //   - Full-day leave (DB is_half_day = 0 AND no real punch) → 1.0 credit, Leaves card
  //   - Half-day leave (DB is_half_day = 1 OR real punch exists on leave day) → 0.5 credit, Half-Days card
  const paidLeaveMap = new Map();
  for (const leave of leavesAll || []) {
    if (String(leave.username ?? "").trim().toLowerCase() !== String(username ?? "").trim().toLowerCase()) continue;
    if (leave.leave_type !== 'paid') continue;
    const fromD = new Date(leave.from_date);
    const toD = new Date(leave.to_date);
    for (let x = new Date(fromD); x <= toD; x.setDate(x.getDate() + 1)) {
      const k = ymdKey(x.getFullYear(), x.getMonth() + 1, x.getDate());
      if (k) paidLeaveMap.set(k, leave);
    }
  }

  let present = 0;
  let half_day = 0;
  let half_day_paid = 0;  // Half-days from paid leaves
  let half_day_unpaid = 0;  // Half-days from unpaid leaves or punch-based
  let late_days = 0;
  let sunday = 0;
  /** Sundays with no log (paid weekly off; not LOP). Saturday is not included. */
  let weekend_off = 0;
  let holiday = 0;
  let lop = 0;
  let paid_leave = 0;
  const sundayWorkedDates = [];
  /** Company holidays (non-Sunday) with qualifying work punch (+1 pay day each). */
  const holidayWorkedDates = [];
  /** Approved leave days where employee also punched (worked that day). */
  const leaveWorkedDates = [];
  /** Paid weekly-off Sundays in period (must align with week rule below). */
  const weeklyOffSundayDates = [];
  let freeGraceUsed = 0;
  /** Grace counter for half-day calculation (first 3 grace period days not counted as half-days) */
  let halfDayGraceUsed = 0;

  /** Eligible days in month (same loop scope as pay-days formula). */
  let periodDays = 0;
  /** Non-Sunday, non-holiday days in period (expected attendance slots). */
  let requiredWorkingDays = 0;
  /** For UI: Sundays in eligible period (incl. Sunday that is also a company holiday). */
  let sundaysInPeriod = 0;
  /** For UI: Actual dates of Sundays in eligible period */
  const sundaysInPeriodDates = [];
  /** Company holidays on Mon–Sat in period (not double-counted with Sundays). */
  let holidayWeekdaysInPeriod = 0;

  /** Mon–Sat (non‑holiday) payroll credits toward required slots: 1 or 0.5 for structural half-days. */
  let weekdayPayCredits = 0;
  /** +1 pay day per punch on Sunday (weekly off). */
  let sundayWorkPayCredits = 0;
  /** +1 pay day per punch on a company holiday (Mon–Sat; Sunday+holiday counts once via Sunday). */
  let holidayWorkPayCredits = 0;
  /**
   * Half-days that fell on a Sunday or company holiday.
   * A weekday half-day already loses 0.5 via `weekdayPayCredits`, but an off-day half-day only
   * lowers the Sunday/holiday work bonus (1 → 0.5) — so its own 0.5 half-day loss is applied
   * separately, otherwise the half-day would not be deducted.
   */
  let offDayHalfDays = 0;
  /** Dates of the Sunday/holiday half-days above (UI). */
  const offDayHalfDayDates = [];

  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(y, monthIndex, day);
    const cellDate = startOfDay(d);
    if (!payrollMonthElapsed && cellDate > today) continue;
    if (dojValid && cellDate < doj) continue;

    const dateString = ymdKey(y, m, day);
    const existingLog = dateMap.get(dateString);
    const dow = d.getDay();
    const isSunday = dow === 0;
    const isHoliday = holidayMap.has(dateString);
    const leaveType = leaveMap.get(dateString);
    const isOnLeave = leaveType !== undefined;

    periodDays++;
    if (isSunday) {
      sundaysInPeriod++;
      sundaysInPeriodDates.push(dateString);
    }
    if (isHoliday && !isSunday) holidayWeekdaysInPeriod++;
    if (!isSunday && !isHoliday) {
      requiredWorkingDays++;
    }

    const hasRealPunch = rowHasMeaningfulCheckinOrCheckout(existingLog);

    if (existingLog && isPayrollHalfDayFromUnapprovedAutoCheckout(existingLog)) {
      present += 0.5;
      half_day++;
      half_day_unpaid++;
      if (isSunday || isHoliday) {
        offDayHalfDays++;
        offDayHalfDayDates.push(dateString);
      }
      if (!isSunday && !isHoliday) {
        weekdayPayCredits += 0.5;
      } else if (
        qualifiesOffDayExtraPayCredit(existingLog, workLocation)
      ) {
        if (isSunday) {
          sundayWorkedDates.push(dateString);
          sundayWorkPayCredits += 0.5;
        } else if (isHoliday) {
          holidayWorkedDates.push(dateString);
          holidayWorkPayCredits += 0.5;
        }
      }
      continue;
    }

    if (paidLeaveMap.has(dateString)) {
      // PAID LEAVE DAY
      //  — treat as HALF-DAY when DB says half-day OR employee actually punched in on the leave day
      //    (means they worked half, took leave half).
      //  — Otherwise FULL leave day.
      const leaveRec = paidLeaveMap.get(dateString);
      const dbHalf = leaveRec?.is_half_day == 1 || leaveRec?.leave_type === 'half-day';
      const treatAsHalfDay = hasRealPunch || dbHalf;
      if (hasRealPunch) {
        leaveWorkedDates.push(dateString);
        if (isSunday) sundayWorkedDates.push(dateString);
        else if (isHoliday) holidayWorkedDates.push(dateString);
      }
      if (treatAsHalfDay) {
        // Paid half-day leave stays on the Leaves card (0.5), same as attendance.
        // It is not a Half-Days card day.
        half_day_paid++;
        // With punch: 0.5 present + 0.5 paid leave = 1 slot. Without punch: 0.5 paid leave only (work half = LOP via deduction).
        // Sunday/holiday leave gets no weekday credit — that day is already paid as weekly-off/holiday.
        if (!isSunday && !isHoliday) {
          weekdayPayCredits += hasRealPunch ? 1 : 0.5;
        }
      } else {
        paid_leave++;
        // Sunday/holiday paid leave: already paid via period days — no extra credit.
        if (!isSunday && !isHoliday) {
          weekdayPayCredits += 1;
        }
      }
      continue;
    }
    if (existingLog && hasRealPunch) {
      if (isOnLeave && leaveType !== "unpaid") {
        leaveWorkedDates.push(dateString);
      }
      const dayRules = attendanceRulesForPayrollLog(existingLog, rules);
      const cls = classifyAttendanceDayForSalary(existingLog, dayRules, freeGraceUsed);
      freeGraceUsed = cls.freeGraceUsed;
      if (cls.kind === "lateDay") late_days++;
      else present++;
      // Count half-days for all present days using grace period logic (matching attendance page behavior)
      const { isHalfDay, graceUsed } = isHalfDayWithGrace(
        existingLog,
        dayRules,
        halfDayGraceUsed,
      );
      halfDayGraceUsed = graceUsed;
      if (isHalfDay) {
        half_day++;
        // Punch-based / rules half-day (no paid leave on this date) = unpaid half-day
        half_day_unpaid++;
        if (isSunday || isHoliday) {
          offDayHalfDays++;
          offDayHalfDayDates.push(dateString);
        }
        // Sunday/holiday half-days get their credit only through the off-day rule below —
        // adding a weekday credit here would cancel the half-day deduction.
        if (!isSunday && !isHoliday) {
          weekdayPayCredits += 0.5;
        }
      } else if (!isSunday && !isHoliday) {
        weekdayPayCredits += 1;
      }
      const offDayWorkCredit = isHalfDay ? 0.5 : 1;
      if (
        isSunday &&
        qualifiesOffDayExtraPayCredit(existingLog, workLocation)
      ) {
        sundayWorkedDates.push(dateString);
        sundayWorkPayCredits += offDayWorkCredit;
      } else if (
        isHoliday &&
        qualifiesOffDayExtraPayCredit(existingLog, workLocation)
      ) {
        holidayWorkedDates.push(dateString);
        holidayWorkPayCredits += offDayWorkCredit;
      }
      continue;
    }
    if (isOnLeave) {
      // Generic (non-paid or other-type) approved leave day.
      //  — unpaid leave: LOP deduction only
      //  — paid-type leave (sick/casual etc): use same half-vs-full rules as paid leaves above
      if (leaveType === 'unpaid') {
        lop++;
      } else {
        const dbHalf = (leaveType === 'half-day');
        const treatAsHalfDay = hasRealPunch || dbHalf;
        if (hasRealPunch) {
          leaveWorkedDates.push(dateString);
          if (isSunday) sundayWorkedDates.push(dateString);
          else if (isHoliday) holidayWorkedDates.push(dateString);
        }
        if (treatAsHalfDay) {
          half_day++;
          half_day_unpaid++;  // Non-paid leave half-day (sick, casual, etc)
          if (isSunday || isHoliday) {
            offDayHalfDays++;
            offDayHalfDayDates.push(dateString);
          }
          if (!isSunday && !isHoliday) {
            weekdayPayCredits += 0.5;
          }
        } else {
          paid_leave++;
          if (!isSunday && !isHoliday) {
            weekdayPayCredits += 1;
          }
        }
      }
      continue;
    }
    if (isHoliday) {
      holiday++;
      continue;
    }
    if (isSunday) {
      sunday++;
      weekend_off++;
      weeklyOffSundayDates.push(dateString);
      continue;
    }
    lop++;
  }

  const totalAttendance = weekdayPayCredits;
  const deductionDays = Math.max(0, requiredWorkingDays - totalAttendance);
  const salaryPeriodCap = Math.min(SALARY_PAY_DAYS_DENOMINATOR, periodDays);
  const payDaysBase = salaryPeriodCap - deductionDays;

  let sundaysUnpaidNoWeekPresence = 0;

  for (const sunStr of weeklyOffSundayDates) {
    if (
      !weeklyOffSundayCountsAsPaid(sunStr, {
        holidayMap,
        dateMap,
        today,
        dateOfJoining,
      })
    ) {
      sundaysUnpaidNoWeekPresence++;
    }
  }

  /** Days in the elapsed period that are paid (not capped at 30). */
  const creditedDays =
    periodDays -
    deductionDays -
    sundaysUnpaidNoWeekPresence +
    sundayWorkPayCredits +
    holidayWorkPayCredits -
    offDayHalfDays * 0.5;
  /** 31-day month and 30 credited → absent 1 → pay days 29. Amount is still ÷ 30. */
  const absentDays = daysInMonth - creditedDays;
  const payDaysFullMonth = payDaysOnThirtyDaySalary(creditedDays, daysInMonth);
  /**
   * Current month: only count elapsed period (do not treat future calendar days as absent).
   * Example: 2 days in period, 1.5 attendance credits → pay days 1.5 (not 0.5).
   * After month ends: use 30 − (calendar days − credited).
   */
  const payDays = payrollMonthElapsed
    ? payDaysFullMonth
    : Math.max(0, payDaysBase);

  /** Every day with a meaningful punch is either `present` (regular) or `late_days` (salary classifier). Sum matches attendance “Present” when ranges align. */
  const total_punched_days = present + late_days;

  return {
    present,
    half_day,
    half_day_paid,
    half_day_unpaid,
    late_days,
    total_punched_days,
    sunday,
    weekend_off,
    holiday,
    lop,
    paid_leave,
    pay_days: payDays,
    pay_days_raw: payDaysFullMonth,
    pay_days_base: payDaysBase,
    calendar_days: daysInMonth,
    credited_days: creditedDays,
    absent_days: absentDays,
    sundays_unpaid_whole_week_off: sundaysUnpaidNoWeekPresence,
    sunday_worked_dates: sundayWorkedDates,
    holiday_worked_dates: holidayWorkedDates,
    leave_worked_dates: leaveWorkedDates,
    sunday_work_pay_credits: sundayWorkPayCredits,
    holiday_work_pay_credits: holidayWorkPayCredits,
    off_day_half_days: offDayHalfDays,
    off_day_half_day_dates: offDayHalfDayDates,
    off_day_half_day_deduction: offDayHalfDays * 0.5,
    sundays_in_period_dates: sundaysInPeriodDates,
    period_days: periodDays,
    salary_period_cap: salaryPeriodCap,
    sundays_in_period: sundaysInPeriod,
    holiday_weekdays_in_period: holidayWeekdaysInPeriod,
    required_working_days: requiredWorkingDays,
    total_attendance: totalAttendance,
    deduction_days: deductionDays,
  };
}
