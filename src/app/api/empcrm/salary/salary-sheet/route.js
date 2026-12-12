import { NextResponse } from "next/server";
import { getDbConnection } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { loadGlobalAttendanceRulesRow } from "@/lib/ensureAttendanceRulesTable";
import { ensureEmployeeAttendanceScheduleTable } from "@/lib/ensureEmployeeAttendanceScheduleTable";
import {
  rowToAttendanceRulesShape,
  mergeGlobalRulesWithEmployeeSchedule,
} from "@/lib/attendanceRulesDb";
import { computeSalaryPayDaysForUser } from "@/lib/salaryPayDaysFromAttendance";
import { computeAttendanceDetailsCardSummaryForMonth } from "@/lib/attendanceDetailsCardSummary";
import { getPayrollAttendanceLogDateRange } from "@/lib/payrollLogDateRange";
import {
  computePayrollBreakdown,
  computeOffDayWorkPayAmount,
  getSalaryRateFromStructure,
  countLeaveTypeDaysInMonth,
} from "@/lib/salaryPayrollBreakdown";
import { calendarMonthMeta, countAttendanceSheetHalfDaysInMonth } from "@/lib/attendanceSheetMonth";
import {
  normalizeUserKey,
  buildEmployeeProfileIndex,
  resolveEmployeeProfile,
  pickDateOfJoining,
  pickFatherOrSpouseName,
  formatDojDisplay,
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
  mergeDeductionsForRelated,
  pickFirstByRelatedUsernames,
} from "@/lib/payrollActiveEmployees";
import { dateToYmdKey } from "@/lib/salaryPayDaysFromAttendance";
import {
  PAYROLL_ATTENDANCE_LOG_FROM,
  PAYROLL_ATTENDANCE_LOG_SELECT,
  buildMergedPayrollLogsForEmployee,
  loadPayrollMachineByUserDate,
} from "@/lib/payrollMergedAttendanceLogs";
import { attachEvaluationRulesToRows } from "@/lib/attendanceRulesAsOfDateCore";
import { loadAttendanceRulesHistoryIndex } from "@/lib/attendanceRulesAsOfDateServer";

const HR_SALARY_ROLES = [
  "SUPERADMIN",
  "HR HEAD",
  "HR",
  "HR Executive",
  "JUNIOR HR EXECUTIVE",
  "HR RECRUITER",
  "ACCOUNTANT",
  "PRODUCTION ACCOUNTANT",
];

function pickLatestStructure(rows) {
  const byUser = new Map();
  for (const row of rows || []) {
    const key = normalizeUserKey(row.username);
    const existing = byUser.get(key);
    if (!existing) {
      byUser.set(key, row);
      continue;
    }
    const a = new Date(existing.effective_from || 0).getTime();
    const b = new Date(row.effective_from || 0).getTime();
    if (b >= a) byUser.set(key, row);
  }
  return byUser;
}

function groupDeductionsByUser(rows) {
  const map = new Map();
  for (const row of rows || []) {
    const key = normalizeUserKey(row.username);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(row);
  }
  return map;
}

export async function GET(request) {
  try {
    const payload = await getSessionPayload();
    if (!payload || !HR_SALARY_ROLES.includes(payload.role)) {
      return NextResponse.json({ message: "Unauthorized access." }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const month = searchParams.get("month");
    if (!month) {
      return NextResponse.json({ message: "Month is required (YYYY-MM)." }, { status: 400 });
    }

    const logRange = getPayrollAttendanceLogDateRange(month);
    if (!logRange) {
      return NextResponse.json({ message: "Invalid month format." }, { status: 400 });
    }

    const db = await getDbConnection();

    const meta = calendarMonthMeta(month);
    if (!meta) {
      return NextResponse.json({ message: "Invalid month format." }, { status: 400 });
    }

    const profileRows = await loadEmployeeProfilesRows(db);
    const profileByUser = buildEmployeeProfileByUsername(profileRows);
    const profileIndex = buildEmployeeProfileIndex(profileRows);

    const [holidays] = await db.query(
      `SELECT holiday_date, title, description FROM holidays ORDER BY holiday_date DESC`
    );

    const [leaveYear, leaveMonth] = month.split("-").map(Number);
    const lastDayOfMonth = `${month}-${String(new Date(leaveYear, leaveMonth, 0).getDate()).padStart(2, "0")}`;
    const [leaves] = await db.query(
      `SELECT username, from_date, to_date, leave_type, reason, is_half_day, half_day_type, status
       FROM employee_leaves
       WHERE status = 'approved'
       AND from_date <= ? AND to_date >= ?`,
      [lastDayOfMonth, `${month}-01`]
    );

    // Index leaves by normalized username once — avoids scanning the full
    // leave table for every employee inside the per-row payroll math.
    const leavesByUserKey = new Map();
    for (const leave of leaves) {
      const key = normalizeUserKey(leave.username);
      if (!leavesByUserKey.has(key)) leavesByUserKey.set(key, []);
      leavesByUserKey.get(key).push(leave);
    }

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

    // DISTINCT: machine sync has inserted the same punch rows thousands of
    // times — only ~124 unique rows exist in a typical month range.
    const [attendance] = await db.query(
      `
      SELECT DISTINCT ${PAYROLL_ATTENDANCE_LOG_SELECT}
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

    const machineByUserDate = await loadPayrollMachineByUserDate(
      db,
      meta.from,
      meta.to,
    );

    const attendanceInMonth = (attendance || []).filter((row) => {
      const dk = dateToYmdKey(row.date);
      return dk && dk >= meta.from && dk <= meta.to;
    });
    const activityKeys = collectUsernamesWithAttendanceSheetActivity(
      attendanceInMonth,
      leaves,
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

    const { employees, relatedUsernamesByWinner } = dedupeEmployeesForPayrollSheet(
      roster,
      profileRows,
    );

    const logsByUser = {};
    for (const row of attendance) {
      const uk = normalizeUserKey(row.username);
      if (!logsByUser[uk]) logsByUser[uk] = [];
      logsByUser[uk].push(row);
    }

    const [structures] = await db.query(`
      SELECT * FROM employee_salary_structure WHERE is_active = 1
    `);
    const structureByUser = pickLatestStructure(structures);

    const monthEnd = `${month}-31`;
    const monthStart = `${month}-01`;
    const [deductionRows] = await db.query(
      `
      SELECT esd.*, sdt.deduction_name, sdt.deduction_code, sdt.calculation_type, sdt.is_mandatory
      FROM employee_salary_deductions esd
      JOIN salary_deduction_types sdt ON esd.deduction_type_id = sdt.id
      WHERE esd.is_active = 1
      AND esd.effective_from <= ? AND (esd.effective_to IS NULL OR esd.effective_to >= ?)
    `,
      [monthEnd, monthStart]
    );
    const deductionsByUser = groupDeductionsByUser(deductionRows);

    const rows = employees.map((emp) => {
      const uk = normalizeUserKey(emp.username);
      const related = relatedUsernamesByWinner.get(emp.username) || [emp.username];
      const profile =
        profileByUser.get(uk) || resolveEmployeeProfile(emp, profileIndex) || {};
      const dateOfJoining = pickDateOfJoining(profile);
      const rules = mergeGlobalRulesWithEmployeeSchedule(
        globalRules,
        scheduleByUser.get(uk) || null
      );
      const logs = buildMergedPayrollLogsForEmployee({
        logsByUser,
        machineByUserDate,
        relatedUsernames: related,
        from: logRange.from,
        to: meta.to,
      });
      attachEvaluationRulesToRows(logs, {
        globalRow,
        scheduleByUser,
        allHistory: rulesHistory,
      });
      // Only this employee's (and alias accounts') leaves for the month —
      // the payroll math functions scan this list per employee.
      const leavesForPayroll = [];
      for (const u of related) {
        for (const leave of leavesByUserKey.get(normalizeUserKey(u)) || []) {
          leavesForPayroll.push({ ...leave, username: emp.username });
        }
      }

      const stats = computeSalaryPayDaysForUser({
        monthStr: month,
        logs,
        holidaysAll: holidays,
        leavesAll: leavesForPayroll,
        username: emp.username,
        rules,
        dateOfJoining,
        workLocation: profile.work_location ?? null,
      });

      const cards = computeAttendanceDetailsCardSummaryForMonth({
        monthStr: month,
        username: emp.username,
        logs,
        holidaysAll: holidays,
        leavesAll: leavesForPayroll,
        rules,
        dateOfJoining,
      });

      const present =
        cards?.present != null ? Number(cards.present) : Number(stats.present) || 0;
      const absent =
        cards?.absents != null
          ? Number(cards.absents) || 0
          : Number(stats.lop) || 0;
      const weeklyOff = Number(stats.weekend_off) || 0;
      const holidayCount = Number(stats.holiday) || 0;

      const sickLeave = countLeaveTypeDaysInMonth(leavesForPayroll, emp.username, month, "sick");
      // PL = approved `paid` leave only (not sick/casual — those show under SL / HD on the sheet).
      const paidLeave = countLeaveTypeDaysInMonth(leavesForPayroll, emp.username, month, "paid");
      const unpaidLeave = countLeaveTypeDaysInMonth(leavesForPayroll, emp.username, month, "unpaid");
      const halfDayCount =
        cards?.halfDays != null
          ? Number(cards.halfDays) || 0
          : countAttendanceSheetHalfDaysInMonth({
              monthStr: month,
              relatedUsernames: related,
              logs,
              holidays,
              leaves,
              rules,
            });

      const sundayWorkDays = Number(stats.sunday_work_pay_credits) || 0;
      const holidayWorkDays = Number(stats.holiday_work_pay_credits) || 0;

      // Same pay days as Salary Generate (incl. +1 per Sunday/holiday punch)
      let payDays = stats.pay_days != null ? Number(stats.pay_days) : 0;
      if (
        !(Number(present) > 0) &&
        sundayWorkDays <= 0 &&
        holidayWorkDays <= 0 &&
        !(Number(stats.paid_leave) > 0)
      ) {
        payDays = 0;
      }

      const structure = pickFirstByRelatedUsernames(structureByUser, related);
      const rate = getSalaryRateFromStructure(structure);
      const grossMonthly = Number(rate.total) || 0;
      const sundayWorkPay = computeOffDayWorkPayAmount(grossMonthly, sundayWorkDays);
      const holidayWorkPay = computeOffDayWorkPayAmount(grossMonthly, holidayWorkDays);
      const offDayBonusDays = sundayWorkDays + holidayWorkDays;
      const corePayDays = Math.max(0, payDays - offDayBonusDays);
      const structuralPresentDays =
        corePayDays > 0 ? corePayDays : offDayBonusDays > 0 ? 0 : payDays;

      const breakdown = computePayrollBreakdown({
        salaryStructure: structure,
        deductions: mergeDeductionsForRelated(deductionsByUser, related),
        presentDays: structuralPresentDays,
        overtimeHours: 0,
      });

      const offDayWorkPayTotal = sundayWorkPay + holidayWorkPay;
      const earnedTotal =
        breakdown != null
          ? breakdown.totalEarnings + offDayWorkPayTotal
          : offDayWorkPayTotal > 0
            ? offDayWorkPayTotal
            : null;
      const netSalary =
        breakdown != null
          ? breakdown.netSalary + offDayWorkPayTotal
          : offDayWorkPayTotal > 0
            ? offDayWorkPayTotal
            : null;

      const fatherOrSpouse = pickFatherOrSpouseName(profile);

      let employeeName = profile.full_name || emp.username;
      if (Number(emp.status) === 0) {
        employeeName = `${employeeName} (Inactive)`;
      }

      const row = {
        username: emp.username,
        employee_code: profile.employee_code || emp.empId || profile.empId || "",
        employee_name: employeeName,
        employee_inactive: Number(emp.status) === 0,
        employee_role: emp.userRole || profile.designation || profile.userRole || "",
        date_of_joining: dateOfJoining,
        date_of_joining_display: formatDojDisplay(dateOfJoining),
        father_or_spouse_name: fatherOrSpouse,
        has_salary_structure: !!structure,
        rate_basic: rate.basic,
        rate_hra: rate.hra,
        rate_other_allow: rate.otherAllow,
        rate_total: rate.total,
        attendance: {
          present,
          half_day: halfDayCount,
          absent,
          weekly_off: weeklyOff,
          holidays: holidayCount,
          sick_leave: sickLeave,
          paid_leave: paidLeave,
          unpaid_leave: unpaidLeave,
          sunday_work_days: sundayWorkDays,
          sunday_work_pay: sundayWorkPay,
          holiday_work_days: holidayWorkDays,
          holiday_work_pay: holidayWorkPay,
          paid_days: payDays,
          credited_days:
            stats.credited_days != null ? Number(stats.credited_days) : null,
        },
        earned: breakdown
          ? {
              basic: breakdown.basicSalary,
              hra: breakdown.hra,
              other_allow: breakdown.otherAllowanceEarned + offDayWorkPayTotal,
              overtime_hours: null,
              overtime_pay: null,
              incentive: null,
              off_day_work_pay: offDayWorkPayTotal,
              total: earnedTotal,
            }
          : offDayWorkPayTotal > 0
            ? {
                basic: 0,
                hra: 0,
                other_allow: offDayWorkPayTotal,
                overtime_hours: null,
                overtime_pay: null,
                incentive: null,
                off_day_work_pay: offDayWorkPayTotal,
                total: earnedTotal,
              }
            : null,
        deductions: breakdown
          ? {
              pf: breakdown.pf,
              esi: breakdown.esi,
              advance: breakdown.advanceDeduction,
              other: breakdown.otherDeductions,
              total: breakdown.totalDeductions,
            }
          : null,
        net_salary: netSalary,
      };
      return row;
    })
      .filter((row) => {
        if (!row.employee_inactive) return true;
        const p = Number(row.attendance?.present) || 0;
        return p > 0;
      });

    const [y, m] = month.split("-").map(Number);
    const monthLabel = new Date(y, m - 1, 1).toLocaleString("en-IN", {
      month: "short",
      year: "numeric",
    });

    return NextResponse.json({
      success: true,
      month,
      month_label: monthLabel.toUpperCase(),
      company_name: "DYNACLEAN INDUSTRIES PRIVATE LIMITED",
      rows,
    });
  } catch (error) {
    console.error("salary-sheet API error:", error);
    return NextResponse.json({ message: "Internal server error." }, { status: 500 });
  }
}
