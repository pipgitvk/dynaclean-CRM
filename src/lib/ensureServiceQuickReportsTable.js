import { getDbConnection } from "@/lib/db";

const CREATE_TABLE = `
CREATE TABLE IF NOT EXISTS service_quick_reports (
  service_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  submit_date DATE NULL,
  completion_date DATE NULL,
  step_videos_json TEXT NULL,
  spare_replaced VARCHAR(8) NULL,
  spare_parts_json TEXT NULL,
  report_file_url VARCHAR(1024) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
)
`;

export async function ensureServiceQuickReportsTable() {
  const conn = await getDbConnection();
  await conn.execute(CREATE_TABLE);

  for (const [column, definition] of [
    ["remark", "TEXT NULL"],
    ["service_engineer", "VARCHAR(255) NULL"],
    ["completed_by", "VARCHAR(255) NULL"],
  ]) {
    const [rows] = await conn.execute(
      `SELECT COLUMN_NAME FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'service_quick_reports'
         AND COLUMN_NAME = ?`,
      [column],
    );
    if (!rows.length) {
      await conn.execute(
        `ALTER TABLE service_quick_reports ADD COLUMN ${column} ${definition}`,
      );
    }
  }

  await conn.execute(
    `UPDATE service_quick_reports
     SET completed_by = service_engineer
     WHERE completed_by IS NULL AND service_engineer IS NOT NULL`,
  );

  return conn;
}
