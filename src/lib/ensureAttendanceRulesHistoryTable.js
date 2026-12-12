import { getDbConnection } from "@/lib/db";

const TABLE = "attendance_rules_change_history";

const CREATE_SQL = `
CREATE TABLE IF NOT EXISTS ${TABLE} (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  scope VARCHAR(16) NOT NULL COMMENT 'company | employee',
  target_username VARCHAR(191) NULL,
  field_key VARCHAR(64) NOT NULL,
  field_label VARCHAR(128) NOT NULL,
  old_value VARCHAR(255) NULL,
  new_value VARCHAR(255) NULL,
  changed_by VARCHAR(191) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_created_at (created_at),
  KEY idx_target (target_username, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
`;

let ensured = false;

export async function ensureAttendanceRulesHistoryTable() {
  if (ensured) return;
  const conn = await getDbConnection();
  await conn.query(CREATE_SQL);
  ensured = true;
}

export const ATTENDANCE_RULES_HISTORY_TABLE = TABLE;