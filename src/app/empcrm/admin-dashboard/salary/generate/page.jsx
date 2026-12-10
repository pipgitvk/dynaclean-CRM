"use client";

import { formatCrmDateOnly } from "@/lib/crmDateFormat";

import { useState, useEffect, useCallback, useMemo } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, Save, Calculator, AlertCircle, Download, CalendarDays, Lock } from "lucide-react";
import toast from "react-hot-toast";
import {
  generateGenerateSalaryPayslipPDF,
  downloadPayslip,
  buildTemplatePayslipHTML,
} from "@/utils/payslipGenerator";
import {
  computeSpecialAllowanceFromGross,
  computeBasicHraFromGrossSalary,
  floorInr,
  proRataMonthlyStructuralLine,
  getEffectiveGrossSalary,
  applyStatutoryDeductionsFromStructure,
  isHealthInsuranceDeductionRow,
  isLowGrossPfMonthly,
} from "@/lib/salaryGrossSpecialAllowance";

function formatPayCalcNumber(n) {
    if (n == null || !Number.isFinite(Number(n))) return "—";
    const x = Number(n);
    return x % 1 === 0 ? String(x) : x.toFixed(1);
}

/** Payroll-only rows when API has no `attendance_cards` (same shape as older salary summary). */
function payrollAttendanceFallbackRows(b) {
    return {
        fullDayPresent: b.present,
        halfDays: b.halfDay,
        sundayOff: b.weekendOff,
        holidayN: b.holiday,
        paidLeaveN: b.paidLeave,
        lopN: b.lop,
    };
}

const GenerateSalaryPage = () => {
    const router = useRouter();
    const pathname = usePathname();
    const salaryHome = String(pathname || "").startsWith("/accounts-dashboard")
        ? "/accounts-dashboard/salary"
        : "/empcrm/admin-dashboard/salary";

    // User Role State
    const [userRole, setUserRole] = useState("");

    // Selection State
    const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().slice(0, 7));
    const [selectedEmployee, setSelectedEmployee] = useState("");
    const [employees, setEmployees] = useState([]);

    // Data State
    const [loading, setLoading] = useState(false);
    const [fetchingDetails, setFetchingDetails] = useState(false);
    const [salaryStructure, setSalaryStructure] = useState(null);
    const [deductions, setDeductions] = useState([]);

    /** Dates employee had a log on Sunday (worked on Sunday). */
    const [sundaysWorked, setSundaysWorked] = useState([]);
    const [holidaysWorked, setHolidaysWorked] = useState([]);
    const [leavesWorked, setLeavesWorked] = useState([]);
    const [leaveDayDates, setLeaveDayDates] = useState([]);
    /** Breakdown from attendance-summary API for the selected month. */
    const [attendanceBreakdown, setAttendanceBreakdown] = useState(null);

    // Form State
    const [formData, setFormData] = useState({
        working_days: 30,
        present_days: 0,
        overtime_hours: 0,
        overtime_amount: 0,
        status: 'draft'
    });

    /**
     * Record is locked only when BOTH conditions are true:
     * - status is approved/paid  AND
     * - edit deadline has already passed (after 10th of following month)
     * Within the deadline window, even approved salaries can be updated.
     */
    const isApprovedOrPaid = ["approved", "paid"].includes((formData.status || "").toLowerCase());

    /**
     * Salary updates are only allowed up to the 10th of the month FOLLOWING the salary month.
     * e.g. July salary → editable until 10th August.
     * Returns true when today is past that deadline.
     */
    const isAfterEditDeadline = useMemo(() => {
        if (!selectedMonth) return false;
        const [year, month] = selectedMonth.split("-").map(Number); // month is 1-indexed
        if (!year || !month) return false;
        // Deadline: 10th of the next calendar month
        const deadline = new Date(year, month, 10, 23, 59, 59); // month (0-indexed) = next month
        return new Date() > deadline;
    }, [selectedMonth]);

    /** Locked = approved/paid AND deadline has passed. Within deadline, editing is always allowed. */
    const isLocked = isApprovedOrPaid && isAfterEditDeadline;

    // Calculated State
    const [calculation, setCalculation] = useState(null);
    const [downloadingPdf, setDownloadingPdf] = useState(false);
    /** Same opts as PDF — drives WYSIWYG preview */
    const [payslipPreviewOpts, setPayslipPreviewOpts] = useState(null);

    // Fetch User Role on Mount
    useEffect(() => {
        const fetchUserRole = async () => {
            try {
                const res = await fetch("/api/me");
                if (res.ok) {
                    const data = await res.json();
                    setUserRole(data.role || "");
                    console.log("[DEBUG] User Role:", data.role);
                }
            } catch (err) {
                console.error("Failed to fetch user role:", err);
            }
        };
        fetchUserRole();
    }, []);

    useEffect(() => {
        if (selectedMonth) fetchEmployees(selectedMonth);
    }, [selectedMonth]);

    // Fetch Employee Details when selection changes
    useEffect(() => {
        if (selectedEmployee && selectedMonth) {
            fetchEmployeeDetails();
        } else {
            setSalaryStructure(null);
            setDeductions([]);
            setCalculation(null);
            setSundaysWorked([]);
            setHolidaysWorked([]);
            setLeavesWorked([]);
            setLeaveDayDates([]);
            setAttendanceBreakdown(null);
        }
    }, [selectedEmployee, selectedMonth]);

    // Recalculate whenever form data or structure changes
    useEffect(() => {
        if (salaryStructure) {
            calculateSalary();
        }
    }, [formData, salaryStructure, deductions]);

    const normEmpKey = (u) =>
        String(u ?? "")
            .trim()
            .toLowerCase();

    const fetchEmployees = async (month) => {
        if (!month) return;
        try {
            const [empRes, summaryRes] = await Promise.all([
                fetch("/api/empcrm/employees"),
                fetch(
                    `/api/empcrm/salary/attendance-summary?month=${encodeURIComponent(month)}`,
                ),
            ]);
            const data = await empRes.json().catch(() => ({}));
            const summaryData = await summaryRes.json().catch(() => ({}));
            const base = data.success ? data.employees || [] : [];
            const merged = [...base];
            const seen = new Set(base.map((e) => normEmpKey(e.username)));

            for (const row of summaryData.employees || []) {
                if (!row?.employee_inactive) continue;
                const key = normEmpKey(row.username);
                if (!key || seen.has(key)) continue;
                seen.add(key);
                merged.push({
                    username: row.username,
                    full_name: row.full_name || row.username,
                    status: 0,
                    employee_inactive: true,
                });
            }

            merged.sort((a, b) =>
                String(a.username || "").localeCompare(String(b.username || "")),
            );
            setEmployees(merged);
        } catch (error) {
            console.error("Error fetching employees:", error);
            toast.error("Failed to fetch employee list");
        }
    };

    const fetchEmployeeDetails = async () => {
        setFetchingDetails(true);
        const apiUser = encodeURIComponent(selectedEmployee);
        const apiMonth = encodeURIComponent(selectedMonth);
        try {
            const [salaryRes, attendanceRes] = await Promise.all([
                fetch(`/api/empcrm/salary?username=${apiUser}&month=${apiMonth}`),
                fetch(`/api/empcrm/salary/attendance-summary?month=${apiMonth}&username=${apiUser}`),
            ]);

            const salaryData = await salaryRes.json().catch(() => ({}));
            const attendanceData = await attendanceRes.json().catch(() => ({}));

            if (salaryRes.ok && salaryData.success) {
                setSalaryStructure(salaryData.salaryStructure ?? null);
                setDeductions(salaryData.deductions || []);
            } else {
                setSalaryStructure(salaryData.salaryStructure ?? null);
                setDeductions(salaryData.deductions || []);
                if (!salaryRes.ok && salaryData?.message) {
                    toast.error(salaryData.message);
                }
            }

            /** null = no attendance row; number = pay days (period − max(0, required working − (full present + half/2))) */
            let payDaysFromAttendance = null;
            let sundayDates = [];
            let holidayWorkDates = [];
            let leaveWorkedDates = [];
            let leaveDatesFromCards = [];

            if (attendanceRes.ok && attendanceData.success && Array.isArray(attendanceData.employees)) {
                const empAtt =
                    attendanceData.employees.length === 1
                        ? attendanceData.employees[0]
                        : attendanceData.employees.find(
                              (e) =>
                                  e.username === selectedEmployee ||
                                  String(e.username ?? "").toLowerCase() ===
                                      String(selectedEmployee ?? "").toLowerCase()
                          );
                if (empAtt) {
                    const pay = empAtt.pay_days != null ? Number(empAtt.pay_days) : NaN;
                    payDaysFromAttendance = Number.isFinite(pay) ? pay : null;
                    const cards = empAtt.attendance_cards;
                    const presentFromCards =
                        cards != null ? Number(cards.present) || 0 : null;
                    const presentFromApi = Number(empAtt.present_days) || 0;
                    const sunWork = Number(empAtt.pay_sunday_work_credits) || 0;
                    const holWork = Number(empAtt.pay_holiday_work_credits) || 0;
                    const paidLeaveDays = Number(empAtt.paid_leave_days) || 0;
                    const cardLeaves =
                        cards != null ? Number(cards.leaves) || 0 : 0;
                    const halfDayPaid = Number(empAtt.half_day_paid_count) || 0;
                    const creditedFromPay =
                        empAtt.pay_credited_days != null && empAtt.pay_credited_days !== ""
                            ? Number(empAtt.pay_credited_days)
                            : null;
                    if (
                        (presentFromCards != null
                            ? presentFromCards === 0
                            : presentFromApi === 0) &&
                        sunWork <= 0 &&
                        holWork <= 0 &&
                        paidLeaveDays <= 0 &&
                        cardLeaves <= 0 &&
                        halfDayPaid <= 0 &&
                        (creditedFromPay == null || creditedFromPay <= 0)
                    ) {
                        payDaysFromAttendance = 0;
                    }
                    if (
                        empAtt.paid_leave_worked_dates &&
                        Array.isArray(empAtt.paid_leave_worked_dates)
                    ) {
                        leaveWorkedDates = empAtt.paid_leave_worked_dates;
                    }
                    const cardLeaveDates = empAtt.attendance_cards?.leave_dates;
                    if (Array.isArray(cardLeaveDates) && cardLeaveDates.length > 0) {
                        leaveDatesFromCards = cardLeaveDates;
                    }
                    if (
                        empAtt.holiday_worked_dates &&
                        Array.isArray(empAtt.holiday_worked_dates)
                    ) {
                        holidayWorkDates = empAtt.holiday_worked_dates;
                    }
                    if (empAtt.sunday_worked_dates && Array.isArray(empAtt.sunday_worked_dates)) {
                        sundayDates = empAtt.sunday_worked_dates;
                    } else if (empAtt.dates_worked && Array.isArray(empAtt.dates_worked)) {
                        sundayDates = empAtt.dates_worked.filter((dateStr) => {
                            const date = new Date(dateStr);
                            return date.getDay() === 0;
                        });
                    }
                    const lateN = Number(empAtt.late_day_count) || 0;
                    const presN = Number(empAtt.present_days) || 0;
                    const cardsPresent =
                        cards != null && cards.present != null
                            ? Number(cards.present) || 0
                            : null;
                    const totalPunched =
                        cardsPresent != null
                            ? cardsPresent
                            : empAtt.total_punched_days != null &&
                                empAtt.total_punched_days !== ""
                              ? Number(empAtt.total_punched_days)
                              : presN + lateN;
                    setAttendanceBreakdown({
                        month: selectedMonth,
                        cards: empAtt.attendance_cards || null,
                        present: cardsPresent != null ? cardsPresent : presN,
                        totalPunchedDays: totalPunched,
                        halfDay: Number(empAtt.half_day_count) || 0,
                        halfDayPaid: Number(empAtt.half_day_paid_count) || 0,
                        unpaidLeave: Number(empAtt.unpaid_leave_count) || 0,
                        lateDay: lateN,
                        weekendOff: Number(empAtt.weekend_off_count) || 0,
                        holiday: Number(empAtt.holiday_count) || 0,
                        lop: Number(empAtt.lop_count) || 0,
                        paidLeave: Number(empAtt.paid_leave_days) || 0,
                        payDays: Number(empAtt.pay_days) || 0,
                        leavesWorkedDates: leaveWorkedDates,
                        leaveDayDates: leaveDatesFromCards,
                        holidaysWorkedDates: holidayWorkDates,
                        sundaysInPeriodDates: empAtt.pay_sundays_in_period_dates || [],
                        offDayWorkPolicy: {
                            workLocation: empAtt.work_location || "",
                            hasWorkLocation: Boolean(
                                empAtt.has_profile_work_location ??
                                    empAtt.service_engineer_has_work_location
                            ),
                            offDayWorkEnabled: Boolean(
                                empAtt.off_day_work_pay_enabled ??
                                    empAtt.service_engineer_sunday_work_enabled
                            ),
                        },
                        payCalc:
                            empAtt.pay_period_days != null &&
                            empAtt.pay_period_days !== ""
                                ? {
                                      periodDays: Number(empAtt.pay_period_days),
                                      salaryPeriodCap:
                                          empAtt.pay_salary_period_cap != null &&
                                          empAtt.pay_salary_period_cap !== ""
                                              ? Number(empAtt.pay_salary_period_cap)
                                              : Math.min(
                                                    30,
                                                    Number(empAtt.pay_period_days) || 0
                                                ),
                                      sundaysInPeriod: Number(empAtt.pay_sundays_in_period) || 0,
                                      sundaysInPeriodDates: empAtt.pay_sundays_in_period_dates || [],
                                      holidayWeekdaysInPeriod:
                                          Number(empAtt.pay_holiday_weekdays_in_period) || 0,
                                      requiredWorkingDays:
                                          Number(empAtt.pay_required_working_days) || 0,
                                      totalAttendance: Number(empAtt.pay_total_attendance) || 0,
                                      deductionDays: Number(empAtt.pay_deduction_days) || 0,
                                      payDaysBase:
                                          empAtt.pay_days_base != null && empAtt.pay_days_base !== ""
                                              ? Number(empAtt.pay_days_base)
                                              : Math.min(
                                                    30,
                                                    Number(empAtt.pay_period_days) || 0
                                                ) - (Number(empAtt.pay_deduction_days) || 0),
                                      calendarDays:
                                          empAtt.pay_calendar_days != null &&
                                          empAtt.pay_calendar_days !== ""
                                              ? Number(empAtt.pay_calendar_days)
                                              : null,
                                      creditedDays:
                                          empAtt.pay_credited_days != null &&
                                          empAtt.pay_credited_days !== ""
                                              ? Number(empAtt.pay_credited_days)
                                              : null,
                                      absentDays:
                                          empAtt.pay_absent_days != null &&
                                          empAtt.pay_absent_days !== ""
                                              ? Number(empAtt.pay_absent_days)
                                              : null,
                                      sundaysUnpaidWholeWeekOff:
                                          empAtt.pay_sundays_unpaid_whole_week_off != null &&
                                          empAtt.pay_sundays_unpaid_whole_week_off !== ""
                                              ? Number(empAtt.pay_sundays_unpaid_whole_week_off)
                                              : 0,
                                      sundayWorkCredits:
                                          empAtt.pay_sunday_work_credits != null &&
                                          empAtt.pay_sunday_work_credits !== ""
                                              ? Number(empAtt.pay_sunday_work_credits)
                                              : 0,
                                      holidayWorkCredits:
                                          empAtt.pay_holiday_work_credits != null &&
                                          empAtt.pay_holiday_work_credits !== ""
                                              ? Number(empAtt.pay_holiday_work_credits)
                                              : 0,
                                      offDayHalfDays:
                                          Number(empAtt.pay_off_day_half_days) || 0,
                                      offDayHalfDayDates:
                                          empAtt.pay_off_day_half_day_dates || [],
                                      offDayHalfDayDeduction:
                                          Number(empAtt.pay_off_day_half_day_deduction) || 0,
                                      salaryFullDays: presN,
                                      salaryHalfDays: Number(empAtt.half_day_count) || 0,
                                      salaryLateDays: lateN,
                                      totalPunchedDays: totalPunched,
                                  }
                                : null,
                    });
                } else {
                    setAttendanceBreakdown(null);
                }
            } else {
                setAttendanceBreakdown(null);
                if (!attendanceRes.ok && attendanceData?.message) {
                    toast.error(attendanceData.message);
                }
            }

            setSundaysWorked(sundayDates);
            setHolidaysWorked(holidayWorkDates);
            setLeavesWorked(leaveWorkedDates);
            setLeaveDayDates(leaveDatesFromCards);

            const existingRecord =
                salaryRes.ok && salaryData.success
                    ? salaryData.salaryRecords?.find((r) => r.salary_month === selectedMonth)
                    : null;

            if (existingRecord) {
                const savedPayDays =
                    existingRecord.present_days != null &&
                    existingRecord.present_days !== ""
                        ? Number(existingRecord.present_days)
                        : null;
                setFormData({
                    working_days: 30,
                    present_days:
                        savedPayDays != null && Number.isFinite(savedPayDays)
                            ? savedPayDays
                            : payDaysFromAttendance ?? 0,
                    overtime_hours:
                        existingRecord.overtime_hours != null &&
                        existingRecord.overtime_hours !== ""
                            ? Number(existingRecord.overtime_hours) || 0
                            : 0,
                    overtime_amount:
                        existingRecord.overtime_amount != null &&
                        existingRecord.overtime_amount !== ""
                            ? Number(existingRecord.overtime_amount) || 0
                            : 0,
                    status: existingRecord.status || "draft",
                });
                toast.success("Loaded existing draft/record for this month");
            } else {
                setFormData((prev) => ({
                    ...prev,
                    working_days: 30,
                    present_days: payDaysFromAttendance ?? 0,
                    overtime_hours: 0,
                    overtime_amount: 0,
                    status: "draft",
                }));
            }
        } catch (error) {
            console.error("Error fetching details:", error);
            toast.error("Failed to fetch employee salary details");
        } finally {
            setFetchingDetails(false);
        }
    };

    const calculateSalary = () => {
        if (!salaryStructure) return;

        const { present_days, overtime_hours, overtime_amount } = formData;

        // Basic Calcs
        const workingDays = 30;
        const presentDays = Number(present_days) || 0;
        const structOvertimeRate = Number(salaryStructure.overtime_rate) || 0;
        const overtimeHoursN = Number(overtime_hours) || 0;
        const overtimeAmountFromForm =
            overtime_amount !== "" &&
            overtime_amount != null &&
            Number.isFinite(Number(overtime_amount))
                ? floorInr(Number(overtime_amount))
                : null;
        const overtimeAmount =
            overtimeAmountFromForm != null
                ? overtimeAmountFromForm
                : floorInr(overtimeHoursN * structOvertimeRate);

        const effectiveGrossEarly = getEffectiveGrossSalary(salaryStructure);
        const lowGrossPfRuleEarly = isLowGrossPfMonthly(effectiveGrossEarly);

        /** No attendance → payslip/preview still work; amounts must all be 0 (not pro‑rated transport/medical). */
        if (presentDays <= 0) {
            const processedDeductionsZero = deductions.map((deduction) => ({
                ...deduction,
                calculatedAmount: 0,
            }));
            setCalculation({
                basicSalary: 0,
                hra: 0,
                transportAllowance: 0,
                medicalAllowance: 0,
                specialAllowance: 0,
                bonus: 0,
                pf: 0,
                esi: 0,
                healthInsurance: 0,
                overtimeAmount,
                overtimeHours: overtimeHoursN,
                totalEarnings: overtimeAmount,
                structureDeductions: [],
                processedDeductions: processedDeductionsZero,
                totalDeductions: 0,
                netSalary: overtimeAmount,
                lowGrossPfRule: lowGrossPfRuleEarly,
            });
            return;
        }

        const structBasic = Number(salaryStructure.basic_salary) || 0;
        const structHra = Number(salaryStructure.hra) || 0;
        const structTransport = Number(salaryStructure.transport_allowance) || 0;
        const structMedical = Number(salaryStructure.medical_allowance) || 0;
        const structSpecial = Number(salaryStructure.special_allowance) || 0;
        const structBonus = Number(salaryStructure.bonus) || 0;
        const structPf = Number(salaryStructure.pf) || 0;
        const structEsi = Number(salaryStructure.esi) || 0;
        const structHealthInsurance = Number(salaryStructure.health_insurance) || 0;
        const effectiveGross = getEffectiveGrossSalary(salaryStructure);
        const hasGross = effectiveGross != null && effectiveGross > 0;

        let basicSalary;
        let hra;
        if (hasGross) {
          const bh = computeBasicHraFromGrossSalary({
            grossSalary: effectiveGross,
            workingDays,
            presentDays,
          });
          basicSalary = bh.basicSalary;
          hra = bh.hra;
        } else {
          basicSalary = floorInr((structBasic * presentDays) / workingDays);
          hra =
            structBasic > 0
              ? floorInr((structHra / structBasic) * basicSalary)
              : 0;
        }

        const transportAllowance = hasGross
          ? proRataMonthlyStructuralLine(structTransport, workingDays, presentDays)
          : floorInr(structTransport);
        const medicalAllowance = hasGross
          ? proRataMonthlyStructuralLine(structMedical, workingDays, presentDays)
          : floorInr(structMedical);
        const specialAllowance = computeSpecialAllowanceFromGross({
          grossSalary: hasGross ? effectiveGross : null,
          workingDays: workingDays,
          presentDays: presentDays,
          basicSalary,
          hra,
          transportAllowance,
          medicalAllowance,
          fallbackStructureSpecial: structSpecial,
        });
        const bonus = floorInr(structBonus);

        const totalEarnings =
            basicSalary +
            hra +
            transportAllowance +
            medicalAllowance +
            specialAllowance +
            bonus +
            overtimeAmount;

        const {
            pf,
            esi,
            healthInsurance,
            lowGrossPfRule,
        } = applyStatutoryDeductionsFromStructure({
            effectiveGross,
            structPf,
            structEsi,
            structHealthInsurance,
            basicSalary,
            totalEarnings,
        });

        // Deductions (only when PF/ESI/Health set in structure; see applyStatutoryDeductionsFromStructure)
        let totalDeductions = pf + esi + healthInsurance;
        const processedDeductions = deductions.map(deduction => {
            let amount = 0;
            const code = deduction.deduction_code;
            const name = deduction.deduction_name;

            const isPF = code === 'PF' || name === 'PF' || name.includes('Provident Fund');
            const isESI = code === 'ESI' || name === 'ESI' || name.includes('ESI');
            const isIT = code === 'IT' || name === 'IT' || name.includes('Income Tax');
            const isPT = code === 'PT' || name === 'PT' || name.includes('Professional Tax');
            const isUnpaidLeave = code === 'UNPAID_LEAVE' || name.toLowerCase().includes('unpaid leave');

            if (isUnpaidLeave) {
                return { ...deduction, calculatedAmount: 0 };
            }

            if (isPF) {
                return { ...deduction, calculatedAmount: 0 };
            }

            if (lowGrossPfRule && isHealthInsuranceDeductionRow(deduction)) {
                return { ...deduction, calculatedAmount: 0 };
            }

            if (isESI && structEsi <= 0) {
                return { ...deduction, calculatedAmount: 0 };
            }

            if (deduction.calculation_type === 'fixed' || (Number(deduction.amount) > 0 && !deduction.percentage && deduction.calculation_type !== 'formula')) {
                amount = Number(deduction.amount);
            } else if (deduction.calculation_type === 'percentage' && Number(deduction.percentage) > 0) {
                amount = (Number(deduction.percentage) / 100) * totalEarnings;
            } else {
                if (isESI) {
                    amount = 0.0075 * totalEarnings;
                } else if (isIT) {
                    const annualIncome = totalEarnings * 12;
                    if (annualIncome > 250000) {
                        amount = ((annualIncome - 250000) * 0.1) / 12;
                    } else {
                        amount = 0;
                    }
                } else if (isPT) {
                    amount = 200;
                } else {
                    amount = Number(deduction.amount) || 0;
                }
            }

            if (structEsi > 0 && isESI) amount = 0;

            // Don't add unpaid leave to total deductions
            if (!isUnpaidLeave) {
                totalDeductions += amount;
            }
            return { ...deduction, calculatedAmount: amount };
        });

        const structureDeductions = [
            ...(pf > 0
                ? [
                      {
                          deduction_name: 'Provident Fund (PF)',
                          calculatedAmount: pf,
                          _fromStructure: true,
                      },
                  ]
                : []),
            ...(esi > 0
                ? [
                      {
                          deduction_name: 'ESI',
                          calculatedAmount: esi,
                          _fromStructure: true,
                      },
                  ]
                : []),
            ...(healthInsurance > 0
                ? [
                      {
                          deduction_name: 'Health Insurance',
                          calculatedAmount: healthInsurance,
                          _fromStructure: true,
                      },
                  ]
                : []),
        ];

        const netSalary = totalEarnings - totalDeductions;

        setCalculation({
            basicSalary,
            hra,
            transportAllowance,
            medicalAllowance,
            specialAllowance,
            bonus,
            pf,
            esi,
            healthInsurance,
            overtimeAmount,
            overtimeHours: overtimeHoursN,
            totalEarnings,
            structureDeductions,
            processedDeductions,
            totalDeductions,
            netSalary,
            lowGrossPfRule,
        });
    };

    const fetchPayslipOpts = useCallback(async () => {
        if (!calculation || !selectedEmployee) return null;
        let profile = null;
        try {
            const pres = await fetch(
                `/api/empcrm/profile?username=${encodeURIComponent(selectedEmployee)}`
            );
            const pdata = await pres.json();
            if (pdata.success && pdata.profile) profile = pdata.profile;
        } catch {
            /* ignore */
        }
        const emp = employees.find((e) => e.username === selectedEmployee);
        const employeeName =
            profile?.full_name || emp?.full_name || emp?.username || selectedEmployee;
        const dojRaw =
            emp?.date_of_joining || profile?.date_of_joining || null;
        const dateOfJoining = dojRaw
            ? new Date(dojRaw).toLocaleDateString("en-IN")
            : "-";
        const bankNameFromProfile =
            profile?.bank_name ||
            profile?.bankName ||
            profile?.name_as_per_bank ||
            "-";
        const bankAccountFromProfile =
            profile?.bank_account_number ||
            profile?.account_number ||
            profile?.bank_account ||
            profile?.bankAccountNumber ||
            "-";
        const bankIfscFromProfile =
            profile?.ifsc_code ||
            profile?.ifsc ||
            profile?.ifscCode ||
            "";
        const pfUanFromProfile =
            profile?.pf_uan ||
            profile?.uan ||
            profile?.pfUan ||
            "";
        const panFromProfile =
            profile?.pan_number ||
            profile?.pan_no ||
            profile?.pan ||
            profile?.panNumber ||
            "-";

        return {
            monthStr: selectedMonth,
            employeeName,
            empId:
                profile?.empId ||
                profile?.employee_code ||
                emp?.empId ||
                "-",
            designation: profile?.designation || emp?.userRole || "-",
            bankName: bankNameFromProfile,
            bankAccount: bankAccountFromProfile,
            bankIfsc: bankIfscFromProfile,
            pfUan: pfUanFromProfile,
            pan: panFromProfile,
            dateOfJoining,
            workingDays: formData.working_days,
            presentDays: formData.present_days,
            overtimeHours: Number(formData.overtime_hours) || 0,
            calculation,
        };
    }, [
        calculation,
        selectedEmployee,
        selectedMonth,
        formData.working_days,
        formData.present_days,
        formData.overtime_hours,
        employees,
    ]);

    useEffect(() => {
        if (!calculation || !selectedEmployee) {
            setPayslipPreviewOpts(null);
            return;
        }
        let cancelled = false;
        (async () => {
            const o = await fetchPayslipOpts();
            if (!cancelled) setPayslipPreviewOpts(o);
        })();
        return () => {
            cancelled = true;
        };
    }, [calculation, selectedEmployee, fetchPayslipOpts]);

    const payslipPreviewHtml = useMemo(() => {
        if (!payslipPreviewOpts) return null;
        return buildTemplatePayslipHTML(payslipPreviewOpts);
    }, [payslipPreviewOpts]);

    /** When card/API present is 0, show all attendance numbers in this block as 0 (no stray half/late). */
    const attendanceDisplayAllZero = useMemo(() => {
        if (!attendanceBreakdown) return false;
        if (attendanceBreakdown.cards) {
            return (Number(attendanceBreakdown.cards.present) || 0) === 0;
        }
        return (Number(attendanceBreakdown.present) || 0) === 0;
    }, [attendanceBreakdown]);

    const handleSave = async () => {
        if (!selectedEmployee || !selectedMonth) return;

        if (isAfterEditDeadline) {
            toast.error(`Salary update deadline has passed. ${formatMonthHeading(selectedMonth)} salary can only be updated up to the 10th of the following month.`);
            return;
        }

        setLoading(true);
        try {
            const payload = {
                username: selectedEmployee,
                salary_month: selectedMonth,
                ...formData,
                overtime_amount:
                    calculation?.overtimeAmount != null
                        ? calculation.overtimeAmount
                        : Number(formData.overtime_amount) || 0,
            };

            const response = await fetch("/api/empcrm/salary/calculate", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });

            const data = await response.json();
            if (response.ok) {
                toast.success("Salary saved successfully!");
                router.push(salaryHome);
            } else {
                toast.error(data.message || "Failed to save salary");
            }
        } catch (error) {
            console.error("Error saving salary:", error);
            toast.error("An error occurred while saving");
        } finally {
            setLoading(false);
        }
    };

    const handleDownloadSalary = async () => {
        if (!calculation || !selectedEmployee) {
            toast.error("Select an employee and wait for salary calculation.");
            return;
        }
        setDownloadingPdf(true);
        try {
            const opts =
                payslipPreviewOpts ?? (await fetchPayslipOpts());
            if (!opts) {
                toast.error("Could not build payslip data.");
                return;
            }

            const pdf = await generateGenerateSalaryPayslipPDF(opts);

            const safe = String(opts.employeeName || selectedEmployee)
                .replace(/[^\w\s-]/g, "")
                .trim()
                .slice(0, 48)
                .replace(/\s+/g, "_");
            downloadPayslip(pdf, `Salary_${safe}_${selectedMonth}.pdf`);
            toast.success("Salary slip downloaded");
        } catch (err) {
            console.error(err);
            toast.error("Could not generate salary slip");
        } finally {
            setDownloadingPdf(false);
        }
    };

    const formatCurrency = (val) => {
        return new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'INR',
            maximumFractionDigits: 0
        }).format(val || 0);
    };

    const formatDate = (dateString) => {
        return formatCrmDateOnly(dateString);
    };

    const formatMonthHeading = (ym) => {
        if (!ym || String(ym).length < 7) return ym || "";
        const [y, mo] = String(ym).split("-").map(Number);
        if (!y || !mo) return ym;
        return new Date(y, mo - 1, 1).toLocaleDateString("en-GB", {
            month: "long",
            year: "numeric",
        });
    };

    return (
        <div className="container mx-auto p-4 max-w-5xl">
            <div className="flex items-center mb-6">
                <button
                    onClick={() => router.back()}
                    className="mr-4 p-2 hover:bg-gray-100 rounded-full"
                >
                    <ArrowLeft className="w-6 h-6 text-gray-600" />
                </button>
                <h1 className="text-2xl font-bold text-gray-900">Generate Salary</h1>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
                {/* Controls + attendance card */}
                <div className="lg:col-span-1 space-y-4 h-fit">
                <div className="bg-white rounded-lg shadow-md p-6">
                    <h2 className="text-lg font-semibold text-gray-800 mb-4">Configuration</h2>

                    <div className="mb-4">
                        <label className="block text-sm font-medium text-gray-700 mb-1">Month</label>
                        <input
                            type="month"
                            value={selectedMonth}
                            onChange={(e) => setSelectedMonth(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-purple-500 focus:outline-none"
                        />
                    </div>

                    <div className="mb-6">
                        <label className="block text-sm font-medium text-gray-700 mb-1">Employee</label>
                        <select
                            value={selectedEmployee}
                            onChange={(e) => setSelectedEmployee(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-purple-500 focus:outline-none"
                        >
                            <option value="">Select Employee...</option>
                            {employees.map(emp => {
                                const inactive =
                                    emp.employee_inactive ||
                                    Number(emp.status) === 0;
                                const label = inactive
                                    ? `${emp.username}${emp.full_name && emp.full_name !== emp.username ? ` - ${emp.full_name}` : ""} (Inactive)`
                                    : `${emp.username}${emp.full_name ? ` - ${emp.full_name}` : ""}`;
                                return (
                                    <option key={emp.empId || emp.username} value={emp.username}>
                                        {label}
                                    </option>
                                );
                            })}
                        </select>
                    </div>

                    {salaryStructure ? (
                        <div className="space-y-4 pt-4 border-t border-gray-200">

                            {/* Deadline banner — past 10th of following month */}
                            {isAfterEditDeadline && (
                                <div className="flex items-start gap-2 px-3 py-2.5 bg-red-50 border border-red-300 rounded-md text-red-800 text-sm font-medium">
                                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                                    <span>
                                        Salary update deadline has passed. Records for{" "}
                                        <span className="font-semibold">{formatMonthHeading(selectedMonth)}</span>{" "}
                                        can only be updated up to the{" "}
                                        <span className="font-semibold">10th of the following month</span>.
                                    </span>
                                </div>
                            )}

                            {/* Lock banner for approved/paid records */}
                            {isLocked && (
                                <div className="flex items-center gap-2 px-3 py-2.5 bg-amber-50 border border-amber-300 rounded-md text-amber-800 text-sm font-medium">
                                    <Lock className="w-4 h-4 shrink-0" />
                                    <span>
                                        This salary is <span className="font-semibold uppercase">{formData.status}</span> and cannot be edited.
                                    </span>
                                </div>
                            )}

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Working Days
                                    <span className="block text-xs font-normal text-gray-500">
                                        Salary is always calculated on 30 days
                                    </span>
                                </label>
                                <input
                                    type="number"
                                    value={formData.working_days}
                                    disabled
                                    className="w-full px-3 py-2 border rounded-md border-gray-200 bg-gray-100 text-gray-700 cursor-not-allowed"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Pay days (salary)
                                    <span className="block text-xs font-normal text-gray-500">
                                        30 − (month days − days credited). Example: 31 − 30 present = 1 absent, so pay days = 29.
                                    </span>
                                </label>
                                <input
                                    type="number"
                                    min={0}
                                    max={30}
                                    step={0.5}
                                    value={formData.present_days}
                                    disabled={isLocked}
                                    onChange={(e) => {
                                        if (isLocked) return;
                                        const raw = e.target.value;
                                        if (raw === "") {
                                            setFormData((prev) => ({ ...prev, present_days: "" }));
                                            return;
                                        }
                                        const n = parseFloat(raw);
                                        if (!Number.isNaN(n)) {
                                            setFormData((prev) => ({ ...prev, present_days: n }));
                                        }
                                    }}
                                    className={`w-full px-3 py-2 border rounded-md ${
                                        isLocked
                                            ? "border-gray-200 bg-gray-100 text-gray-700 cursor-not-allowed"
                                            : "border-gray-300 bg-white focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
                                    }`}
                                />
                                {!isLocked &&
                                    attendanceBreakdown?.payDays != null &&
                                    Number(attendanceBreakdown.payDays) !==
                                        Number(formData.present_days) && (
                                        <button
                                            type="button"
                                            className="mt-1 text-xs text-purple-700 hover:text-purple-900 underline"
                                            onClick={() =>
                                                setFormData((prev) => ({
                                                    ...prev,
                                                    present_days: Number(attendanceBreakdown.payDays) || 0,
                                                }))
                                            }
                                        >
                                            Reset to attendance ({formatPayCalcNumber(attendanceBreakdown.payDays)}{" "}
                                            days)
                                        </button>
                                    )}
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    Overtime (OT)
                                    <span className="block text-xs font-normal text-gray-500">
                                        {salaryStructure?.overtime_rate != null &&
                                        Number(salaryStructure.overtime_rate) > 0
                                            ? `Rate: ₹${Number(salaryStructure.overtime_rate)}/hr — hours change par amount auto update`
                                            : "Set overtime rate in salary structure to auto-calculate amount"}
                                    </span>
                                </label>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <span className="text-xs text-gray-500">Hours</span>
                                        <input
                                            type="number"
                                            min={0}
                                            step={0.5}
                                            value={formData.overtime_hours}
                                            disabled={isLocked}
                                            onChange={(e) => {
                                                if (isLocked) return;
                                                const raw = e.target.value;
                                                const rate =
                                                    Number(salaryStructure?.overtime_rate) || 0;
                                                if (raw === "") {
                                                    setFormData((prev) => ({
                                                        ...prev,
                                                        overtime_hours: "",
                                                        overtime_amount: 0,
                                                    }));
                                                    return;
                                                }
                                                const h = parseFloat(raw);
                                                if (Number.isNaN(h)) return;
                                                setFormData((prev) => ({
                                                    ...prev,
                                                    overtime_hours: h,
                                                    overtime_amount:
                                                        rate > 0 ? floorInr(h * rate) : prev.overtime_amount,
                                                }));
                                            }}
                                            className={`w-full px-3 py-2 border rounded-md mt-0.5 ${
                                                isLocked
                                                    ? "border-gray-200 bg-gray-100 cursor-not-allowed"
                                                    : "border-gray-300 bg-white focus:ring-2 focus:ring-purple-500"
                                            }`}
                                        />
                                    </div>
                                    <div>
                                        <span className="text-xs text-gray-500">Amount (₹)</span>
                                        <input
                                            type="number"
                                            min={0}
                                            step={1}
                                            value={formData.overtime_amount}
                                            disabled={isLocked}
                                            onChange={(e) => {
                                                if (isLocked) return;
                                                const raw = e.target.value;
                                                if (raw === "") {
                                                    setFormData((prev) => ({
                                                        ...prev,
                                                        overtime_amount: "",
                                                    }));
                                                    return;
                                                }
                                                const n = parseFloat(raw);
                                                if (!Number.isNaN(n)) {
                                                    setFormData((prev) => ({
                                                        ...prev,
                                                        overtime_amount: n,
                                                    }));
                                                }
                                            }}
                                            className={`w-full px-3 py-2 border rounded-md mt-0.5 ${
                                                isLocked
                                                    ? "border-gray-200 bg-gray-100 cursor-not-allowed"
                                                    : "border-gray-300 bg-white focus:ring-2 focus:ring-purple-500"
                                            }`}
                                        />
                                    </div>
                                </div>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                                <select
                                    value={formData.status}
                                    disabled
                                    className="w-full px-3 py-2 border rounded-md border-gray-200 bg-gray-100 text-gray-700 cursor-not-allowed"
                                >
                                    <option value="draft">Draft</option>
                                    <option value="pending">Pending Approval</option>
                                    <option value="approved">Approved</option>
                                    <option value="paid">Paid</option>
                                </select>
                            </div>

                            {/* Sundays Worked Display */}
                            {sundaysWorked.length > 0 && (
                                <div className="bg-yellow-50 p-3 rounded-md border border-yellow-200">
                                    <p className="text-sm font-semibold text-yellow-800">
                                        Worked on {sundaysWorked.length} Sunday{sundaysWorked.length > 1 ? 's' : ''}:
                                    </p>
                                    <ul className="text-xs text-yellow-700 list-disc list-inside mt-1">
                                        {sundaysWorked.map((date, i) => (
                                            <li key={i}>{formatDate(date)}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                            {holidaysWorked.length > 0 && (
                                <div className="bg-indigo-50 p-3 rounded-md border border-indigo-200">
                                    <p className="text-sm font-semibold text-indigo-800">
                                        Worked on {holidaysWorked.length} holiday
                                        {holidaysWorked.length > 1 ? "s" : ""}:
                                    </p>
                                    <ul className="text-xs text-indigo-700 list-disc list-inside mt-1">
                                        {holidaysWorked.map((date, i) => (
                                            <li key={i}>{formatDate(date)}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </div>
                    ) : selectedEmployee ? (
                        <div className="text-center py-4 text-gray-500">
                            {fetchingDetails ? (
                                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-purple-600 mx-auto"></div>
                            ) : (
                                <p className="flex items-center justify-center gap-2">
                                    <AlertCircle className="w-4 h-4" />
                                    Structure not found
                                </p>
                            )}
                        </div>
                    ) : null}
                </div>

                {attendanceBreakdown && selectedEmployee && (
                    <div className="bg-gradient-to-br from-slate-50 to-white rounded-lg shadow-md p-5 border border-slate-200">
                        <h3 className="text-sm font-semibold text-slate-800 mb-3 flex items-center gap-2">
                            <CalendarDays className="w-4 h-4 text-purple-600 shrink-0" />
                            <span>
                                Monthly attendance — {formatMonthHeading(attendanceBreakdown.month)}
                            </span>
                        </h3>
                        <p className="text-xs text-slate-500 mb-3">
                            {attendanceBreakdown.cards
                                ? "Same metrics as Attendance details (admin) for this month — through today if current month."
                                : "Breakdown for the selected employee and month (from attendance records)."}
                        </p>
                        {attendanceBreakdown.offDayWorkPolicy && (
                            <p className="mb-3 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
                                An extra pay day is added for each Sunday or company <strong>holiday</strong>{" "}
                                the employee actually punched (check-in or check-out). Full day +1, half day +0.5.
                                {attendanceBreakdown.offDayWorkPolicy.offDayWorkEnabled
                                    ? " Those Sunday/holiday work days are included in pay days this month."
                                    : " There is no Sunday/holiday punch this month."}
                            </p>
                        )}
                        {attendanceBreakdown.payCalc && (
                            <div className="mb-4 rounded-lg border border-purple-100 bg-purple-50/60 p-3 text-xs text-slate-700">
                                <p className="font-semibold text-slate-900 mb-2">
                                    Salary pay days calculation
                                </p>
                                <ul className="space-y-1.5 list-none">
                                    <li>
                                        Period days (eligible in month) ={" "}
                                        <span className="font-semibold tabular-nums">
                                            {formatPayCalcNumber(
                                                attendanceDisplayAllZero
                                                    ? 0
                                                    : attendanceBreakdown.payCalc.periodDays
                                            )}
                                        </span>
                                    </li>
                                    <li>
                                        Sundays (in period) ={" "}
                                        <span className="font-semibold tabular-nums">
                                            {formatPayCalcNumber(
                                                attendanceDisplayAllZero
                                                    ? 0
                                                    : attendanceBreakdown.payCalc.sundaysInPeriod
                                            )}
                                        </span>
                                        {!attendanceDisplayAllZero && attendanceBreakdown.payCalc.sundaysInPeriodDates && attendanceBreakdown.payCalc.sundaysInPeriodDates.length > 0 && (
                                            <ul className="text-[10px] text-slate-500 mt-1 ml-4 list-disc">
                                                {attendanceBreakdown.payCalc.sundaysInPeriodDates.map((date, i) => (
                                                    <li key={i}>{formatDate(date)}</li>
                                                ))}
                                            </ul>
                                        )}
                                    </li>
                                    <li>
                                        Holidays on weekdays (in period) ={" "}
                                        <span className="font-semibold tabular-nums">
                                            {formatPayCalcNumber(
                                                attendanceDisplayAllZero
                                                    ? 0
                                                    : attendanceBreakdown.payCalc.holidayWeekdaysInPeriod
                                            )}
                                        </span>
                                    </li>
                                    <li>
                                        Required working days = period − Sundays − weekday holidays ={" "}
                                        {formatPayCalcNumber(
                                            attendanceDisplayAllZero
                                                ? 0
                                                : attendanceBreakdown.payCalc.periodDays
                                        )}{" "}
                                        −{" "}
                                        {formatPayCalcNumber(
                                            attendanceDisplayAllZero
                                                ? 0
                                                : attendanceBreakdown.payCalc.sundaysInPeriod
                                        )}{" "}
                                        −{" "}
                                        {formatPayCalcNumber(
                                            attendanceDisplayAllZero
                                                ? 0
                                                : attendanceBreakdown.payCalc.holidayWeekdaysInPeriod
                                        )}{" "}
                                        ={" "}
                                        <span className="font-semibold text-purple-800 tabular-nums">
                                            {formatPayCalcNumber(
                                                attendanceDisplayAllZero
                                                    ? 0
                                                    : attendanceBreakdown.payCalc.requiredWorkingDays
                                            )}
                                        </span>
                                    </li>
                                    <li>
                                        Total attendance (salary credits) =
                                        Mon–Sat (non‑holiday): 1 per full day; paid half-day
                                        leave = 1 credit; unpaid / punch half-day = 0.5.
                                        Raw sum ={" "}
                                        <span className="font-semibold text-purple-800 tabular-nums">
                                            {formatPayCalcNumber(
                                                attendanceDisplayAllZero
                                                    ? 0
                                                    : attendanceBreakdown.payCalc.totalAttendance
                                            )}
                                        </span>
                                        <span className="block text-[11px] text-slate-500 mt-0.5 leading-snug">
                                            Rules split: regular {formatPayCalcNumber(
                                                attendanceBreakdown.payCalc.salaryFullDays || 0,
                                            )}
                                            , late/other rule {formatPayCalcNumber(
                                                attendanceBreakdown.payCalc.salaryLateDays || 0,
                                            )}
                                            → total days with punch{" "}
                                            <span className="font-semibold text-slate-700">
                                                {formatPayCalcNumber(
                                                    attendanceBreakdown.payCalc.totalPunchedDays ?? 0,
                                                )}
                                            </span>{" "}
                                            (Attendance log “Present” is this total when month & range
                                            match). Half-day (structural) {formatPayCalcNumber(
                                                attendanceBreakdown.payCalc.salaryHalfDays || 0,
                                            )}
                                            . Pay-days credit uses the weighted sum above — not “late ÷ 2”.
                                        </span>
                                    </li>
                                    <li>
                                        Deduction days = (required − total attendance) ={" "}
                                        <span className="font-semibold tabular-nums">
                                            {formatPayCalcNumber(
                                                attendanceDisplayAllZero
                                                    ? 0
                                                    : attendanceBreakdown.payCalc.deductionDays
                                            )}
                                        </span>
                                    </li>
                                    <li>
                                        Salary period cap (for payout) = min(30, period days) ={" "}
                                        <span className="font-semibold tabular-nums">
                                            {formatPayCalcNumber(
                                                attendanceDisplayAllZero
                                                    ? 0
                                                    : attendanceBreakdown.payCalc.salaryPeriodCap
                                            )}
                                        </span>
                                    </li>
                                    <li>
                                        Pay days (before weekly-off rule) = salary cap − deduction ={" "}
                                        <span className="font-semibold tabular-nums">
                                            {formatPayCalcNumber(
                                                attendanceDisplayAllZero
                                                    ? 0
                                                    : attendanceBreakdown.payCalc.salaryPeriodCap
                                            )}
                                        </span>{" "}
                                        −{" "}
                                        <span className="font-semibold tabular-nums">
                                            {formatPayCalcNumber(
                                                attendanceDisplayAllZero
                                                    ? 0
                                                    : attendanceBreakdown.payCalc.deductionDays
                                            )}
                                        </span>{" "}
                                        ={" "}
                                        <span className="font-semibold tabular-nums">
                                            {formatPayCalcNumber(
                                                attendanceDisplayAllZero
                                                    ? 0
                                                    : attendanceBreakdown.payCalc.payDaysBase
                                            )}
                                        </span>
                                    </li>
                                    {(attendanceDisplayAllZero
                                        ? 0
                                        : Number(attendanceBreakdown.payCalc.sundaysUnpaidWholeWeekOff) ||
                                          0) > 0 && (
                                        <li>
                                            Weekly-off Sundays unpaid (no Mon–Sat punch that week) ={" "}
                                            <span className="font-semibold tabular-nums text-amber-800">
                                                {formatPayCalcNumber(
                                                    attendanceDisplayAllZero
                                                        ? 0
                                                        : attendanceBreakdown.payCalc
                                                              .sundaysUnpaidWholeWeekOff
                                                )}
                                            </span>
                                        </li>
                                    )}
                                    {(attendanceDisplayAllZero
                                        ? 0
                                        : Number(attendanceBreakdown.payCalc.sundayWorkCredits) ||
                                          0) > 0 && (
                                        <li>
                                            Sunday work (+1 full / +0.5 half-day) ={" "}
                                            <span className="font-semibold tabular-nums text-emerald-800">
                                                +{formatPayCalcNumber(
                                                    attendanceDisplayAllZero
                                                        ? 0
                                                        : attendanceBreakdown.payCalc
                                                              .sundayWorkCredits
                                                )}
                                            </span>
                                            {sundaysWorked.length > 0 && (
                                                <span className="text-slate-500">
                                                    {" "}
                                                    (
                                                    {sundaysWorked
                                                        .map((d) => formatDate(d))
                                                        .join(", ")}
                                                    )
                                                </span>
                                            )}
                                        </li>
                                    )}
                                    {(attendanceDisplayAllZero
                                        ? 0
                                        : Number(
                                              attendanceBreakdown.payCalc.holidayWorkCredits
                                          ) || 0) > 0 && (
                                        <li>
                                            Holiday work (+1 full / +0.5 half-day) ={" "}
                                            <span className="font-semibold tabular-nums text-emerald-800">
                                                +{formatPayCalcNumber(
                                                    attendanceDisplayAllZero
                                                        ? 0
                                                        : attendanceBreakdown.payCalc
                                                              .holidayWorkCredits
                                                )}
                                            </span>
                                            {holidaysWorked.length > 0 && (
                                                <span className="text-slate-500">
                                                    {" "}
                                                    (
                                                    {holidaysWorked
                                                        .map((d) => formatDate(d))
                                                        .join(", ")}
                                                    )
                                                </span>
                                            )}
                                        </li>
                                    )}
                                    {(attendanceDisplayAllZero
                                        ? 0
                                        : Number(
                                              attendanceBreakdown.payCalc
                                                  .offDayHalfDayDeduction
                                          ) || 0) > 0 && (
                                        <li>
                                            Half-day on Sunday/holiday (−0.5 each) ={" "}
                                            <span className="font-semibold tabular-nums text-amber-800">
                                                −{formatPayCalcNumber(
                                                    attendanceDisplayAllZero
                                                        ? 0
                                                        : attendanceBreakdown.payCalc
                                                              .offDayHalfDayDeduction
                                                )}
                                            </span>
                                            {attendanceBreakdown.payCalc.offDayHalfDayDates
                                                ?.length > 0 && (
                                                <span className="text-slate-500">
                                                    {" "}
                                                    (
                                                    {attendanceBreakdown.payCalc.offDayHalfDayDates
                                                        .map((d) => formatDate(d))
                                                        .join(", ")}
                                                    )
                                                </span>
                                            )}
                                        </li>
                                    )}
                                    {attendanceBreakdown.payCalc.calendarDays != null &&
                                        attendanceBreakdown.payCalc.creditedDays != null && (
                                        <li className="pt-1 border-t border-purple-200/80">
                                            Month days − days credited = absent, then pay days = 30 − absent.{" "}
                                            <span className="font-semibold tabular-nums">
                                                {formatPayCalcNumber(
                                                    attendanceDisplayAllZero
                                                        ? 0
                                                        : attendanceBreakdown.payCalc.calendarDays
                                                )}
                                            </span>
                                            {" − "}
                                            <span className="font-semibold tabular-nums">
                                                {formatPayCalcNumber(
                                                    attendanceDisplayAllZero
                                                        ? 0
                                                        : attendanceBreakdown.payCalc.creditedDays
                                                )}
                                            </span>
                                            {" = "}
                                            <span className="font-semibold tabular-nums">
                                                {formatPayCalcNumber(
                                                    attendanceDisplayAllZero
                                                        ? 0
                                                        : attendanceBreakdown.payCalc.absentDays
                                                )}
                                            </span>
                                            {". Pay days = 30 − "}
                                            <span className="font-semibold tabular-nums">
                                                {formatPayCalcNumber(
                                                    attendanceDisplayAllZero
                                                        ? 0
                                                        : attendanceBreakdown.payCalc.absentDays
                                                )}
                                            </span>
                                            {" = "}
                                            <span className="font-bold text-purple-800 tabular-nums">
                                                {formatPayCalcNumber(
                                                    attendanceDisplayAllZero
                                                        ? 0
                                                        : attendanceBreakdown.payDays
                                                )}
                                            </span>
                                            <span className="block text-[11px] text-slate-500 mt-0.5">
                                                Salary amount uses these pay days ÷ 30.
                                            </span>
                                        </li>
                                    )}
                                </ul>
                            </div>
                        )}
                        <dl className="grid grid-cols-1 gap-2 text-sm">
                            {(() => {
                                const c = attendanceBreakdown.cards;
                                if (c) {
                                    const z = (n) => (attendanceDisplayAllZero ? 0 : Number(n) || 0);
                                    const presentLikeAttendanceLog = z(c.present);
                                    const leaveDatesFromState =
                                        leaveDayDates.length > 0
                                            ? leaveDayDates
                                            : attendanceBreakdown.leaveDayDates || [];
                                    const leaveWorkedFromState =
                                        leavesWorked.length > 0
                                            ? leavesWorked
                                            : attendanceBreakdown.leavesWorkedDates || [];
                                    const leaveDatesDisplay = [
                                        ...new Set([
                                            ...leaveDatesFromState,
                                            ...leaveWorkedFromState,
                                        ]),
                                    ].sort();
                                    return (
                                        <>
                                            <div className="flex justify-between gap-2 py-1.5 border-b border-slate-100">
                                                <dt className="text-slate-600">
                                                    Present
                                                    <span className="block text-[11px] font-normal text-slate-500">
                                                        Same as Attendance card — full day punch = 1;
                                                        paid half-day work = 0.5
                                                    </span>
                                                </dt>
                                                <dd className="font-semibold text-green-600 tabular-nums">
                                                    {formatPayCalcNumber(presentLikeAttendanceLog)}
                                                </dd>
                                            </div>
                                            <div className="flex justify-between gap-2 py-1.5 border-b border-slate-100">
                                                <dt className="text-slate-600">
                                                    Absent
                                                    {Array.isArray(c.absent_dates) &&
                                                        c.absent_dates.length > 0 && (
                                                        <span className="block text-[11px] text-slate-400 leading-snug">
                                                            {c.absent_dates
                                                                .map((d) => formatDate(d))
                                                                .join(", ")}
                                                        </span>
                                                    )}
                                                </dt>
                                                <dd className="font-semibold text-orange-600 tabular-nums">
                                                    {z(c.absents)}
                                                </dd>
                                            </div>
                                            <div className="flex justify-between gap-2 py-1.5 border-b border-slate-100">
                                                <dt className="text-slate-600">
                                                    Leaves
                                                    <span className="block text-[11px] font-normal text-slate-500">
                                                        Full day = 1, paid half-day = 0.5
                                                    </span>
                                                    {leaveDatesDisplay.length > 0 && (
                                                        <span className="block text-[11px] text-slate-400 leading-snug">
                                                            {leaveDatesDisplay
                                                                .map((d) => formatDate(d))
                                                                .join(", ")}
                                                        </span>
                                                    )}
                                                </dt>
                                                <dd className="font-semibold text-blue-600 tabular-nums">
                                                    {formatPayCalcNumber(z(c.leaves))}
                                                </dd>
                                            </div>
                                            <div className="flex justify-between gap-2 py-1.5 border-b border-slate-100">
                                                <dt className="text-slate-600">Sundays</dt>
                                                <dd className="font-semibold text-purple-600 tabular-nums">
                                                    {z(c.sundays)}
                                                </dd>
                                            </div>
                                            {!attendanceDisplayAllZero &&
                                                Number(attendanceBreakdown.payCalc?.sundayWorkCredits) > 0 && (
                                                <div className="flex justify-between gap-2 py-1.5 border-b border-slate-100">
                                                    <dt className="text-slate-600">
                                                        Sunday work bonus
                                                        {sundaysWorked.length > 0 && (
                                                            <span className="block text-[11px] text-slate-400 leading-snug">
                                                                {sundaysWorked.map((d) => formatDate(d)).join(", ")}
                                                            </span>
                                                        )}
                                                    </dt>
                                                    <dd className="font-semibold text-emerald-600 tabular-nums shrink-0">
                                                        +{formatPayCalcNumber(attendanceBreakdown.payCalc.sundayWorkCredits)}
                                                    </dd>
                                                </div>
                                            )}
                                            <div className="flex justify-between gap-2 py-1.5 border-b border-slate-100">
                                                <dt className="text-slate-600">Holidays</dt>
                                                <dd className="font-semibold text-indigo-600 tabular-nums">
                                                    {z(c.holidays)}
                                                </dd>
                                            </div>
                                            {!attendanceDisplayAllZero &&
                                                Number(attendanceBreakdown.payCalc?.holidayWorkCredits) >
                                                    0 && (
                                                <div className="flex justify-between gap-2 py-1.5 border-b border-slate-100">
                                                    <dt className="text-slate-600">
                                                        Holiday work bonus
                                                        {(holidaysWorked.length > 0
                                                            ? holidaysWorked
                                                            : attendanceBreakdown.holidaysWorkedDates ||
                                                              []
                                                        ).length > 0 && (
                                                            <span className="block text-[11px] text-slate-400 leading-snug">
                                                                {(holidaysWorked.length > 0
                                                                    ? holidaysWorked
                                                                    : attendanceBreakdown.holidaysWorkedDates ||
                                                                      []
                                                                )
                                                                    .map((d) => formatDate(d))
                                                                    .join(", ")}
                                                            </span>
                                                        )}
                                                    </dt>
                                                    <dd className="font-semibold text-emerald-600 tabular-nums shrink-0">
                                                        +{formatPayCalcNumber(
                                                            attendanceBreakdown.payCalc.holidayWorkCredits
                                                        )}
                                                    </dd>
                                                </div>
                                            )}
                                            <div className="flex justify-between gap-2 py-1.5 border-b border-slate-100">
                                                <dt className="text-slate-600">Half-Days</dt>
                                                <dd className="font-semibold text-yellow-500 tabular-nums">
                                                    {attendanceDisplayAllZero
                                                        ? 0
                                                        : attendanceBreakdown.cards
                                                        ? attendanceBreakdown.cards.halfDays
                                                        : attendanceBreakdown.halfDay}
                                                </dd>
                                            </div>
                                            <div className="flex justify-between gap-2 py-1.5 border-b border-slate-100">
                                                <dt className="text-slate-600">
                                                    <span className="text-xs block">Unpaid Full Days</span>
                                                    <span className="text-[11px] text-slate-500">(unpaid leave)</span>
                                                </dt>
                                                <dd className="font-semibold text-red-700 tabular-nums font-bold">
                                                    {attendanceDisplayAllZero
                                                        ? 0
                                                        : attendanceBreakdown.unpaidLeave}
                                                </dd>
                                            </div>
                                            <div className="flex justify-between gap-2 pt-2 items-baseline">
                                                <dt className="text-slate-800 font-medium">Pay days (for salary)</dt>
                                                <dd className="text-lg font-bold text-purple-700 tabular-nums">
                                                    {Number.isFinite(attendanceBreakdown.payDays)
                                                        ? attendanceDisplayAllZero
                                                            ? 0
                                                            : attendanceBreakdown.payDays % 1 === 0
                                                              ? attendanceBreakdown.payDays
                                                              : attendanceBreakdown.payDays.toFixed(1)
                                                        : "—"}
                                                </dd>
                                            </div>
                                        </>
                                    );
                                }
                                const v = payrollAttendanceFallbackRows(attendanceBreakdown);
                                const fz = (n) => (attendanceDisplayAllZero ? 0 : Number(n) || 0);
                                return (
                                    <>
                                        <div className="flex justify-between gap-2 py-1.5 border-b border-slate-100">
                                            <dt className="text-slate-600">
                                                Full day present
                                                <span className="block text-[11px] font-normal text-slate-500">
                                                    Incl. 0.5 per paid half-day (attendance card)
                                                </span>
                                            </dt>
                                            <dd className="font-semibold text-emerald-700 tabular-nums">
                                                {formatPayCalcNumber(fz(v.fullDayPresent))}
                                            </dd>
                                        </div>
                                        <div className="flex justify-between gap-2 py-1.5 border-b border-slate-100">
                                            <dt className="text-slate-600">Half days</dt>
                                            <dd className="font-semibold text-amber-700 tabular-nums">
                                                {fz(v.halfDays)}
                                            </dd>
                                        </div>
                                        <div className="flex justify-between gap-2 py-1.5 border-b border-slate-100">
                                            <dt className="text-slate-600">
                                                <span className="text-xs block">Unpaid Full Days</span>
                                                <span className="text-[11px] text-slate-500">(unpaid leave)</span>
                                            </dt>
                                            <dd className="font-semibold text-red-700 tabular-nums font-bold">
                                                {fz(attendanceBreakdown.unpaidLeave)}
                                            </dd>
                                        </div>
                                        <div className="flex justify-between gap-2 py-1.5 border-b border-slate-100">
                                            <dt className="text-slate-600 leading-snug">
                                                Sunday weekly off (no punch; Sat is working)
                                            </dt>
                                            <dd className="font-semibold text-violet-700 tabular-nums shrink-0">
                                                {fz(v.sundayOff)}
                                            </dd>
                                        </div>
                                        <div className="flex justify-between gap-2 py-1.5 border-b border-slate-100">
                                            <dt className="text-slate-600">Holidays</dt>
                                            <dd className="font-semibold text-sky-700 tabular-nums">
                                                {fz(v.holidayN)}
                                            </dd>
                                        </div>
                                        <div className="flex justify-between gap-2 py-1.5 border-b border-slate-100">
                                            <dt className="text-slate-600">Paid leave (approved)</dt>
                                            <dd className="font-semibold text-blue-700 tabular-nums">
                                                {fz(v.paidLeaveN)}
                                            </dd>
                                        </div>
                                        <div className="flex justify-between gap-2 pt-2 items-baseline">
                                            <dt className="text-slate-800 font-medium">Pay days (for salary)</dt>
                                            <dd className="text-lg font-bold text-purple-700 tabular-nums">
                                                {Number.isFinite(attendanceBreakdown.payDays)
                                                    ? attendanceDisplayAllZero
                                                        ? 0
                                                        : attendanceBreakdown.payDays % 1 === 0
                                                          ? attendanceBreakdown.payDays
                                                          : attendanceBreakdown.payDays.toFixed(1)
                                                    : "—"}
                                            </dd>
                                        </div>
                                    </>
                                );
                            })()}
                        </dl>
                    </div>
                )}
                </div>

                {/* Calculation Preview */}
                <div className="lg:col-span-2 space-y-6">
                    {calculation ? (
                        <>
                            {/* Summary Card */}
                            <div className="bg-white rounded-lg shadow-md p-6 border-l-4 border-purple-600">
                                <div className="flex justify-between items-center">
                                    <div>
                                        <p className="text-sm text-gray-500 font-medium uppercase tracking-wide">Net Pay</p>
                                        <h3 className="text-3xl font-bold text-gray-900">{formatCurrency(calculation.netSalary)}</h3>
                                        <span className={`inline-block px-2 py-0.5 mt-2 rounded-full text-xs font-semibold 
                                            ${formData.status === 'paid' ? 'bg-green-100 text-green-800' :
                                                formData.status === 'approved' ? 'bg-blue-100 text-blue-800' :
                                                    'bg-yellow-100 text-yellow-800'}`}>
                                            {formData.status.toUpperCase()}
                                        </span>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-sm text-gray-600">Gross Earnings: <span className="font-semibold text-green-600">{formatCurrency(calculation.totalEarnings)}</span></p>
                                        <p className="text-sm text-gray-600">Total Deductions: <span className="font-semibold text-red-600">{formatCurrency(calculation.totalDeductions)}</span></p>
                                    </div>
                                </div>
                            </div>

                            {payslipPreviewHtml ? (
                                <div className="bg-slate-100 rounded-lg p-4 border border-slate-200">
                                    <p className="text-sm font-semibold text-slate-700 mb-3">
                                        Payslip preview — same layout as downloaded PDF
                                    </p>
                                    <div className="rounded-lg overflow-auto max-h-[min(88vh,1200px)] bg-white shadow-inner border border-slate-300">
                                        <iframe
                                            title="Salary payslip preview"
                                            className="w-full min-h-[880px] border-0 block"
                                            srcDoc={payslipPreviewHtml}
                                        />
                                    </div>
                                </div>
                            ) : null}

                            {/* Detailed Breakdown */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="bg-green-50 rounded-lg p-5 shadow-sm">
                                    <h4 className="font-semibold text-green-800 mb-3 flex items-center">
                                        <Calculator className="w-4 h-4 mr-2" /> Earnings
                                    </h4>
                                    <div className="space-y-2 text-sm">
                                        <div className="flex justify-between"><span>Basic Salary</span> <span>{formatCurrency(calculation.basicSalary)}</span></div>
                                        <div className="flex justify-between"><span>HRA</span> <span>{formatCurrency(calculation.hra)}</span></div>
                                        <div className="flex justify-between"><span>Transport Allowance</span> <span>{formatCurrency(calculation.transportAllowance)}</span></div>
                                        <div className="flex justify-between"><span>Medical Allowance</span> <span>{formatCurrency(calculation.medicalAllowance)}</span></div>
                                        <div className="flex justify-between"><span>Special Allowance</span> <span>{formatCurrency(calculation.specialAllowance)}</span></div>
                                        <div className="flex justify-between"><span>Bonus</span> <span>{formatCurrency(calculation.bonus)}</span></div>
                                        {Number(calculation.overtimeAmount) > 0 ? (
                                            <div className="flex justify-between">
                                                <span>
                                                    Overtime (
                                                    {formatPayCalcNumber(
                                                        calculation.overtimeHours ??
                                                            formData.overtime_hours,
                                                    )}{" "}
                                                    hrs)
                                                </span>
                                                <span>{formatCurrency(calculation.overtimeAmount)}</span>
                                            </div>
                                        ) : null}
                                        <div className="border-t border-green-200 mt-2 pt-2 flex justify-between font-bold text-green-900">
                                            <span>Total</span> <span>{formatCurrency(calculation.totalEarnings)}</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="bg-red-50 rounded-lg p-5 shadow-sm">
                                    <h4 className="font-semibold text-red-800 mb-3 flex items-center">
                                        <Calculator className="w-4 h-4 mr-2" /> Deductions
                                    </h4>
                                    <div className="space-y-2 text-sm">
                                        {(calculation.structureDeductions || []).map((d, i) => (
                                            <div key={`s-${i}`} className="flex justify-between">
                                                <span>{d.deduction_name}</span>
                                                <span>{formatCurrency(d.calculatedAmount)}</span>
                                            </div>
                                        ))}
                                        {calculation.processedDeductions.filter(
                                            (d) => Number(d.calculatedAmount) > 0 &&
                                                  !d.deduction_code?.includes('UNPAID_LEAVE') &&
                                                  !d.deduction_name?.toLowerCase().includes('unpaid leave')
                                        ).length > 0
                                            ? calculation.processedDeductions
                                                  .filter((d) => Number(d.calculatedAmount) > 0 &&
                                                          !d.deduction_code?.includes('UNPAID_LEAVE') &&
                                                          !d.deduction_name?.toLowerCase().includes('unpaid leave'))
                                                  .map((d, i) => (
                                                      <div key={i} className="flex justify-between">
                                                          <span>{d.deduction_name}</span>
                                                          <span>{formatCurrency(d.calculatedAmount)}</span>
                                                      </div>
                                                  ))
                                            : null}
                                        <div className="border-t border-red-200 mt-2 pt-2 flex justify-between font-bold text-red-900">
                                            <span>Total</span> <span>{formatCurrency(calculation.totalDeductions)}</span>
                                        </div>
                                    </div>
                                </div>

                                {/* Unpaid Leaves Section */}
                                {calculation.processedDeductions.filter(
                                    (d) => d.deduction_code?.includes('UNPAID_LEAVE') ||
                                           d.deduction_name?.toLowerCase().includes('unpaid leave')
                                ).length > 0 && (
                                    <div className="bg-orange-50 rounded-lg p-5 shadow-sm">
                                        <h4 className="font-semibold text-orange-800 mb-3 flex items-center">
                                            <Calculator className="w-4 h-4 mr-2" /> Unpaid Leaves
                                        </h4>
                                        <div className="space-y-2 text-sm">
                                            {calculation.processedDeductions
                                                .filter((d) => d.deduction_code?.includes('UNPAID_LEAVE') ||
                                                               d.deduction_name?.toLowerCase().includes('unpaid leave'))
                                                .map((d, i) => (
                                                    <div key={`unpaid-${i}`} className="flex justify-between">
                                                        <span>{d.deduction_name}</span>
                                                        <span>{formatCurrency(d.calculatedAmount)}</span>
                                                    </div>
                                                ))}
                                            <div className="border-t border-orange-200 mt-2 pt-2 flex justify-between font-bold text-orange-900">
                                                <span>Subtotal</span>
                                                <span>
                                                    {formatCurrency(
                                                        calculation.processedDeductions
                                                            .filter((d) => d.deduction_code?.includes('UNPAID_LEAVE') ||
                                                                           d.deduction_name?.toLowerCase().includes('unpaid leave'))
                                                            .reduce((sum, d) => sum + (Number(d.calculatedAmount) || 0), 0)
                                                    )}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>

                            <div className="flex justify-end gap-3 pt-4 flex-wrap">
                                <button
                                    type="button"
                                    onClick={handleDownloadSalary}
                                    disabled={downloadingPdf}
                                    className={`flex items-center px-6 py-3 bg-white border-2 border-purple-600 text-purple-700 rounded-lg hover:bg-purple-50 shadow transition-all ${downloadingPdf ? "opacity-70 cursor-wait" : ""}`}
                                >
                                    {downloadingPdf ? (
                                        <>Preparing…</>
                                    ) : (
                                        <>
                                            <Download className="w-5 h-5 mr-2" />
                                            Download Salary
                                        </>
                                    )}
                                </button>
                                {isLocked ? (
                                    <div className="flex items-center gap-2 px-6 py-3 bg-gray-100 text-gray-500 rounded-lg border border-gray-300 text-sm font-medium cursor-not-allowed select-none">
                                        <Lock className="w-4 h-4" />
                                        Record Locked
                                    </div>
                                ) : isAfterEditDeadline ? (
                                    <div className="flex items-center gap-2 px-6 py-3 bg-red-50 text-red-500 rounded-lg border border-red-300 text-sm font-medium cursor-not-allowed select-none">
                                        <Lock className="w-4 h-4" />
                                        Edit Deadline Passed (10th of following month)
                                    </div>
                                ) : (
                                    <button
                                        onClick={handleSave}
                                        disabled={loading}
                                        className={`flex items-center px-6 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 shadow-lg transition-all ${loading ? 'opacity-70 cursor-wait' : ''}`}
                                    >
                                        {loading ? (
                                            <>Processing...</>
                                        ) : (
                                            <>
                                                <Save className="w-5 h-5 mr-2" />
                                                Save Record
                                            </>
                                        )}
                                    </button>
                                )}
                            </div>
                        </>
                    ) : (
                        <div className="flex flex-col items-center justify-center h-64 bg-gray-50 rounded-lg border-2 border-dashed border-gray-200 text-gray-400">
                            <Calculator className="w-12 h-12 mb-2 opacity-20" />
                            <p>Select an employee to generate salary</p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default GenerateSalaryPage;
