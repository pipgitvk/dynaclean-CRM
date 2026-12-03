import { normalizeUserKey } from "@/lib/employeeProfileLookup";
import { dateToYmdKey } from "@/lib/salaryPayDaysFromAttendance";
import { mergeSameDayAttendanceLogs } from "@/lib/attendanceLogPunchMerge";
import {
  loadMachineCodeMaps,
  loadMachineDailyByUsername,
  mergeAttendanceListWithMachine,
  dedupeMergedAttendanceRows,
} from "@/lib/attendanceMachineMerge";

/** Log columns needed for salary / attendance cards (incl. auto check-out approval). */
export const PAYROLL_ATTENDANCE_LOG_SELECT = `
      a.username, a.date, a.checkin_time, a.checkout_time,
      a.checkin_latitude, a.checkin_longitude, a.checkin_address,
      a.checkout_latitude, a.checkout_longitude, a.checkout_address,
      a.break_morning_start, a.break_morning_end,
      a.break_lunch_start, a.break_lunch_end,
      a.break_evening_start, a.break_evening_end,
      ap.status AS auto_checkout_approval_status
`;

export const PAYROLL_ATTENDANCE_LOG_FROM = `
      FROM attendance_logs a
      LEFT JOIN attendance_auto_checkout_approvals ap
        ON ap.username = a.username AND ap.log_date = DATE(a.date)
`;

export function machineMapForUsersAndMonth(
  machineByUserDate,
  relatedUsernames,
  from,
  to,
) {
  const users = new Set(relatedUsernames.map((u) => normalizeUserKey(u)));
  const filtered = new Map();
  for (const [key, val] of machineByUserDate.entries()) {
    const pipe = key.indexOf("|");
    if (pipe < 0) continue;
    const u = key.slice(0, pipe);
    const dateYmd = key.slice(pipe + 1);
    if (!users.has(normalizeUserKey(u))) continue;
    if (dateYmd < from || dateYmd > to) continue;
    filtered.set(key, val);
  }
  return filtered;
}

export async function loadPayrollMachineByUserDate(db, fromYmd, toYmd) {
  const { machineCodeToUsername } = await loadMachineCodeMaps(db);
  return loadMachineDailyByUsername(db, machineCodeToUsername, {
    fromDate: fromYmd,
    toDate: toYmd,
  });
}

/**
 * CRM + machine punches for payroll (same merge + dedupe as attendance fetch-all).
 */
export function buildMergedPayrollLogsForEmployee({
  logsByUser,
  machineByUserDate,
  relatedUsernames,
  from,
  to,
}) {
  const crmRows = [];
  for (const uname of relatedUsernames || []) {
    crmRows.push(...(logsByUser[normalizeUserKey(uname)] || []));
  }
  const crmLogs = mergeSameDayAttendanceLogs(crmRows);
  const machineSlice = machineMapForUsersAndMonth(
    machineByUserDate,
    relatedUsernames || [],
    from,
    to,
  );
  const merged = dedupeMergedAttendanceRows(
    mergeAttendanceListWithMachine(crmLogs, machineSlice),
  );
  // `from` may be before calendar month (see getPayrollAttendanceLogDateRange) so
  // Mon–Sat before the 1st Sunday still land in dateMap for weeklyOffSundayCountsAsPaid.
  return merged.filter((row) => {
    const dk = dateToYmdKey(row.date);
    return dk && dk >= from && dk <= to;
  });
}