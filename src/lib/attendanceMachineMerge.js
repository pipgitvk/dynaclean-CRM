import {
  isAbsentAutomaticMarkerRow,
  isMeaningfulAttendancePunch,
} from "@/lib/attendanceMeaningfulPunch";
import {
  getISTDateString,
  getISTDateTimeString,
  parseAttendanceDateTime,
} from "@/lib/istDateTime";
import { attendanceDateKey } from "@/lib/leaveDateRange";
import { ensureRepListMachineCodeColumn } from "@/lib/ensureRepListMachineCode";
import { ensureMachineAttendancePunchesTable } from "@/lib/ensureMachineAttendancePunchesTable";
import {
  loadRepListCanonicalUsernameMaps,
  resolveCanonicalUsername,
  normalizeUsernameKey,
} from "@/lib/attendanceCanonicalUsername";
import { lookupAttendanceEmployeeIds } from "@/lib/ensureAttendanceLogsEmployeeColumns";
import { ensureAttendanceCheckoutGpsTriggersAllowAdmin } from "@/lib/ensureAttendanceCheckoutGpsTriggers";
import {
  machinePunchIsEligibleAsCheckout,
  resolveMachineDailyCheckInOut,
} from "@/lib/machinePunchDailyInOut";
import {
  AUTO_CHECKIN_ABSENT_WALL_TIME,
  AUTO_CHECKOUT_ATTENDANCE_ADDRESS,
  AUTO_CHECKOUT_WALL_TIME,
  isAutomaticAttendanceVisible,
  isAutomaticCheckinAddress,
  isAutomaticCheckoutAddress,
} from "@/lib/attendanceAutoCheckoutConstants";
import {
  addParsedMachineCodesToSet,
  formatMachineEmployeeCodesForStorage,
  parseMachineEmployeeCodes,
} from "@/lib/machineEmployeeCodes";
import { ADMIN_EDIT_ATTENDANCE_ADDRESS } from "@/lib/attendanceAddressConstants";

export const MACHINE_ATTENDANCE_ADDRESS = "Machine";

function isAdminEditAttendanceCheckoutAddress(address) {
  return (
    String(address ?? "").trim().toLowerCase() ===
    ADMIN_EDIT_ATTENDANCE_ADDRESS.toLowerCase()
  );
}

/** HR-approved auto check-out or admin-edited punch on attendance_logs. */
export function isAdminApprovedAttendanceCheckout(crmRow) {
  if (!crmRow) return false;
  if (
    isAdminEditAttendanceCheckoutAddress(crmRow.checkin_address) &&
    isMeaningfulAttendancePunch(crmRow.checkin_time)
  ) {
    return true;
  }
  if (
    isAdminEditAttendanceCheckoutAddress(crmRow.checkout_address) &&
    isMeaningfulAttendancePunch(crmRow.checkout_time)
  ) {
    return true;
  }
  const approval = String(crmRow.auto_checkout_approval_status ?? "")
    .trim()
    .toLowerCase();
  if (approval !== "approved") return false;
  return (
    isMeaningfulAttendancePunch(crmRow.checkin_time) ||
    isMeaningfulAttendancePunch(crmRow.checkout_time)
  );
}

function isMachineAttendanceAddressValue(address) {
  return (
    String(address || "").trim().toLowerCase() ===
    MACHINE_ATTENDANCE_ADDRESS.toLowerCase()
  );
}

export function isMachineAttendanceCheckinAddress(address) {
  return isMachineAttendanceAddressValue(address);
}

/** Header/app breaks: only after biometric machine check-in (not app-only GPS). */
export function hasMachineCheckinForBreaks(attendanceLog, machineDay) {
  if (isMeaningfulAttendancePunch(machineDay?.machine_checkin)) {
    return true;
  }
  if (
    attendanceLog &&
    isMachineAttendanceAddressValue(attendanceLog.checkin_address)
  ) {
    return true;
  }
  return false;
}

function pickMachineDayFromMap(byUserDate, canonicalUsername, todayDate) {
  if (!byUserDate || !canonicalUsername) return null;
  const direct = byUserDate.get(`${canonicalUsername}|${todayDate}`);
  if (direct) return direct;
  const canonNorm = normalizeUsernameKey(canonicalUsername);
  for (const [key, value] of byUserDate) {
    if (!key.endsWith(`|${todayDate}`)) continue;
    const userPart = key.slice(0, -(todayDate.length + 1));
    if (normalizeUsernameKey(userPart) === canonNorm) {
      return value;
    }
  }
  return null;
}

async function loadMachineCheckinDayForEmpCodes(conn, empCodes, todayDate) {
  const codes = [...new Set(empCodes.map((c) => String(c || "").trim()).filter(Boolean))];
  if (!codes.length) return null;

  const placeholders = codes.map(() => "?").join(", ");
  const [rows] = await conn.query(
    `SELECT MIN(punch_datetime) AS machine_checkin
     FROM machine_attendance_punches
     WHERE emp_code IN (${placeholders})
       AND DATE(CONVERT_TZ(punch_datetime, '+00:00', '+05:30')) = ?`,
    [...codes, todayDate]
  );
  const machine_checkin = rows?.[0]?.machine_checkin ?? null;
  return isMeaningfulAttendancePunch(machine_checkin)
    ? { machine_checkin }
    : null;
}

export async function resolveHasMachineCheckinToday(conn, username, todayDate) {
  const { machineCodeToUsername, usernameToMachineCode, resolveCanonicalUsername } =
    await loadMachineCodeMaps(conn);

  const canonical =
    resolveCanonicalUsername(username) || String(username || "").trim();
  if (!canonical) return false;

  const empCodes = new Set();
  const mappedMachineCode = usernameToMachineCode.get(canonical);
  if (mappedMachineCode) addParsedMachineCodesToSet(empCodes, mappedMachineCode);

  for (const lookupUser of [canonical, username]) {
    if (!lookupUser) continue;
    const ids = await lookupAttendanceEmployeeIds(conn, lookupUser);
    if (ids.machine_code) addParsedMachineCodesToSet(empCodes, ids.machine_code);
    if (ids.employee_id != null && ids.employee_id !== "") {
      empCodes.add(String(ids.employee_id).trim());
    }
  }

  const codes = [...empCodes].filter(Boolean);

  let machineDay = null;
  if (codes.length > 0) {
    const byUserDate = await loadMachineDailyByUsername(
      conn,
      machineCodeToUsername,
      {
        fromDate: todayDate,
        toDate: todayDate,
        empCodes: codes,
      }
    );
    machineDay = pickMachineDayFromMap(byUserDate, canonical, todayDate);
    if (!machineDay) {
      for (const code of codes) {
        const mappedUser = machineCodeToUsername.get(code);
        if (!mappedUser) continue;
        const day = pickMachineDayFromMap(byUserDate, mappedUser, todayDate);
        if (day) {
          machineDay = day;
          break;
        }
      }
    }
    if (!machineDay) {
      machineDay = await loadMachineCheckinDayForEmpCodes(conn, codes, todayDate);
    }
  }

  let attendanceLog = null;
  for (const lookupUser of [canonical, username]) {
    if (!lookupUser) continue;
    const [rows] = await conn.execute(
      `SELECT checkin_time, checkin_address
       FROM attendance_logs
       WHERE username = ? AND date = ?
       LIMIT 1`,
      [lookupUser, todayDate]
    );
    if (rows[0]) {
      attendanceLog = rows[0];
      break;
    }
  }

  return hasMachineCheckinForBreaks(attendanceLog, machineDay);
}

/**
 * Raw CRM app punches only (not merged display times).
 * Prefers crm_* fields after a prior merge pass; ignores Machine-address punches
 * that were written into attendance_logs from biometric sync.
 */
/** CRM log row shows a real app/machine check-in (not auto-checkout time mirrored into check-in). */
export function hasRealCheckinEvidence(crmRow, machineDay = null) {
  if (isMeaningfulAttendancePunch(machineDay?.machine_checkin)) return true;
  if (!crmRow || crmRow._syntheticMachineOnly) return false;
  if (crmRow.has_checkin_photo) return true;
  const addr = String(crmRow.checkin_address ?? "").trim();
  if (!addr) return false;
  if (isAutomaticCheckinAddress(addr)) return false;
  return true;
}

export function hasRealCheckinForAttendance(crmRow, machineDay = null) {
  const probe = {
    ...(crmRow || {}),
    machine_day: machineDay ?? crmRow?.machine_day ?? null,
  };
  if (isAbsentAutomaticMarkerRow(probe)) return false;
  if (isMeaningfulAttendancePunch(machineDay?.machine_checkin)) return true;
  if (hasRealCheckinEvidence(crmRow, machineDay)) return true;
  if (!crmRow || crmRow._syntheticMachineOnly) return false;
  const rawIn = crmRow.checkin_time ?? crmRow.crm_checkin_time ?? null;
  if (!isMeaningfulAttendancePunch(rawIn)) return false;
  return !isAutomaticCheckinAddress(crmRow.checkin_address);
}

/** System automatic check-in at absent cutoff (checkout stays empty unless punched). */
export function isAutomaticSystemCheckinDay(log) {
  return (
    Boolean(log) &&
    isAutomaticCheckinAddress(log.checkin_address) &&
    isMeaningfulAttendancePunch(log.checkin_time)
  );
}

function isLegacyMorningAutoCheckoutOnAbsentDay(crmRow, machineDay, times) {
  if (!times?.checkout || !crmRow) return false;
  if (hasRealCheckinForAttendance(crmRow, machineDay)) return false;
  if (isMeaningfulAttendancePunch(machineDay?.machine_checkout)) return false;
  if (!isAutomaticCheckoutAddress(crmRow.checkout_address)) return false;
  const outClock = String(times.checkout).match(/(\d{1,2}):(\d{2})/);
  const absentClock = AUTO_CHECKIN_ABSENT_WALL_TIME.slice(0, 5);
  if (outClock && `${outClock[1].padStart(2, "0")}:${outClock[2]}` === absentClock) {
    return true;
  }
  return !isMeaningfulAttendancePunch(times.checkin);
}

function normalizeAbsentAutoCheckinDisplayTimes(crmRow, machineDay, times) {
  if (!times) return times;
  const md = machineDay ?? crmRow?.machine_day ?? null;

  if (isLegacyMorningAutoCheckoutOnAbsentDay(crmRow, md, times)) {
    return { checkin: null, checkout: null };
  }

  if (
    isAutomaticCheckinAddress(crmRow?.checkin_address) &&
    isMeaningfulAttendancePunch(times.checkin) &&
    !hasRealCheckinForAttendance(crmRow, md) &&
    isAutomaticCheckoutAddress(crmRow?.checkout_address) &&
    !isMeaningfulAttendancePunch(md?.machine_checkout)
  ) {
    return { ...times, checkout: null };
  }

  return times;
}

function hideAutomaticAttendanceUntilNinePm(merged, dateYmdForRow, nowIst) {
  if (!merged || !dateYmdForRow) return;
  if (isAutomaticAttendanceVisible(dateYmdForRow, nowIst)) return;

  if (isAutomaticCheckinAddress(merged.checkin_address)) {
    merged.checkin_time = null;
    merged.crm_checkin_time = null;
    merged.checkin_address = null;
    if (merged.merge_sources) merged.merge_sources.checkin = null;
    if (merged.logs_table_times) {
      merged.logs_table_times = {
        ...merged.logs_table_times,
        checkin: null,
      };
    }
    if (merged.attendance_sources_detail?.crm) {
      merged.attendance_sources_detail = {
        ...merged.attendance_sources_detail,
        crm: {
          ...merged.attendance_sources_detail.crm,
          checkin: null,
        },
      };
    }
  }

  if (isAutomaticCheckoutAddress(merged.checkout_address)) {
    merged.checkout_time = null;
    merged.crm_checkout_time = null;
    merged.checkout_address = null;
    if (merged.merge_sources) merged.merge_sources.checkout = null;
    if (merged.logs_table_times) {
      merged.logs_table_times = {
        ...merged.logs_table_times,
        checkout: null,
      };
    }
    if (merged.attendance_sources_detail?.crm) {
      merged.attendance_sources_detail = {
        ...merged.attendance_sources_detail,
        crm: {
          ...merged.attendance_sources_detail.crm,
          checkout: null,
        },
      };
    }
  }
}

export function extractCrmPunchesFromAttendanceLogRow(crmRow) {
  if (!crmRow || crmRow._syntheticMachineOnly) {
    return { checkin: null, checkout: null };
  }

  let checkin = crmRow.crm_checkin_time ?? null;
  let checkout = crmRow.crm_checkout_time ?? null;

  if (!isMeaningfulAttendancePunch(checkin)) {
    const fromMachine =
      isMachineAttendanceAddressValue(crmRow.checkin_address) ||
      crmRow.merge_sources?.checkin === "machine";
    if (!fromMachine) {
      checkin = crmRow.checkin_time ?? null;
    }
  }

  if (!isMeaningfulAttendancePunch(checkout)) {
    const fromMachine =
      isMachineAttendanceAddressValue(crmRow.checkout_address) ||
      crmRow.merge_sources?.checkout === "machine";
    if (!fromMachine) {
      checkout = crmRow.checkout_time ?? null;
    }
  }

  const punches = {
    checkin: isMeaningfulAttendancePunch(checkin) ? checkin : null,
    checkout: isMeaningfulAttendancePunch(checkout) ? checkout : null,
  };
  return normalizeAbsentAutoCheckinDisplayTimes(crmRow, null, punches);
}

/** CRM app check-in missing, but biometric/machine recorded check-in. */
export function isMachineOnlyCheckinAttendanceDay(crmRow, machineDay) {
  const { checkin: crmIn } = extractCrmPunchesFromAttendanceLogRow(crmRow);
  const macIn = machineDay?.machine_checkin ?? null;
  return (
    !isMeaningfulAttendancePunch(crmIn) &&
    isMeaningfulAttendancePunch(macIn)
  );
}

/** Human/machine punch after automatic 9 PM checkout should replace it in logs. */
export function machineHumanCheckoutOverridesAutomatic(
  crmCheckout,
  machineCheckout,
  checkoutAddress,
) {
  if (!isAutomaticCheckoutAddress(checkoutAddress)) return false;
  if (!isMeaningfulAttendancePunch(machineCheckout)) return false;
  if (!isMeaningfulAttendancePunch(crmCheckout)) return true;
  const crmMs = parseAttendanceDateTime(crmCheckout)?.getTime();
  const macMs = parseAttendanceDateTime(machineCheckout)?.getTime();
  if (crmMs == null || macMs == null) return true;
  return macMs > crmMs;
}

/** Machine recorded check-out strictly before 9:00 PM IST on that date. */
export function machineCheckoutIsBeforeNinePm(
  machineCheckout,
  dateYmd,
  wallTime = AUTO_CHECKOUT_WALL_TIME,
) {
  if (!dateYmd || !isMeaningfulAttendancePunch(machineCheckout)) return false;
  const t = String(wallTime || AUTO_CHECKOUT_WALL_TIME).trim();
  const normalized = t.length === 5 ? `${t}:00` : t;
  const cutoff = parseAttendanceDateTime(`${dateYmd} ${normalized}`);
  const mac = parseAttendanceDateTime(machineCheckout);
  if (!cutoff || !mac) return false;
  return mac.getTime() < cutoff.getTime();
}

/** Raw MIN/MAX times stored in attendance_logs (before CRM vs machine merge). */
export function snapshotLogsTableTimes(crmRow) {
  if (!crmRow || crmRow._syntheticMachineOnly) {
    return { checkin: null, checkout: null };
  }
  const times = {
    checkin: isMeaningfulAttendancePunch(crmRow.checkin_time)
      ? crmRow.checkin_time
      : null,
    checkout: isMeaningfulAttendancePunch(crmRow.checkout_time)
      ? crmRow.checkout_time
      : null,
  };
  return normalizeAbsentAutoCheckinDisplayTimes(
    crmRow,
    crmRow?.machine_day ?? null,
    times,
  );
}

export function combineLogsTableTimes(a, b) {
  return {
    checkin: pickEarlierCheckin(a?.checkin, b?.checkin).value,
    checkout: pickLaterCheckout(a?.checkout, b?.checkout).value,
  };
}

/** Log / merged checkout shown only when it is after check-in and not a lone machine punch duplicate. */
export function isInvalidDisplayCheckout(checkout, checkinRef, machineDay) {
  if (!isMeaningfulAttendancePunch(checkout)) return false;

  const macIn = machineDay?.machine_checkin ?? null;
  const macOut = machineDay?.machine_checkout ?? null;
  const humanPunches = Number(machineDay?.human_punch_count ?? 0);
  const inn = checkinRef;

  if (
    !isMeaningfulAttendancePunch(macOut) &&
    humanPunches <= 1 &&
    ((isMeaningfulAttendancePunch(inn) &&
      machinePunchesSameInstant(checkout, inn)) ||
      (isMeaningfulAttendancePunch(macIn) &&
        machinePunchesSameInstant(checkout, macIn)))
  ) {
    return true;
  }

  if (!isMeaningfulAttendancePunch(inn)) return false;

  if (machinePunchesSameInstant(inn, checkout)) return true;
  return compareInstants(checkout, inn) <= 0;
}

export function getLogsTableTimes(log) {
  const raw = log?.logs_table_times
    ? { ...log.logs_table_times }
    : snapshotLogsTableTimes(log);
  const machineDay = log?.machine_day ?? null;
  const checkinRef =
    raw.checkin ?? log?.checkin_time ?? machineDay?.machine_checkin ?? null;
  if (isInvalidDisplayCheckout(raw.checkout, checkinRef, machineDay)) {
    return { ...raw, checkout: null };
  }
  return raw;
}

export function getMachinePunchTimes(log) {
  if (log?.machine_punch_times) return log.machine_punch_times;
  const md = log?.machine_day;
  return {
    checkin: isMeaningfulAttendancePunch(md?.machine_checkin)
      ? md.machine_checkin
      : null,
    checkout: isMeaningfulAttendancePunch(md?.machine_checkout)
      ? md.machine_checkout
      : null,
  };
}

/** Show separate Log + Machine lines when biometric data exists for this row. */
export function shouldShowLogAndMachineSourceLines(log) {
  const mp = getMachinePunchTimes(log);
  if (
    isMeaningfulAttendancePunch(mp.checkin) ||
    isMeaningfulAttendancePunch(mp.checkout)
  ) {
    return true;
  }
  return Boolean(String(log?.machine_code || "").trim());
}

export function getAttendanceSourcesDetailFromLog(log) {
  if (!log) return null;

  const crm = {
    checkin: isMeaningfulAttendancePunch(log.crm_checkin_time)
      ? log.crm_checkin_time
      : null,
    checkout: isMeaningfulAttendancePunch(log.crm_checkout_time)
      ? log.crm_checkout_time
      : null,
  };

  const logsTable = getLogsTableTimes(log);
  const machinePunches = getMachinePunchTimes(log);
  const machine = {
    checkin: machinePunches.checkin,
    checkout: machinePunches.checkout,
  };

  const embedded = log.attendance_sources_detail;
  if (!crm.checkin && isMeaningfulAttendancePunch(embedded?.crm?.checkin)) {
    crm.checkin = embedded.crm.checkin;
  }
  if (!crm.checkout && isMeaningfulAttendancePunch(embedded?.crm?.checkout)) {
    crm.checkout = embedded.crm.checkout;
  }
  if (!machine.checkin && isMeaningfulAttendancePunch(embedded?.machine?.checkin)) {
    machine.checkin = embedded.machine.checkin;
  }
  if (!machine.checkout && isMeaningfulAttendancePunch(embedded?.machine?.checkout)) {
    machine.checkout = embedded.machine.checkout;
  }

  const sources = log.merge_sources;
  if (
    !crm.checkin &&
    sources?.checkin === "crm" &&
    isMeaningfulAttendancePunch(log.checkin_time)
  ) {
    crm.checkin = log.checkin_time;
  }
  if (
    !crm.checkout &&
    sources?.checkout === "crm" &&
    isMeaningfulAttendancePunch(log.checkout_time)
  ) {
    crm.checkout = log.checkout_time;
  }
  if (
    !machine.checkin &&
    sources?.checkin === "machine" &&
    isMeaningfulAttendancePunch(log.checkin_time)
  ) {
    machine.checkin = log.checkin_time;
  }
  if (
    !machine.checkout &&
    sources?.checkout === "machine" &&
    isMeaningfulAttendancePunch(log.checkout_time)
  ) {
    machine.checkout = log.checkout_time;
  }

  const hasAny =
    isMeaningfulAttendancePunch(crm.checkin) ||
    isMeaningfulAttendancePunch(crm.checkout) ||
    isMeaningfulAttendancePunch(logsTable.checkin) ||
    isMeaningfulAttendancePunch(logsTable.checkout) ||
    isMeaningfulAttendancePunch(machine.checkin) ||
    isMeaningfulAttendancePunch(machine.checkout);
  return hasAny
    ? { crm, machine, logsTable, machinePunches: machine }
    : null;
}

function compareInstants(a, b) {
  const da = parseAttendanceDateTime(a);
  const db = parseAttendanceDateTime(b);
  if (!da && !db) return 0;
  if (!da) return 1;
  if (!db) return -1;
  return da.getTime() - db.getTime();
}

/** Display rule: earliest check-in wins (CRM vs machine). */
export function pickEarlierCheckin(crmVal, machineVal) {
  const hasCrm = isMeaningfulAttendancePunch(crmVal);
  const hasMac = isMeaningfulAttendancePunch(machineVal);
  if (hasCrm && hasMac) {
    if (compareInstants(crmVal, machineVal) <= 0) {
      return { value: crmVal, source: "crm" };
    }
    return { value: machineVal, source: "machine" };
  }
  if (hasCrm) return { value: crmVal, source: "crm" };
  if (hasMac) return { value: machineVal, source: "machine" };
  return { value: null, source: null };
}

/**
 * Earliest check-in for merged row: CRM app, machine, and attendance_logs
 * aggregate (Log line) — pehle wala time wins.
 */
export function pickEarliestCheckinForMerge(crmVal, machineVal, logsTableVal) {
  const base = pickEarlierCheckin(crmVal, machineVal);
  if (!isMeaningfulAttendancePunch(logsTableVal)) {
    return base;
  }
  if (!isMeaningfulAttendancePunch(base.value)) {
    return { value: logsTableVal, source: "log" };
  }
  if (compareInstants(logsTableVal, base.value) < 0) {
    return { value: logsTableVal, source: "log" };
  }
  return base;
}

/** Display rule: latest check-out wins (CRM vs machine). */
export function pickLaterCheckout(crmVal, machineVal) {
  const hasCrm = isMeaningfulAttendancePunch(crmVal);
  const hasMac = isMeaningfulAttendancePunch(machineVal);
  if (hasCrm && hasMac) {
    if (compareInstants(crmVal, machineVal) >= 0) {
      return { value: crmVal, source: "crm" };
    }
    return { value: machineVal, source: "machine" };
  }
  if (hasCrm) return { value: crmVal, source: "crm" };
  if (hasMac) return { value: machineVal, source: "machine" };
  return { value: null, source: null };
}

/**
 * Latest check-out for rules / merged row: CRM app, machine sync, and
 * attendance_logs table (Log line in UI) — baad wala time wins.
 */
export function pickLatestCheckoutForMerge(crmVal, machineVal, logsTableVal) {
  const base = pickLaterCheckout(crmVal, machineVal);
  if (!isMeaningfulAttendancePunch(logsTableVal)) {
    return base;
  }
  if (!isMeaningfulAttendancePunch(base.value)) {
    return { value: logsTableVal, source: "log" };
  }
  if (compareInstants(logsTableVal, base.value) > 0) {
    return { value: logsTableVal, source: "log" };
  }
  return base;
}

/** Rebuild a clean CRM base row before re-merging with machine (dedupe rematch). */
export function buildCrmBaseRowForRematch(crmRow) {
  if (!crmRow || crmRow._syntheticMachineOnly) {
    return {
      username: crmRow?.username,
      date: crmRow?.date,
      checkin_time: null,
      checkout_time: null,
      checkin_address: null,
      checkout_address: null,
      admin_time_edit_remark: null,
      _syntheticMachineOnly: true,
    };
  }
  const { checkin, checkout } = extractCrmPunchesFromAttendanceLogRow(crmRow);
  const logsTableTimes = snapshotLogsTableTimes(crmRow);
  return {
    ...crmRow,
    logs_table_times: logsTableTimes,
    checkin_time: checkin,
    checkout_time: checkout,
    crm_checkin_time: checkin,
    crm_checkout_time: checkout,
    merge_sources: undefined,
    attendance_sources_detail: undefined,
    machine_day: undefined,
    _syntheticMachineOnly: false,
  };
}

/** Any real checkout on CRM or machine (including Automatic on CRM). */
export function mergedHasCheckout(crmCheckout, machineCheckout) {
  if (isMeaningfulAttendancePunch(crmCheckout)) return true;
  if (isMeaningfulAttendancePunch(machineCheckout)) return true;
  return false;
}

export function mergeCrmAndMachineDay(crmRow, machineDay) {
  const { checkin: crmIn, checkout: crmOut } =
    extractCrmPunchesFromAttendanceLogRow(crmRow);
  const macIn = machineDay?.machine_checkin ?? null;
  const macOut = machineDay?.machine_checkout ?? null;

  const machineOnlyCheckin = isMachineOnlyCheckinAttendanceDay(crmRow, machineDay);
  const dateYmdForRow = attendanceDateKey(crmRow?.date) || machineDay?.punch_date || "";
  const hasRealMachineOut = isMeaningfulAttendancePunch(macOut);
  let crmOutForMerge = crmOut;
  if (isAutomaticCheckoutAddress(crmRow?.checkout_address)) {
    if (
      hasRealMachineOut ||
      machineOnlyCheckin ||
      machineCheckoutIsBeforeNinePm(macOut, dateYmdForRow)
    ) {
      crmOutForMerge = null;
    }
  }

  const logsTableTimes =
    crmRow?.logs_table_times ?? snapshotLogsTableTimes(crmRow);
  let logsOutForMerge = logsTableTimes.checkout;
  if (
    isAutomaticCheckoutAddress(crmRow?.checkout_address) &&
    hasRealMachineOut
  ) {
    logsOutForMerge = null;
  }

  const checkinPick = pickEarliestCheckinForMerge(
    crmIn,
    macIn,
    logsTableTimes.checkin,
  );
  const checkoutPick = pickLatestCheckoutForMerge(
    crmOutForMerge,
    macOut,
    logsOutForMerge,
  );
  const machinePunchTimes = {
    checkin: isMeaningfulAttendancePunch(macIn) ? macIn : null,
    checkout: isMeaningfulAttendancePunch(macOut) ? macOut : null,
  };

  const merged = {
    ...(crmRow || {}),
    logs_table_times: logsTableTimes,
    machine_punch_times: machinePunchTimes,
    crm_checkin_time: isMeaningfulAttendancePunch(crmIn) ? crmIn : null,
    crm_checkout_time: isMeaningfulAttendancePunch(crmOut) ? crmOut : null,
    checkin_time: checkinPick.value,
    checkout_time: checkoutPick.value,
    merge_sources: {
      checkin: checkinPick.source,
      checkout: checkoutPick.source,
    },
    attendance_sources_detail: {
      crm: {
        checkin: isMeaningfulAttendancePunch(crmIn) ? crmIn : null,
        checkout: isMeaningfulAttendancePunch(crmOut) ? crmOut : null,
      },
      machine: {
        checkin: isMeaningfulAttendancePunch(macIn) ? macIn : null,
        checkout: isMeaningfulAttendancePunch(macOut) ? macOut : null,
      },
    },
    machine_day: machineDay
      ? {
          emp_code: machineDay.emp_code,
          machine_checkin: machineDay.machine_checkin,
          machine_checkout: machineDay.machine_checkout,
        }
      : null,
  };

  if (
    checkoutPick.source === "machine" &&
    hasRealMachineOut &&
    (!isMeaningfulAttendancePunch(crmOut) ||
      isAutomaticCheckoutAddress(crmRow?.checkout_address) ||
      isMachineAttendanceAddressValue(crmRow?.checkout_address))
  ) {
    merged.checkout_address = MACHINE_ATTENDANCE_ADDRESS;
    merged.checkout_latitude = null;
    merged.checkout_longitude = null;
    merged.auto_checkout_approval_status = null;
    if (merged.logs_table_times) {
      merged.logs_table_times = {
        ...merged.logs_table_times,
        checkout: isAutomaticCheckoutAddress(crmRow?.checkout_address)
          ? null
          : merged.logs_table_times.checkout,
      };
    }
  } else if (
    checkoutPick.source === "log" &&
    isMachineAttendanceAddressValue(crmRow?.checkout_address)
  ) {
    merged.checkout_address = MACHINE_ATTENDANCE_ADDRESS;
    merged.checkout_latitude = null;
    merged.checkout_longitude = null;
  }

  if (checkinPick.source === "machine" && !isMeaningfulAttendancePunch(crmIn)) {
    if (!merged.checkin_address) merged.checkin_address = MACHINE_ATTENDANCE_ADDRESS;
  }

  if (
    machineOnlyCheckin &&
    isAutomaticCheckoutAddress(merged.checkout_address)
  ) {
    merged.checkout_address = hasRealMachineOut
      ? MACHINE_ATTENDANCE_ADDRESS
      : null;
    merged.checkout_latitude = null;
    merged.checkout_longitude = null;
    if (merged.auto_checkout_approval_status != null) {
      merged.auto_checkout_approval_status = null;
    }
  } else if (
    isAutomaticCheckoutAddress(merged.checkout_address) &&
    machineCheckoutIsBeforeNinePm(macOut, dateYmdForRow)
  ) {
    merged.checkout_address = hasRealMachineOut
      ? MACHINE_ATTENDANCE_ADDRESS
      : null;
    merged.checkout_latitude = null;
    merged.checkout_longitude = null;
    if (merged.auto_checkout_approval_status != null) {
      merged.auto_checkout_approval_status = null;
    }
  }

  applyMergedCheckoutGuards(merged, machineDay);

  if (
    isLegacyMorningAutoCheckoutOnAbsentDay(
      crmRow,
      machineDay,
      merged.logs_table_times ?? snapshotLogsTableTimes(crmRow),
    )
  ) {
    merged.checkin_time = null;
    merged.crm_checkin_time = null;
    merged.checkin_address = null;
    merged.checkout_time = null;
    merged.crm_checkout_time = null;
    merged.checkout_address = null;
    if (merged.merge_sources) {
      merged.merge_sources.checkin = null;
      merged.merge_sources.checkout = null;
    }
    merged.logs_table_times = { checkin: null, checkout: null };
  } else if (
    isAutomaticSystemCheckinDay(merged) &&
    isAutomaticCheckoutAddress(merged.checkout_address) &&
    !isMeaningfulAttendancePunch(machineDay?.machine_checkout)
  ) {
    merged.checkout_time = null;
    merged.crm_checkout_time = null;
    merged.checkout_address = null;
    if (merged.merge_sources) merged.merge_sources.checkout = null;
    if (merged.logs_table_times) {
      merged.logs_table_times = {
        ...merged.logs_table_times,
        checkout: null,
      };
    }
  }

  hideAutomaticAttendanceUntilNinePm(
    merged,
    dateYmdForRow,
    getISTDateTimeString(),
  );

  if (isAbsentAutomaticMarkerRow(merged)) {
    merged.checkin_time = null;
    merged.crm_checkin_time = null;
    merged.checkin_address = null;
    merged.checkout_time = null;
    merged.crm_checkout_time = null;
    merged.checkout_address = null;
    if (merged.merge_sources) {
      merged.merge_sources.checkin = null;
      merged.merge_sources.checkout = null;
    }
    merged.logs_table_times = { checkin: null, checkout: null };
  } else if (isAdminApprovedAttendanceCheckout(crmRow)) {
    applyHrApprovedPunchToMergedRow(
      merged,
      crmRow,
      crmIn,
      crmOut,
      logsTableTimes,
      machineDay,
    );
  }

  return merged;
}

function hrApprovedAdminPunchDatetime(crmRow, crmIn, crmOut, logsTableTimes) {
  if (
    isAdminEditAttendanceCheckoutAddress(crmRow.checkin_address) &&
    isMeaningfulAttendancePunch(crmRow.checkin_time)
  ) {
    return crmRow.checkin_time;
  }
  if (
    isAdminEditAttendanceCheckoutAddress(crmRow.checkout_address) &&
    isMeaningfulAttendancePunch(crmRow.checkout_time)
  ) {
    return crmRow.checkout_time;
  }
  return (
    (isMeaningfulAttendancePunch(crmOut) ? crmOut : null) ??
    (isMeaningfulAttendancePunch(crmRow.checkout_time)
      ? crmRow.checkout_time
      : null) ??
    (isMeaningfulAttendancePunch(logsTableTimes?.checkout)
      ? logsTableTimes.checkout
      : null) ??
    (isMeaningfulAttendancePunch(crmIn) ? crmIn : null) ??
  null);
}

function applyHrApprovedPunchToMergedRow(
  merged,
  crmRow,
  crmIn,
  crmOut,
  logsTableTimes,
  machineDay,
) {
  const approvedPunch = hrApprovedAdminPunchDatetime(
    crmRow,
    crmIn,
    crmOut,
    logsTableTimes,
  );
  if (!isMeaningfulAttendancePunch(approvedPunch)) return;

  const macOut = machineDay?.machine_checkout ?? null;
  const crmOutForDisplay =
    isAdminEditAttendanceCheckoutAddress(crmRow.checkout_address)
      ? null
      : crmOut;
  const logsOutForDisplay =
    isAdminEditAttendanceCheckoutAddress(crmRow.checkout_address)
      ? null
      : logsTableTimes?.checkout;

  if (crmRow.auto_checkout_approval_status != null) {
    merged.auto_checkout_approval_status = crmRow.auto_checkout_approval_status;
  }

  if (!machinePunchIsEligibleAsCheckout(approvedPunch)) {
    merged.checkin_time = approvedPunch;
    merged.crm_checkin_time = approvedPunch;
    merged.checkin_address = ADMIN_EDIT_ATTENDANCE_ADDRESS;
    merged.checkin_latitude = crmRow.checkin_latitude ?? null;
    merged.checkin_longitude = crmRow.checkin_longitude ?? null;

    const checkoutPick = pickLatestCheckoutForMerge(
      crmOutForDisplay,
      macOut,
      logsOutForDisplay,
    );
    merged.checkout_time = checkoutPick.value;
    merged.crm_checkout_time = isMeaningfulAttendancePunch(crmOutForDisplay)
      ? crmOutForDisplay
      : null;
    if (checkoutPick.source === "machine") {
      merged.checkout_address = MACHINE_ATTENDANCE_ADDRESS;
      merged.checkout_latitude = null;
      merged.checkout_longitude = null;
    } else if (isMeaningfulAttendancePunch(checkoutPick.value)) {
      merged.checkout_address = crmRow.checkout_address;
      merged.checkout_latitude = crmRow.checkout_latitude ?? null;
      merged.checkout_longitude = crmRow.checkout_longitude ?? null;
    }

    if (merged.merge_sources) {
      merged.merge_sources.checkin = "crm";
      merged.merge_sources.checkout = checkoutPick.source;
    }
    if (merged.logs_table_times) {
      merged.logs_table_times = {
        ...merged.logs_table_times,
        checkin: merged.checkin_time,
        checkout: checkoutPick.value,
      };
    }
    return;
  }

  merged.checkout_time = approvedPunch;
  merged.crm_checkout_time = isMeaningfulAttendancePunch(crmOut)
    ? crmOut
    : approvedPunch;
  merged.checkout_address =
    crmRow.checkout_address ?? ADMIN_EDIT_ATTENDANCE_ADDRESS;
  merged.checkout_latitude = crmRow.checkout_latitude ?? null;
  merged.checkout_longitude = crmRow.checkout_longitude ?? null;
  if (merged.merge_sources) {
    merged.merge_sources.checkout = "crm";
  }
  if (merged.logs_table_times) {
    merged.logs_table_times = {
      ...merged.logs_table_times,
      checkout: approvedPunch,
    };
  }
}

function isRealCrmAppCheckoutForDisplay(merged) {
  const crmOut = merged?.crm_checkout_time ?? null;
  if (!isMeaningfulAttendancePunch(crmOut)) return false;
  if (isAdminEditAttendanceCheckoutAddress(merged?.checkout_address)) {
    return true;
  }
  if (isAutomaticCheckoutAddress(merged?.checkout_address)) return false;
  if (isMachineAttendanceAddressValue(merged?.checkout_address)) return false;
  if (!machinePunchIsEligibleAsCheckout(crmOut)) return false;
  const inn = merged?.checkin_time ?? merged?.crm_checkin_time ?? null;
  if (
    isMeaningfulAttendancePunch(inn) &&
    compareInstants(crmOut, inn) <= 0
  ) {
    return false;
  }
  return true;
}

/** Drop log/CRM checkout when it duplicates a single machine punch or is not after check-in. */
function applyMergedCheckoutGuards(merged, machineDay) {
  const inn = merged.checkin_time;
  const out = merged.checkout_time;

  if (
    isMeaningfulAttendancePunch(out) &&
    isInvalidDisplayCheckout(out, inn, machineDay)
  ) {
    merged.checkout_time = null;
    if (merged.merge_sources) merged.merge_sources.checkout = null;
  }

  const macIn = machineDay?.machine_checkin ?? null;
  const macOut = machineDay?.machine_checkout ?? null;
  const humanPunches = Number(machineDay?.human_punch_count ?? 0);
  if (
    isMeaningfulAttendancePunch(macIn) &&
    !isMeaningfulAttendancePunch(macOut) &&
    humanPunches <= 1 &&
    isMeaningfulAttendancePunch(merged.checkout_time) &&
    !isRealCrmAppCheckoutForDisplay(merged)
  ) {
    merged.checkout_time = null;
    if (merged.merge_sources) merged.merge_sources.checkout = null;
  }

  if (merged.logs_table_times) {
    const logIn =
      merged.logs_table_times.checkin ?? inn ?? machineDay?.machine_checkin;
    const logOut = merged.logs_table_times.checkout;
    if (isInvalidDisplayCheckout(logOut, logIn, machineDay)) {
      merged.logs_table_times = {
        ...merged.logs_table_times,
        checkout: null,
      };
    }
  }
}

/**
 * @deprecated Legacy AM/PM split — use MIN first punch + conditional MAX checkout in loadMachineDailyByUsername.
 */
export const MACHINE_CHECKOUT_AGG_SQL = `
  MAX(CASE
    WHEN TIME(punch_datetime) >= '12:00:00'
     AND UPPER(COALESCE(m_flag, '')) <> 'AUTO'
    THEN punch_datetime
  END)`;

function machinePunchesSameInstant(a, b) {
  const d1 = parseAttendanceDateTime(a);
  const d2 = parseAttendanceDateTime(b);
  if (!d1 || !d2) return false;
  return d1.getTime() === d2.getTime();
}

function humanPunchListFromDailyRow(row) {
  const raw = String(row?.human_punch_datetimes ?? "").trim();
  if (raw) {
    return raw
      .split("||")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  const humanCount = Number(row?.human_punch_count ?? 0);
  if (humanCount <= 0) return [];
  const inn = row?.machine_checkin ?? null;
  const out = row?.machine_checkout ?? null;
  const list = [];
  if (isMeaningfulAttendancePunch(inn)) list.push(inn);
  if (
    isMeaningfulAttendancePunch(out) &&
    !list.some((p) => machinePunchesSameInstant(p, out))
  ) {
    list.push(out);
  }
  return list;
}

/** In/out from human punches — before 3 PM → check-in; at/after 3 PM → check-out. */
export function machineInOutFromDailyAggregates(row) {
  const punches = humanPunchListFromDailyRow(row);
  return resolveMachineDailyCheckInOut(punches);
}

/**
 * @deprecated Use machineInOutFromDailyAggregates.
 */
export function machineCheckoutFromDailyAggregates(row) {
  return machineInOutFromDailyAggregates(row).checkOutDatetime;
}

/** @deprecated No-op; in/out rules live in machineCheckoutFromDailyAggregates. */
export function normalizeMachineDayInOut(machineDay) {
  return machineDay;
}

export async function removeAutoNinePmMachinePunch(conn, empCode, dateYmd) {
  if (!empCode || !dateYmd) return 0;
  const sourceUid = `auto-9pm-${empCode}-${dateYmd}`;
  const [result] = await conn.execute(
    `DELETE FROM machine_attendance_punches WHERE source_uid = ?`,
    [sourceUid],
  );
  return Number(result?.affectedRows ?? 0);
}

function isEmployeeGpsAttendanceAddress(address) {
  const a = String(address ?? "").trim().toLowerCase();
  if (!a || a === "machine" || a === "automatic" || a === "admin") return false;
  return true;
}

function canPersistMachineCheckinOnLog(crmRow) {
  if (!crmRow) return true;
  if (isAdminEditAttendanceCheckoutAddress(crmRow.checkin_address)) return false;
  if (isMachineAttendanceAddressValue(crmRow.checkin_address)) return true;
  if (isAutomaticCheckinAddress(crmRow.checkin_address)) return true;
  if (!isMeaningfulAttendancePunch(crmRow.checkin_time)) return true;
  return !isEmployeeGpsAttendanceAddress(crmRow.checkin_address);
}

function canPersistMachineCheckoutOnLog(crmRow) {
  if (!crmRow) return true;
  if (isAdminEditAttendanceCheckoutAddress(crmRow.checkout_address)) return false;
  if (isAutomaticCheckoutAddress(crmRow.checkout_address)) return true;
  if (isMachineAttendanceAddressValue(crmRow.checkout_address)) return true;
  if (!isMeaningfulAttendancePunch(crmRow.checkout_time)) return true;
  return !isEmployeeGpsAttendanceAddress(crmRow.checkout_address);
}

async function persistMachineCheckinToAttendanceLogs(
  conn,
  { username, dateYmd, machineCheckin, ids = null },
) {
  if (
    !username ||
    !dateYmd ||
    !isMeaningfulAttendancePunch(machineCheckin) ||
    machinePunchIsEligibleAsCheckout(machineCheckin)
  ) {
    return 0;
  }

  const employeeIds = ids || (await lookupAttendanceEmployeeIds(conn, username));
  const [result] = await conn.query(
    `UPDATE attendance_logs
     SET checkin_time = ?,
         checkin_latitude = NULL,
         checkin_longitude = NULL,
         checkin_address = ?
     WHERE username = ?
       AND date = ?
       AND (
         checkin_time IS NULL
         OR TRIM(CAST(checkin_time AS CHAR)) = ''
         OR LOWER(TRIM(COALESCE(checkin_address, ''))) = 'machine'
         OR LOWER(TRIM(COALESCE(checkin_address, ''))) = 'automatic'
       )
       AND LOWER(TRIM(COALESCE(checkin_address, ''))) <> 'admin'`,
    [
      machineCheckin,
      MACHINE_ATTENDANCE_ADDRESS,
      username,
      dateYmd,
    ],
  );
  let affected = Number(result?.affectedRows ?? 0);
  if (affected > 0) return affected;

  const [existingRows] = await conn.query(
    `SELECT id FROM attendance_logs WHERE username = ? AND date = ? LIMIT 1`,
    [username, dateYmd],
  );
  if (existingRows.length > 0) return 0;

  const [ins] = await conn.query(
    `INSERT INTO attendance_logs
      (username, employee_id, machine_code, date, checkin_time, checkin_address)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
      checkin_time = IF(
        checkin_time IS NULL
          OR TRIM(CAST(checkin_time AS CHAR)) = ''
          OR LOWER(TRIM(COALESCE(checkin_address, ''))) IN ('machine', 'automatic'),
        VALUES(checkin_time),
        checkin_time
      ),
      checkin_address = IF(
        checkin_time IS NULL
          OR TRIM(CAST(checkin_time AS CHAR)) = ''
          OR LOWER(TRIM(COALESCE(checkin_address, ''))) IN ('machine', 'automatic'),
        VALUES(checkin_address),
        checkin_address
      ),
      employee_id = COALESCE(employee_id, VALUES(employee_id)),
      machine_code = COALESCE(machine_code, VALUES(machine_code))`,
    [
      username,
      employeeIds.employee_id,
      employeeIds.machine_code,
      dateYmd,
      machineCheckin,
      MACHINE_ATTENDANCE_ADDRESS,
    ],
  );
  return Number(ins?.affectedRows ?? 0) > 0 ? 1 : 0;
}

/**
 * Write biometric check-out into attendance_logs; replaces Automatic auto-checkout when present.
 * Does not overwrite a real CRM app check-out.
 */
export async function persistMachineCheckoutReplacingAutomatic(
  conn,
  {
    username,
    dateYmd,
    machineCheckout,
    machineCheckin = null,
    ids = null,
    refreshExistingMachineCheckout = false,
  },
) {
  if (!username || !dateYmd || !isMeaningfulAttendancePunch(machineCheckout)) {
    return 0;
  }

  await ensureAttendanceCheckoutGpsTriggersAllowAdmin(conn);

  const employeeIds = ids || (await lookupAttendanceEmployeeIds(conn, username));

  const machineCheckoutMatchSql = refreshExistingMachineCheckout
    ? `OR LOWER(TRIM(COALESCE(checkout_address, ''))) = 'machine'`
    : "";

  const [result] = await conn.query(
    `UPDATE attendance_logs
     SET checkin_time = COALESCE(checkin_time, ?),
         checkout_time = ?,
         checkout_latitude = NULL,
         checkout_longitude = NULL,
         checkout_address = ?
     WHERE username = ?
       AND date = ?
       AND LOWER(TRIM(COALESCE(checkout_address, ''))) <> 'admin'
       AND (
         checkout_time IS NULL
         OR TRIM(checkout_time) = ''
         OR TRIM(COALESCE(checkout_address, '')) = ?
         ${machineCheckoutMatchSql}
       )`,
    [
      machineCheckin,
      machineCheckout,
      MACHINE_ATTENDANCE_ADDRESS,
      username,
      dateYmd,
      AUTO_CHECKOUT_ATTENDANCE_ADDRESS,
    ],
  );

  let affected = Number(result?.affectedRows ?? 0);

  if (affected === 0) {
    // UPDATE can report 0 affectedRows when values are unchanged — only
    // insert when no row exists for this user+date, otherwise every sync
    // run duplicates the attendance_logs row.
    const [existingRows] = await conn.query(
      `SELECT id FROM attendance_logs WHERE username = ? AND date = ? LIMIT 1`,
      [username, dateYmd],
    );
    if (existingRows.length > 0) {
      affected = 1;
    }
  }

  if (affected === 0) {
    const [ins] = await conn.query(
      `INSERT INTO attendance_logs
        (username, employee_id, machine_code, date, checkin_time, checkout_time, checkout_address)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        checkin_time = COALESCE(checkin_time, VALUES(checkin_time)),
        checkout_time = IF(
          checkout_time IS NULL OR TRIM(checkout_time) = ''
            OR TRIM(COALESCE(checkout_address, '')) = ?,
          VALUES(checkout_time),
          checkout_time
        ),
        checkout_address = IF(
          checkout_time IS NULL OR TRIM(checkout_time) = ''
            OR TRIM(COALESCE(checkout_address, '')) = ?,
          VALUES(checkout_address),
          checkout_address
        ),
        checkout_latitude = IF(
          checkout_time IS NULL OR TRIM(checkout_time) = ''
            OR TRIM(COALESCE(checkout_address, '')) = ?,
          NULL,
          checkout_latitude
        ),
        checkout_longitude = IF(
          checkout_time IS NULL OR TRIM(checkout_time) = ''
            OR TRIM(COALESCE(checkout_address, '')) = ?,
          NULL,
          checkout_longitude
        ),
        employee_id = COALESCE(employee_id, VALUES(employee_id)),
        machine_code = COALESCE(machine_code, VALUES(machine_code))`,
      [
        username,
        employeeIds.employee_id,
        employeeIds.machine_code,
        dateYmd,
        machineCheckin,
        machineCheckout,
        MACHINE_ATTENDANCE_ADDRESS,
        AUTO_CHECKOUT_ATTENDANCE_ADDRESS,
        AUTO_CHECKOUT_ATTENDANCE_ADDRESS,
        AUTO_CHECKOUT_ATTENDANCE_ADDRESS,
        AUTO_CHECKOUT_ATTENDANCE_ADDRESS,
      ],
    );
    affected = Number(ins?.affectedRows ?? 0) > 0 ? 1 : 0;
  }

  if (affected > 0) {
    await conn.query(
      `DELETE FROM attendance_auto_checkout_approvals
       WHERE username = ? AND log_date = ?`,
      [username, dateYmd],
    );
  }

  return affected;
}

/** @deprecated alias — use persistMachineCheckoutReplacingAutomatic */
export async function persistMachineCheckoutBeforeNinePm(conn, opts) {
  if (
    !opts?.dateYmd ||
    !machineCheckoutIsBeforeNinePm(opts.machineCheckout, opts.dateYmd)
  ) {
    return 0;
  }
  return persistMachineCheckoutReplacingAutomatic(conn, opts);
}

/**
 * Copy resolved machine check-in/out into attendance_logs (Machine address).
 * Skips employee GPS and HR Admin punches.
 */
export async function persistMachineAttendanceDayToAttendanceLogs(
  conn,
  { username, dateYmd, machineDay, crmRow = null },
) {
  if (!username || !dateYmd || !machineDay) return 0;

  const macIn = machineDay.machine_checkin ?? null;
  const macOut = machineDay.machine_checkout ?? null;
  if (!isMeaningfulAttendancePunch(macIn) && !isMeaningfulAttendancePunch(macOut)) {
    return 0;
  }

  let row = crmRow;
  if (!row) {
    const [rows] = await conn.query(
      `SELECT username, date, checkin_time, checkin_address, checkout_time, checkout_address
       FROM attendance_logs
       WHERE username = ? AND date = ?
       LIMIT 1`,
      [username, dateYmd],
    );
    row = rows[0] || null;
  }

  const ids = await lookupAttendanceEmployeeIds(conn, username);
  let updated = 0;

  if (isMeaningfulAttendancePunch(macIn) && canPersistMachineCheckinOnLog(row)) {
    updated += await persistMachineCheckinToAttendanceLogs(conn, {
      username,
      dateYmd,
      machineCheckin: macIn,
      ids,
    });
    const [refreshed] = await conn.query(
      `SELECT username, date, checkin_time, checkin_address, checkout_time, checkout_address
       FROM attendance_logs WHERE username = ? AND date = ? LIMIT 1`,
      [username, dateYmd],
    );
    row = refreshed[0] || row;
  }

  if (
    isMeaningfulAttendancePunch(macOut) &&
    machinePunchIsEligibleAsCheckout(macOut) &&
    canPersistMachineCheckoutOnLog(row)
  ) {
    updated += await persistMachineCheckoutReplacingAutomatic(conn, {
      username,
      dateYmd,
      machineCheckout: macOut,
      machineCheckin: isMeaningfulAttendancePunch(macIn) ? macIn : null,
      ids,
      refreshExistingMachineCheckout: true,
    });
  }

  return updated;
}

/**
 * Push machine_attendance_punches aggregates into attendance_logs for a date range.
 * @returns {Promise<number>} days touched
 */
export async function syncMachineAttendanceToAttendanceLogs(conn, options = {}) {
  const { fromDate, toDate, username: filterUsername } = options;
  const todayIst = getISTDateString();
  const { usernameToMachineCode, machineCodeToUsername } =
    await loadMachineCodeMaps(conn);

  let empCodes;
  if (filterUsername) {
    const codes = new Set();
    const direct = usernameToMachineCode.get(filterUsername);
    if (direct) addParsedMachineCodesToSet(codes, direct);
    for (const [code, user] of machineCodeToUsername) {
      if (user === filterUsername) codes.add(code);
    }
    empCodes = [...codes];
  }

  const machineOpts = {};
  if (fromDate) machineOpts.fromDate = fromDate;
  if (toDate) machineOpts.toDate = toDate;
  if (empCodes?.length) machineOpts.empCodes = empCodes;

  const machineByUserDate = await loadMachineDailyByUsername(
    conn,
    machineCodeToUsername,
    machineOpts,
  );

  let touched = 0;
  for (const [key, machineDay] of machineByUserDate.entries()) {
    const [username, dateYmd] = key.split("|");
    if (filterUsername && username !== filterUsername) continue;
    if (dateYmd > todayIst) continue;
    const n = await persistMachineAttendanceDayToAttendanceLogs(conn, {
      username,
      dateYmd,
      machineDay,
    });
    if (n > 0) touched += 1;
  }
  return touched;
}

export async function loadMachineCodeMaps(conn) {
  await ensureRepListMachineCodeColumn(conn);
  const canonicalMaps = await loadRepListCanonicalUsernameMaps(conn);
  const [profileRows] = await conn.query(
    `SELECT username, empId, TRIM(machine_code) AS machine_code
     FROM rep_list
     WHERE status = 1
       AND TRIM(COALESCE(machine_code, '')) <> ''`
  );
  const usernameToMachineCode = new Map();
  const machineCodeToUsername = new Map();
  for (const row of profileRows || []) {
    const stored = formatMachineEmployeeCodesForStorage(row.machine_code);
    if (!stored) continue;
    const codes = parseMachineEmployeeCodes(stored);
    if (!codes.length) continue;
    const canon = resolveCanonicalUsername(row.username, canonicalMaps, {
      employee_id: row.empId,
      machine_code: stored,
    });
    if (!canon) continue;
    usernameToMachineCode.set(canon, stored);
    for (const code of codes) {
      machineCodeToUsername.set(code, canon);
    }
  }
  return {
    usernameToMachineCode,
    machineCodeToUsername,
    canonicalMaps,
    resolveCanonicalUsername: (username, extras = {}) =>
      resolveCanonicalUsername(username, canonicalMaps, extras),
  };
}

/** emp_code (machine) → rep_list userRole / userDepartment via machine_code or empId. */
export async function loadRepListInfoByMachineEmpCode(conn) {
  await ensureRepListMachineCodeColumn(conn);
  const [rows] = await conn.query(
    `SELECT
       TRIM(machine_code) AS machine_code,
       TRIM(CAST(empId AS CHAR)) AS emp_id,
       userRole,
       userDepartment
     FROM rep_list
     WHERE status = 1`
  );
  const byCode = new Map();
  for (const row of rows || []) {
    const userRole = String(row.userRole ?? "").trim() || null;
    const userDepartment = String(row.userDepartment ?? "").trim() || null;
    const info = { userRole, userDepartment };
    const empId = String(row.emp_id ?? "").trim();
    for (const machineCode of parseMachineEmployeeCodes(row.machine_code)) {
      if (!byCode.has(machineCode)) byCode.set(machineCode, info);
    }
    if (empId && !byCode.has(empId)) byCode.set(empId, info);
  }
  return byCode;
}

export function repListInfoForEmpCode(byCode, empCode) {
  const code = String(empCode ?? "").trim();
  if (!code || !byCode) return { userRole: null, userDepartment: null };
  return byCode.get(code) || { userRole: null, userDepartment: null };
}

export async function loadMachineDailyByUsername(conn, machineCodeToUsername, options = {}) {
  await ensureMachineAttendancePunchesTable(conn);
  const empCodes = [
    ...new Set(
      (options.empCodes || []).map((code) => String(code || "").trim()).filter(Boolean),
    ),
  ];
  if (options.empCodes && empCodes.length === 0) return new Map();

  let sql = `
    SELECT
      emp_code,
      DATE(punch_datetime) AS punch_date,
      MIN(punch_datetime) AS machine_checkin,
      MAX(
        CASE
          WHEN UPPER(COALESCE(m_flag, '')) <> 'AUTO'
          THEN punch_datetime
        END
      ) AS machine_checkout,
      GROUP_CONCAT(
        CASE
          WHEN UPPER(COALESCE(m_flag, '')) <> 'AUTO'
          THEN punch_datetime
        END
        ORDER BY punch_datetime ASC
        SEPARATOR '||'
      ) AS human_punch_datetimes,
      COUNT(*) AS punch_count,
      SUM(
        CASE
          WHEN UPPER(COALESCE(m_flag, '')) <> 'AUTO' THEN 1
          ELSE 0
        END
      ) AS human_punch_count
    FROM machine_attendance_punches`;
  const params = [];
  const where = [];
  if (empCodes.length) {
    where.push(`emp_code IN (${empCodes.map(() => "?").join(", ")})`);
    params.push(...empCodes);
  }
  const fromDate = String(options.fromDate || "").trim();
  const toDate = String(options.toDate || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(fromDate)) {
    where.push(`punch_datetime >= ?`);
    params.push(`${fromDate} 00:00:00`);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
    where.push(`punch_datetime < DATE_ADD(?, INTERVAL 1 DAY)`);
    params.push(toDate);
  }
  if (where.length) sql += ` WHERE ${where.join(" AND ")}`;
  sql += ` GROUP BY emp_code, DATE(punch_datetime)`;
  const [rows] = await conn.query(sql, params);
  const byUserDate = new Map();
  for (const row of rows || []) {
    const empCode = String(row.emp_code || "").trim();
    const username = machineCodeToUsername.get(empCode);
    if (!username) continue;
    const dateYmd = attendanceDateKey(row.punch_date);
    if (!dateYmd) continue;
    const { checkInDatetime, checkOutDatetime } =
      machineInOutFromDailyAggregates(row);
    const key = `${username}|${dateYmd}`;
    const nextDay = normalizeMachineDayInOut({
      emp_code: empCode,
      punch_date: dateYmd,
      machine_checkin: checkInDatetime,
      machine_checkout: checkOutDatetime,
      punch_count: Number(row.punch_count ?? 0),
      human_punch_count: Number(row.human_punch_count ?? 0),
    });
    const prevDay = byUserDate.get(key);
    byUserDate.set(key, prevDay ? combineMachineDays(prevDay, nextDay) : nextDay);
  }
  return byUserDate;
}

function pickCrmShellForMerge(a, b) {
  if (a._syntheticMachineOnly && !b._syntheticMachineOnly) return b;
  if (b._syntheticMachineOnly && !a._syntheticMachineOnly) return a;
  const score = (row) => {
    if (!row || row._syntheticMachineOnly) return 0;
    const crm = extractCrmPunchesFromAttendanceLogRow(row);
    let s = 0;
    if (isMeaningfulAttendancePunch(crm.checkin)) s += 2;
    if (isMeaningfulAttendancePunch(crm.checkout)) s += 2;
    if (
      row.checkin_address &&
      !String(row.checkin_address).toLowerCase().includes("machine")
    ) {
      s += 1;
    }
    if (row.has_checkin_photo) s += 1;
    return s;
  };
  return score(a) >= score(b) ? a : b;
}

function combineMachineDays(a, b) {
  if (!a) return b || null;
  if (!b) return a;
  const pickEarlier = (x, y) => {
    if (!isMeaningfulAttendancePunch(x)) return y || null;
    if (!isMeaningfulAttendancePunch(y)) return x;
    const dx = parseAttendanceDateTime(x);
    const dy = parseAttendanceDateTime(y);
    if (!dx) return y;
    if (!dy) return x;
    return dx.getTime() <= dy.getTime() ? x : y;
  };
  const pickLater = (x, y) => {
    if (!isMeaningfulAttendancePunch(x)) return y || null;
    if (!isMeaningfulAttendancePunch(y)) return x;
    const dx = parseAttendanceDateTime(x);
    const dy = parseAttendanceDateTime(y);
    if (!dx) return y;
    if (!dy) return x;
    return dx.getTime() >= dy.getTime() ? x : y;
  };
  return {
    emp_code: a.emp_code || b.emp_code,
    punch_date: a.punch_date || b.punch_date,
    machine_checkin: pickEarlier(a.machine_checkin, b.machine_checkin),
    machine_checkout: pickLater(a.machine_checkout, b.machine_checkout),
  };
}

/** Collapse duplicate username+date rows after machine merge (same as attendance fetch-all). */
export function dedupeMergedAttendanceRows(mergedRows) {
  const byKey = new Map();
  for (const row of mergedRows || []) {
    const dk = attendanceDateKey(row.date);
    const key = `${normalizeUsernameKey(row.username)}|${dk}`;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, row);
      continue;
    }

    const machineDay = combineMachineDays(prev.machine_day, row.machine_day);
    const logsTableTimes = combineLogsTableTimes(
      prev.logs_table_times,
      row.logs_table_times,
    );
    const aCrm = extractCrmPunchesFromAttendanceLogRow(prev);
    const bCrm = extractCrmPunchesFromAttendanceLogRow(row);
    const crmIn = pickEarlierCheckin(aCrm.checkin, bCrm.checkin).value;
    const crmOut = pickLaterCheckout(aCrm.checkout, bCrm.checkout).value;
    const shell = pickCrmShellForMerge(prev, row);
    const hasCrmShell = Boolean(shell && !shell._syntheticMachineOnly);
    const cleanCrm = {
      ...buildCrmBaseRowForRematch(shell),
      checkin_time: crmIn,
      checkout_time: crmOut,
      crm_checkin_time: crmIn,
      crm_checkout_time: crmOut,
      logs_table_times: logsTableTimes,
      _syntheticMachineOnly: !hasCrmShell,
      auto_checkout_approval_status:
        shell?.auto_checkout_approval_status ??
        prev.auto_checkout_approval_status ??
        row.auto_checkout_approval_status,
    };

    byKey.set(key, mergeCrmAndMachineDay(cleanCrm, machineDay));
  }
  return [...byKey.values()];
}

/**
 * Merge CRM attendance rows with machine punches (rep_list.machine_code → emp_code).
 * Adds machine-only rows when CRM has no log for that user/date.
 */
export function mergeAttendanceListWithMachine(crmRows, machineByUserDate) {
  const seen = new Set();
  const merged = [];
  const machineLookup = machineByUserDate || new Map();

  for (const row of crmRows || []) {
    const dateYmd = attendanceDateKey(row.date);
    const key = `${row.username}|${dateYmd}`;
    seen.add(key);
    const machineDay = machineLookup.get(key) || null;
    // Always merge through the picker so earliest in / latest out is applied.
    merged.push(mergeCrmAndMachineDay(buildCrmBaseRowForRematch(row), machineDay));
  }

  for (const [key, machineDay] of machineLookup.entries()) {
    if (seen.has(key)) continue;
    const pipe = key.indexOf("|");
    const username = pipe >= 0 ? key.slice(0, pipe) : key;
    const dateYmd = pipe >= 0 ? key.slice(pipe + 1) : "";
    const hasMachinePunch =
      isMeaningfulAttendancePunch(machineDay.machine_checkin) ||
      isMeaningfulAttendancePunch(machineDay.machine_checkout);
    if (!hasMachinePunch) continue;
    const synthetic = {
      username,
      date: dateYmd,
      checkin_time: null,
      checkout_time: null,
      checkin_address: null,
      checkout_address: null,
      admin_time_edit_remark: null,
      _syntheticMachineOnly: true,
    };
    merged.push(mergeCrmAndMachineDay(synthetic, machineDay));
  }

  merged.sort((a, b) => {
    const dc = attendanceDateKey(b.date).localeCompare(attendanceDateKey(a.date));
    if (dc !== 0) return dc;
    return String(a.username).localeCompare(String(b.username));
  });

  return merged;
}

export function formatAutoMachinePunchDateTime(dateYmd, wallTime = "21:00:00") {
  const t = String(wallTime || "21:00:00").trim();
  const normalized = /^\d{1,2}:\d{2}(:\d{2})?$/.test(t)
    ? t.length === 5
      ? `${t}:00`
      : t
    : "21:00:00";
  return `${dateYmd} ${normalized}`;
}

export async function insertAutoMachineCheckoutPunch(conn, {
  empCode,
  employeeName,
  dateYmd,
  wallTime,
}) {
  if (!empCode || !dateYmd) return false;
  const punchAt = formatAutoMachinePunchDateTime(dateYmd, wallTime);
  const sourceUid = `auto-9pm-${empCode}-${dateYmd}`;
  const [result] = await conn.execute(
    `INSERT INTO machine_attendance_punches
      (emp_code, employee_name, punch_datetime, m_flag, raw_punch_date, source_uid)
     VALUES (?, ?, ?, 'AUTO', ?, ?)
     ON DUPLICATE KEY UPDATE punch_datetime = VALUES(punch_datetime)`,
    [
      empCode,
      employeeName || empCode,
      punchAt,
      punchAt,
      sourceUid,
    ]
  );
  return Number(result?.affectedRows ?? 0) > 0;
}
