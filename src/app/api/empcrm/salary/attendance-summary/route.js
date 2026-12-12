import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { loadGlobalAttendanceRulesRow } from "@/lib/ensureAttendanceRulesTable";
import { ensureEmployeeAttendanceScheduleTable } from "@/lib/ensureEmployeeAttendanceScheduleTable";
import {
  rowToAttendanceRulesShape,
  attendanceRulesForUser,
} from "@/lib/attendanceRulesDb";
import { computeSalaryPayDaysForUser } from "@/lib/salaryPayDaysFromAttendance";
import { isServiceEngineerRole } from "@/lib/serviceEngineerSundayPayroll";
import { computeAttendanceDetailsCardSummaryForMonth } from "@/lib/attendanceDetailsCardSummary";
import { getPayrollAttendanceLogDateRange } from "@/lib/payrollLogDateRange";
import {
  attendanceSummaryIncludeUserForMonth,
  calendarMonthMeta,
} from "@/lib/attendanceSheetMonth";
import { dateToYmdKey } from "@/lib/salaryPayDaysFromAttendance";
import {
  normalizeUserKey,
  loadEmployeeProfilesRows,
} from "@/lib/employeeProfileLookup";
import {
  PAYROLL_ACTIVE_EMPLOYEE_SQL,
  PAYROLL_SHEET_EMPLOYEE_SQL,
  buildEmployeeProfileByUsername,
  buildAttendanceSheetEmployeeList,
  collectUsernamesWithAttendanceSheetActivity,
  dedupeEmployeesForPayrollSheet,
  filterEmployeesForPayrollSheet,
} from "@/lib/payrollActiveEmployees";
import {
  PAYROLL_ATTENDANCE_LOG_FROM,
  PAYROLL_ATTENDANCE_LOG_SELECT,
  buildMergedPayrollLogsForEmployee,
  loadPayrollMachineByUserDate,
} from "@/lib/payrollMergedAttendanceLogs";
import { attachEvaluationRulesToRows } from "@/lib/attendanceRulesAsOfDateCore";
import { loadAttendanceRulesHistoryIndex } from "@/lib/attendanceRulesAsOfDateServer";

function payrollLogsForEmployee({
  logsByUser,
  machineByUserDate,
  relatedUsernames,
  from,
  to,
}) {
  return buildMergedPayrollLogsForEmployee({
    logsByUser,
    machineByUserDate,
    relatedUsernames,
    from,
    to,
  });
}

function mapOneEmployeeSummary(
  emp,
  logs,
  holidays,
  leaves,
  globalRow,
  scheduleByUser,
  rulesHistory,
) {
  attachEvaluationRulesToRows(logs, {
    globalRow,
    scheduleByUser,
    allHistory: rulesHistory,
  });
  const globalRules = rowToAttendanceRulesShape(globalRow);
  const rules = attendanceRulesForUser(globalRules, scheduleByUser, emp.username);
  const stats = computeSalaryPayDaysForUser({
    monthStr: emp._monthStr,
    logs,
    holidaysAll: holidays,
    leavesAll: leaves,
    username: emp.username,
    rules,
    dateOfJoining: emp.date_of_joining ?? null,
    userRole: emp.userRole ?? null,
    workLocation: emp.work_location ?? null,
  });

  const attendance_cards = computeAttendanceDetailsCardSummaryForMonth({
    monthStr: emp._monthStr,
    username: emp.username,
    logs,
    holidaysAll: holidays,
    leavesAll: leaves,
    rules,
    dateOfJoining: emp.date_of_joining ?? null,
  });

  const inactive = Number(emp.status) === 0 || Boolean(emp.employee_inactive);
  let fullName = emp.full_name || emp.username;
  if (inactive && !fullName.includes("(Inactive)")) {
    fullName = `${fullName} (Inactive)`;
  }

  return {
    username: emp.username,
    full_name: fullName,
    employee_inactive: inactive,
    attendance_cards,
    present_days: stats.present,
    total_punched_days:
      stats.total_punched_days != null ? Number(stats.total_punched_days) : stats.present + stats.late_days,
    half_day_count: stats.half_day,
    half_day_paid_count: stats.half_day_paid || 0,
    half_day_unpaid_count: stats.half_day_unpaid || 0,
    unpaid_leave_count: stats.lop || 0,
    late_day_count: stats.late_days,
    sunday_count: stats.sunday,
    weekend_off_count: stats.weekend_off,
    holiday_count: stats.holiday,
    lop_count: stats.lop,
    paid_leave_days: stats.paid_leave,
    pay_days: Number(stats.pay_days),
    pay_days_raw: stats.pay_days_raw != null ? Number(stats.pay_days_raw) : null,
    pay_period_days: stats.period_days != null ? Number(stats.period_days) : null,
    pay_salary_period_cap:
      stats.salary_period_cap != null ? Number(stats.salary_period_cap) : null,
    pay_sundays_in_period: stats.sundays_in_period != null ? Number(stats.sundays_in_period) : null,
    pay_sundays_in_period_dates: stats.sundays_in_period_dates,
    pay_holiday_weekdays_in_period:
      stats.holiday_weekdays_in_period != null
        ? Number(stats.holiday_weekdays_in_period)
        : null,
    pay_required_working_days:
      stats.required_working_days != null ? Number(stats.required_working_days) : null,
    pay_total_attendance:
      stats.total_attendance != null ? Number(stats.total_attendance) : null,
    pay_deduction_days:
      stats.deduction_days != null ? Number(stats.deduction_days) : null,
    pay_days_base:
      stats.pay_days_base != null ? Number(stats.pay_days_base) : null,
    pay_calendar_days:
      stats.calendar_days != null ? Number(stats.calendar_days) : null,
    pay_credited_days:
      stats.credited_days != null ? Number(stats.credited_days) : null,
    pay_absent_days: stats.absent_days != null ? Number(stats.absent_days) : null,
    pay_sundays_unpaid_whole_week_off:
      stats.sundays_unpaid_whole_week_off != null
        ? Number(stats.sundays_unpaid_whole_week_off)
        : null,
    pay_sunday_work_credits:
      stats.sunday_work_pay_credits != null ? Number(stats.sunday_work_pay_credits) : null,
    pay_holiday_work_credits:
      stats.holiday_work_pay_credits != null
        ? Number(stats.holiday_work_pay_credits)
        : null,
    pay_off_day_half_days:
      stats.off_day_half_days != null ? Number(stats.off_day_half_days) : 0,
    pay_off_day_half_day_dates: stats.off_day_half_day_dates || [],
    pay_off_day_half_day_deduction:
      stats.off_day_half_day_deduction != null
        ? Number(stats.off_day_half_day_deduction)
        : 0,
    attendance_log_days: logs.length,
    dates_worked: logs.map((l) => l.date),
    sunday_worked_dates: stats.sunday_worked_dates,
    holiday_worked_dates: stats.holiday_worked_dates,
    paid_leave_worked_dates: stats.leave_worked_dates,
    user_role: emp.userRole ?? null,
    work_location: emp.work_location ?? null,
    off_day_work_location_policy: "attendance_location_matches_work_location",
    has_profile_work_location: Boolean(String(emp.work_location ?? "").trim()),
    off_day_work_pay_enabled:
      (Number(stats.sunday_work_pay_credits) || 0) > 0 ||
      (Number(stats.holiday_work_pay_credits) || 0) > 0,
    service_engineer_sunday_work_policy: isServiceEngineerRole(emp.userRole)
      ? "attendance_location_matches_work_location"
      : null,
    service_engineer_has_work_location: isServiceEngineerRole(emp.userRole)
      ? Boolean(String(emp.work_location ?? "").trim())
      : null,
    service_engineer_sunday_work_enabled:
      (Number(stats.sunday_work_pay_credits) || 0) > 0 ||
      (Number(stats.holiday_work_pay_credits) || 0) > 0,
  };
}

export async function GET(request) {
  try {
    const payload = await getSessionPayload();
    if (!payload || !["SUPERADMIN", "HR HEAD", "HR", "HR Executive", "JUNIOR HR EXECUTIVE", "HR RECRUITER", "ACCOUNTANT", "PRODUCTION ACCOUNTANT"].includes(payload.role)) {
      return NextResponse.json({ message: "Unauthorized access." }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const month = searchParams.get("month"); // Format: YYYY-MM
    const usernameFilter = searchParams.get("username"); // optional: one employee (matches rep_list)

    if (!month) {
      return NextResponse.json({ message: "Month is required." }, { status: 400 });
    }

    const logRange = getPayrollAttendanceLogDateRange(month);
    if (!logRange) {
      return NextResponse.json({ message: "Invalid month format." }, { status: 400 });
    }

    const db = await getDbConnection();

    const [holidays] = await db.query(
      `SELECT holiday_date, title, description FROM holidays ORDER BY holiday_date DESC`
    );

    const [leaves] = await db.query(
      `SELECT username, from_date, to_date, leave_type, reason, is_half_day, half_day_type
       FROM employee_leaves
       WHERE status = 'approved'`
    );

    const [globalRow, rulesHistory] = await Promise.all([
      loadGlobalAttendanceRulesRow(db),
      loadAttendanceRulesHistoryIndex(db),
    ]);
    const globalRules = rowToAttendanceRulesShape(globalRow);
    await ensureEmployeeAttendanceScheduleTable();
    const [schedules] = await db.query(`SELECT * FROM employee_attendance_schedule`);
    const scheduleByUser = new Map(
      (schedules || []).map((s) => [normalizeUserKey(s.username), s])
    );

    /** Single-employee path: join logs to rep_list so usernames always match Attendance screens. */
    const meta = calendarMonthMeta(month);
    if (!meta) {
      return NextResponse.json({ message: "Invalid month format." }, { status: 400 });
    }

    const profileRows = await loadEmployeeProfilesRows(db);
    const profileByUser = buildEmployeeProfileByUsername(profileRows);

    const machineByUserDate = await loadPayrollMachineByUserDate(
      db,
      logRange.from,
      logRange.to,
    );

    const [attendance] = await db.query(
      `
      SELECT ${PAYROLL_ATTENDANCE_LOG_SELECT}
      ${PAYROLL_ATTENDANCE_LOG_FROM}
      WHERE a.date >= ? AND a.date <= ?
    `,
      [logRange.from, logRange.to]
    );

    attachEvaluationRulesToRows(attendance || [], {
      globalRow,
      scheduleByUser,
      allHistory: rulesHistory,
    });

    const attendanceInMonth = (attendance || []).filter((row) => {
      const dk = dateToYmdKey(row.date);
      return dk && dk >= meta.from && dk <= meta.to;
    });

  const monthLeaves = (leaves || []).filter(
    (leave) =>
      dateToYmdKey(leave.from_date) <= meta.to &&
      dateToYmdKey(leave.to_date) >= meta.from,
  );

    if (usernameFilter != null && String(usernameFilter).trim() !== "") {
      const [empRows] = await db.query(
        `
        SELECT username, username AS full_name, userRole, userDepartment, status
        FROM rep_list
        WHERE LOWER(TRIM(username)) = LOWER(TRIM(?))
        LIMIT 1
      `,
        [usernameFilter]
      );

      if (!empRows.length) {
        return NextResponse.json({ success: false, message: "Employee not found." }, { status: 404 });
      }

      const rep = empRows[0];
      const profile = profileByUser.get(normalizeUserKey(rep.username)) || {};
      const emp = {
        ...rep,
        full_name: profile.full_name || rep.full_name || rep.username,
        _monthStr: month,
        date_of_joining: profile.date_of_joining ?? null,
        work_location: profile.work_location ?? null,
      };

      const { relatedUsernamesByWinner } = dedupeEmployeesForPayrollSheet(
        [emp],
        profileRows,
      );
      const related =
        relatedUsernamesByWinner.get(emp.username) || [emp.username];
      const relatedKeys = new Set(related.map((u) => normalizeUserKey(u)));
      const logsByUserSingle = {};
      for (const row of attendance || []) {
        const uk = normalizeUserKey(row.username);
        if (!relatedKeys.has(uk)) continue;
        if (!logsByUserSingle[uk]) logsByUserSingle[uk] = [];
        logsByUserSingle[uk].push(row);
      }
      const mergedLogs = payrollLogsForEmployee({
        logsByUser: logsByUserSingle,
        machineByUserDate,
        relatedUsernames: related,
        from: logRange.from,
        to: meta.to,
      });

      const summary = mapOneEmployeeSummary(
        emp,
        mergedLogs,
        holidays,
        leaves,
        globalRow,
        scheduleByUser,
        rulesHistory,
      );

      return NextResponse.json({
        success: true,
        employees: [summary],
      });
    }

    const activityKeys = collectUsernamesWithAttendanceSheetActivity(
      attendanceInMonth,
      monthLeaves,
      meta.from,
      meta.to,
    );
    const usernameByNormalizedKey = new Map();
    for (const row of attendanceInMonth) {
      const uk = normalizeUserKey(row.username);
      if (uk && !usernameByNormalizedKey.has(uk)) {
        usernameByNormalizedKey.set(uk, row.username);
      }
    }

    const [employeeRows] = await db.query(PAYROLL_ACTIVE_EMPLOYEE_SQL);
    const activeFiltered = filterEmployeesForPayrollSheet(
      employeeRows,
      profileRows,
      logRange.to,
    );
    const activeKeySet = new Set(
      activeFiltered.map((e) => normalizeUserKey(e.username)),
    );
    const needsInactive =
      [...activityKeys].some((k) => !activeKeySet.has(k)) &&
      activityKeys.size > 0;

    let roster = activeFiltered;
    if (needsInactive) {
      const [allRepRows] = await db.query(PAYROLL_SHEET_EMPLOYEE_SQL);
      roster = buildAttendanceSheetEmployeeList(
        activeFiltered,
        allRepRows,
        activityKeys,
        profileRows,
        logRange.to,
        usernameByNormalizedKey,
      );
    }

    const { employees: payrollEmployees, relatedUsernamesByWinner } =
      dedupeEmployeesForPayrollSheet(roster, profileRows);

    const logsByUser = {};
    for (const row of attendance) {
      const uk = normalizeUserKey(row.username);
      if (!logsByUser[uk]) logsByUser[uk] = [];
      logsByUser[uk].push(row);
    }

    const employeeSummary = payrollEmployees
      .filter((emp) => {
      const related = relatedUsernamesByWinner.get(emp.username) || [emp.username];
      const logs = payrollLogsForEmployee({
        logsByUser,
        machineByUserDate,
        relatedUsernames: related,
        from: logRange.from,
        to: meta.to,
      });
      const rules = attendanceRulesForUser(globalRules, scheduleByUser, emp.username);
      return attendanceSummaryIncludeUserForMonth({
        monthStr: month,
        username: emp.username,
        relatedUsernames: related,
        logs,
        leaves: monthLeaves,
        holidays,
        rules,
      });
    })
      .map((emp) => {
      const uk = normalizeUserKey(emp.username);
      const profile = profileByUser.get(uk) || {};
      const related = relatedUsernamesByWinner.get(emp.username) || [emp.username];
      const logs = payrollLogsForEmployee({
        logsByUser,
        machineByUserDate,
        relatedUsernames: related,
        from: logRange.from,
        to: meta.to,
      });
      return mapOneEmployeeSummary(
        {
          ...emp,
          full_name: profile.full_name || emp.username,
          _monthStr: month,
          date_of_joining: profile.date_of_joining ?? null,
          work_location: profile.work_location ?? null,
        },
        logs,
        holidays,
        leaves,
        globalRow,
        scheduleByUser,
        rulesHistory,
      );
    });

    return NextResponse.json({
      success: true,
      employees: employeeSummary,
    });
  } catch (error) {
    console.error("Error fetching attendance summary:", error);
    return NextResponse.json({ message: "Internal server error." }, { status: 500 });
  }
}
