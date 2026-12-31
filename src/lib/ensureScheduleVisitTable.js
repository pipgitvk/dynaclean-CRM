import { getDbConnection } from "@/lib/db";

const CREATE_SCHEDULE_VISIT_TABLE = `
CREATE TABLE IF NOT EXISTS schedule_visit (
  id INT AUTO_INCREMENT PRIMARY KEY,
  customer_id VARCHAR(64) NOT NULL,
  customer_name VARCHAR(255) NOT NULL,
  contact VARCHAR(64) NULL,
  location VARCHAR(100) NULL,
  model TEXT NULL,
  visit_address TEXT NOT NULL,
  purpose TEXT NOT NULL,
  scheduled_date DATETIME NOT NULL,
  visit_status VARCHAR(32) NOT NULL DEFAULT 'pending',
  visited_by VARCHAR(128) NULL,
  visit_date DATETIME NULL,
  discussion_summary TEXT NULL,
  created_by VARCHAR(128) NOT NULL,
  approved_by VARCHAR(128) NULL,
  assigned_to VARCHAR(128) NULL,
  rejection_reason TEXT NULL,
  rescheduled_date DATETIME NULL,
  status_description TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_schedule_visit_customer (customer_id),
  INDEX idx_schedule_visit_status (visit_status),
  INDEX idx_schedule_visit_created_by (created_by),
  INDEX idx_schedule_visit_assigned_to (assigned_to),
  INDEX idx_schedule_visit_scheduled_date (scheduled_date)
)`;

export async function ensureScheduleVisitTable() {
  const conn = await getDbConnection();
  await conn.execute(CREATE_SCHEDULE_VISIT_TABLE);

  const [reschedCols] = await conn.execute(
    `SHOW COLUMNS FROM schedule_visit LIKE 'rescheduled_date'`
  );
  if (!reschedCols || reschedCols.length === 0) {
    await conn.execute(
      `ALTER TABLE schedule_visit ADD COLUMN rescheduled_date DATETIME NULL AFTER rejection_reason`
    );
  }

  const [descCols] = await conn.execute(
    `SHOW COLUMNS FROM schedule_visit LIKE 'status_description'`
  );
  if (!descCols || descCols.length === 0) {
    await conn.execute(
      `ALTER TABLE schedule_visit ADD COLUMN status_description TEXT NULL AFTER rescheduled_date`
    );
  }

  const [modelCols] = await conn.execute(
    `SHOW COLUMNS FROM schedule_visit LIKE 'model'`
  );
  if (!modelCols || modelCols.length === 0) {
    await conn.execute(
      `ALTER TABLE schedule_visit ADD COLUMN model TEXT NULL AFTER location`
    );
  }
}
