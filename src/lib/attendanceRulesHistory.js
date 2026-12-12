import { ensureAttendanceRulesHistoryTable, ATTENDANCE_RULES_HISTORY_TABLE } from "@/lib/ensureAttendanceRulesHistoryTable";

function normTime(v) {
  if (v == null || v === "") return "";
  const s = String(v).trim();
  const m = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (m) {
    const h = String(parseInt(m[1], 10)).padStart(2, "0");
    const min = m[2];
    const sec = m[3] != null ? m[3] : "00";
    return `${h}:${min}:${sec}`;
  }
  return s;
}

function normScalar(v) {
  if (v == null) return "";
  return String(v).trim();
}

/** Company `attendance_rules` row keys */
export const COMPANY_RULE_FIELDS = [
  { key: "checkin_time", label: "Standard check-in", norm: normTime },
  { key: "checkout_time", label: "Standard checkout", norm: normTime },
  { key: "grace_period_minutes", label: "Grace (minutes)", norm: normScalar },
  { key: "half_day_checkin_time", label: "Half-day check-in", norm: normTime },
  { key: "half_day_checkout_time", label: "Half-day checkout", norm: normTime },
  { key: "break_morning_time", label: "Morning break start", norm: normTime },
  { key: "break_lunch_time", label: "Lunch break start", norm: normTime },
  { key: "break_evening_time", label: "Evening break start", norm: normTime },
  { key: "morning_break_duration_min", label: "Morning break (min)", norm: normScalar },
  { key: "lunch_break_duration_min", label: "Lunch break (min)", norm: normScalar },
  { key: "evening_break_duration_min", label: "Evening break (min)", norm: normScalar },
  { key: "break_grace_period_minutes", label: "Break grace (minutes)", norm: normScalar },
];

/** `employee_attendance_schedule` row keys (batch form → DB) */
export const EMPLOYEE_SCHEDULE_FIELDS = [
  { key: "checkin_time", label: "Standard check-in", norm: normTime },
  { key: "checkout_time", label: "Standard checkout", norm: normTime },
  { key: "grace_period_minutes", label: "Grace (minutes)", norm: normScalar },
  { key: "half_day_checkin_time", label: "Half-day check-in", norm: normTime },
  { key: "half_day_checkout_time", label: "Half-day checkout", norm: normTime },
  { key: "break_morning", label: "Morning break start", norm: normTime },
  { key: "break_lunch", label: "Lunch break start", norm: normTime },
  { key: "break_evening", label: "Evening break start", norm: normTime },
  { key: "morning_duration_minutes", label: "Morning break (min)", norm: normScalar },
  { key: "lunch_duration_minutes", label: "Lunch break (min)", norm: normScalar },
  { key: "evening_duration_minutes", label: "Evening break (min)", norm: normScalar },
  { key: "break_grace_period_minutes", label: "Break grace (minutes)", norm: normScalar },
];

export function displayHistoryValue(fieldKey, raw) {
  if (raw == null || raw === "") return "—";
  const s = String(raw);
  if (
    fieldKey.includes("time") ||
    fieldKey.startsWith("break_morning") ||
    fieldKey.startsWith("break_lunch") ||
    fieldKey.startsWith("break_evening")
  ) {
    const t = normTime(s);
    return t ? t.slice(0, 5) : s;
  }
  if (fieldKey.includes("minutes") || fieldKey.includes("duration") || fieldKey.includes("grace")) {
    return `${s} min`;
  }
  return s;
}

/**
 * @param {import('mysql2/promise').PoolConnection | import('mysql2/promise').Pool} conn
 */
export async function insertAttendanceRulesChangeHistory(
  conn,
  { scope, targetUsername, changedBy, fields, oldRow, newRow },
) {
  if (!changedBy || !fields?.length) return 0;
  await ensureAttendanceRulesHistoryTable();

  const inserts = [];
  for (const { key, label, norm } of fields) {
    const normalize = norm || normScalar;
    const oldV = normalize(oldRow?.[key]);
    const newV = normalize(newRow?.[key]);
    if (oldV === newV) continue;
    inserts.push([
      scope,
      targetUsername || null,
      key,
      label,
      oldV || null,
      newV || null,
      changedBy,
    ]);
  }

  if (!inserts.length) return 0;

  const placeholders = inserts.map(() => "(?, ?, ?, ?, ?, ?, ?)").join(", ");
  const flat = inserts.flat();
  await conn.query(
    `INSERT INTO ${ATTENDANCE_RULES_HISTORY_TABLE}
      (scope, target_username, field_key, field_label, old_value, new_value, changed_by)
     VALUES ${placeholders}`,
    flat,
  );
  return inserts.length;
}

export async function fetchAttendanceRulesHistory(conn, { limit = 100, offset = 0 } = {}) {
  await ensureAttendanceRulesHistoryTable();
  const safeLimit = Math.min(500, Math.max(1, Number(limit) || 100));
  const safeOffset = Math.max(0, Number(offset) || 0);
  const [rows] = await conn.query(
    `SELECT id, scope, target_username, field_key, field_label, old_value, new_value, changed_by, created_at
     FROM ${ATTENDANCE_RULES_HISTORY_TABLE}
     ORDER BY created_at DESC, id DESC
     LIMIT ? OFFSET ?`,
    [safeLimit, safeOffset],
  );
  const [[countRow]] = await conn.query(
    `SELECT COUNT(*) AS cnt FROM ${ATTENDANCE_RULES_HISTORY_TABLE}`,
  );
  return { rows, total: Number(countRow?.cnt || 0) };
}