import {
  ensureAttendanceRulesHistoryTable,
  ATTENDANCE_RULES_HISTORY_TABLE,
} from "@/lib/ensureAttendanceRulesHistoryTable";

/** Load full history once (newest first). Server / API routes only. */
export async function loadAttendanceRulesHistoryIndex(conn) {
  await ensureAttendanceRulesHistoryTable();
  const [rows] = await conn.query(
    `SELECT scope, target_username, field_key, old_value, new_value, created_at
     FROM ${ATTENDANCE_RULES_HISTORY_TABLE}
     ORDER BY created_at DESC, id DESC`,
  );
  return rows || [];
}