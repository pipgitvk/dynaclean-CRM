import { isMeaningfulAttendancePunch } from "@/lib/attendanceMeaningfulPunch";

/** CRM uses machine / eTimeOffice for check-in; app GPS check-in is off for all roles. */
export const CRM_APP_CHECKIN_DISABLED = true;

export const CRM_APP_CHECKIN_DISABLED_MESSAGE =
  "App check-in is disabled. Please check in on the attendance machine.";

export function crmAppCheckinForbiddenJson() {
  return {
    error: CRM_APP_CHECKIN_DISABLED_MESSAGE,
    code: "CRM_APP_CHECKIN_DISABLED",
  };
}

export function logShowsMachineCheckin(attendanceRow) {
  return (
    String(attendanceRow?.checkin_address || "").trim().toLowerCase() ===
    "machine"
  );
}

/** Break actions in CRM UI after machine punch (or synced machine log row). */
export function attendanceRowAllowsCrmBreaks(attendanceRow, hasMachineCheckin) {
  if (hasMachineCheckin) return true;
  if (!attendanceRow) return false;
  return (
    logShowsMachineCheckin(attendanceRow) &&
    isMeaningfulAttendancePunch(attendanceRow.checkin_time)
  );
}