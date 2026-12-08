import { getDbConnection } from "@/lib/db";

let ready = false;

export async function ensureFollowupMachineTable() {
  if (ready) return;
  const conn = await getDbConnection();
  const [tables] = await conn.execute(
    `SELECT TABLE_NAME FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'followup_machine'`,
  );
  if (!tables?.length) {
    await conn.execute(`
      CREATE TABLE followup_machine (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT,
        customer_id INT UNSIGNED NOT NULL,
        machine_id INT UNSIGNED NULL,
        serial_number VARCHAR(150) NULL,
        next_followup_date DATETIME NULL,
        last_followup_action VARCHAR(255) NULL,
        last_followup_at DATETIME NULL,
        notes TEXT NULL,
        added_by VARCHAR(100) NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_followup_machine_customer (customer_id),
        KEY idx_followup_machine_next (next_followup_date),
        KEY idx_followup_machine_machine (machine_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  } else {
    const [cols] = await conn.execute(
      `SELECT COLUMN_NAME FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'followup_machine'
         AND COLUMN_NAME = 'added_by'`,
    );
    if (!cols?.length) {
      await conn.execute(
        `ALTER TABLE followup_machine ADD COLUMN added_by VARCHAR(100) NULL AFTER notes`,
      );
    }
    try {
      await conn.execute(`ALTER TABLE followup_machine DROP INDEX uq_followup_machine_customer`);
    } catch {
      // index may not exist
    }
    try {
      await conn.execute(
        `ALTER TABLE followup_machine ADD INDEX idx_followup_machine_customer (customer_id)`,
      );
    } catch {
      // index may already exist
    }
  }
  ready = true;
}