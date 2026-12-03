async function columnExists(conn, name) {
  const [rows] = await conn.execute(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'service_records'
       AND COLUMN_NAME = ?`,
    [name],
  );
  return rows.length > 0;
}

let createdByColumnReady = false;

/** Username of the user who created the record (complaint / installation). */
export async function ensureServiceRecordsCreatedByColumn(conn) {
  if (createdByColumnReady) return;
  if (await columnExists(conn, "created_by")) {
    createdByColumnReady = true;
    return;
  }
  try {
    await conn.execute(
      `ALTER TABLE service_records
       ADD COLUMN created_by VARCHAR(255) NULL
       COMMENT 'User who created the service record (complaint/installation)'
       AFTER assigned_to`,
    );
  } catch (e) {
    console.error("ensureServiceRecordsCreatedByColumn:", e?.message);
  }
  createdByColumnReady = true;
}
