import { getDbConnection } from "@/lib/db";
import { ensureEmployeeAttendanceScheduleTable } from "@/lib/ensureEmployeeAttendanceScheduleTable";
import { normalizeEmployeeScheduleRow } from "@/lib/employeeAttendanceScheduleUtils";
import {
  loadRepListCanonicalUsernameMaps,
  normalizeUsernameKey,
  resolveCanonicalUsername,
} from "@/lib/attendanceCanonicalUsername";

export {
  rowTimeToString,
  normalizeEmployeeScheduleRow,
  formatScheduleTimeLabel,
  DEFAULT_EMPLOYEE_SCHEDULE,
} from "@/lib/employeeAttendanceScheduleUtils";

/**
 * Load break/check-in rules from employee_attendance_schedule.
 * Server-only — do not import this file from client components.
 */
async function findEmployeeAttendanceScheduleRow(conn, username) {
  const raw = String(username || "").trim();
  if (!raw) return null;

  const maps = await loadRepListCanonicalUsernameMaps(conn);
  const canon = resolveCanonicalUsername(raw, maps);
  const candidates = [...new Set([raw, canon].filter(Boolean))];

  for (const name of candidates) {
    const [rows] = await conn.execute(
      `SELECT * FROM employee_attendance_schedule WHERE username = ? LIMIT 1`,
      [name],
    );
    if (rows[0]) return rows[0];
  }

  const wantKey = normalizeUsernameKey(raw);
  const [allRows] = await conn.query(`SELECT * FROM employee_attendance_schedule`);
  for (const row of allRows || []) {
    if (normalizeUsernameKey(row.username) === wantKey) return row;
  }
  return null;
}

export async function getEmployeeAttendanceSchedule(username) {
  await ensureEmployeeAttendanceScheduleTable();
  const conn = await getDbConnection();

  if (username) {
    const row = await findEmployeeAttendanceScheduleRow(conn, username);
    if (row) {
      return {
        rules: normalizeEmployeeScheduleRow(row),
        source: "employee",
      };
    }
  }

  const [adminRows] = await conn.execute(
    `SELECT * FROM employee_attendance_schedule WHERE username = 'admin' LIMIT 1`
  );
  if (adminRows[0]) {
    return {
      rules: normalizeEmployeeScheduleRow(adminRows[0]),
      source: "admin",
    };
  }

  return {
    rules: normalizeEmployeeScheduleRow(null),
    source: "default",
  };
}
