// app/empcrm/admin-dashboard/attendance/page.jsx
"use client";

import TypeableDateFilterInput from "@/components/ui/TypeableDateFilterInput";
import { formatCrmDateOnly } from "@/lib/crmDateFormat";
import { useState, useEffect, useCallback, useRef } from "react";
import dayjs from "dayjs";
import toast from "react-hot-toast";
import { Loader2, Search, Info, Pencil, Sun, History, AlertTriangle } from "lucide-react";
import AttendanceEditHistoryPanel from "@/components/AttendanceEditHistoryPanel";
import ExcelJS from "exceljs";
import {
  DEFAULT_ATTENDANCE_RULES,
  getCheckinStatus as checkinStatusFromRules,
  getCheckoutStatus as checkoutStatusFromRules,
  getBreakStatus as breakStatusFromRules,
  isHalfDayByRules,
  isLateDaySummary,
  isHalfDayWithGrace,
} from "@/lib/attendanceRulesEngine";
import {
  rowHasMeaningfulCheckinOrCheckout,
  isMeaningfulAttendancePunch,
} from "@/lib/attendanceMeaningfulPunch";
import { weeklyOffSundayCountsAsPaid } from "@/lib/salaryPayDaysFromAttendance";
import { formatAttendanceTimeForDisplay as formatTime } from "@/lib/istDateTime";
import AttendanceRegularizeModal from "@/app/user-dashboard/attendance/AttendanceRegularizeModal";
import AttendanceDualSourceTimeCell from "@/components/AttendanceDualSourceTimeCell";
import CheckinPhotoCell from "@/components/CheckinPhotoCell";
import AttendanceBulkImportPanel from "@/components/AttendanceBulkImportPanel";
import AttendanceAddressMapModal, {
  ViewAddressLink,
} from "@/components/AttendanceAddressMapModal";
import {
  AUTO_CHECKOUT_ATTENDANCE_ADDRESS,
  isAutomaticCheckinAddress,
  isAutomaticCheckoutAddress,
} from "@/lib/attendanceAutoCheckoutConstants";
import {
  MACHINE_ATTENDANCE_ADDRESS,
  isAutomaticSystemCheckinDay,
} from "@/lib/attendanceMachineMerge";
import {
  attendanceDateKey as attendanceDateYmd,
  leaveDateRangeKeys,
} from "@/lib/leaveDateRange";
import { normalizeUsernameKey } from "@/lib/attendanceCanonicalUsername";
import {
  countsHalfDayInSummaryForPresent,
  isPayrollHalfDayFromUnapprovedAutoCheckout,
  presentCreditForPresentRow,
} from "@/lib/attendanceLogForPayroll";

/** HH:mm for <input type="time"> from a DB datetime string. */
function timeInputFromDbValue(value) {
  if (value == null || value === "") return "";
  const s = String(value).trim();
  const m = s.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return "";
  const h = String(parseInt(m[1], 10)).padStart(2, "0");
  const min = String(parseInt(m[2], 10)).padStart(2, "0");
  return `${h}:${min}`;
}

function combineDateAndTimeForDb(dateYmd, timeHHmm) {
  if (!dateYmd || !timeHHmm || String(timeHHmm).trim() === "") return null;
  const t = String(timeHHmm).trim();
  if (!/^\d{1,2}:\d{2}$/.test(t)) return null;
  const [h, m] = t.split(":");
  const hh = String(parseInt(h, 10)).padStart(2, "0");
  const mm = String(parseInt(m, 10)).padStart(2, "0");
  return `${dateYmd} ${hh}:${mm}:00`;
}

const AUTO_CHECKOUT_WARNING_TITLE =
  "No manual check-out — automatic check-out at 9:00 PM (shown after 9:00 PM).";
const AUTO_CHECKIN_ABSENT_WARNING_TITLE =
  "System automatic check-in marker (only when a real check-in exists elsewhere).";

function isMachineAttendanceAddress(address) {
  return (
    String(address || "").trim().toLowerCase() ===
    MACHINE_ATTENDANCE_ADDRESS.toLowerCase()
  );
}

function checkoutLogLineExtra(timeStr, log) {
  if (!isAutomaticCheckoutAddress(log.checkout_address)) return timeStr;
  return (
    <span
      className="inline-flex items-center gap-1"
      title={AUTO_CHECKOUT_WARNING_TITLE}
    >
      <AlertTriangle
        className="w-3.5 h-3.5 shrink-0 text-red-600"
        aria-label="Automatic checkout warning"
      />
      <span>{timeStr}</span>
    </span>
  );
}

function checkinLogLineExtra(timeStr, log) {
  if (
    isAutomaticSystemCheckinDay(log) ||
    isAutomaticCheckinAddress(log.checkin_address)
  ) {
    return (
      <span
        className="inline-flex items-center gap-1"
        title={AUTO_CHECKIN_ABSENT_WARNING_TITLE}
      >
        <AlertTriangle
          className="w-3.5 h-3.5 shrink-0 text-red-600"
          aria-label="Automatic check-in warning"
        />
        <span>{timeStr}</span>
      </span>
    );
  }
  return timeStr;
}

function CheckinTimeDisplay({ log }) {
  return checkinLogLineExtra(formatTime(log.checkin_time), log);
}

function CheckoutTimeDisplay({ log }) {
  return checkoutLogLineExtra(formatTime(log.checkout_time), log);
}

function CheckoutAddressCell({ log, title, onOpen, className = "" }) {
  if (isMachineAttendanceAddress(log.checkout_address)) {
    return (
      <span className={`text-indigo-700 font-medium ${className}`}>
        {MACHINE_ATTENDANCE_ADDRESS}
      </span>
    );
  }
  if (isAutomaticCheckoutAddress(log.checkout_address)) {
    return (
      <span
        className={`inline-flex items-center gap-1 text-red-600 font-bold ${className}`}
        title={AUTO_CHECKOUT_WARNING_TITLE}
      >
        <AlertTriangle
          className="w-4 h-4 shrink-0"
          aria-label="Automatic checkout warning"
        />
        {AUTO_CHECKOUT_ATTENDANCE_ADDRESS}
      </span>
    );
  }
  return (
    <ViewAddressLink
      title={title}
      address={log.checkout_address}
      latitude={log.checkout_latitude}
      longitude={log.checkout_longitude}
      onOpen={onOpen}
      className={className}
    />
  );
}

function AdminTimeEditRemark({ remark, className = "" }) {
  const text = String(remark ?? "").trim();
  if (!text) {
    return <span className={`text-gray-400 ${className}`}>—</span>;
  }
  return (
    <span className={`text-red-600 font-medium break-words ${className}`}>
      {text}
    </span>
  );
}

function toYmd(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function currentMonthRange() {
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth(), 1);
  return { from: toYmd(first), to: toYmd(now) };
}

function monthValueFromDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function rangeForMonthValue(monthValue) {
  const match = String(monthValue || "").match(/^(\d{4})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const first = new Date(year, month - 1, 1);
  const now = new Date();
  const isCurrentMonth =
    year === now.getFullYear() && month === now.getMonth() + 1;
  const last = isCurrentMonth ? now : new Date(year, month, 0);
  return { from: toYmd(first), to: toYmd(last) };
}

function formatLeaveSummaryDays(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "0";
  if (Math.abs(n - Math.round(n)) < 1e-9) return String(Math.round(n));
  return n.toFixed(1);
}

function isPaidLeaveRow(log) {
  return (
    log.type === "paidleave" ||
    log.leaveType === "Paid" ||
    log.leave_type === "paid"
  );
}

function isUnpaidLeaveRow(log) {
  return (
    log.type === "unpaidleave" ||
    String(log.leaveType || "").toLowerCase() === "unpaid" ||
    String(log.leave_type || "").toLowerCase() === "unpaid"
  );
}

function logShowsAttendancePunchDetails(log) {
  if (log.type === "present") return true;
  if (log.has_punch_on_leave == 1) return true;
  if (
    (log.type === "leave" ||
      log.type === "paidleave" ||
      log.type === "unpaidleave") &&
    rowHasMeaningfulCheckinOrCheckout(log)
  ) {
    return true;
  }
  return false;
}

function LeaveDayStatusBlock({ log, className = "" }) {
  if (
    !(
      log.type === "leave" ||
      log.type === "paidleave" ||
      log.type === "unpaidleave"
    )
  ) {
    return null;
  }
  const alignLeft = className.includes("text-left");
  return (
    <div className={`${alignLeft ? "text-left" : "text-center"} ${className}`}>
      <p
        className={`${alignLeft ? "text-base" : "text-lg"} font-bold ${log.is_half_day == 1 ? "text-orange-600" : ""}`}
      >
        {log.is_half_day == 1
          ? "Half Day"
          : log.type === "unpaidleave"
            ? "Unpaid Leave"
            : "Leave"}
      </p>
      {log.is_half_day == 1 && (
        <span className="inline-flex items-center gap-1 mt-2 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-orange-100 text-orange-700 border border-orange-200">
          <Sun className="w-3 h-3" />
          {log.half_day_type === "2nd_half" ? "2nd Half" : "1st Half"}
        </span>
      )}
      {log.leaveType && (
        <p
          className={`text-sm text-gray-600 capitalize ${log.is_half_day == 1 ? "mt-2" : "mt-1"}`}
        >
          {log.leaveType} Leave
        </p>
      )}
      {log.missing_work_half_unpaid == 1 && (
        <p className="text-sm text-red-600 mt-1 font-medium">
          Work half: Unpaid (Absent)
        </p>
      )}
      {log.isSunday && (
        <span className="inline-flex items-center gap-1 mt-2 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-purple-100 text-purple-800 border border-purple-200">
          Sunday
        </span>
      )}
    </div>
  );
}

const AttendancePage = () => {
  const [logs, setLogs] = useState([]);
  const [metaLoading, setMetaLoading] = useState(true);
  const initialRange = currentMonthRange();
  const [fromDate, setFromDate] = useState(initialRange.from);
  const [toDate, setToDate] = useState(initialRange.to);
  const [selectedMonth, setSelectedMonth] = useState(() => monthValueFromDate());
  const [filterStatus, setFilterStatus] = useState("all");
  const [selectedUser, setSelectedUser] = useState("all");
  /** Drives summary + table: "all" or one username after a successful load */
  const [appliedUserSelection, setAppliedUserSelection] = useState(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [uniqueUsers, setUniqueUsers] = useState([]);
  const [inactiveUsers, setInactiveUsers] = useState([]);
  const reloadDebounceRef = useRef(null);
  const skipDateReloadRef = useRef(0);
  const [holidays, setHolidays] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [isHolidayModalOpen, setHolidayModalOpen] = useState(false);
  const [breakEditLog, setBreakEditLog] = useState(null);
  const [breakEditInitialForm, setBreakEditInitialForm] = useState(null);
  const [breakEditRemark, setBreakEditRemark] = useState("");
  const [breakEditForm, setBreakEditForm] = useState({
    checkin_time: "",
    checkout_time: "",
    break_morning_start: "",
    break_morning_end: "",
    break_lunch_start: "",
    break_lunch_end: "",
    break_evening_start: "",
    break_evening_end: "",
  });
  const [breakEditSaving, setBreakEditSaving] = useState(false);
  const [rules, setRules] = useState(DEFAULT_ATTENDANCE_RULES);
  /** Merged company + per-employee rules from fetch-all (keyed by username) */
  const [rulesByUsername, setRulesByUsername] = useState({});
  const [regModalOpen, setRegModalOpen] = useState(false);
  const [regModalLog, setRegModalLog] = useState(null);
  const [regModalDateKey, setRegModalDateKey] = useState("");
  const [regForUsername, setRegForUsername] = useState("");
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editModalLog, setEditModalLog] = useState(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteModalLog, setDeleteModalLog] = useState(null);
  const [addressMapOpen, setAddressMapOpen] = useState(false);
  const [addressMapPayload, setAddressMapPayload] = useState(null);
  const [historyModalLog, setHistoryModalLog] = useState(null);
  const [editHistoryRefresh, setEditHistoryRefresh] = useState(0);

  const openAddressMap = (payload) => {
    setAddressMapPayload(payload);
    setAddressMapOpen(true);
  };

  const logDateKeyForReg = (log) =>
    log?.date ? attendanceDateYmd(log.date) : "";

  const openEditModal = (log) => {
    setEditModalLog({ ...log });
    setEditModalOpen(true);
  };

  const openDeleteDialog = (log) => {
    setDeleteModalLog(log);
    setDeleteDialogOpen(true);
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    try {
      const dateKey = attendanceDateYmd(editModalLog.date);
      const response = await fetch("/api/empcrm/attendance", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...editModalLog, date: dateKey }),
      });

      if (!response.ok) {
        throw new Error("Failed to update log");
      }

      toast.success("Attendance log updated successfully!");
      setEditHistoryRefresh((n) => n + 1);
      setEditModalOpen(false);
      setEditModalLog(null);
      fetchAttendance(
        { from: fromDate, to: toDate, username: selectedUser },
        { machine: true },
      );
    } catch (error) {
      toast.error(error.message || "Failed to update attendance log");
    }
  };

  const handleDeleteConfirm = async () => {
    try {
      const dateKey = attendanceDateYmd(deleteModalLog.date);
      const response = await fetch(`/api/empcrm/attendance?username=${deleteModalLog.username}&date=${dateKey}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error("Failed to delete log");
      }

      toast.success("Attendance log deleted successfully!");
      setDeleteDialogOpen(false);
      setDeleteModalLog(null);
      fetchAttendance(
        { from: fromDate, to: toDate, username: selectedUser },
        { machine: true },
      );
    } catch (error) {
      toast.error(error.message || "Failed to delete attendance log");
    }
  };

  const openAbsentRegularizeModal = (log) => {
    setRegModalLog({ ...log, type: "absent" });
    setRegModalDateKey(logDateKeyForReg(log));
    setRegForUsername(log.username || "");
    setRegModalOpen(true);
  };

  const fetchAttendance = async (
    { from, to, username },
    { machine = true } = {},
  ) => {
    const fromYmd = from || fromDate;
    const toYmdVal = to || toDate;
    const userFilter = String(username || "").trim();
    try {
      const qs = new URLSearchParams();
      if (fromYmd) qs.set("from", fromYmd);
      if (toYmdVal) qs.set("to", toYmdVal);
      if (userFilter && userFilter !== "all") qs.set("username", userFilter);
      if (!machine) qs.set("machine", "0");
      const response = await fetch(
        `/api/empcrm/attendance/fetch-all?${qs.toString()}`,
        { cache: "no-store" },
      );

      if (!response.ok) {
        const errorData = await response
          .json()
          .catch(() => ({ message: "Unknown error" }));
        throw new Error(
          errorData.message || "Failed to fetch attendance logs.",
        );
      }

      const data = await response.json();
      setLogs(data.attendance || []);
      setHolidays(data.holidays || []);
      setLeaves(data.leaves || []);
      setRulesByUsername(data.rulesByUsername || {});
      if (Array.isArray(data.employees) && data.employees.length) {
        setUniqueUsers(data.employees);
      }
      setInactiveUsers(
        Array.isArray(data.inactiveEmployees) ? data.inactiveEmployees : [],
      );
    } catch (err) {
      toast.error(err.message);
      setLogs([]);
      setHolidays([]);
      setLeaves([]);
      throw err;
    }
  };

  const loadAttendance = useCallback(
    async (username, from, to) => {
      const user = String(username || "all").trim() || "all";
      setSearchLoading(true);
      try {
        await fetchAttendance(
          {
            from,
            to,
            username: user === "all" ? "" : user,
          },
          { machine: true },
        );
        setAppliedUserSelection(user);
      } catch {
        /* toast from fetchAttendance */
      } finally {
        setSearchLoading(false);
        setMetaLoading(false);
      }
    },
    [fromDate, toDate],
  );

  const handleEmployeeChange = (e) => {
    const user = e.target.value || "all";
    setSelectedUser(user);
    // Keep current date range; reload full or single-user data immediately.
    void loadAttendance(user, fromDate, toDate);
  };

  const scheduleReloadForDates = (from, to) => {
    if (searchLoading || appliedUserSelection == null) return;
    const user = String(selectedUser || "all").trim() || "all";
    clearTimeout(reloadDebounceRef.current);
    reloadDebounceRef.current = setTimeout(() => {
      void loadAttendance(user, from, to);
    }, 400);
  };

  const handleFromDateChange = (v) => {
    setSelectedMonth("");
    setFromDate(v);
    if (skipDateReloadRef.current > 0) {
      skipDateReloadRef.current -= 1;
      return;
    }
    scheduleReloadForDates(v, toDate);
  };

  const handleToDateChange = (v) => {
    setSelectedMonth("");
    setToDate(v);
    if (skipDateReloadRef.current > 0) {
      skipDateReloadRef.current -= 1;
      return;
    }
    scheduleReloadForDates(fromDate, v);
  };

  useEffect(() => {
    return () => clearTimeout(reloadDebounceRef.current);
  }, []);

  useEffect(() => {
    const range = currentMonthRange();
    void loadAttendance("all", range.from, range.to);
    // Initial full-month load for all employees
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/empcrm/attendance-rules");
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && data.rules) setRules(data.rules);
      } catch (e) {
        console.error("attendance-rules:", e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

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

  const normalizeUserKey = (value) =>
    String(value ?? "")
      .trim()
      .toLowerCase();

  const isInactiveAttendanceUser = (username) =>
  (inactiveUsers || []).some(
    (u) => normalizeUsernameKey(u) === normalizeUsernameKey(username),
  );

  const formatAttendanceUserLabel = (username) => {
    const name = String(username || "").trim();
    if (!name) return "";
    return isInactiveAttendanceUser(name) ? `${name} (Inactive)` : name;
  };

  const rulesFor = (username) => {
    if (!username) return rules;
    if (rulesByUsername[username] != null) return rulesByUsername[username];
    const norm = normalizeUserKey(username);
    const matchedKey = Object.keys(rulesByUsername).find(
      (k) => normalizeUserKey(k) === norm
    );
    return matchedKey ? rulesByUsername[matchedKey] : rules;
  };

  /** Rules frozen per attendance date (from API); falls back to current rules. */
  const rulesForLog = (log) => {
    if (log?.evaluationRules) return log.evaluationRules;
    return rulesFor(log?.username);
  };

  const getCheckinStatus = (logTime, logOrUsername) => {
    const r =
      typeof logOrUsername === "object" && logOrUsername !== null
        ? rulesForLog(logOrUsername)
        : rulesFor(logOrUsername);
    return checkinStatusFromRules(logTime, r);
  };

  const getCheckoutStatus = (logTime, logOrUsername) => {
    const r =
      typeof logOrUsername === "object" && logOrUsername !== null
        ? rulesForLog(logOrUsername)
        : rulesFor(logOrUsername);
    return checkoutStatusFromRules(logTime, r);
  };

  const isCheckinLate = (logTime) => {
    const status = getCheckinStatus(logTime);
    return status === "late" || status === "halfDay";
  };

  const isCheckoutEarly = (logTime) => {
    const status = getCheckoutStatus(logTime);
    return status === "late" || status === "halfDay";
  };

  const getBreakStatus = (startTime, endTime, breakType, username, log) =>
    breakStatusFromRules(
      startTime,
      endTime,
      breakType,
      log ? rulesForLog(log) : rulesFor(username),
    );

  const isHalfDay = (log) => isHalfDayByRules(log, rulesForLog(log));

  const handleShowAll = () => {
    setFilterStatus("all");
    const { from, to } = currentMonthRange();
    setSelectedMonth(monthValueFromDate());
    setFromDate(from);
    setToDate(to);
  };

  const handleMonthChange = (event) => {
    const value = event.target.value;
    setSelectedMonth(value);
    const range = rangeForMonthValue(value);
    if (!range) return;
    setFromDate(range.from);
    setToDate(range.to);
    scheduleReloadForDates(range.from, range.to);
  };

  const handleSearch = async () => {
    const user = String(selectedUser || "all").trim() || "all";
    await loadAttendance(user, fromDate, toDate);
  };

  const openAttendanceHistoryModal = (log) => {
    setHistoryModalLog(log);
  };

  const openBreakEditModal = (log) => {
    setBreakEditLog(log);
    const form = {
      checkin_time: timeInputFromDbValue(log.checkin_time),
      checkout_time: timeInputFromDbValue(log.checkout_time),
      break_morning_start: timeInputFromDbValue(log.break_morning_start),
      break_morning_end: timeInputFromDbValue(log.break_morning_end),
      break_lunch_start: timeInputFromDbValue(log.break_lunch_start),
      break_lunch_end: timeInputFromDbValue(log.break_lunch_end),
      break_evening_start: timeInputFromDbValue(log.break_evening_start),
      break_evening_end: timeInputFromDbValue(log.break_evening_end),
    };
    setBreakEditForm(form);
    setBreakEditInitialForm(form);
    setBreakEditRemark("");
  };

  const closeBreakEditModal = () => {
    setBreakEditLog(null);
    setBreakEditInitialForm(null);
    setBreakEditRemark("");
    setBreakEditSaving(false);
  };

  const saveBreakEdits = async () => {
    if (!breakEditLog) return;
    const dateYmd = attendanceDateYmd(breakEditLog.date);
    if (!dateYmd || !breakEditLog.username) {
      toast.error("Invalid row.");
      return;
    }
    const initial = breakEditInitialForm || breakEditForm;
    const hasChanges = Object.keys(breakEditForm).some(
      (key) => breakEditForm[key] !== initial[key]
    );
    if (!hasChanges) {
      toast.error("No time changes to save.");
      return;
    }
    const remarkTrimmed = breakEditRemark.trim();
    if (!remarkTrimmed) {
      toast.error("Remark is required when changing attendance times.");
      return;
    }
    setBreakEditSaving(true);
    try {
      const payload = {
        edit_remark: remarkTrimmed,
        username: breakEditLog.username,
        date: dateYmd,
        checkin_time: combineDateAndTimeForDb(
          dateYmd,
          breakEditForm.checkin_time
        ),
        checkout_time: combineDateAndTimeForDb(
          dateYmd,
          breakEditForm.checkout_time
        ),
        break_morning_start: combineDateAndTimeForDb(
          dateYmd,
          breakEditForm.break_morning_start
        ),
        break_morning_end: combineDateAndTimeForDb(
          dateYmd,
          breakEditForm.break_morning_end
        ),
        break_lunch_start: combineDateAndTimeForDb(
          dateYmd,
          breakEditForm.break_lunch_start
        ),
        break_lunch_end: combineDateAndTimeForDb(
          dateYmd,
          breakEditForm.break_lunch_end
        ),
        break_evening_start: combineDateAndTimeForDb(
          dateYmd,
          breakEditForm.break_evening_start
        ),
        break_evening_end: combineDateAndTimeForDb(
          dateYmd,
          breakEditForm.break_evening_end
        ),
      };

      const res = await fetch("/api/empcrm/attendance/admin-edit-breaks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || "Failed to save");
      }
      toast.success("Attendance times updated.");
      setEditHistoryRefresh((n) => n + 1);
      await fetchAttendance(
        { from: fromDate, to: toDate, username: selectedUser },
        { machine: true },
      );
      closeBreakEditModal();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBreakEditSaving(false);
    }
  };

  const generateAttendanceTimeline = (userLogs, user) => {
    const allDates = [];

    // Helper: derive half_day_type from start_time / end_time using standard lunch break (13:00).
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

    const endDay = toDate
      ? dayjs(toDate, "YYYY-MM-DD", true)
      : dayjs();
    let startDay;
    if (fromDate) {
      startDay = dayjs(fromDate, "YYYY-MM-DD", true);
    } else if (userLogs.length > 0) {
      startDay = dayjs(attendanceDateYmd(userLogs[userLogs.length - 1].date));
    } else {
      startDay = endDay.subtract(30, "day");
    }
    if (!startDay.isValid()) startDay = endDay.subtract(30, "day");
    if (!endDay.isValid()) {
      return [];
    }

    const dateMap = new Map(
      userLogs.map((log) => [attendanceDateYmd(log.date), log])
    );

    // Create a map of holiday dates for quick lookup
    const holidayMap = new Map(
      holidays.map((h) => [attendanceDateYmd(h.holiday_date), h])
    );

    const withSundayOnLeave = (row, dateString, isWeekend) => {
      if (!isWeekend) return row;
      return {
        ...row,
        isSunday: true,
        sundayPaidWeeklyOff: weeklyOffSundayCountsAsPaid(dateString, {
          holidayMap,
          dateMap,
        }),
        holidayTitle: row.holidayTitle || "Sunday",
      };
    };

    // Create a map of leave dates for the specific user
    const leaveMap = new Map();
    leaves.filter(leave => leave.username === user).forEach((leave) => {
      for (const dateString of leaveDateRangeKeys(
        leave.from_date,
        leave.to_date,
      )) {
        leaveMap.set(dateString, leave);
      }
    });

    // Create a separate map of APPROVED half-day leaves (attendance-page only display)
    // Key: "yyyy-mm-dd" | Value: { is_half_day, half_day_type, leave_type, reason }
    const halfDayLeaveMap = new Map();
    leaves
      .filter(leave => leave.username === user && (leave.is_half_day == 1 || leave.leave_type === 'half-day'))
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

    // Create a map of paid leaves (both full-day and half-day) — used to override timing display
    const paidLeaveMap = new Map();
    leaves
      .filter(leave => leave.username === user && leave.leave_type === 'paid')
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
      const isWeekend = cur.day() === 0;
      const isHoliday = holidayMap.has(dateString);
      const isOnLeave = leaveMap.has(dateString);
      const approvedHalfDay = halfDayLeaveMap.get(dateString) || null;
      const approvedPaidLeave = paidLeaveMap.get(dateString) || null;

      const hasRealPunch =
        existingLog && rowHasMeaningfulCheckinOrCheckout(existingLog);

      // If paid leave exists for this date — display logic:
      //   If attendance punch logs exist → Half-Day Leave (worked half-day + leave half).
      //   No punches → Full leave as usual.
      if (approvedPaidLeave) {
        const leaveIsHalfDay = approvedPaidLeave.is_half_day == 1 || approvedPaidLeave.leave_type === 'half-day';
        const treatAsHalfDay = hasRealPunch || leaveIsHalfDay;
        const derivedType = deriveHalfDayType(approvedPaidLeave.start_time, approvedPaidLeave.end_time);
        const finalHalfType = approvedPaidLeave.half_day_type || derivedType || (hasRealPunch ? "1st_half" : "1st_half");
        allDates.push(
          withSundayOnLeave(
            {
              ...(existingLog ? { ...existingLog } : {}),
              username: existingLog?.username || user,
              date: dateString,
              type: "paidleave",
              leaveType: "Paid",
              leaveReason: approvedPaidLeave.reason || null,
              is_half_day: treatAsHalfDay ? 1 : 0,
              half_day_type: treatAsHalfDay ? finalHalfType : null,
              has_punch_on_leave: hasRealPunch ? 1 : 0,
              missing_work_half_unpaid:
                treatAsHalfDay && !hasRealPunch ? 1 : 0,
            },
            dateString,
            isWeekend,
          ),
        );
      } else if (hasRealPunch) {
        allDates.push({ ...existingLog, type: "present", workedSunday: isWeekend, approvedHalfDay });
      } else {
        const base = existingLog
          ? { ...existingLog, username: existingLog.username || user }
          : { username: user };
        if (isOnLeave) {
          const leaveInfo = leaveMap.get(dateString);
          const isUnpaid = leaveInfo?.leave_type === "unpaid";
          const leaveIsHalfDay = leaveInfo?.is_half_day == 1 || leaveInfo?.leave_type === 'half-day';
          const derivedType = deriveHalfDayType(leaveInfo?.start_time, leaveInfo?.end_time);
          const finalHalfType = leaveInfo?.half_day_type || derivedType;
          allDates.push(
            withSundayOnLeave(
              {
                ...base,
                date: dateString,
                type: isUnpaid ? "unpaidleave" : "leave",
                leaveType: leaveInfo?.leave_type || "Leave",
                leaveReason: leaveInfo?.reason || null,
                is_half_day: leaveIsHalfDay ? 1 : 0,
                half_day_type: leaveIsHalfDay ? finalHalfType : null,
                has_punch_on_leave: 0,
              },
              dateString,
              isWeekend,
            ),
          );
        } else if (isHoliday) {
          const holidayInfo = holidayMap.get(dateString);
          allDates.push({
            ...base,
            date: dateString,
            type: "holiday",
            holidayTitle: holidayInfo?.title || "Holiday",
            holidayDescription: holidayInfo?.description || null,
          });
        } else if (isWeekend) {
          const paidWeeklyOff = weeklyOffSundayCountsAsPaid(dateString, {
            holidayMap,
            dateMap,
          });
          if (paidWeeklyOff) {
            allDates.push({
              ...base,
              date: dateString,
              type: "sunday",
              holidayTitle: "Sunday",
              holidayDescription: null,
            });
          } else {
            allDates.push({
              ...base,
              date: dateString,
              type: "absent",
            });
          }
        } else {
          allDates.push({
            ...base,
            date: dateString,
            type: "absent",
          });
        }
      }
    }
    return allDates;
  };

  // Generate the full attendance timeline based on the last load (applied selection)
  let fullTimeline = [];
  if (appliedUserSelection == null) {
    fullTimeline = [];
  } else if (appliedUserSelection === "all") {
    const usersForTimeline =
      uniqueUsers.length > 0
        ? uniqueUsers
        : [
            ...new Set(
              logs
                .map((l) => String(l.username || "").trim())
                .filter(Boolean),
            ),
          ];
    fullTimeline = usersForTimeline
      .flatMap((user) => {
        const userLogs = logs.filter(
          (log) =>
            normalizeUsernameKey(log.username) === normalizeUsernameKey(user),
        );
        return generateAttendanceTimeline(userLogs, user);
      })
      .sort((a, b) => {
        const dc = attendanceDateYmd(b.date).localeCompare(
          attendanceDateYmd(a.date),
        );
        if (dc !== 0) return dc;
        return String(a.username).localeCompare(String(b.username));
      });
  } else {
    const userLogs = logs.filter(
      (log) =>
        normalizeUsernameKey(log.username) ===
        normalizeUsernameKey(appliedUserSelection),
    );
    fullTimeline = generateAttendanceTimeline(
      userLogs,
      appliedUserSelection,
    ).reverse();
  }

  const timelineLogKey = (log) =>
    `${log.username}|${attendanceDateYmd(log.date)}`;

  const inSelectedDateRange = (log) => {
    const logYmd = attendanceDateYmd(log.date);
    if (!logYmd) return false;
    if (fromDate && logYmd < fromDate) return false;
    if (toDate && logYmd > toDate) return false;
    return true;
  };

  const dateRangedTimeline = fullTimeline.filter(inSelectedDateRange);

  const {
    summary,
    halfDayKeys,
    presentKeys,
    absentKeys,
    leaveKeys,
    sundayKeys,
    holidayKeys,
    lateDayKeys,
  } = (() => {
    const sorted = [...dateRangedTimeline].sort(
      (a, b) => new Date(a.date) - new Date(b.date),
    );
    const halfDayKeys = new Set();
    const presentKeys = new Set();
    const absentKeys = new Set();
    const leaveKeys = new Set();
    const sundayKeys = new Set();
    const holidayKeys = new Set();
    const lateDayKeys = new Set();
    const acc = {
      present: 0,
      absents: 0,
      leaves: 0,
      holidays: 0,
      sundays: 0,
      halfDays: 0,
      lateDays: 0,
    };
    const graceCounters = {};

    for (const log of sorted) {
      const rowKey = timelineLogKey(log);
      if (log.type === "absent") {
        acc.absents++;
        absentKeys.add(rowKey);
      }
      if (
        log.type === "leave" ||
        log.type === "paidleave" ||
        log.type === "unpaidleave"
      ) {
        if (log.is_half_day == 1) {
          if (isPaidLeaveRow(log)) {
            acc.leaves += 0.5;
            leaveKeys.add(rowKey);
            if (log.has_punch_on_leave == 1) {
              acc.present += 0.5;
              presentKeys.add(rowKey);
              if (
                logShowsAttendancePunchDetails(log) &&
                isLateDaySummary(log, rulesForLog(log))
              ) {
                acc.lateDays++;
                lateDayKeys.add(rowKey);
              }
            } else {
              acc.absents += 0.5;
              absentKeys.add(rowKey);
            }
          } else if (isUnpaidLeaveRow(log)) {
            acc.absents += 0.5;
            absentKeys.add(rowKey);
          } else {
            acc.halfDays++;
            halfDayKeys.add(rowKey);
          }
        } else if (isUnpaidLeaveRow(log)) {
          acc.absents += 1;
          absentKeys.add(rowKey);
        } else {
          acc.leaves += 1;
          leaveKeys.add(rowKey);
        }
      }
      if (log.type === "holiday") {
        acc.holidays++;
        holidayKeys.add(rowKey);
      }
      // Leave rows on Sunday count under Leaves only — not Sundays (same as salary).
      const isLeaveRow =
        log.type === "leave" ||
        log.type === "paidleave" ||
        log.type === "unpaidleave";
      if (!isLeaveRow && (log.type === "sunday" || log.isSunday)) {
        acc.sundays++;
        sundayKeys.add(rowKey);
      }
      if (log.type === "present") {
        const presentCredit = presentCreditForPresentRow(log);
        if (presentCredit > 0) {
          acc.present += presentCredit;
          presentKeys.add(rowKey);
        }
        const username = log.username;
        if (!graceCounters[username]) {
          graceCounters[username] = 0;
        }
        let halfDayFlag;
        if (isPayrollHalfDayFromUnapprovedAutoCheckout(log)) {
          halfDayFlag = true;
        } else {
          const result = isHalfDayWithGrace(
            log,
            rulesForLog(log),
            graceCounters[username],
          );
          halfDayFlag = result.isHalfDay;
          graceCounters[username] = result.graceUsed;
        }
        if (countsHalfDayInSummaryForPresent(log, halfDayFlag ? "halfDay" : "regular")) {
          acc.halfDays++;
          halfDayKeys.add(rowKey);
        }
        if (isLateDaySummary(log, rulesForLog(log))) {
          acc.lateDays++;
          lateDayKeys.add(rowKey);
        }
      }
    }

    return {
      summary: acc,
      halfDayKeys,
      presentKeys,
      absentKeys,
      leaveKeys,
      sundayKeys,
      holidayKeys,
      lateDayKeys,
    };
  })();

  const toggleSummaryCardFilter = (kind) => {
    setFilterStatus((prev) => (prev === kind ? "all" : kind));
  };

  const summaryCardClass = (kind) => {
    const active = filterStatus === kind;
    return [
      "p-4 rounded-lg shadow-sm text-center transition-colors duration-200 cursor-pointer select-none",
      active
        ? "bg-white ring-2 ring-indigo-500 shadow-md"
        : "bg-gray-50 hover:bg-gray-100",
    ].join(" ");
  };

  const filteredLogs = dateRangedTimeline.filter((log) => {
    const key = timelineLogKey(log);
    if (filterStatus === "present") return presentKeys.has(key);
    if (filterStatus === "absent") return absentKeys.has(key);
    if (filterStatus === "leave") return leaveKeys.has(key);
    if (filterStatus === "sunday") return sundayKeys.has(key);
    if (filterStatus === "holiday") return holidayKeys.has(key);
    if (filterStatus === "halfDay") return halfDayKeys.has(key);
    if (filterStatus === "late") return lateDayKeys.has(key);
    if (filterStatus === "onTime") {
      const checkinStatus = getCheckinStatus(log.checkin_time, log);
      const checkoutStatus = getCheckoutStatus(log.checkout_time, log);
      return (
        logShowsAttendancePunchDetails(log) &&
        checkinStatus !== "late" &&
        checkinStatus !== "halfDay" &&
        checkoutStatus !== "late" &&
        checkoutStatus !== "halfDay"
      );
    }
    return true;
  });

  const handleDownload = async () => {
    if (appliedUserSelection == null) {
      toast.error("Please click Search to load data first.");
      return;
    }
    try {
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet("Attendance Report");

      // Define columns to match your data structure
      worksheet.columns = [
        { header: "Date", key: "Date", width: 15 },
        { header: "User", key: "User", width: 20 },
        { header: "Emp ID", key: "EmpId", width: 12 },
        { header: "Machine code", key: "MachineCode", width: 14 },
        { header: "Type", key: "Type", width: 12 },
        { header: "Checkin", key: "Checkin", width: 12 },
        { header: "Checkin Photo", key: "CheckinPhoto", width: 30 },
        { header: "Checkout", key: "Checkout", width: 12 },
        { header: "Morning Break", key: "MorningBreak", width: 20 },
        { header: "Lunch Break", key: "LunchBreak", width: 20 },
        { header: "Evening Break", key: "EveningBreak", width: 20 },
        { header: "Checkin Address", key: "CheckinAddress", width: 30 },
        { header: "Checkout Address", key: "CheckoutAddress", width: 30 },
        { header: "Admin Remark", key: "AdminRemark", width: 36 },
      ];

      // Map and add rows
      filteredLogs.forEach((log) => {
        worksheet.addRow({
          Date: formatCrmDateOnly(log.date),
          User: log.username,
          EmpId: log.employee_id ?? "",
          MachineCode: log.machine_code || "",
          Type: log.type === "present" ? "Present" : log.type === "absent" ? "Absent" : log.type === "leave" ? "Leave" : "Holiday",
          Checkin: log.checkin_time ? formatTime(log.checkin_time) : "",
          CheckinPhoto: log.has_checkin_photo ? "Yes" : "",
          Checkout: log.checkout_time ? formatTime(log.checkout_time) : "",
          MorningBreak: log.break_morning_start
            ? `${formatTime(log.break_morning_start)} - ${formatTime(log.break_morning_end)}`
            : "",
          LunchBreak: log.break_lunch_start
            ? `${formatTime(log.break_lunch_start)} - ${formatTime(log.break_lunch_end)}`
            : "",
          EveningBreak: log.break_evening_start
            ? `${formatTime(log.break_evening_start)} - ${formatTime(log.break_evening_end)}`
            : "",
          CheckinAddress: log.checkin_address || "",
          CheckoutAddress: log.checkout_address || "",
          AdminRemark: log.admin_time_edit_remark || "",
        });
      });

      // Style the header row to make it look professional
      worksheet.getRow(1).font = { bold: true };

      // Generate the buffer and trigger download
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "attendance_report.xlsx";
      anchor.click();
      window.URL.revokeObjectURL(url);

      toast.success("Download successful!");
    } catch (error) {
      console.error("Export failed:", error);
      toast.error("Failed to generate Excel file.");
    }
  };

  return (
    <>
      <div className="w-full py-2 sm:py-4">
        <div className="bg-white shadow-md rounded-lg p-4 sm:p-5 mb-4 sm:mb-6">
          <h1 className="text-3xl font-bold text-gray-900 mb-4 text-center">
            Attendance details
          </h1>

          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-center sm:gap-4">
            <label className="flex flex-col gap-1 text-sm font-medium text-gray-700 sm:min-w-[200px]">
              Employee
              <select
                value={selectedUser}
                onChange={handleEmployeeChange}
                disabled={metaLoading || searchLoading}
                className="rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100 disabled:text-gray-500"
              >
                {metaLoading && uniqueUsers.length === 0 ? (
                  <option value="all">Loading employees…</option>
                ) : (
                  <>
                    <option value="all">All Employees</option>
                    {uniqueUsers.map((user) => (
                      <option key={user} value={user}>
                        {formatAttendanceUserLabel(user)}
                      </option>
                    ))}
                  </>
                )}
              </select>
            </label>
            <button
              type="button"
              onClick={handleSearch}
              disabled={searchLoading || metaLoading}
              className="inline-flex items-center justify-center gap-2 rounded-md bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {searchLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}
              {searchLoading ? "Loading…" : "Search"}
            </button>
            <button
              type="button"
              onClick={openHolidayModal}
              className="rounded-md bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Holiday List
            </button>
            <AttendanceBulkImportPanel
              onComplete={() => {
                const user = String(selectedUser || "all").trim() || "all";
                void loadAttendance(user, fromDate, toDate);
              }}
            />
          </div>

          {searchLoading ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50/80 py-16 text-slate-600">
              <Loader2 className="h-12 w-12 animate-spin text-indigo-600" />
              <p className="mt-4 text-sm font-medium">Loading attendance…</p>
              <p className="mt-1 text-xs text-slate-500">
                CRM logs + machine punches for the selected range
              </p>
            </div>
          ) : appliedUserSelection === null ? (
            <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 py-12 text-center text-sm text-slate-600">
              Loading failed — click <span className="font-medium">Search</span> to
              reload all employees for the selected dates.
            </p>
          ) : (
            <>
          <div className="grid grid-cols-2 md:grid-cols-7 gap-4 mb-8 text-center">
            <button
              type="button"
              onClick={() => toggleSummaryCardFilter("present")}
              className={summaryCardClass("present")}
              title="Filter list to present days"
            >
              <p className="text-2xl font-bold text-green-600">
                {formatLeaveSummaryDays(summary.present)}
              </p>
              <p className="text-sm text-gray-500">Present</p>
              <p className="text-[11px] text-gray-400 mt-0.5">
                Full day = 1; unapproved auto check-out = 0.5
              </p>
            </button>
            <button
              type="button"
              onClick={() => toggleSummaryCardFilter("absent")}
              className={summaryCardClass("absent")}
              title="Filter list to absent days"
            >
              <p className="text-2xl font-bold text-orange-600">{summary.absents}</p>
              <p className="text-sm text-gray-500">Absent</p>
            </button>
            <button
              type="button"
              onClick={() => toggleSummaryCardFilter("leave")}
              className={summaryCardClass("leave")}
              title="Filter list to leave days"
            >
              <p className="text-2xl font-bold text-blue-600">
                {formatLeaveSummaryDays(summary.leaves)}
              </p>
              <p className="text-sm text-gray-500">Leaves</p>
              <p className="text-[11px] text-gray-400 mt-0.5">
                Full day = 1, paid half-day = 0.5
              </p>
            </button>
            <button
              type="button"
              onClick={() => toggleSummaryCardFilter("sunday")}
              className={summaryCardClass("sunday")}
              title="Filter list to Sundays"
            >
              <p className="text-2xl font-bold text-purple-600">
                {summary.sundays}
              </p>
              <p className="text-sm text-gray-500">Sundays</p>
            </button>
            <button
              type="button"
              onClick={() => toggleSummaryCardFilter("holiday")}
              className={summaryCardClass("holiday")}
              title="Filter list to holidays"
            >
              <p className="text-2xl font-bold text-indigo-600">
                {summary.holidays}
              </p>
              <p className="text-sm text-gray-500">Holidays</p>
            </button>
            <button
              type="button"
              onClick={() => toggleSummaryCardFilter("halfDay")}
              className={summaryCardClass("halfDay")}
              title="Filter list to half-days"
            >
              <p className="text-2xl font-bold text-yellow-500">
                {summary.halfDays}
              </p>
              <p className="text-sm text-gray-500">Half-Days</p>
            </button>
            <button
              type="button"
              onClick={() => toggleSummaryCardFilter("late")}
              className={summaryCardClass("late")}
              title="Filter list to late days"
            >
              <p className="text-2xl font-bold text-red-600">
                {summary.lateDays}
              </p>
              <p className="text-sm text-gray-500">Late Days</p>
            </button>
          </div>

          <div className="flex flex-col md:flex-row md:items-center justify-between mb-4 gap-4">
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
                <span className="inline-block w-4 h-4 rounded-full bg-purple-300 mr-2"></span>
                <p className="text-sm text-gray-700">Sunday</p>
              </div>
              <div className="flex items-center">
                <span className="inline-block w-4 h-4 rounded-full bg-indigo-300 mr-2"></span>
                <p className="text-sm text-gray-700">Holiday</p>
              </div>
            </div>

            <div className="flex flex-col items-stretch gap-2 w-full md:w-auto md:items-end">
              <div className="flex flex-wrap items-center justify-end gap-2">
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
              <input
                type="month"
                value={selectedMonth}
                onChange={handleMonthChange}
                aria-label="Select attendance month"
                className="w-[9.5rem] rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <TypeableDateFilterInput
                value={fromDate}
                onChange={handleFromDateChange}
                placeholder="From Date"
                wrapperClassName="relative flex w-[10.5rem] sm:w-36 shrink-0 items-stretch"
                className="px-3 py-2 w-full border rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <TypeableDateFilterInput
                value={toDate}
                onChange={handleToDateChange}
                placeholder="To Date"
                wrapperClassName="relative flex w-[10.5rem] sm:w-36 shrink-0 items-stretch"
                className="px-3 py-2 w-full border rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => toggleSummaryCardFilter("late")}
                className={`px-4 py-2 rounded-md font-medium text-sm transition-colors duration-200 ${filterStatus === "late"
                  ? "bg-red-500 text-white shadow-md"
                  : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                  }`}
              >
                Show Late
              </button>
              <button
                type="button"
                onClick={() => toggleSummaryCardFilter("halfDay")}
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
                onClick={handleDownload}
                className="px-4 py-2 rounded-md font-medium text-sm bg-blue-500 text-white shadow-md hover:bg-blue-600 transition-colors duration-200"
              >
                Download
              </button>
              </div>
            </div>
          </div>
            </>
          )}
        </div>

        {appliedUserSelection !== null && (
        <div className="h-[70vh] overflow-y-auto">
          {/* Card View for Mobile (md and below) */}
          <div className="grid grid-cols-1 gap-4 md:hidden">
            {filteredLogs.length > 0 ? (
              filteredLogs.map((log, index) => (
                <div
                  key={index}
                  className={`rounded-lg shadow-md p-4 space-y-2 ${log.type === "absent"
                    ? "bg-orange-50"
                    : log.type === "leave" || log.type === "paidleave" || log.type === "unpaidleave"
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
                      {log.approvedHalfDay && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-orange-100 text-orange-700 border border-orange-200">
                          <Sun className="w-3 h-3" />
                          Half-Day · {log.approvedHalfDay.half_day_type === "1st_half" ? "1st Half" : "2nd Half"}
                        </span>
                      )}
                    </span>
                  </div>
                  {(log.type === "leave" ||
                    log.type === "paidleave" ||
                    log.type === "unpaidleave") && (
                    <div className="rounded-md bg-blue-50/80 px-3 py-2">
                      <LeaveDayStatusBlock log={log} className="text-left" />
                    </div>
                  )}
                  {log.type === "present" && (
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-gray-900">
                        Status:
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          halfDayKeys.has(timelineLogKey(log))
                            ? "bg-orange-100 text-orange-700"
                            : "bg-green-100 text-green-700"
                        }`}
                      >
                        {halfDayKeys.has(timelineLogKey(log)) ? "Half Day" : "Present"}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-gray-900">
                      User:
                    </span>
                    <span className="text-sm text-gray-700 text-right">
                      {formatAttendanceUserLabel(log.username)}
                      {log.employee_id != null ? (
                        <span className="block text-xs text-gray-500">
                          Emp ID: {log.employee_id}
                        </span>
                      ) : null}
                      {log.machine_code ? (
                        <span className="block text-xs text-gray-500">
                          Machine: {log.machine_code}
                        </span>
                      ) : null}
                    </span>
                  </div>
                  {logShowsAttendancePunchDetails(log) ? (
                    <>
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-gray-900">
                          Check-in:
                        </span>
                        <span
                          className={`text-sm ${(() => {
                            if (
                              isAutomaticSystemCheckinDay(log) ||
                              isAutomaticCheckinAddress(log.checkin_address)
                            ) {
                              return "text-red-600 font-bold";
                            }
                            const status = getCheckinStatus(log.checkin_time, log);
                            if (status === 'halfDay') return 'text-yellow-600';
                            if (status === 'late') return 'text-red-600';
                            if (status === 'onTime') return 'text-green-600';
                            if (status === 'grace') return 'text-yellow-600';
                            return 'text-green-600';
                          })()
                            }`}
                        >
                          <span className="inline-flex items-center gap-0.5">
                            <AttendanceDualSourceTimeCell
                              log={log}
                              field="checkin"
                              mergedFallback={<CheckinTimeDisplay log={log} />}
                              checkinExtra={checkinLogLineExtra}
                            />
                          </span>
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-gray-900">
                          Check-in Address:
                        </span>
                        {isAutomaticCheckinAddress(log.checkin_address) ? (
                          <span
                            className="inline-flex items-center gap-1 text-sm text-red-600 font-bold"
                            title={AUTO_CHECKIN_ABSENT_WARNING_TITLE}
                          >
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                            {AUTO_CHECKOUT_ATTENDANCE_ADDRESS}
                          </span>
                        ) : isMachineAttendanceAddress(log.checkin_address) ? (
                          <span className="text-sm font-medium text-indigo-700">
                            {MACHINE_ATTENDANCE_ADDRESS}
                          </span>
                        ) : (
                          <ViewAddressLink
                            title={`Check-in — ${log.username}`}
                            address={log.checkin_address}
                            latitude={log.checkin_latitude}
                            longitude={log.checkin_longitude}
                            onOpen={openAddressMap}
                            className="text-sm"
                          />
                        )}
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-gray-900">
                          Check-in Photo:
                        </span>
                        <CheckinPhotoCell
                          username={log.username}
                          dateYmd={attendanceDateYmd(log.date)}
                          hasPhoto={Boolean(log.has_checkin_photo)}
                          thumbClassName="h-12 w-12"
                        />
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
                            // Early checkout or missing checkout always shows as half-day for display
                            const isHalfDayStatus = isHalfDay(log);
                            if (isHalfDayStatus) return 'text-yellow-600';
                            if (status === 'late') return 'text-red-600';
                            if (status === 'grace') return 'text-orange-600';
                            return 'text-green-600';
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
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-gray-900 shrink-0">
                          Check-out Address:
                        </span>
                        <span className="text-sm text-gray-700 flex items-center gap-1.5 justify-end text-right min-w-0">
                          <CheckoutAddressCell
                            log={log}
                            title={`Check-out — ${log.username}`}
                            onOpen={openAddressMap}
                            className="text-sm"
                          />
                          {log.regularization ? (
                            <span className="relative inline-flex shrink-0 group/regm">
                              <Info
                                className="w-4 h-4 text-teal-600 cursor-help"
                                aria-label="Regularization details"
                              />
                              <span className="absolute right-0 bottom-full mb-2 z-30 w-64 px-3 py-2 bg-gray-900 text-white text-xs rounded-md shadow-lg opacity-0 invisible group-hover/regm:opacity-100 group-hover/regm:visible transition-all pointer-events-none">
                                <div className="space-y-1.5 text-left whitespace-normal">
                                  <p>
                                    <span className="text-gray-400">
                                      Username (created request):{" "}
                                    </span>
                                    {log.regularization.createdBy}
                                  </p>
                                  <p>
                                    <span className="text-gray-400">
                                      Reviewed by:{" "}
                                    </span>
                                    {log.regularization.approvedBy}
                                  </p>
                                  <p>
                                    <span className="text-gray-400">
                                      Reason:{" "}
                                    </span>
                                    {log.regularization.reason}
                                  </p>
                                </div>
                              </span>
                            </span>
                          ) : null}
                        </span>
                      </div>
                      {log.admin_time_edit_remark ? (
                        <div className="rounded-md bg-red-50 border border-red-100 px-3 py-2">
                          <p className="text-xs font-semibold text-red-800 mb-1">
                            Admin remark
                          </p>
                          <AdminTimeEditRemark remark={log.admin_time_edit_remark} />
                        </div>
                      ) : null}
                      <div className="pt-2 border-t border-gray-100 space-y-2">
                            {/* <button
                              type="button"
                              onClick={() => openEditModal(log)}
                              className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-100"
                            >
                              <Pencil className="h-4 w-4" aria-hidden />
                              Edit Log
                            </button> */}
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => openBreakEditModal(log)}
                                className="inline-flex flex-1 items-center justify-center gap-2 rounded-md border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm font-medium text-indigo-700 hover:bg-indigo-100"
                              >
                                <Pencil className="h-4 w-4" aria-hidden />
                                Edit times
                              </button>
                              <button
                                type="button"
                                onClick={() => openAttendanceHistoryModal(log)}
                                className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white px-3 py-2 text-slate-700 hover:bg-slate-50"
                                title="View edit history"
                                aria-label="View edit history"
                              >
                                <History className="h-4 w-4" aria-hidden />
                              </button>
                            </div>
                            {/* <button
                              type="button"
                              onClick={() => openDeleteDialog(log)}
                              className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-100"
                            >
                              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                              </svg>
                              Delete Log
                            </button> */}
                          </div>
                    </>
                  ) : (
                    <div className="text-center py-4">
                      {(log.type === "leave" || log.type === "paidleave" || log.type === "unpaidleave") ? (
                        <>
                          <p className={`text-lg font-bold ${log.is_half_day == 1 ? "text-orange-600" : ""}`}>
                            {log.is_half_day == 1
                              ? "Half Day"
                              : log.type === "unpaidleave"
                                ? "Unpaid Leave"
                                : "Leave"}
                          </p>
                          {log.is_half_day == 1 && (
                            <span className="inline-flex items-center gap-1 mt-2 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-orange-100 text-orange-700 border border-orange-200">
                              <Sun className="w-3 h-3" />
                              {log.half_day_type === "2nd_half" ? "2nd Half" : "1st Half"}
                            </span>
                          )}
                          {log.leaveType && (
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
                      {!(log.type === "leave" || log.type === "paidleave" || log.type === "unpaidleave") && log.leaveType && (
                        <p className="text-sm text-gray-600 mt-1 capitalize">{log.leaveType} Leave</p>
                      )}
                      {log.holidayTitle && log.holidayTitle !== "Weekend" && log.holidayTitle !== "Sunday" && (
                        <p className="text-sm text-gray-600 mt-1">{log.holidayTitle}</p>
                      )}
                      {log.holidayDescription && (
                        <p className="text-xs text-gray-500 mt-1">{log.holidayDescription}</p>
                      )}
                      {log.type === "absent" && (
                        <div className="mt-3">
                          <button
                            type="button"
                            onClick={() => openAbsentRegularizeModal(log)}
                            className="px-3 py-1.5 rounded-md text-xs font-medium bg-teal-600 text-white hover:bg-teal-700"
                          >
                            Regularize
                          </button>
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
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider min-w-[200px]">
                    Leave / Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    User
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Emp ID
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Machine code
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Check-in
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Check-in Photo
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Check-in Address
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
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Check-out Address
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider min-w-[140px]">
                    Remark
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {filteredLogs.length > 0 ? (
                  filteredLogs.map((log, index) => (
                    <tr
                      key={index}
                      className={`transition-colors duration-150 ${log.workedSunday ? "bg-pink-200 hover:bg-pink-300" : "hover:bg-gray-50"}`}
                    >
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                        {formatCrmDateOnly(log.date)}
                        {log.workedSunday && (
                          <span className="ml-2 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-purple-100 text-purple-700 border border-purple-200">
                            Working Sunday
                          </span>
                        )}
                        {log.approvedHalfDay && (
                          <span className="ml-2 mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-orange-100 text-orange-700 border border-orange-200">
                            <Sun className="w-3 h-3" />
                            Half-Day · {log.approvedHalfDay.half_day_type === "1st_half" ? "1st Half" : "2nd Half"}
                          </span>
                        )}
                      </td>
                      <td
                        className={`px-4 py-4 text-sm align-top max-w-xs ${
                          log.type === "leave" ||
                          log.type === "paidleave" ||
                          log.type === "unpaidleave"
                            ? "bg-blue-50/80"
                            : ""
                        }`}
                      >
                        {log.type === "present" ? (
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                              halfDayKeys.has(timelineLogKey(log))
                                ? "bg-orange-100 text-orange-700"
                                : "bg-green-100 text-green-700"
                            }`}
                          >
                            {halfDayKeys.has(timelineLogKey(log))
                              ? "Half Day"
                              : "Present"}
                          </span>
                        ) : (
                          <LeaveDayStatusBlock log={log} className="text-left" />
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {formatAttendanceUserLabel(log.username)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {log.employee_id != null && log.employee_id !== ""
                          ? log.employee_id
                          : "—"}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {log.machine_code || "—"}
                      </td>
                      {logShowsAttendancePunchDetails(log) ? (
                        <>
                          <td
                            className={`relative overflow-visible px-6 py-4 whitespace-nowrap text-sm text-gray-500 ${(() => {
                              if (
                                isAutomaticSystemCheckinDay(log) ||
                                isAutomaticCheckinAddress(log.checkin_address)
                              ) {
                                return "bg-red-100";
                              }
                              const status = getCheckinStatus(log.checkin_time, log);
                              if (status === 'halfDay') return 'bg-yellow-100';
                              if (status === 'late') return 'bg-red-100';
                              if (status === 'onTime') return 'bg-green-100';
                              if (status === 'grace') return 'bg-yellow-100';
                              return '';
                            })()
                              }`}
                          >
                            <AttendanceDualSourceTimeCell
                              log={log}
                              field="checkin"
                              mergedFallback={<CheckinTimeDisplay log={log} />}
                              checkinExtra={checkinLogLineExtra}
                            />
                          </td>
                          <td className="px-6 py-4 text-sm text-gray-500">
                            <CheckinPhotoCell
                              username={log.username}
                              dateYmd={attendanceDateYmd(log.date)}
                              hasPhoto={Boolean(log.has_checkin_photo)}
                            />
                          </td>
                          <td className="px-6 py-4 text-sm text-gray-500">
                            {isAutomaticCheckinAddress(log.checkin_address) ? (
                              <span
                                className="inline-flex items-center gap-1 text-red-600 font-bold"
                                title={AUTO_CHECKIN_ABSENT_WARNING_TITLE}
                              >
                                <AlertTriangle className="w-4 h-4 shrink-0" />
                                {AUTO_CHECKOUT_ATTENDANCE_ADDRESS}
                              </span>
                            ) : isMachineAttendanceAddress(log.checkin_address) ? (
                              <span className="font-medium text-indigo-700">
                                {MACHINE_ATTENDANCE_ADDRESS}
                              </span>
                            ) : (
                              <ViewAddressLink
                                title={`Check-in — ${log.username} (${attendanceDateYmd(log.date)})`}
                                address={log.checkin_address}
                                latitude={log.checkin_latitude}
                                longitude={log.checkin_longitude}
                                onOpen={openAddressMap}
                              />
                            )}
                          </td>
                          <td
                            className={`px-6 py-4 whitespace-nowrap text-sm text-gray-500 ${(() => {
                              const status = getBreakStatus(log.break_morning_start, log.break_morning_end, 'morning', log.username, log);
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
                              const status = getBreakStatus(log.break_lunch_start, log.break_lunch_end, 'lunch', log.username, log);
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
                              const status = getBreakStatus(log.break_evening_start, log.break_evening_end, 'evening', log.username, log);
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
                              if (status === 'halfDay') return 'bg-yellow-100';
                              if (status === 'late') return 'bg-red-100';
                              if (status === 'grace') return 'bg-orange-100';
                              if (status === 'onTime') return 'bg-green-100';
                              return '';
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
                          <td className="px-6 py-4 text-sm text-gray-500">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <CheckoutAddressCell
                                log={log}
                                title={`Check-out — ${log.username} (${attendanceDateYmd(log.date)})`}
                                onOpen={openAddressMap}
                              />
                              {log.regularization ? (
                                <span className="relative inline-flex group/coreg">
                                  <Info
                                    className="w-4 h-4 text-teal-600 cursor-help shrink-0"
                                    aria-label="Regularization details"
                                  />
                                  <span className="absolute left-1/2 -translate-x-1/2 bottom-full mb-2 z-20 w-64 px-3 py-2 bg-gray-900 text-white text-xs rounded-md shadow-lg opacity-0 invisible group-hover/coreg:opacity-100 group-hover/coreg:visible transition-all pointer-events-none">
                                    <div className="space-y-1.5 text-left whitespace-normal">
                                      <p>
                                        <span className="text-gray-400">
                                          Username (created request):{" "}
                                        </span>
                                        {log.regularization.createdBy}
                                      </p>
                                      <p>
                                        <span className="text-gray-400">
                                          Reviewed by:{" "}
                                        </span>
                                        {log.regularization.approvedBy}
                                      </p>
                                      <p>
                                        <span className="text-gray-400">
                                          Reason:{" "}
                                        </span>
                                        {log.regularization.reason}
                                      </p>
                                    </div>
                                  </span>
                                </span>
                              ) : null}
                            </div>
                          </td>
                          <td className="px-6 py-4 text-sm max-w-[220px] align-top">
                            <AdminTimeEditRemark remark={log.admin_time_edit_remark} />
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm">
                            <div className="flex flex-wrap gap-2">
                              {/* <button
                                type="button"
                                onClick={() => openEditModal(log)}
                                className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100"
                                title="Edit attendance log"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden />
                                Edit Log
                              </button> */}
                              <button
                                type="button"
                                onClick={() => openBreakEditModal(log)}
                                className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
                                title="Edit check-in, check-out, and break times"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => openAttendanceHistoryModal(log)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                title="View edit history"
                                aria-label="View edit history"
                              >
                                <History className="h-3.5 w-3.5" aria-hidden />
                              </button>
                              {/* <button
                                type="button"
                                onClick={() => openDeleteDialog(log)}
                                className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
                                title="Delete attendance log"
                              >
                                <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                </svg>
                                Delete
                              </button> */}
                            </div>
                          </td>
                        </>
                      ) : (
                        <td
                          colSpan="8"
                          className={`px-6 py-4 text-center ${log.type === "absent"
                            ? "bg-orange-50 text-orange-700"
                            : log.type === "leave"
                              ? "bg-blue-50 text-blue-700"
                              : log.type === "paidleave" || log.type === "unpaidleave"
                                ? "bg-blue-50 text-blue-700"
                              : log.type === "sunday"
                                ? "bg-purple-50 text-purple-700"
                                : "bg-indigo-50 text-indigo-700"
                            }`}
                        >
                          {(log.type === "leave" ||
                            log.type === "paidleave" ||
                            log.type === "unpaidleave") ? (
                            <span className="text-sm text-gray-400">—</span>
                          ) : (
                          <p className="font-bold text-lg">
                            {log.type === "absent"
                              ? "Absent"
                              : log.type === "sunday"
                                  ? "Sunday"
                                  : "Holiday"}
                          </p>
                          )}
                          {log.holidayTitle && log.holidayTitle !== "Weekend" && log.holidayTitle !== "Sunday" && (
                            <p className="text-sm mt-1">{log.holidayTitle}</p>
                          )}
                          {log.holidayDescription && (
                            <p className="text-xs text-gray-500 mt-1">{log.holidayDescription}</p>
                          )}
                          {log.type === "absent" && (
                            <div className="mt-3 flex justify-center">
                              <button
                                type="button"
                                onClick={() => openAbsentRegularizeModal(log)}
                                className="px-3 py-1.5 rounded-md text-xs font-medium bg-teal-600 text-white hover:bg-teal-700"
                              >
                                Regularize
                              </button>
                            </div>
                          )}
                        </td>
                      )}
                      {!logShowsAttendancePunchDetails(log) ? (
                        <>
                          <td className="px-6 py-4 text-sm max-w-[220px] align-top">
                            <AdminTimeEditRemark remark={log.admin_time_edit_remark} />
                          </td>
                          <td className="px-6 py-4 text-sm text-gray-400">—</td>
                        </>
                      ) : null}
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan="15"
                      className="px-6 py-4 text-center text-gray-500"
                    >
                      No attendance logs found for the selected filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
        )}
      </div>
      {breakEditLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div
            className="bg-white rounded-lg shadow-lg w-full max-w-lg max-h-[90vh] overflow-y-auto p-4"
            role="dialog"
            aria-labelledby="break-edit-title"
          >
            <div className="flex items-center justify-between mb-3">
              <h3 id="break-edit-title" className="text-lg font-semibold">
                Edit attendance times
              </h3>
              <button
                type="button"
                onClick={closeBreakEditModal}
                className="text-gray-500 hover:text-gray-800 text-xl leading-none"
                aria-label="Close"
              >
                ✕
              </button>
            </div>
            <p className="text-sm text-gray-600 mb-4">
              {breakEditLog.username} ·{" "}
              {formatCrmDateOnly(breakEditLog.date)}
            </p>
            <p className="text-xs text-gray-500 mb-3">
              Leave a field empty to clear that time. Times use the attendance
              date (IST). If you change check-in or check-out, the address is
              saved as Admin (no GPS).
            </p>
            <div className="space-y-4">
              {[
                {
                  section: null,
                  fields: [
                    ["Check-in", "checkin_time"],
                    ["Check-out", "checkout_time"],
                  ],
                },
                {
                  section: "Morning break",
                  fields: [
                    ["Start", "break_morning_start"],
                    ["End", "break_morning_end"],
                  ],
                },
                {
                  section: "Lunch break",
                  fields: [
                    ["Start", "break_lunch_start"],
                    ["End", "break_lunch_end"],
                  ],
                },
                {
                  section: "Evening break",
                  fields: [
                    ["Start", "break_evening_start"],
                    ["End", "break_evening_end"],
                  ],
                },
              ].map(({ section, fields }) => (
                <div key={section ?? "punch"}>
                  {section ? (
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
                      {section}
                    </p>
                  ) : null}
                  <div className="grid grid-cols-2 gap-3">
                    {fields.map(([label, key]) => (
                      <label
                        key={key}
                        className="flex flex-col gap-1 text-sm font-medium text-gray-700 min-w-0"
                      >
                        {label}
                        <input
                          type="time"
                          step={60}
                          value={breakEditForm[key]}
                          onChange={(e) =>
                            setBreakEditForm((f) => ({
                              ...f,
                              [key]: e.target.value,
                            }))
                          }
                          className="w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <label className="mt-4 flex flex-col gap-1.5 text-sm font-medium text-gray-700">
              Remark
              <span className="text-xs font-normal text-gray-500">
                Required whenever you change any attendance time.
              </span>
              <textarea
                value={breakEditRemark}
                onChange={(e) => setBreakEditRemark(e.target.value)}
                rows={3}
                maxLength={512}
                required
                placeholder="Reason for this change…"
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm font-normal shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </label>
            <AttendanceEditHistoryPanel
              className="mt-5 pt-4 border-t border-gray-200"
              username={breakEditLog.username}
              logDate={attendanceDateYmd(breakEditLog.date)}
              refreshToken={editHistoryRefresh}
            />
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={closeBreakEditModal}
                disabled={breakEditSaving}
                className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveBreakEdits}
                disabled={breakEditSaving}
                className="inline-flex items-center justify-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-70"
              >
                {breakEditSaving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : null}
                Save
              </button>
            </div>
          </div>
        </div>
      )}
      {historyModalLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div
            className="bg-white rounded-lg shadow-lg w-full max-w-lg max-h-[90vh] overflow-y-auto p-4"
            role="dialog"
            aria-labelledby="attendance-history-title"
          >
            <div className="flex items-center justify-between mb-3">
              <h3 id="attendance-history-title" className="text-lg font-semibold">
                Edit history
              </h3>
              <button
                type="button"
                onClick={() => setHistoryModalLog(null)}
                className="text-gray-500 hover:text-gray-800 text-xl leading-none"
                aria-label="Close"
              >
                ✕
              </button>
            </div>
            <p className="text-sm text-gray-600 mb-4">
              {historyModalLog.username} ·{" "}
              {formatCrmDateOnly(historyModalLog.date)}
            </p>
            <AttendanceEditHistoryPanel
              username={historyModalLog.username}
              logDate={attendanceDateYmd(historyModalLog.date)}
              refreshToken={editHistoryRefresh}
            />
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setHistoryModalLog(null)}
                className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
      <AttendanceAddressMapModal
        open={addressMapOpen}
        payload={addressMapPayload}
        onClose={() => {
          setAddressMapOpen(false);
          setAddressMapPayload(null);
        }}
      />
      <AttendanceRegularizeModal
        open={regModalOpen}
        log={regModalLog}
        logDateKey={regModalDateKey}
        forUsername={regForUsername || undefined}
        onClose={() => {
          setRegModalOpen(false);
          setRegModalLog(null);
          setRegModalDateKey("");
          setRegForUsername("");
        }}
        onSubmitted={() => {
          fetchAttendance(
        { from: fromDate, to: toDate, username: selectedUser },
        { machine: true },
      );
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

      {/* Edit Modal */}
      {editModalOpen && editModalLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-lg shadow-lg w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">Edit Attendance Log</h3>
              <button
                onClick={() => {
                  setEditModalOpen(false);
                  setEditModalLog(null);
                }}
                className="text-gray-500 hover:text-gray-800 text-2xl leading-none"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleEditSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Date
                </label>
                <input
                  type="date"
                  value={editModalLog.date ? new Date(editModalLog.date).toISOString().split('T')[0] : ''}
                  disabled
                  className="w-full px-3 py-2 border rounded-md bg-gray-100"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Username
                </label>
                <input
                  type="text"
                  value={editModalLog.username || ''}
                  disabled
                  className="w-full px-3 py-2 border rounded-md bg-gray-100"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Check-in Time
                </label>
                <input
                  type="time"
                  step="1"
                  value={editModalLog.checkin_time ? editModalLog.checkin_time.slice(0, 8) : ''}
                  onChange={(e) => setEditModalLog({ ...editModalLog, checkin_time: e.target.value || null })}
                  className="w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Morning Break Start
                </label>
                <input
                  type="time"
                  step="1"
                  value={editModalLog.break_morning_start ? editModalLog.break_morning_start.slice(0, 8) : ''}
                  onChange={(e) => setEditModalLog({ ...editModalLog, break_morning_start: e.target.value || null })}
                  className="w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Morning Break End
                </label>
                <input
                  type="time"
                  step="1"
                  value={editModalLog.break_morning_end ? editModalLog.break_morning_end.slice(0, 8) : ''}
                  onChange={(e) => setEditModalLog({ ...editModalLog, break_morning_end: e.target.value || null })}
                  className="w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Lunch Break Start
                </label>
                <input
                  type="time"
                  step="1"
                  value={editModalLog.break_lunch_start ? editModalLog.break_lunch_start.slice(0, 8) : ''}
                  onChange={(e) => setEditModalLog({ ...editModalLog, break_lunch_start: e.target.value || null })}
                  className="w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Lunch Break End
                </label>
                <input
                  type="time"
                  step="1"
                  value={editModalLog.break_lunch_end ? editModalLog.break_lunch_end.slice(0, 8) : ''}
                  onChange={(e) => setEditModalLog({ ...editModalLog, break_lunch_end: e.target.value || null })}
                  className="w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Evening Break Start
                </label>
                <input
                  type="time"
                  step="1"
                  value={editModalLog.break_evening_start ? editModalLog.break_evening_start.slice(0, 8) : ''}
                  onChange={(e) => setEditModalLog({ ...editModalLog, break_evening_start: e.target.value || null })}
                  className="w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Evening Break End
                </label>
                <input
                  type="time"
                  step="1"
                  value={editModalLog.break_evening_end ? editModalLog.break_evening_end.slice(0, 8) : ''}
                  onChange={(e) => setEditModalLog({ ...editModalLog, break_evening_end: e.target.value || null })}
                  className="w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Check-out Time
                </label>
                <input
                  type="time"
                  step="1"
                  value={editModalLog.checkout_time ? editModalLog.checkout_time.slice(0, 8) : ''}
                  onChange={(e) => setEditModalLog({ ...editModalLog, checkout_time: e.target.value || null })}
                  className="w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditModalOpen(false);
                    setEditModalLog(null);
                  }}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {deleteDialogOpen && deleteModalLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-lg shadow-lg w-full max-w-sm p-6">
            <h3 className="text-lg font-semibold mb-4">Delete Attendance Log</h3>
            <p className="text-gray-600 mb-6">
              Are you sure you want to delete the attendance log for {deleteModalLog.username} on {formatCrmDateOnly(deleteModalLog.date)}? This action cannot be undone.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => {
                  setDeleteDialogOpen(false);
                  setDeleteModalLog(null);
                }}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteConfirm}
                className="flex-1 px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default AttendancePage;
