import { attendanceDateKey } from "@/lib/leaveDateRange";
import { normalizeUsernameKey } from "@/lib/attendanceCanonicalUsername";
import {
  mergeGlobalRulesWithEmployeeSchedule,
  rowToAttendanceRulesShape,
} from "@/lib/attendanceRulesDb";
import { ensureAttendanceRulesHistoryTable, ATTENDANCE_RULES_HISTORY_TABLE } from "@/lib/ensureAttendanceRulesHistoryTable";

function historyEntryYmd(createdAt) {
  return attendanceDateKey(createdAt) || String(createdAt || "").slice(0, 10);
}

/**
 * Changes with calendar date strictly after `asOfYmd` are reverted
 * (rules as they were through the end of `asOfYmd`).
 */
function filterFutureHistory(history, asOfYmd, { scope, username } = {}) {
  const asOf = String(asOfYmd || "").slice(0, 10);
  if (!asOf) return [];
  const userNorm = username != null ? normalizeUsernameKey(username) : "";
  return (history || []).filter((h) => {
    if (String(h.scope) !== scope) return false;
    if (scope === "employee") {
      if (normalizeUsernameKey(h.target_username) !== userNorm) return false;
    }
    const changeYmd = historyEntryYmd(h.created_at);
    return changeYmd && changeYmd > asOf;
  });
}

function revertRowFields(currentRow, futureHistory) {
  const row =
    currentRow && typeof currentRow === "object" ? { ...currentRow } : {};
  for (const h of futureHistory) {
    const key = h.field_key;
    if (!key) continue;
    if (h.old_value == null || h.old_value === "") {
      delete row[key];
    } else {
      row[key] = h.old_value;
    }
  }
  return row;
}

export function buildAttendanceRulesShapeAsOf({
  asOfYmd,
  username,
  globalRow,
  scheduleRow,
  allHistory,
}) {
  const companyFuture = filterFutureHistory(allHistory, asOfYmd, { scope: "company" });
  const employeeFuture = filterFutureHistory(allHistory, asOfYmd, {
    scope: "employee",
    username,
  });

  const revertedGlobal = revertRowFields(globalRow, companyFuture);
  const globalRules = rowToAttendanceRulesShape(revertedGlobal);

  const revertedSchedule = scheduleRow
    ? revertRowFields(scheduleRow, employeeFuture)
    : employeeFuture.length
      ? revertRowFields({}, employeeFuture)
      : null;

  const hasScheduleValues =
    revertedSchedule &&
    Object.keys(revertedSchedule).some(
      (k) => k !== "username" && revertedSchedule[k] != null && revertedSchedule[k] !== "",
    );

  return mergeGlobalRulesWithEmployeeSchedule(
    globalRules,
    hasScheduleValues ? revertedSchedule : null,
  );
}

/** Load full history once (newest first). */
export async function loadAttendanceRulesHistoryIndex(conn) {
  await ensureAttendanceRulesHistoryTable();
  const [rows] = await conn.query(
    `SELECT scope, target_username, field_key, old_value, new_value, created_at
     FROM ${ATTENDANCE_RULES_HISTORY_TABLE}
     ORDER BY created_at DESC, id DESC`,
  );
  return rows || [];
}

/**
 * Attach `evaluationRules` on each attendance row (rules frozen per log date).
 * @param {Map} scheduleByUser normalized username → schedule row
 */
export function attachEvaluationRulesToRows(
  rows,
  { globalRow, scheduleByUser, allHistory },
) {
  if (!Array.isArray(rows) || !rows.length) return;
  const cache = new Map();
  for (const row of rows) {
    const asOfYmd = attendanceDateKey(row.date);
    const username = row.username;
    if (!asOfYmd || !username) continue;
    const cacheKey = `${normalizeUsernameKey(username)}|${asOfYmd}`;
    if (!cache.has(cacheKey)) {
      const schedule =
        scheduleByUser?.get?.(normalizeUsernameKey(username)) ||
        scheduleByUser?.[normalizeUsernameKey(username)] ||
        null;
      cache.set(
        cacheKey,
        buildAttendanceRulesShapeAsOf({
          asOfYmd,
          username,
          globalRow,
          scheduleRow: schedule,
          allHistory,
        }),
      );
    }
    row.evaluationRules = cache.get(cacheKey);
  }
}