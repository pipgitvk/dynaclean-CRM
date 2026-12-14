// app/empcrm/user-dashboard/attendance/page.jsx
"use client";

import TypeableDateFilterInput from "@/components/ui/TypeableDateFilterInput";
import { formatCrmDateOnly } from "@/lib/crmDateFormat";
import { useState, useEffect, useMemo, useCallback } from "react";
import dayjs from "dayjs";
import toast from "react-hot-toast";
import { Sun, BadgeCheck, AlertTriangle } from "lucide-react";
import {
  DEFAULT_ATTENDANCE_RULES,
  getCheckinStatus as checkinStatusFromRules,
  getCheckoutStatus as checkoutStatusFromRules,
  getBreakStatus as breakStatusFromRules,
  isHalfDayByRules,
  classifyAttendanceDay,
} from "@/lib/attendanceRulesEngine";
import {
  rowHasMeaningfulCheckinOrCheckout,
  isMeaningfulAttendancePunch,
} from "@/lib/attendanceMeaningfulPunch";
import { formatAttendanceTimeForDisplay as formatTime } from "@/lib/istDateTime";
import { getAttendanceRegularizationAttachmentHref } from "@/lib/attendanceRegularizationAttachmentHref";
import AttendanceRegularizeModal from "@/app/user-dashboard/attendance/AttendanceRegularizeModal";
import AttendanceDualSourceTimeCell from "@/components/AttendanceDualSourceTimeCell";
import {
  AUTO_CHECKOUT_ATTENDANCE_ADDRESS,
  isAutomaticCheckoutAddress,
} from "@/lib/attendanceAutoCheckoutConstants";
import {
  countsHalfDayInSummaryForPresent,
  formatPresentSummaryCount,
  isPayrollHalfDayFromUnapprovedAutoCheckout,
  presentCreditForPresentRow,
  isUnapprovedAutomaticCheckoutLog,
} from "@/lib/attendanceLogForPayroll";
import {
  attendanceDateKey as attendanceDateYmd,
  leaveDateRangeKeys,
} from "@/lib/leaveDateRange";
import { attendanceRowsForSessionUser } from "@/lib/attendanceSessionUserFilter";

const AUTO_CHECKOUT_WARNING_TITLE =
  "No manual check-out — automatic check-out at 9:00 PM only.";

function getDefaultAttendanceMonthRange() {
  const today = dayjs();
  return {
    from: today.startOf("month").format("YYYY-MM-DD"),
    to: today.format("YYYY-MM-DD"),
  };
}

function halfDayLeaveBadge(log) {
  if (log?.approvedHalfDay) return log.approvedHalfDay;
  if (log?.is_half_day == 1) {
    return { half_day_type: log.half_day_type };
  }
  return null;
}

function rowShowsAttendanceLogColumns(log) {
  if (log?.type === "present") return true;
  return (
    log?.has_punch_on_leave == 1 &&
    rowHasMeaningfulCheckinOrCheckout(log)
  );
}

function checkoutLogLineExtra(timeStr, log) {
  if (!isAutomaticCheckoutAddress(log.checkout_address)) return timeStr;
  return (
    <span
      className="inline-flex items-center gap-1 text-red-600 font-bold"
      title={AUTO_CHECKOUT_WARNING_TITLE}
    >
      <AlertTriangle
        className="w-3.5 h-3.5 shrink-0"
        aria-label="Automatic checkout warning"
      />
      <span>{timeStr}</span>
      <span className="text-xs sm:text-sm font-bold">
        {AUTO_CHECKOUT_ATTENDANCE_ADDRESS}
      </span>
    </span>
  );
}

function CheckoutTimeDisplay({ log }) {
  const time = formatTime(log.checkout_time);
  if (!isAutomaticCheckoutAddress(log.checkout_address)) return time;
  const pending =
    String(log.auto_checkout_approval_status || "").toLowerCase() !==
    "approved";
  return (
    <span className="inline-flex flex-col items-end gap-0.5">
      <span
        className="inline-flex items-center gap-1 text-red-600 font-bold"
        title={AUTO_CHECKOUT_WARNING_TITLE}
      >
        <AlertTriangle
          className="w-4 h-4 shrink-0"
          aria-label="Automatic checkout warning"
        />
        <span>{time}</span>
        <span className="text-xs sm:text-sm">
          {AUTO_CHECKOUT_ATTENDANCE_ADDRESS}
        </span>
      </span>
      {pending && (
        <span className="text-[10px] font-medium text-orange-700">
          Half-day until admin approval
        </span>
      )}
    </span>
  );
}

function statusBadgeClass(status) {
  const s = String(status || "").toLowerCase();
  if (s === "pending") return "bg-amber-100 text-amber-900 border border-amber-200";
  if (s === "approved") return "bg-green-100 text-green-900 border border-green-200";
  if (s === "rejected") return "bg-red-50 text-red-800 border border-red-200";
  return "bg-gray-100 text-gray-800 border border-gray-200";
}

function RegStatusBadge({ status, acknowledgedAt }) {
  const cls = statusBadgeClass(status);
  const display = status || "—";
  const statusEl = (
    <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium capitalize ${cls}`}>
      {display}
    </span>
  );
  if (!acknowledgedAt) return statusEl;
  return (
    <div className="flex flex-col gap-1 items-start">
      {statusEl}
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-indigo-100 text-indigo-700 border border-indigo-200">
        <BadgeCheck className="w-3 h-3" />
        Acknowledged
      </span>
    </div>
  );
}

const AttendancePage = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fromDate, setFromDate] = useState(
    () => getDefaultAttendanceMonthRange().from,
  );
  const [toDate, setToDate] = useState(
    () => getDefaultAttendanceMonthRange().to,
  );
  const [filterStatus, setFilterStatus] = useState("all");
  const [holidays, setHolidays] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [isHolidayModalOpen, setHolidayModalOpen] = useState(false);
  const [rules, setRules] = useState(DEFAULT_ATTENDANCE_RULES);
  const [myRegRequests, setMyRegRequests] = useState([]);
  const [regModalOpen, setRegModalOpen] = useState(false);
  const [regModalLog, setRegModalLog] = useState(null);
  const [regModalDateKey, setRegModalDateKey] = useState("");
  const [showRemarksModal, setShowRemarksModal] = useState(false);
  const [selectedRemarks, setSelectedRemarks] = useState("");
  const [reportingManager, setReportingManager] = useState(null);

  // Edit pending regularization request
  const [editRegModal, setEditRegModal] = useState(false);
  const [editRegRequest, setEditRegRequest] = useState(null); // the pending request row
  const [editCheckin, setEditCheckin] = useState("");
  const [editCheckout, setEditCheckout] = useState("");
  const [editReason, setEditReason] = useState("");
  const [editFile, setEditFile] = useState(null);
  const [editFileKey, setEditFileKey] = useState(0);
  const [editSaving, setEditSaving] = useState(false);

  const fetchAttendance = async () => {
    setLoading(true);
    try {
      const [response, rulesRes] = await Promise.all([
        fetch("/api/empcrm/attendance/fetch"),
        fetch("/api/empcrm/attendance-rules"),
      ]);

      if (!response.ok) {
        const errorData = await response
          .json()
          .catch(() => ({ message: "Unknown error" }));
        throw new Error(
          errorData.message || "Failed to fetch attendance logs."
        );
      }

      const data = await response.json();
      setLogs(attendanceRowsForSessionUser(data.attendance, data.username));
      setHolidays(data.holidays || []);
      setLeaves(data.leaves || []);

      if (rulesRes.ok) {
        const rulesData = await rulesRes.json().catch(() => ({}));
        if (rulesData.rules) setRules(rulesData.rules);
      }
    } catch (err) {
      toast.error(err.message);
      setLogs([]);
      setHolidays([]);
      setLeaves([]);
    } finally {
      setLoading(false);
    }
  };

  const refreshRegularization = useCallback(async () => {
    try {
      const res = await fetch("/api/attendance/regularization?scope=mine");
      if (res.ok) {
        const d = await res.json().catch(() => ({}));
        if (d.success) setMyRegRequests(d.requests || []);
      }
    } catch {
      /* optional */
    }
  }, []);

  useEffect(() => {
    fetchAttendance();
  }, []);

  useEffect(() => {
    if (!loading) refreshRegularization();
  }, [loading, refreshRegularization]);

  useEffect(() => {
    fetchReportingManager();
  }, []);

  const logDateKeyForReg = (log) =>
    log?.date ? new Date(log.date).toLocaleDateString("en-CA") : "";

  const rowNeedsRegularization = (log) => {
    // If there's an approved unpaid leave on this date, don't show regularize button
    const dateKey = new Date(log.date).toLocaleDateString("en-CA");
    const leaveOnDate = leaveMap.get(dateKey);
    if (leaveOnDate && leaveOnDate.leave_type === "unpaid") {
      return false;
    }
    
    // Only "present" type logs can be regularized
    if (log.type !== "present") return false;
    // 9 PM system auto check-out: use admin approval flow, not regularization
    if (isUnapprovedAutomaticCheckoutLog(log)) return false;
    const checkinOk = getCheckinStatus(log.checkin_time, log) === "onTime";
    const checkoutOk = getCheckoutStatus(log.checkout_time, log) === "onTime";
    return !checkinOk || !checkoutOk;
  };

  const pendingRegByDate = useMemo(() => {
    const m = new Map();
    for (const r of myRegRequests) {
      if (r.status !== "pending") continue;
      let k = r.log_date;
      if (k == null) continue;
      if (typeof k === "string") k = k.slice(0, 10);
      else if (k instanceof Date) k = k.toISOString().slice(0, 10);
      else k = String(k).slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(k)) m.set(k, r);
    }
    return m;
  }, [myRegRequests]);

  const rejectedRegByDate = useMemo(() => {
    const m = new Map();
    for (const r of myRegRequests) {
      if (r.status !== "rejected") continue;
      let k = r.log_date;
      if (k == null) continue;
      if (typeof k === "string") k = k.slice(0, 10);
      else if (k instanceof Date) k = k.toISOString().slice(0, 10);
      else k = String(k).slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(k)) m.set(k, r);
    }
    return m;
  }, [myRegRequests]);

  const approvedRegByDate = useMemo(() => {
    const m = new Map();
    for (const r of myRegRequests) {
      if (r.status !== "approved") continue;
      let k = r.log_date;
      if (k == null) continue;
      if (typeof k === "string") k = k.slice(0, 10);
      else if (k instanceof Date) k = k.toISOString().slice(0, 10);
      else k = String(k).slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(k)) m.set(k, r);
    }
    return m;
  }, [myRegRequests]);

  const openRegularizeModal = (log) => {
    setRegModalLog(log);
    setRegModalDateKey(logDateKeyForReg(log));
    setRegModalOpen(true);
  };

  const showRejectionRemarks = (remarks) => {
    setSelectedRemarks(remarks);
    setShowRemarksModal(true);
  };

  const showRemarks = (remarks) => {
    setSelectedRemarks(remarks);
    setShowRemarksModal(true);
  };

  const showApprovalRemarks = (remarks) => {
    setSelectedRemarks(remarks);
    setShowRemarksModal(true);
  };

  const openEditRegModal = (pendingReq) => {
    setEditRegRequest(pendingReq);
    // pre-fill with the current proposed times
    setEditCheckin(
      pendingReq.proposed_checkin_time
        ? String(pendingReq.proposed_checkin_time).trim().replace(" ", "T").slice(0, 16)
        : ""
    );
    setEditCheckout(
      pendingReq.proposed_checkout_time
        ? String(pendingReq.proposed_checkout_time).trim().replace(" ", "T").slice(0, 16)
        : ""
    );
    setEditReason(pendingReq.reason || "");
    setEditFile(null);
    setEditFileKey((k) => k + 1);
    setEditRegModal(true);
  };

  const submitEditReg = async (e) => {
    e.preventDefault();
    if (!editReason.trim()) {
      toast.error("Reason is required.");
      return;
    }
    const hasExistingAttachment = editRegRequest?.attachment_url;
    if (!editFile && !hasExistingAttachment) {
      toast.error("Please attach screenshot with date/time.");
      return;
    }
    setEditSaving(true);
    try {
      const toMysql = (v) => {
        if (!v) return null;
        const t = String(v).trim();
        return t.includes("T") ? `${t.replace("T", " ")}:00` : `${t}:00`;
      };
      const fd = new FormData();
      fd.append("id", editRegRequest.id);
      fd.append("checkin_time", toMysql(editCheckin) ?? "");
      fd.append("checkout_time", toMysql(editCheckout) ?? "");
      fd.append("reason", editReason.trim());
      if (editFile) {
        fd.append("attachment", editFile);
      }
      const res = await fetch("/api/attendance/regularization", {
        method: "PUT",
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Update failed.");
      toast.success(data.message || "Request updated.");
      setEditRegModal(false);
      setEditRegRequest(null);
      refreshRegularization();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setEditSaving(false);
    }
  };

  const fetchReportingManager = async () => {
    try {
      const res = await fetch("/api/user/reporting-manager");
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setReportingManager(data.reportingManager);
        }
      }
    } catch (error) {
      console.error("Error fetching reporting manager:", error);
    }
  };

  const openHolidayModal = async () => {
    try {
      const res = await fetch("/api/holidays");
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.message || "Failed to load holidays");
      }
      const data = await res.json();
      setHolidays(data.holidays || []);
      setHolidayModalOpen(true);
    } catch (e) {
      toast.error(e.message);
    }
  };

  const rulesForLog = (log) => log?.evaluationRules || rules;

  const getCheckinStatus = (logTime, log) =>
    checkinStatusFromRules(logTime, log ? rulesForLog(log) : rules);

  const getCheckoutStatus = (logTime, log) =>
    checkoutStatusFromRules(logTime, log ? rulesForLog(log) : rules);

  const getBreakStatus = (startTime, endTime, breakType, log) =>
    breakStatusFromRules(
      startTime,
      endTime,
      breakType,
      log ? rulesForLog(log) : rules,
    );

  const isHalfDay = (log) => isHalfDayByRules(log, rulesForLog(log));

  const handleShowAll = () => {
    setFilterStatus("all");
    const { from, to } = getDefaultAttendanceMonthRange();
    setFromDate(from);
    setToDate(to);
  };

  // Helper: derive half_day_type from start_time / end_time using standard lunch break (13:00).
  // Used when DB-stored half_day_type is missing/null.
  const deriveHalfDayType = (startTime, endTime) => {
    const toMin = (t) => {
      if (!t) return null;
      const s = String(t).trim();
      const m = s.match(/^(\d{1,2}):(\d{2})/);
      if (!m) return null;
      return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
    };
    const LUNCH_MIN = 13 * 60; // 13:00 = standard lunch reference
    const startMin = toMin(startTime);
    const endMin = toMin(endTime);
    if (startMin !== null) return startMin >= LUNCH_MIN ? "2nd_half" : "1st_half";
    if (endMin !== null) return endMin <= LUNCH_MIN ? "1st_half" : "2nd_half";
    return null;
  };

  // Generate a list of all dates from the first log to the current date (or date range if specified)
  const allDates = [];

  const endDay = toDate ? dayjs(toDate, "YYYY-MM-DD", true) : dayjs();
  let startDay;
  if (fromDate) {
    startDay = dayjs(fromDate, "YYYY-MM-DD", true);
  } else if (logs.length > 0) {
    startDay = dayjs(attendanceDateYmd(logs[logs.length - 1].date));
  } else {
    startDay = endDay.subtract(30, "day");
  }
  if (!startDay.isValid()) startDay = endDay.subtract(30, "day");

  const dateMap = new Map();
  for (const log of logs) {
    const key = attendanceDateYmd(log.date);
    if (!key) continue;
    const prev = dateMap.get(key);
    if (!prev) {
      dateMap.set(key, log);
      continue;
    }
    const prevHasCrm =
      isMeaningfulAttendancePunch(prev.crm_checkin_time) ||
      isMeaningfulAttendancePunch(prev.crm_checkout_time);
    const nextHasCrm =
      isMeaningfulAttendancePunch(log.crm_checkin_time) ||
      isMeaningfulAttendancePunch(log.crm_checkout_time);
    if (nextHasCrm && !prevHasCrm) {
      dateMap.set(key, log);
    } else if (
      rowHasMeaningfulCheckinOrCheckout(log) &&
      !rowHasMeaningfulCheckinOrCheckout(prev) &&
      !prevHasCrm
    ) {
      dateMap.set(key, log);
    }
  }

  // Create a map of holiday dates for quick lookup
  const holidayMap = new Map(
    holidays.map((h) => [attendanceDateYmd(h.holiday_date), h])
  );

  // Create a map of leave dates for quick lookup
  const leaveMap = new Map();
  leaves.forEach((leave) => {
    for (const dateString of leaveDateRangeKeys(
      leave.from_date,
      leave.to_date,
    )) {
      leaveMap.set(dateString, leave);
    }
  });

  // Create a separate map of APPROVED half-day leaves for attendance page display
  // Key: "yyyy-mm-dd" | Value: { is_half_day, half_day_type, leave_type, reason }
  const halfDayLeaveMap = new Map();
  leaves
    .filter(leave => leave.is_half_day == 1 || leave.leave_type === 'half-day')
    .forEach((leave) => {
      const derived = deriveHalfDayType(leave.start_time, leave.end_time);
      for (const dateString of leaveDateRangeKeys(
        leave.from_date,
        leave.to_date,
      )) {
        halfDayLeaveMap.set(dateString, {
          is_half_day: leave.is_half_day,
          half_day_type: leave.half_day_type || derived,
          leave_type: leave.leave_type,
          reason: leave.reason,
        });
      }
    });

  // Create a map of paid leaves (both full-day and half-day) — overrides timing when approved
  const paidLeaveMap = new Map();
  leaves
    .filter(leave => leave.leave_type === 'paid')
    .forEach((leave) => {
      for (const dateString of leaveDateRangeKeys(
        leave.from_date,
        leave.to_date,
      )) {
        paidLeaveMap.set(dateString, leave);
      }
    });

  for (
    let cur = startDay;
    cur.isBefore(endDay) || cur.isSame(endDay, "day");
    cur = cur.add(1, "day")
  ) {
    const dateString = cur.format("YYYY-MM-DD");
    const existingLog = dateMap.get(dateString);
    const isWeekend = cur.day() === 0; // Sunday
    const isHoliday = holidayMap.has(dateString);
    const isOnLeave = leaveMap.has(dateString);
    const approvedHalfDay = halfDayLeaveMap.get(dateString) || null;
    const approvedPaidLeave = paidLeaveMap.get(dateString) || null;

    const hasRealPunch =
      existingLog && rowHasMeaningfulCheckinOrCheckout(existingLog);

    if (approvedPaidLeave) {
      // Priority 1: Approved paid leave.
      // If attendance logs exist for this date, treat as HALF-DAY leave on top of worked hours.
      // If no attendance logs → FULL day leave.
      const leaveIsHalfDay = approvedPaidLeave.is_half_day == 1 || approvedPaidLeave.leave_type === 'half-day';
      const treatAsHalfDay = hasRealPunch || leaveIsHalfDay;
      const derivedType = deriveHalfDayType(approvedPaidLeave.start_time, approvedPaidLeave.end_time);
      const finalHalfType = approvedPaidLeave.half_day_type || derivedType || (hasRealPunch ? "1st_half" : "1st_half");
      const halfDayMeta = treatAsHalfDay
        ? {
            half_day_type: finalHalfType,
            leave_type: "paid",
            reason: approvedPaidLeave.reason,
          }
        : null;

      if (hasRealPunch) {
        allDates.push({
          ...existingLog,
          date: dateString,
          type: "present",
          workedSunday: isWeekend,
          approvedHalfDay: halfDayMeta,
          leaveType: "Paid",
          leaveReason: approvedPaidLeave.reason || null,
          is_half_day: treatAsHalfDay ? 1 : 0,
          half_day_type: treatAsHalfDay ? finalHalfType : null,
          has_punch_on_leave: 1,
          isSunday: isWeekend,
        });
      } else {
        allDates.push({
          date: dateString,
          type: "paidleave",
          leaveType: "Paid",
          leaveReason: approvedPaidLeave.reason || null,
          is_half_day: treatAsHalfDay ? 1 : 0,
          half_day_type: treatAsHalfDay ? finalHalfType : null,
          has_punch_on_leave: 0,
          missing_work_half_unpaid: treatAsHalfDay ? 1 : 0,
          isSunday: isWeekend,
          approvedHalfDay: halfDayMeta,
        });
      }
    } else if (hasRealPunch) {
      allDates.push({ ...existingLog, type: "present", workedSunday: isWeekend, approvedHalfDay });
    } else {
      const base = existingLog ? { ...existingLog } : {};
      if (isOnLeave) {
        const leaveInfo = leaveMap.get(dateString);
        const isUnpaid = leaveInfo?.leave_type === "unpaid";
        // No attendance logs → treat leave exactly as stored.
        // If logs existed, we'd be in hasRealPunch branch above.
        const leaveIsHalfDay = leaveInfo?.is_half_day == 1 || leaveInfo?.leave_type === 'half-day';
        const derivedType = deriveHalfDayType(leaveInfo?.start_time, leaveInfo?.end_time);
        const finalHalfType = leaveInfo?.half_day_type || derivedType;
        allDates.push({
          ...base,
          date: dateString,
          type: isUnpaid ? "absent" : "leave",
          leaveType: leaveInfo?.leave_type || "Leave",
          leaveReason: leaveInfo?.reason || null,
          is_half_day: leaveIsHalfDay ? 1 : 0,
          half_day_type: leaveIsHalfDay ? finalHalfType : null,
          has_punch_on_leave: 0,
          isSunday: isWeekend,
        });
      } else if (isWeekend) {
        allDates.push({
          ...base,
          date: dateString,
          type: "sunday",
          holidayTitle: "Sunday",
          holidayDescription: null,
        });
      } else if (isHoliday) {
        const holidayInfo = holidayMap.get(dateString);
        allDates.push({
          ...base,
          date: dateString,
          type: "holiday",
          holidayTitle: holidayInfo?.title || "Holiday",
          holidayDescription: holidayInfo?.description || null,
        });
      } else {
        allDates.push({ ...base, date: dateString, type: "absent" });
      }
    }
  }
  allDates.reverse();

  // Calculate summary statistics
  const { summary, dayKindByDateKey } = (() => {
    const acc = { present: 0, absents: 0, leaves: 0, holidays: 0, sundays: 0, halfDays: 0, paidHalfDays: 0, lateDays: 0 };
    const map = new Map();
    let graceHalfDaysUsed = 0;
    for (let i = allDates.length - 1; i >= 0; i--) {
      const log = allDates[i];
      const k = new Date(log.date).toLocaleDateString("en-CA");
      map.set(k, log.type);
      if (log.type === "absent") acc.absents++;
      if (log.type === "leave" || log.type === "paidleave") {
        if (log.is_half_day == 1) {
          if (log.type === "paidleave" || log.leaveType === "Paid" || log.leave_type === "paid") {
            acc.leaves += 0.5;
            if (log.has_punch_on_leave == 1) {
              acc.present += 0.5;
            } else {
              acc.absents += 0.5;
            }
            acc.paidHalfDays++;
          } else {
            acc.halfDays++;
          }
        } else {
          acc.leaves++;
        }
      }
      if (log.type === "holiday") acc.holidays++;
      // Leave rows on Sunday count under Leaves only — not Sundays (same as admin page).
      const isLeaveRow =
        log.type === "leave" ||
        log.type === "paidleave" ||
        log.type === "unpaidleave";
      if (!isLeaveRow && (log.type === "sunday" || log.isSunday)) acc.sundays++;
      if (log.type === "present") {
        acc.present += presentCreditForPresentRow(log);
        let cls;
        if (isPayrollHalfDayFromUnapprovedAutoCheckout(log)) {
          cls = { kind: "halfDay", graceHalfDaysUsed: graceHalfDaysUsed };
        } else {
          cls = classifyAttendanceDay(log, rulesForLog(log), graceHalfDaysUsed);
          graceHalfDaysUsed = cls.graceHalfDaysUsed;
        }
        const dayKind =
          countsHalfDayInSummaryForPresent(log, cls.kind) ? "halfDay" : cls.kind;
        map.set(k, dayKind);
        if (countsHalfDayInSummaryForPresent(log, cls.kind)) acc.halfDays++;
        if (cls.kind === "lateDay") acc.lateDays++;
      }
    }
    return { summary: acc, dayKindByDateKey: map };
  })();

  // Filter the complete list of dates based on user selection
  const filteredLogs = allDates.filter((log) => {
    // Date range filter is already applied in date generation

    if (filterStatus === "all") {
      return true;
    } else if (filterStatus === "late") {
      if (log.type !== "present") return false;
      const k = new Date(log.date).toLocaleDateString("en-CA");
      return dayKindByDateKey.get(k) === "lateDay";
    } else if (filterStatus === "onTime") {
      if (log.type !== "present") return false;
      const k = new Date(log.date).toLocaleDateString("en-CA");
      return dayKindByDateKey.get(k) === "regular";
    } else if (filterStatus === "halfDay") {
      if (log.type !== "present") return false;
      const k = new Date(log.date).toLocaleDateString("en-CA");
      return dayKindByDateKey.get(k) === "halfDay";
    } else if (filterStatus === "regularize") {
      // Show logs that need regularization OR have a regularization request (pending/approved/rejected)
      const dateKey = new Date(log.date).toLocaleDateString("en-CA");
      const hasPendingReq = pendingRegByDate.has(dateKey);
      const hasRejectedReq = rejectedRegByDate.has(dateKey);
      const hasApprovedReq = approvedRegByDate.has(dateKey);
      
      // Show if: needs regularization, OR has any regularization request
      if (!rowNeedsRegularization(log) && !hasPendingReq && !hasRejectedReq && !hasApprovedReq) {
        return false;
      }
      return true;
    }

    return true;
  });

  if (loading) {
    return (
      <div className="flex justify-center items-center h-screen">
        <p className="text-gray-600 text-lg">Loading attendance data...</p>
      </div>
    );
  }

  return (
    <>
      <div className="container mx-auto p-4 md:p-8 max-w-7xl">
        <div className="flex flex-col items-center mb-6">
          <h1 className="text-3xl font-bold text-gray-900 text-center mb-2">
            Attendance details
          </h1>
                    
          {reportingManager && (
            <div className="flex items-center gap-2 text-sm text-gray-600 bg-gray-50 px-3 py-1 rounded-full">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
              <span>Reporting Manager: <strong>{reportingManager.name}</strong></span>
            </div>
          )}
          
          {!reportingManager && (
            <div className="text-sm text-gray-500 bg-gray-50 px-3 py-1 rounded-full">
              No reporting manager assigned
            </div>
          )}
        </div>
        <div className="flex justify-end mb-6">
          <button
            onClick={() => setFilterStatus("regularize")}
            className="flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm bg-teal-600 text-white hover:bg-teal-700 transition-colors shadow-md shrink-0"
          >
            Regularize Attendance
          </button>
        </div>

        {/* Summary Statistics Section */}
        <div className="grid grid-cols-2 md:grid-cols-8 gap-4 mb-8 text-center">
          <div className="bg-white p-4 rounded-lg shadow-md">
            <p className="text-2xl font-bold text-green-600">
              {formatPresentSummaryCount(summary.present)}
            </p>
            <p className="text-sm text-gray-500">Present</p>
            <p className="text-[11px] text-gray-400 mt-1 leading-tight">
              Automatic check-out = half-day until SUPERADMIN approves
            </p>
          </div>
          <div className="bg-white p-4 rounded-lg shadow-md">
            <p className="text-2xl font-bold text-orange-600">{summary.absents}</p>
            <p className="text-sm text-gray-500">Absent</p>
          </div>
          <div className="bg-white p-4 rounded-lg shadow-md">
            <p className="text-2xl font-bold text-blue-600">{summary.leaves}</p>
            <p className="text-sm text-gray-500">Leaves</p>
          </div>
          <div className="bg-white p-4 rounded-lg shadow-md">
            <p className="text-2xl font-bold text-purple-600">
              {summary.sundays}
            </p>
            <p className="text-sm text-gray-500">Sundays</p>
          </div>
          <div className="bg-white p-4 rounded-lg shadow-md">
            <p className="text-2xl font-bold text-indigo-600">
              {summary.holidays}
            </p>
            <p className="text-sm text-gray-500">Holidays</p>
          </div>
          <div className="bg-white p-4 rounded-lg shadow-md">
            <p className="text-2xl font-bold text-yellow-500">
              {summary.halfDays}
            </p>
            <p className="text-sm text-gray-500">Half-Days</p>
          </div>
          <div className="bg-white p-4 rounded-lg shadow-md flex flex-col items-center gap-1">
            <div className="flex items-center gap-1">
              <Sun className="w-5 h-5 text-amber-500" />
              <p className="text-2xl font-bold text-amber-600">
                {summary.paidHalfDays}
              </p>
            </div>
            <p className="text-sm text-gray-500">Paid Half-Days</p>
          </div>
          <div className="bg-white p-4 rounded-lg shadow-md">
            <p className="text-2xl font-bold text-red-600">{summary.lateDays}</p>
            <p className="text-sm text-gray-500">LOP (Loss of Pay)</p>
          </div>
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between mb-6 gap-4">
          <div className="flex flex-wrap items-center gap-2 md:gap-4">
            <div className="flex items-center">
              <span className="inline-block w-4 h-4 rounded-full bg-red-500 mr-2"></span>
              <p className="text-sm text-gray-700">Late</p>
            </div>
            <div className="flex items-center">
              <span className="inline-block w-4 h-4 rounded-full bg-yellow-400 mr-2"></span>
              <p className="text-sm text-gray-700">Half Day</p>
            </div>
            <div className="flex items-center">
              <span className="inline-block w-4 h-4 rounded-full bg-green-500 mr-2"></span>
              <p className="text-sm text-gray-700">On Time / Early</p>
            </div>
            <div className="flex items-center">
              <span className="inline-block w-4 h-4 rounded-full bg-orange-300 mr-2"></span>
              <p className="text-sm text-gray-700">Absent</p>
            </div>
            <div className="flex items-center">
              <span className="inline-block w-4 h-4 rounded-full bg-blue-300 mr-2"></span>
              <p className="text-sm text-gray-700">Leave</p>
            </div>
            <div className="flex items-center">
              <span className="inline-block w-4 h-4 rounded-full bg-purple-200 mr-2"></span>
              <p className="text-sm text-gray-700">Sunday</p>
            </div>
            <div className="flex items-center">
              <span className="inline-block w-4 h-4 rounded-full bg-indigo-300 mr-2"></span>
              <p className="text-sm text-gray-700">Holiday</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleShowAll}
              className={`px-4 py-2 rounded-md font-medium text-sm transition-colors duration-200 ${filterStatus === "all"
                  ? "bg-blue-600 text-white shadow-md"
                  : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                }`}
            >
              Show All
            </button>
            <div className="flex flex-row items-center gap-2 shrink-0">
              <TypeableDateFilterInput
                value={fromDate}
                onChange={setFromDate}
                placeholder="From Date"
                wrapperClassName="relative flex w-[10.5rem] sm:w-36 shrink-0 items-stretch"
                className="px-3 py-2 w-full border rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <TypeableDateFilterInput
                value={toDate}
                onChange={setToDate}
                placeholder="To Date"
                wrapperClassName="relative flex w-[10.5rem] sm:w-36 shrink-0 items-stretch"
                className="px-3 py-2 w-full border rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <button
              onClick={() => setFilterStatus("late")}
              className={`px-4 py-2 rounded-md font-medium text-sm transition-colors duration-200 ${filterStatus === "late"
                ? "bg-red-500 text-white shadow-md"
                : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                }`}
            >
              Show Late
            </button>
            <button
              onClick={() => setFilterStatus("halfDay")}
              className={`px-4 py-2 rounded-md font-medium text-sm transition-colors duration-200 ${filterStatus === "halfDay"
                ? "bg-yellow-400 text-white shadow-md"
                : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                }`}
            >
              Show Half Day
            </button>
            <button
              onClick={() => setFilterStatus("onTime")}
              className={`px-4 py-2 rounded-md font-medium text-sm transition-colors duration-200 ${filterStatus === "onTime"
                ? "bg-green-500 text-white shadow-md"
                : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                }`}
            >
              Show On Time
            </button>
            <button
              onClick={() => setFilterStatus("regularize")}
              className={`px-4 py-2 rounded-md font-medium text-sm transition-colors duration-200 ${filterStatus === "regularize"
                ? "bg-teal-600 text-white shadow-md"
                : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                }`}
            >
              Regularize attendance
            </button>
            <button
              onClick={openHolidayModal}
              className="px-4 py-2 rounded-md font-medium text-sm bg-indigo-600 text-white hover:bg-indigo-700"
            >
              Holiday List
            </button>
          </div>
        </div>

        {/* Card View for Mobile (md and below) */}
        <div className="grid grid-cols-1 gap-4 md:hidden">
          {filteredLogs.length > 0 ? (
            filteredLogs.map((log, index) => (
              <div
                key={index}
                className={`rounded-lg shadow-md p-4 space-y-2 ${log.type === "absent"
                  ? "bg-orange-50"
                  : log.type === "leave" || log.type === "paidleave"
                    ? "bg-blue-50"
                    : log.type === "sunday"
                      ? "bg-purple-50"
                      : log.type === "holiday"
                        ? "bg-indigo-50"
                        : log.workedSunday
                          ? "bg-pink-200"
                          : "bg-white"
                  }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-gray-900">
                    Date:
                  </span>
                  <span className="text-sm text-gray-700 flex flex-col items-end gap-1.5">
                    <span className="flex items-center gap-1.5">
                      {formatCrmDateOnly(log.date)}
                      {log.workedSunday && (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-purple-100 text-purple-700 border border-purple-200">
                          Working Sunday
                        </span>
                      )}
                    </span>
                    {halfDayLeaveBadge(log) && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-orange-100 text-orange-700 border border-orange-200">
                        <Sun className="w-3 h-3" />
                        Half-Day · {halfDayLeaveBadge(log).half_day_type === "1st_half" ? "1st Half" : "2nd Half"}
                      </span>
                    )}
                    {(log.leaveType === "Paid" || log.type === "paidleave") && (
                      <span className="text-[11px] text-gray-600 capitalize">
                        Paid leave
                        {log.leaveReason ? ` · ${log.leaveReason}` : ""}
                      </span>
                    )}
                  </span>
                </div>
                {rowShowsAttendanceLogColumns(log) ? (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-gray-900">
                        Check-in:
                      </span>
                      <span
                        className={`text-sm ${(() => {
                          const status = getCheckinStatus(log.checkin_time, log);
                          if (status === "halfDay") return "text-yellow-600";
                          if (status === "late") return "text-red-600";
                          if (status === "grace") {
                            const k = new Date(log.date).toLocaleDateString("en-CA");
                            const kind = dayKindByDateKey.get(k);
                            return kind === "halfDay"
                              ? "text-yellow-800 bg-yellow-100 px-1 rounded"
                              : "text-red-600";
                          }
                          return "text-green-600";
                        })()
                          }`}
                      >
                        <AttendanceDualSourceTimeCell log={log} field="checkin" />
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-gray-900">
                        Morning Break:
                      </span>
                      <span className="text-sm text-gray-700">
                        {formatTime(log.break_morning_start)}{" "}
                        {formatTime(log.break_morning_end) &&
                          `- ${formatTime(log.break_morning_end)}`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-gray-900">
                        Lunch Break:
                      </span>
                      <span className="text-sm text-gray-700">
                        {formatTime(log.break_lunch_start)}{" "}
                        {formatTime(log.break_lunch_end) &&
                          `- ${formatTime(log.break_lunch_end)}`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-gray-900">
                        Evening Break:
                      </span>
                      <span className="text-sm text-gray-700">
                        {formatTime(log.break_evening_start)}{" "}
                        {formatTime(log.break_evening_end) &&
                          `- ${formatTime(log.break_evening_end)}`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-gray-900">
                        Check-out:
                      </span>
                      <span
                        className={`text-sm ${(() => {
                          if (isAutomaticCheckoutAddress(log.checkout_address)) {
                            return "text-red-600 font-bold";
                          }
                          const status = getCheckoutStatus(log.checkout_time, log);
                          if (status === "halfDay") return "text-yellow-300";
                          if (status === "late") return "text-red-600";
                          if (status === "grace") return "text-orange-600";
                          return "text-green-600";
                        })()
                          }`}
                      >
                        <AttendanceDualSourceTimeCell
                          log={log}
                          field="checkout"
                          mergedFallback={<CheckoutTimeDisplay log={log} />}
                          checkoutExtra={checkoutLogLineExtra}
                        />
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="text-center py-4">
                    {(log.type === "leave" || log.type === "paidleave") ? (
                      <>
                        <p className="text-lg font-bold">
                          {log.is_half_day == 1 ? "Leave" : log.type === "paidleave" ? "Paid Leave" : "Leave"}
                        </p>
                        {log.leaveType && log.type !== "paidleave" && (
                          <p className="text-sm text-gray-600 mt-2 capitalize">{log.leaveType} Leave</p>
                        )}
                        {log.isSunday && (
                          <span className="inline-flex items-center gap-1 mt-2 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-purple-100 text-purple-800 border border-purple-200">
                            Sunday
                          </span>
                        )}
                      </>
                    ) : (
                      <p className="text-lg font-bold">
                        {log.type === "absent" ? "Absent" : log.type === "sunday" ? "Sunday" : "Holiday"}
                      </p>
                    )}
                    {!(log.type === "leave" || log.type === "paidleave") && log.leaveType && (
                      <p className="text-sm text-gray-600 mt-1 capitalize">{log.leaveType} Leave</p>
                    )}
                    {(log.type === "leave" || log.type === "paidleave") && log.leaveReason && (
                      <p className="text-xs text-gray-500 mt-2">{log.leaveReason}</p>
                    )}
                    {!(log.type === "leave" || log.type === "paidleave") && log.leaveReason && (
                      <p className="text-xs text-gray-500 mt-1">{log.leaveReason}</p>
                    )}
                    {log.holidayTitle && log.holidayTitle !== "Weekend" && log.holidayTitle !== "Sunday" && (
                      <p className="text-sm text-gray-600 mt-1">{log.holidayTitle}</p>
                    )}
                    {log.holidayDescription && (
                      <p className="text-xs text-gray-500 mt-1">{log.holidayDescription}</p>
                    )}
                    {log.type === "absent" && (
                      <div className="mt-3">
                        {(() => {
                          const key = logDateKeyForReg(log);
                          const pendingReq = pendingRegByDate.get(key);
                          const rejectedReq = rejectedRegByDate.get(key);
                          const approvedReq = approvedRegByDate.get(key);
                          if (pendingReq) {
                            return (
                              <div className="flex flex-col items-center gap-2">
                                {!pendingReq.acknowledged_at && <RegStatusBadge status="pending" acknowledgedAt={pendingReq.acknowledged_at} />}
                                {!pendingReq.acknowledged_at && (
                                  <button
                                    type="button"
                                    onClick={() => openEditRegModal(pendingReq)}
                                    className="px-2 py-1 rounded text-xs font-medium bg-amber-100 text-amber-800 hover:bg-amber-200 border border-amber-300"
                                  >
                                    Edit
                                  </button>
                                )}
                                {pendingReq.acknowledged_at && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-indigo-100 text-indigo-700 border border-indigo-200">
                                    <BadgeCheck className="w-3 h-3" />
                                    Acknowledged
                                  </span>
                                )}
                                {pendingReq.acknowledgement_remark && (
                                  <div className="mt-2 p-2 bg-indigo-50 border border-indigo-200 rounded text-xs text-indigo-700 max-w-xs">
                                    <div className="font-medium text-indigo-800 mb-1">Remark:</div>
                                    <p className="text-indigo-600">{pendingReq.acknowledgement_remark}</p>
                                  </div>
                                )}
                              </div>
                            );
                          }
                          if (rejectedReq) {
                            return (
                              <div className="flex flex-col items-center gap-2">
                                <div className="flex items-center gap-2">
                                  <RegStatusBadge status="rejected" acknowledgedAt={rejectedReq.acknowledged_at} />
                                  <button
                                    type="button"
                                    onClick={() => showRejectionRemarks(rejectedReq.acknowledgement_remark || rejectedReq.reviewer_comment)}
                                    className="text-blue-600 hover:text-blue-800 p-1 rounded-full hover:bg-blue-50"
                                    title="View rejection remarks"
                                  >
                                    <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                                      <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                                    </svg>
                                  </button>
                                </div>
                                {rejectedReq.acknowledged_by && (
                                  <div className="flex items-center gap-1 text-[11px] text-indigo-700">
                                    <BadgeCheck className="w-3 h-3" />
                                    <span>Acknowledged by {rejectedReq.acknowledged_by}</span>
                                  </div>
                                )}
                                {rejectedReq.acknowledgement_remark && (
                                  <div className="mt-2 p-2 bg-indigo-50 border border-indigo-200 rounded text-xs text-indigo-700 max-w-xs">
                                    <div className="font-medium text-indigo-800 mb-1">Remark:</div>
                                    <p className="text-indigo-600">{rejectedReq.acknowledgement_remark}</p>
                                  </div>
                                )}
                              </div>
                            );
                          }
                          if (approvedReq) {
                            return (
                              <div className="flex flex-col items-center gap-2">
                                <div className="flex items-center gap-2">
                                  <RegStatusBadge status="approved" acknowledgedAt={approvedReq.acknowledged_at} />
                                  <button
                                    type="button"
                                    onClick={() => showApprovalRemarks(approvedReq.acknowledgement_remark || approvedReq.reviewer_comment)}
                                    className="text-blue-600 hover:text-blue-800 p-1 rounded-full hover:bg-blue-50"
                                    title="View approval remarks"
                                  >
                                    <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                                      <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                                    </svg>
                                  </button>
                                </div>
                                {approvedReq.acknowledged_by && (
                                  <div className="flex items-center gap-1 text-[11px] text-indigo-700">
                                    <BadgeCheck className="w-3 h-3" />
                                    <span>Acknowledged by {approvedReq.acknowledged_by}</span>
                                  </div>
                                )}
                                {approvedReq.acknowledgement_remark && (
                                  <div className="mt-2 p-2 bg-indigo-50 border border-indigo-200 rounded text-xs text-indigo-700 max-w-xs">
                                    <div className="font-medium text-indigo-800 mb-1">Remark:</div>
                                    <p className="text-indigo-600">{approvedReq.acknowledgement_remark}</p>
                                  </div>
                                )}
                              </div>
                            );
                          }
                          return (
                            <button
                              type="button"
                              onClick={() => openRegularizeModal(log)}
                              className="px-3 py-1.5 rounded-md text-xs font-medium bg-teal-600 text-white hover:bg-teal-700"
                            >
                              Regularize
                            </button>
                          );
                        })()}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))
          ) : (
            <div className="text-center text-gray-500 py-8">
              No attendance logs found for the selected filter.
            </div>
          )}
        </div>

        {/* Table View for Desktop (md and up) */}
        <div className="hidden md:block overflow-x-auto bg-white rounded-lg shadow-md">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-100">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Date
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Check-in
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Morning Break
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Lunch Break
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Evening Break
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Check-out
                </th>
                {filterStatus === "regularize" && (
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Action
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {filteredLogs.length > 0 ? (
                filteredLogs.map((log, index) => (
                  <tr
                    key={index}
                    className={`transition-colors duration-150 ${log.workedSunday ? "bg-pink-200 hover:bg-pink-300" : "hover:bg-gray-50"}`}
                  >
                    <td className="px-6 py-4 text-sm font-medium text-gray-900 align-top">
                      <div className="flex flex-col gap-1">
                        <div className="whitespace-nowrap">
                          {formatCrmDateOnly(log.date)}
                          {log.workedSunday && (
                            <span className="ml-2 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-purple-100 text-purple-700 border border-purple-200">
                              Working Sunday
                            </span>
                          )}
                        </div>
                        {halfDayLeaveBadge(log) && (
                          <span className="inline-flex w-fit items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-orange-100 text-orange-700 border border-orange-200">
                            <Sun className="w-3 h-3 shrink-0" />
                            Half-Day ·{" "}
                            {halfDayLeaveBadge(log).half_day_type === "1st_half"
                              ? "1st Half"
                              : "2nd Half"}
                          </span>
                        )}
                        {(log.type === "paidleave" || log.leaveType === "Paid") && (
                          <span className="text-[11px] text-gray-600 leading-snug">
                            Paid leave
                            {log.leaveReason ? (
                              <>
                                <br />
                                <span className="text-gray-500">{log.leaveReason}</span>
                              </>
                            ) : null}
                          </span>
                        )}
                      </div>
                    </td>
                    {rowShowsAttendanceLogColumns(log) ? (
                      <>
                        <td
                          className={`px-6 py-4 whitespace-nowrap text-sm text-gray-500 ${(() => {
                            const status = getCheckinStatus(log.checkin_time, log);
                            if (status === "halfDay") return "bg-yellow-50";
                            if (status === "late") return "bg-red-100";
                            if (status === "grace") {
                              const k = new Date(log.date).toLocaleDateString("en-CA");
                              const kind = dayKindByDateKey.get(k);
                              return kind === "halfDay" ? "bg-yellow-100" : "bg-red-100";
                            }
                            if (status === "onTime") return "bg-green-100";
                            return "";
                          })()
                            }`}
                        >
                          <AttendanceDualSourceTimeCell log={log} field="checkin" />
                        </td>
                        <td
                          className={`px-6 py-4 whitespace-nowrap text-sm text-gray-500 ${(() => {
                            const status = getBreakStatus(log.break_morning_start, log.break_morning_end, 'morning', log);
                            return status === 'green' ? 'bg-green-100' : status === 'yellow' ? 'bg-yellow-100' : status === 'red' ? 'bg-red-100' : '';
                          })()
                            }`}
                        >
                          {formatTime(log.break_morning_start)}
                          {formatTime(log.break_morning_end) &&
                            `- ${formatTime(log.break_morning_end)}`}
                        </td>
                        <td
                          className={`px-6 py-4 whitespace-nowrap text-sm text-gray-500 ${(() => {
                            const status = getBreakStatus(log.break_lunch_start, log.break_lunch_end, 'lunch', log);
                            return status === 'green' ? 'bg-green-100' : status === 'yellow' ? 'bg-yellow-100' : status === 'red' ? 'bg-red-100' : '';
                          })()
                            }`}
                        >
                          {formatTime(log.break_lunch_start)}
                          {formatTime(log.break_lunch_end) &&
                            `- ${formatTime(log.break_lunch_end)}`}
                        </td>
                        <td
                          className={`px-6 py-4 whitespace-nowrap text-sm text-gray-500 ${(() => {
                            const status = getBreakStatus(log.break_evening_start, log.break_evening_end, 'evening', log);
                            return status === 'green' ? 'bg-green-100' : status === 'yellow' ? 'bg-yellow-100' : status === 'red' ? 'bg-red-100' : '';
                          })()
                            }`}
                        >
                          {formatTime(log.break_evening_start)}
                          {formatTime(log.break_evening_end) &&
                            `- ${formatTime(log.break_evening_end)}`}
                        </td>
                        <td
                          className={`px-6 py-4 whitespace-nowrap text-sm text-gray-500 ${(() => {
                            if (isAutomaticCheckoutAddress(log.checkout_address)) {
                              return "bg-red-100 text-red-700 font-bold";
                            }
                            const status = getCheckoutStatus(log.checkout_time, log);
                            if (status === "halfDay") return "bg-yellow-100";
                            if (status === "late") return "bg-yellow-100";
                            if (status === "grace") return "bg-orange-100";
                            if (status === "onTime") return "bg-green-100";
                            return "";
                          })()
                            }`}
                        >
                          <AttendanceDualSourceTimeCell
                          log={log}
                          field="checkout"
                          mergedFallback={<CheckoutTimeDisplay log={log} />}
                          checkoutExtra={checkoutLogLineExtra}
                        />
                        </td>
                        {filterStatus === "regularize" && (
                          <td className="px-6 py-4 whitespace-nowrap text-sm">
                            {(() => {
                              const key = logDateKeyForReg(log);
                              const pReq = pendingRegByDate.get(key);
                              const rReq = rejectedRegByDate.get(key);
                              const aReq = approvedRegByDate.get(key);
                              if (pReq) {
                                return (
                                  <div className="flex flex-col items-start gap-1.5">
                                    <div className="flex items-center gap-2">
                                      {!pReq.acknowledged_at && <RegStatusBadge status="pending" acknowledgedAt={pReq.acknowledged_at} />}
                                      {!pReq.acknowledged_at && (
                                        <button
                                          type="button"
                                          onClick={() => openEditRegModal(pReq)}
                                          className="px-2 py-1 rounded text-xs font-medium bg-amber-100 text-amber-800 hover:bg-amber-200 border border-amber-300"
                                        >
                                          Edit
                                        </button>
                                      )}
                                    </div>
                                    {pReq.acknowledged_at && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-indigo-100 text-indigo-700 border border-indigo-200">
                                        <BadgeCheck className="w-3 h-3" />
                                        Acknowledged
                                      </span>
                                    )}
                                    {pReq.acknowledgement_remark && (
                                      <div className="mt-2 p-2 bg-indigo-50 border border-indigo-200 rounded text-xs text-indigo-700 max-w-xs">
                                        <div className="font-medium text-indigo-800 mb-1">Remark:</div>
                                        <p className="text-indigo-600">{pReq.acknowledgement_remark}</p>
                                      </div>
                                    )}
                                  </div>
                                );
                              }
                              if (rReq) {
                                return (
                                  <div className="flex flex-col items-start gap-1.5">
                                    <div className="flex items-center gap-2">
                                      <RegStatusBadge status="rejected" acknowledgedAt={rReq.acknowledged_at} />
                                      <button
                                        type="button"
                                        onClick={() => showRejectionRemarks(rReq.acknowledgement_remark || rReq.reviewer_comment)}
                                        className="text-blue-600 hover:text-blue-800 p-1 rounded-full hover:bg-blue-50"
                                        title="View rejection remarks"
                                      >
                                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                                          <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                                        </svg>
                                      </button>
                                    </div>
                                    {rReq.acknowledged_by && (
                                      <div className="flex items-center gap-1 text-[11px] text-indigo-700">
                                        <BadgeCheck className="w-3 h-3" />
                                        <span>Acknowledged by {rReq.acknowledged_by}</span>
                                      </div>
                                    )}
                                  </div>
                                );
                              }
                              if (aReq) {
                                return (
                                  <div className="flex flex-col items-start gap-1.5">
                                    <div className="flex items-center gap-2">
                                      <RegStatusBadge status="approved" acknowledgedAt={aReq.acknowledged_at} />
                                      <button
                                        type="button"
                                        onClick={() => showApprovalRemarks(aReq.acknowledgement_remark || aReq.reviewer_comment)}
                                        className="text-blue-600 hover:text-blue-800 p-1 rounded-full hover:bg-blue-50"
                                        title="View approval remarks"
                                      >
                                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                                          <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                                        </svg>
                                      </button>
                                    </div>
                                    {aReq.acknowledged_by && (
                                      <div className="flex items-center gap-1 text-[11px] text-indigo-700">
                                        <BadgeCheck className="w-3 h-3" />
                                        <span>Acknowledged by {aReq.acknowledged_by}</span>
                                      </div>
                                    )}
                                  </div>
                                );
                              }
                              if (rowNeedsRegularization(log)) {
                                return (
                                  <button
                                    type="button"
                                    onClick={() => openRegularizeModal(log)}
                                    className="px-3 py-1.5 rounded-md text-xs font-medium bg-teal-600 text-white hover:bg-teal-700"
                                  >
                                    Regularize
                                  </button>
                                );
                              }
                              return null;
                            })()}
                          </td>
                        )}
                      </>
                    ) : (
                      <td
                        colSpan={filterStatus === "regularize" ? 6 : 5}
                        className={`px-6 py-4 text-center ${log.type === "absent"
                          ? "bg-orange-50 text-orange-700"
                          : log.type === "leave" || log.type === "paidleave"
                            ? "bg-blue-50 text-blue-700"
                            : log.type === "sunday"
                              ? "bg-purple-50 text-purple-700"
                              : "bg-indigo-50 text-indigo-700"
                          }`}
                      >
                        <p className="font-bold text-lg">
                          {log.type === "absent"
                            ? "Absent"
                            : (log.type === "leave" || log.type === "paidleave")
                              ? log.is_half_day == 1
                                ? "Leave"
                                : log.type === "paidleave"
                                  ? "Paid Leave"
                                  : "Leave"
                              : log.type === "sunday"
                                ? "Sunday"
                                : "Holiday"}
                        </p>
                        {log.leaveType && log.type !== "paidleave" && (
                          <p className="text-sm mt-2 capitalize">{log.leaveType} Leave</p>
                        )}
                        {log.isSunday && (
                          <span className="inline-flex items-center gap-1 mt-2 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-purple-100 text-purple-800 border border-purple-200">
                            Sunday
                          </span>
                        )}
                        {log.leaveReason && (
                          <p className="text-xs text-gray-500 mt-1">{log.leaveReason}</p>
                        )}
                        {log.holidayTitle && log.holidayTitle !== "Weekend" && log.holidayTitle !== "Sunday" && (
                          <p className="text-sm mt-1">{log.holidayTitle}</p>
                        )}
                        {log.holidayDescription && (
                          <p className="text-xs text-gray-500 mt-1">{log.holidayDescription}</p>
                        )}
                        {log.type === "absent" && (
                          <div className="mt-3 flex justify-center">
                            {(() => {
                              const key = logDateKeyForReg(log);
                              const pReq = pendingRegByDate.get(key);
                              const rReq = rejectedRegByDate.get(key);
                              const aReq = approvedRegByDate.get(key);
                              if (pReq) {
                                return (
                                  <div className="flex flex-col items-center gap-2">
                                    <div className="flex items-center gap-2">
                                      {!pReq.acknowledged_at && <RegStatusBadge status="pending" acknowledgedAt={pReq.acknowledged_at} />}
                                      {!pReq.acknowledged_at && (
                                        <button
                                          type="button"
                                          onClick={() => openEditRegModal(pReq)}
                                          className="px-2 py-1 rounded text-xs font-medium bg-amber-100 text-amber-800 hover:bg-amber-200 border border-amber-300"
                                        >
                                          Edit
                                        </button>
                                      )}
                                    </div>
                                    {pReq.acknowledged_at && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-indigo-100 text-indigo-700 border border-indigo-200">
                                        <BadgeCheck className="w-3 h-3" />
                                        Acknowledged
                                      </span>
                                    )}
                                    {pReq.acknowledgement_remark && (
                                      <div className="mt-2 p-2 bg-indigo-50 border border-indigo-200 rounded text-xs text-indigo-700 max-w-xs">
                                        <div className="font-medium text-indigo-800 mb-1">Remark:</div>
                                        <p className="text-indigo-600">{pReq.acknowledgement_remark}</p>
                                      </div>
                                    )}
                                  </div>
                                );
                              }
                              if (rReq) {
                                return (
                                  <div className="flex flex-col items-center gap-2">
                                    <div className="flex items-center gap-2">
                                      <RegStatusBadge status="rejected" acknowledgedAt={rReq.acknowledged_at} />
                                      <button
                                        type="button"
                                        onClick={() => showRejectionRemarks(rReq.acknowledgement_remark || rReq.reviewer_comment)}
                                        className="text-blue-600 hover:text-blue-800 p-1 rounded-full hover:bg-blue-50"
                                        title="View rejection remarks"
                                      >
                                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                                          <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                                        </svg>
                                      </button>
                                    </div>
                                    {rReq.acknowledged_by && (
                                      <div className="flex items-center gap-1 text-[11px] text-indigo-700">
                                        <BadgeCheck className="w-3 h-3" />
                                        <span>Acknowledged by {rReq.acknowledged_by}</span>
                                      </div>
                                    )}
                                  </div>
                                );
                              }
                              if (aReq) {
                                return (
                                  <div className="flex flex-col items-center gap-2">
                                    <div className="flex items-center gap-2">
                                      <RegStatusBadge status="approved" acknowledgedAt={aReq.acknowledged_at} />
                                      <button
                                        type="button"
                                        onClick={() => showApprovalRemarks(aReq.acknowledgement_remark || aReq.reviewer_comment)}
                                        className="text-blue-600 hover:text-blue-800 p-1 rounded-full hover:bg-blue-50"
                                        title="View approval remarks"
                                      >
                                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                                          <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                                        </svg>
                                      </button>
                                    </div>
                                    {aReq.acknowledged_by && (
                                      <div className="flex items-center gap-1 text-[11px] text-indigo-700">
                                        <BadgeCheck className="w-3 h-3" />
                                        <span>Acknowledged by {aReq.acknowledged_by}</span>
                                      </div>
                                    )}
                                  </div>
                                );
                              }
                              // Don't show Regularize button if this is an unpaid leave
                              const dateKey = new Date(log.date).toLocaleDateString("en-CA");
                              const leaveOnDate = leaveMap.get(dateKey);
                              if (leaveOnDate && leaveOnDate.leave_type === "unpaid") {
                                return null;
                              }
                              return (
                                <button
                                  type="button"
                                  onClick={() => openRegularizeModal(log)}
                                  className="px-3 py-1.5 rounded-md text-xs font-medium bg-teal-600 text-white hover:bg-teal-700"
                                >
                                  Regularize
                                </button>
                              );
                            })()}
                          </div>
                        )}
                        {filterStatus === "regularize" && (
                          <div className="mt-3 flex justify-center">
                            {(() => {
                              const key = logDateKeyForReg(log);
                              const pReq = pendingRegByDate.get(key);
                              const rReq = rejectedRegByDate.get(key);
                              const aReq = approvedRegByDate.get(key);
                              if (pReq) {
                                return (
                                  <div className="flex flex-col items-center gap-2">
                                    <div className="flex items-center gap-2">
                                      {!pReq.acknowledged_at && <RegStatusBadge status="pending" acknowledgedAt={pReq.acknowledged_at} />}
                                      {!pReq.acknowledged_at && (
                                        <button
                                          type="button"
                                          onClick={() => openEditRegModal(pReq)}
                                          className="px-2 py-1 rounded text-xs font-medium bg-amber-100 text-amber-800 hover:bg-amber-200 border border-amber-300"
                                        >
                                          Edit
                                        </button>
                                      )}
                                    </div>
                                    {pReq.acknowledged_at && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-indigo-100 text-indigo-700 border border-indigo-200">
                                        <BadgeCheck className="w-3 h-3" />
                                        Acknowledged
                                      </span>
                                    )}
                                    {pReq.acknowledgement_remark && (
                                      <div className="mt-2 p-2 bg-indigo-50 border border-indigo-200 rounded text-xs text-indigo-700 max-w-xs">
                                        <div className="font-medium text-indigo-800 mb-1">Remark:</div>
                                        <p className="text-indigo-600">{pReq.acknowledgement_remark}</p>
                                      </div>
                                    )}
                                  </div>
                                );
                              }
                              if (rReq) {
                                return (
                                  <div className="flex flex-col items-center gap-2">
                                    <div className="flex items-center gap-2">
                                      <RegStatusBadge status="rejected" acknowledgedAt={rReq.acknowledged_at} />
                                      <button
                                        type="button"
                                        onClick={() => showRejectionRemarks(rReq.acknowledgement_remark || rReq.reviewer_comment)}
                                        className="text-blue-600 hover:text-blue-800 p-1 rounded-full hover:bg-blue-50"
                                        title="View rejection remarks"
                                      >
                                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                                          <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                                        </svg>
                                      </button>
                                    </div>
                                    {rReq.acknowledged_by && (
                                      <div className="flex items-center gap-1 text-[11px] text-indigo-700">
                                        <BadgeCheck className="w-3 h-3" />
                                        <span>Acknowledged by {rReq.acknowledged_by}</span>
                                      </div>
                                    )}
                                  </div>
                                );
                              }
                              if (aReq) {
                                return (
                                  <div className="flex flex-col items-center gap-2">
                                    <div className="flex items-center gap-2">
                                      <RegStatusBadge status="approved" acknowledgedAt={aReq.acknowledged_at} />
                                      <button
                                        type="button"
                                        onClick={() => showApprovalRemarks(aReq.acknowledgement_remark || aReq.reviewer_comment)}
                                        className="text-blue-600 hover:text-blue-800 p-1 rounded-full hover:bg-blue-50"
                                        title="View approval remarks"
                                      >
                                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                                          <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                                        </svg>
                                      </button>
                                    </div>
                                    {aReq.acknowledged_by && (
                                      <div className="flex items-center gap-1 text-[11px] text-indigo-700">
                                        <BadgeCheck className="w-3 h-3" />
                                        <span>Acknowledged by {aReq.acknowledged_by}</span>
                                      </div>
                                    )}
                                  </div>
                                );
                              }
                              return (
                                <button
                                  type="button"
                                  onClick={() => openRegularizeModal(log)}
                                  className="px-3 py-1.5 rounded-md text-xs font-medium bg-teal-600 text-white hover:bg-teal-700"
                                >
                                  Regularize
                                </button>
                              );
                            })()}
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={filterStatus === "regularize" ? 6 : 5} className="px-6 py-4 text-center text-gray-500">
                    No attendance logs found for the selected filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <AttendanceRegularizeModal
        open={regModalOpen}
        log={regModalLog}
        logDateKey={regModalDateKey}
        onClose={() => {
          setRegModalOpen(false);
          setRegModalLog(null);
          setRegModalDateKey("");
        }}
        onSubmitted={() => {
          refreshRegularization();
        }}
      />

      {isHolidayModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-lg shadow-lg w-full max-w-lg p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-semibold">Holidays</h3>
              <button
                onClick={() => setHolidayModalOpen(false)}
                className="text-gray-500 hover:text-gray-800"
              >
                ✕
              </button>
            </div>
            {holidays.length === 0 ? (
              <p className="text-gray-500">No holidays found.</p>
            ) : (
              <ul className="divide-y max-h-80 overflow-y-auto">
                {holidays.map((h) => (
                  <li key={h.id} className="py-2">
                    <p className="font-medium">{h.title}</p>
                    <p className="text-sm text-gray-600">{formatCrmDateOnly(h.holiday_date)} {h.is_optional ? "(Optional)" : ""}</p>
                    {h.description ? (
                      <p className="text-sm text-gray-500">{h.description}</p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Edit Pending Regularization Modal */}
      {editRegModal && editRegRequest && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b px-4 py-3 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-gray-900">Edit pending request</h2>
              <button
                type="button"
                onClick={() => { setEditRegModal(false); setEditRegRequest(null); }}
                className="text-gray-500 hover:text-gray-800 text-xl leading-none"
                aria-label="Close"
              >
                ×
              </button>
            </div>
            <form onSubmit={submitEditReg} className="p-4 space-y-4">
              <div className="bg-red-50 border border-red-200 rounded-md px-3 py-2">
                <p className="text-xs font-semibold text-red-700">
                  Note: Regularization is only for system issues, not for late arrived and early leave office.
                </p>
              </div>
              <p className="text-sm text-gray-600">
                Date:{" "}
                <span className="font-medium text-gray-900">
                  {formatCrmDateOnly(editRegRequest.log_date)}
                </span>
                . Update the proposed check-in / check-out times and reason. The request stays pending with your manager.
              </p>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Check-in</label>
                <input
                  type="datetime-local"
                  value={editCheckin}
                  onChange={(e) => setEditCheckin(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-amber-500 focus:border-amber-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Check-out</label>
                <input
                  type="datetime-local"
                  value={editCheckout}
                  onChange={(e) => setEditCheckout(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-amber-500 focus:border-amber-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Reason <span className="text-red-600">*</span>
                </label>
                <select
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-amber-500 focus:border-amber-500 bg-white"
                >
                  <option value="">Select a reason</option>
                  <option value="software issue">Software issue</option>
                  <option value="power outage">Power outage</option>
                  <option value="wifi issue">Wifi issue</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Attach Screenshot with Date/Time <span className="text-red-600">*</span>
                </label>
                {editRegRequest?.attachment_url && (
                  <div className="mb-2">
                    <a
                      href={getAttendanceRegularizationAttachmentHref(
                        editRegRequest.attachment_url,
                        editRegRequest.id,
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-amber-700 hover:text-amber-900 underline"
                    >
                      View current attachment
                    </a>
                    <p className="text-[10px] text-gray-500 mt-0.5">
                      Upload a new file below to replace, or keep the existing one.
                    </p>
                  </div>
                )}
                <input
                  key={editFileKey}
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/*"
                  onChange={(e) => setEditFile(e.target.files?.[0] ?? null)}
                  className="w-full text-sm text-gray-700 file:mr-3 file:py-2 file:px-3 file:rounded-md file:border-0 file:bg-amber-50 file:text-amber-800"
                />
                <p className="mt-1 text-xs text-gray-500">
                  Attach screenshot with date/time — PDF, JPG, PNG, or WebP — max 5 MB
                </p>
              </div>
              <div className="flex gap-2 justify-end pt-2">
                <button
                  type="button"
                  onClick={() => { setEditRegModal(false); setEditRegRequest(null); }}
                  className="px-4 py-2 rounded-md text-sm font-medium bg-gray-200 text-gray-800 hover:bg-gray-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="px-4 py-2 rounded-md text-sm font-medium bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-50"
                >
                  {editSaving ? "Saving…" : "Update request"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Rejection Remarks Modal */}
      {showRemarksModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-lg shadow-lg w-full max-w-md p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-semibold">Remarks</h3>
              <button
                onClick={() => setShowRemarksModal(false)}
                className="text-gray-500 hover:text-gray-800"
              >
                ✕
              </button>
            </div>
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
              <p className="text-sm text-gray-800">
                {selectedRemarks || "No remarks provided."}
              </p>
            </div>
            <div className="mt-4 flex justify-end">
              <button
                onClick={() => setShowRemarksModal(false)}
                className="px-4 py-2 rounded-md text-sm font-medium bg-gray-200 text-gray-800 hover:bg-gray-300"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default AttendancePage;
