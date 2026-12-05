export async function ensureServiceVideoTable(conn) {
  await conn.execute(`
    CREATE TABLE IF NOT EXISTS service_video (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      service_id BIGINT UNSIGNED NOT NULL,
      complaint_completed_by VARCHAR(255) NOT NULL,
      date_of_completion DATE NOT NULL,
      training_attended_name VARCHAR(255) NULL,
      contact VARCHAR(64) NULL,
      designation VARCHAR(255) NULL,
      nature_of_complaint TEXT NOT NULL,
      action_taken TEXT NOT NULL,
      status VARCHAR(64) NOT NULL,
      created_by VARCHAR(255) NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_service_video_service_id (service_id),
      KEY idx_service_video_created_at (created_at)
    )
  `);
}
