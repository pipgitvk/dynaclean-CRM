"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FaBuildingCircleCheck } from "react-icons/fa6";
import { MdFastfood } from "react-icons/md";
import { SiGitea } from "react-icons/si";
import toast from "react-hot-toast";
import {
  getNowISTClockMinutes,
  parseAttendanceDateTime,
} from "@/lib/istDateTime";
import {
  formatScheduleTimeLabel,
  getEmployeeScheduleBreakSlots,
  isEmployeeBreakSlotSkipped,
  scheduleTimeToMinutes,
} from "@/lib/employeeAttendanceScheduleUtils";

const PRE_BREAK_SHOW_MINUTES = 1;
const PRE_CHECKIN_SHOW_MINUTES = 1;

function attendanceLogShowsMachineCheckin(attendance) {
  return (
    String(attendance?.checkin_address || "").trim().toLowerCase() === "machine"
  );
}

function formatCountdown(totalSeconds) {
  const safe = Math.max(0, totalSeconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

const iconButtonBase =
  "flex h-10 w-10 min-h-10 min-w-10 shrink-0 items-center justify-center rounded-xl p-2 transition-colors shadow-sm";

export default function AttendanceStatusTracker({
  username,
  /** CRM: no app check-in — breaks only after machine punch. */
  hideAppCheckin = true,
}) {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [rules, setRules] = useState(null);
  const [nowMs, setNowMs] = useState(Date.now());
  const [checkinLoading, setCheckinLoading] = useState(false);
  const [breakLoading, setBreakLoading] = useState(false);
  const [breakRemainingSec, setBreakRemainingSec] = useState(null);
  const [hasMachineCheckin, setHasMachineCheckin] = useState(false);

  const refreshData = useCallback(async () => {
    try {
      const fetchOpts = { credentials: "include" };
      const [attendanceRes, rulesRes] = await Promise.all([
        fetch(
          `/api/attendance/today?username=${encodeURIComponent(username)}`,
          fetchOpts
        ),
        fetch(
          `/api/attendance/rules?username=${encodeURIComponent(username)}`,
          fetchOpts
        ),
      ]);

      if (attendanceRes.ok) {
        const data = await attendanceRes.json();
        setStatus(data.attendance);
        setHasMachineCheckin(
          Boolean(data.has_machine_checkin) ||
            attendanceLogShowsMachineCheckin(data.attendance),
        );
      }
      if (rulesRes.ok) {
        const rulesData = await rulesRes.json();
        setRules(rulesData.rules);
      }
    } catch (error) {
      console.error("Error fetching attendance data:", error);
    } finally {
      setLoading(false);
    }
  }, [username]);

  useEffect(() => {
    refreshData();
    const refreshInterval = setInterval(refreshData, 15_000);
    return () => clearInterval(refreshInterval);
  }, [refreshData]);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const currentMinutes = useMemo(() => getNowISTClockMinutes(), [nowMs]);

  const scheduleBreakSlots = useMemo(
    () => getEmployeeScheduleBreakSlots(rules),
    [rules]
  );

  const getBreakDurationMinutes = useCallback(
    (type) => {
      const slot = scheduleBreakSlots.find((s) => s.type === type);
      return slot?.durationMinutes ?? 15;
    },
    [scheduleBreakSlots]
  );

  const getBreakStartField = (type) => {
    switch (type) {
      case "break_morning":
        return status?.break_morning_start;
      case "break_lunch":
        return status?.break_lunch_start;
      case "break_evening":
        return status?.break_evening_start;
      default:
        return null;
    }
  };

  const shouldShowBreakIcon = useCallback(
    (breakStartStr) => {
      const breakStartMin = scheduleTimeToMinutes(breakStartStr);
      if (breakStartMin == null) return false;
      return currentMinutes >= breakStartMin - PRE_BREAK_SHOW_MINUTES;
    },
    [currentMinutes],
  );

  const canStartBreak = useCallback((breakStartStr) => {
    const breakStartMin = scheduleTimeToMinutes(breakStartStr);
    if (breakStartMin == null) return false;
    return currentMinutes >= breakStartMin;
  }, [currentMinutes]);

  const getCheckinAction = useCallback(() => {
    if (!rules) return null;
    if (hideAppCheckin || hasMachineCheckin) return null;
    if (status?.checkout_time) return null;

    if (status?.checkin_time) {
      return {
        type: "checkin",
        status: "completed",
        label: "Checked In",
      };
    }

    const checkinMin = scheduleTimeToMinutes(rules.checkin_time);
    const showFrom =
      checkinMin != null
        ? checkinMin - PRE_CHECKIN_SHOW_MINUTES
        : 7 * 60 - PRE_CHECKIN_SHOW_MINUTES;

    if (currentMinutes < showFrom) {
      return {
        type: "checkin",
        status: "waiting",
        label: `Check-in at ${formatScheduleTimeLabel(rules.checkin_time)}`,
      };
    }

    return {
      type: "checkin",
      status: "ready",
      label: "Check In",
    };
  }, [rules, status, currentMinutes, hasMachineCheckin, hideAppCheckin]);

  const evaluateBreakSlot = useCallback(
    (slot) => {
      const { type, start, startField, endField, label } = slot;
      if (status?.[startField] && !status?.[endField]) {
        return { type, status: "in_progress", label: `${label} (In Progress)` };
      }
      if (status?.[endField]) {
        return null;
      }

      if (!shouldShowBreakIcon(start)) {
        return null;
      }
      if (!hasMachineCheckin) {
        return {
          type,
          status: "pending",
          label: canStartBreak(start)
            ? `${label} (machine check-in required)`
            : `${label} at ${formatScheduleTimeLabel(start)}`,
        };
      }
      if (canStartBreak(start)) {
        return { type, status: "ready", label: `Start ${label}` };
      }
      return {
        type,
        status: "pending",
        label: `${label} at ${formatScheduleTimeLabel(start)}`,
      };
    },
    [status, rules, shouldShowBreakIcon, canStartBreak, currentMinutes, hasMachineCheckin]
  );

  const priorBreaksAllowSlot = useCallback(
    (slotIndex) => {
      for (let j = 0; j < slotIndex; j += 1) {
        const prior = scheduleBreakSlots[j];
        if (status?.[prior.endField]) continue;
        if (
          isEmployeeBreakSlotSkipped(status, rules, prior, currentMinutes)
        ) {
          continue;
        }
        return false;
      }
      return true;
    },
    [scheduleBreakSlots, status, rules, currentMinutes]
  );

  const getBreakAction = useCallback(() => {
    if (!rules || scheduleBreakSlots.length === 0) return null;
    if (status?.checkout_time) return null;

    for (const slot of scheduleBreakSlots) {
      if (status?.[slot.startField] && !status?.[slot.endField]) {
        return evaluateBreakSlot(slot);
      }
    }

    for (let i = 0; i < scheduleBreakSlots.length; i += 1) {
      const slot = scheduleBreakSlots[i];
      if (status?.[slot.endField]) continue;

      if (!priorBreaksAllowSlot(i)) {
        for (let j = 0; j < i; j += 1) {
          const prior = scheduleBreakSlots[j];
          if (status?.[prior.endField]) continue;
          if (
            isEmployeeBreakSlotSkipped(status, rules, prior, currentMinutes)
          ) {
            continue;
          }
          return evaluateBreakSlot(prior);
        }
        return null;
      }

      const active = evaluateBreakSlot(slot);
      if (active) return active;

      if (currentMinutes < slot.startMin - PRE_BREAK_SHOW_MINUTES) {
        return null;
      }
    }

    return null;
  }, [
    rules,
    status,
    scheduleBreakSlots,
    evaluateBreakSlot,
    priorBreaksAllowSlot,
    currentMinutes,
  ]);

  const checkinInfo = useMemo(() => getCheckinAction(), [getCheckinAction]);
  const breakInfo = useMemo(() => getBreakAction(), [getBreakAction]);

  useEffect(() => {
    if (
      !breakInfo ||
      breakInfo.status !== "in_progress" ||
      !breakInfo.type.startsWith("break_")
    ) {
      setBreakRemainingSec(null);
      return;
    }

    const startedAt = parseAttendanceDateTime(getBreakStartField(breakInfo.type));
    if (!startedAt) {
      setBreakRemainingSec(null);
      return;
    }

    const durationMin = getBreakDurationMinutes(breakInfo.type);
    const endMs = startedAt.getTime() + durationMin * 60 * 1000;
    const remaining = Math.ceil((endMs - nowMs) / 1000);
    setBreakRemainingSec(remaining);
  }, [breakInfo, nowMs, getBreakDurationMinutes, status]);

  const isBreakInProgress =
    breakInfo?.status === "in_progress" && breakInfo?.type.startsWith("break_");
  const isBreakOvertime =
    isBreakInProgress && breakRemainingSec != null && breakRemainingSec < 0;
  const displayedBreakSec =
    breakRemainingSec == null
      ? null
      : breakRemainingSec >= 0
        ? breakRemainingSec
        : Math.max(1, Math.abs(breakRemainingSec));

  const renderBreakTypeIcon = (breakType, { compact = false } = {}) => {
    const size = compact ? 14 : 20;
    const className = "text-white shrink-0";
    switch (breakType) {
      case "break_morning":
      case "break_evening":
        return <SiGitea size={size} className={className} aria-hidden />;
      case "break_lunch":
        return <MdFastfood size={size} className={className} aria-hidden />;
      default:
        return null;
    }
  };

  const renderBreakButtonContent = () => {
    if (
      isBreakInProgress &&
      displayedBreakSec != null &&
      breakInfo?.type.startsWith("break_")
    ) {
      return (
        <span className="flex flex-col items-center justify-center gap-px leading-none">
          {renderBreakTypeIcon(breakInfo.type, { compact: true })}
          <span className="text-[9px] font-bold tabular-nums text-white">
            {formatCountdown(displayedBreakSec)}
          </span>
        </span>
      );
    }
    return breakInfo ? renderBreakTypeIcon(breakInfo.type) : null;
  };

  const getLocation = () =>
    new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error("Geolocation is not supported by your browser."));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (position) =>
          resolve({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          }),
        (err) => reject(err),
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
      );
    });

  const performCheckin = async () => {
    if (checkinLoading || !checkinInfo || checkinInfo.status !== "ready") {
      return;
    }

    setCheckinLoading(true);
    try {
      let latitude;
      let longitude;
      try {
        const coords = await getLocation();
        latitude = coords.latitude;
        longitude = coords.longitude;
      } catch (err) {
        toast.error(
          err?.message || "Location permission required for check-in."
        );
        return;
      }

      const response = await fetch("/api/attendance/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          action: "checkin",
          status: "ready",
          latitude,
          longitude,
        }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        toast.error(errData.error || "Check-in failed.");
        return;
      }

      await refreshData();
      toast.success("Checked in successfully.");
    } catch (error) {
      console.error("Error performing check-in:", error);
      toast.error("Something went wrong.");
    } finally {
      setCheckinLoading(false);
    }
  };

  const performBreakAction = async () => {
    if (breakLoading || !breakInfo || !breakInfo.type.startsWith("break_")) {
      return;
    }
    if (breakInfo.status === "pending") return;

    setBreakLoading(true);
    try {
      const response = await fetch("/api/attendance/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          action: breakInfo.type,
          status: breakInfo.status,
        }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        toast.error(errData.error || "Attendance action failed.");
        return;
      }

      await refreshData();

      if (breakInfo.status === "ready") {
        toast.success("Break started.");
      } else if (breakInfo.status === "in_progress") {
        toast.success("Break ended.");
      }
    } catch (error) {
      console.error("Error performing break action:", error);
      toast.error("Something went wrong.");
    } finally {
      setBreakLoading(false);
    }
  };

  if (loading) {
    return null;
  }

  if (!rules || (!checkinInfo && !breakInfo)) {
    return null;
  }

  const scheduleHint = `In: ${formatScheduleTimeLabel(rules.checkin_time)} | Tea: ${formatScheduleTimeLabel(rules.break_morning)} (${rules.morning_duration_minutes}m) | Lunch: ${formatScheduleTimeLabel(rules.break_lunch)} (${rules.lunch_duration_minutes}m) | Evening: ${formatScheduleTimeLabel(rules.break_evening)} (${rules.evening_duration_minutes}m)`;

  const checkinWaiting = checkinInfo?.status === "waiting";
  const checkinReady = checkinInfo?.status === "ready";
  const checkinDone = checkinInfo?.status === "completed";

  const checkinButtonClasses = [
    iconButtonBase,
    checkinWaiting ? "cursor-default bg-slate-200 text-slate-500" : "",
    checkinReady ? "animate-pulse bg-blue-600 text-white hover:bg-blue-700" : "",
    checkinDone ? "cursor-default bg-green-500 text-white" : "",
    checkinReady ? "" : "disabled:cursor-not-allowed disabled:opacity-50",
  ]
    .filter(Boolean)
    .join(" ");

  const isBreakPending =
    breakInfo?.status === "pending" && breakInfo?.type.startsWith("break_");
  const breakReady =
    breakInfo?.status === "ready" && breakInfo?.type.startsWith("break_");
  const breakProgress =
    breakInfo?.status === "in_progress" &&
    breakInfo?.type.startsWith("break_");
  const warnAtSeconds =
    breakInfo?.type === "break_lunch" ? 26 * 60 : 12 * 60;

  const breakButtonClasses = breakInfo
    ? [
        iconButtonBase,
        isBreakPending
          ? "cursor-default"
          : "disabled:cursor-not-allowed disabled:opacity-50",
        breakReady || isBreakPending ? "animate-pulse" : "",
        breakReady || isBreakPending
          ? isBreakPending
            ? "bg-red-400 text-white"
            : "bg-red-500 hover:bg-red-600 text-white"
          : breakProgress
            ? isBreakOvertime
              ? "bg-red-500 text-white hover:bg-red-600"
              : "bg-green-500 text-white hover:bg-green-600"
            : "hover:bg-gray-100",
        breakProgress &&
        breakRemainingSec != null &&
        breakRemainingSec >= 0 &&
        breakRemainingSec <= warnAtSeconds
          ? "animate-pulse ring-2 ring-amber-400"
          : "",
        isBreakOvertime ? "animate-pulse ring-2 ring-red-300" : "",
      ]
        .filter(Boolean)
        .join(" ")
    : "";

  const checkinTitle = checkinLoading
    ? "Processing..."
    : `${checkinInfo?.label ?? "Check-in"} | ${scheduleHint}`;

  const breakTitle = breakLoading
    ? "Processing..."
    : `${breakInfo?.label ?? "Break"}${isBreakOvertime ? " (Overtime)" : ""} | ${scheduleHint}`;

  return (
    <div className="flex shrink-0 items-center gap-1.5">
      {checkinInfo ? (
        <button
          type="button"
          onClick={() => performCheckin()}
          disabled={
            checkinLoading || checkinWaiting || checkinDone || breakLoading
          }
          className={checkinButtonClasses}
          title={checkinTitle}
          aria-label={checkinInfo.label}
        >
          {checkinLoading ? (
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
          ) : (
            <FaBuildingCircleCheck
              size={20}
              className={
                checkinWaiting ? "text-slate-400" : "text-white shrink-0"
              }
              aria-hidden
            />
          )}
        </button>
      ) : null}

      {breakInfo ? (
        <button
          type="button"
          onClick={() => performBreakAction()}
          disabled={breakLoading || checkinLoading || isBreakPending}
          className={breakButtonClasses}
          title={breakTitle}
          aria-label={breakInfo.label}
        >
          {breakLoading ? (
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
          ) : (
            renderBreakButtonContent()
          )}
        </button>
      ) : null}
    </div>
  );
}