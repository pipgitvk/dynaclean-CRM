const TABLE = "incomplete_service_reports";

const OPTIONAL_COLUMNS = [
  { name: "pending_status", type: "VARCHAR(255) NULL" },
  { name: "engineer_status", type: "VARCHAR(255) NULL" },
  { name: "status_note", type: "TEXT NULL" },
  { name: "service_engineer_status", type: "TINYINT(1) NULL DEFAULT 0" },
  { name: "reschedule_date", type: "DATE NULL" },
  { name: "reschedule_note", type: "TEXT NULL" },
  { name: "checklist", type: "TEXT NULL" },
  { name: "reschedule_approval_status", type: "VARCHAR(16) NULL" },
  { name: "nature_of_complaint", type: "TEXT NULL" },
  { name: "observation", type: "TEXT NULL" },
  { name: "action_taken", type: "TEXT NULL" },
  { name: "engineer_notes", type: "TEXT NULL" },
  { name: "spare_replaced", type: "TEXT NULL" },
  { name: "spare_to_be_replaced", type: "TEXT NULL" },
  { name: "trainees_json", type: "TEXT NULL" },
  { name: "defects_on_inspection", type: "TEXT NULL" },
  { name: "engineer_remarks", type: "TEXT NULL" },
  { name: "service_rating", type: "VARCHAR(64) NULL" },
  { name: "customer_feedback", type: "TEXT NULL" },
  { name: "authorized_person_name", type: "VARCHAR(255) NULL" },
  { name: "authorized_person_sign", type: "VARCHAR(500) NULL" },
  { name: "authorized_person_designation", type: "VARCHAR(255) NULL" },
  { name: "authorized_person_mobile", type: "VARCHAR(64) NULL" },
  { name: "customer_name", type: "VARCHAR(255) NULL" },
  { name: "customer_sign", type: "VARCHAR(500) NULL" },
  { name: "customer_designation", type: "VARCHAR(255) NULL" },
  { name: "customer_mobile", type: "VARCHAR(64) NULL" },
  { name: "attachments", type: "TEXT NULL" },
  { name: "latitude", type: "VARCHAR(32) NULL" },
  { name: "longitude", type: "VARCHAR(32) NULL" },
  { name: "location_address", type: "TEXT NULL" },
];

/** Saved on admin approve/reject: `approved` | `rejected` */
export const ISR_RESCHEDULE_APPROVAL_STATUS_COLUMN = "reschedule_approval_status";

let tableReadyPromise = null;

export async function ensureIncompleteServiceReportsTable(conn) {
  if (tableReadyPromise) return tableReadyPromise;
  tableReadyPromise = (async () => {
    try {
      const [tables] = await conn.query(`SHOW TABLES LIKE ?`, [TABLE]);
      if (!tables?.length) {
        await conn.query(`
          CREATE TABLE IF NOT EXISTS \`${TABLE}\` (
            id INT NOT NULL AUTO_INCREMENT,
            service_id INT NOT NULL,
            service_type VARCHAR(64) NULL,
            service_record_status VARCHAR(128) NULL,
            pending_status VARCHAR(255) NULL,
            engineer_status VARCHAR(255) NULL,
            status_note TEXT NULL,
            service_engineer_status TINYINT(1) NULL DEFAULT 0,
            service_date DATE NULL,
            created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
            reschedule_date DATE NULL,
            reschedule_note TEXT NULL,
            PRIMARY KEY (id),
            KEY idx_isr_service_id (service_id),
            KEY idx_isr_created_at (created_at)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `);
        return true;
      }

      const [cols] = await conn.query(`SHOW COLUMNS FROM \`${TABLE}\``);
      const existing = new Set((cols || []).map((c) => c.Field));
      for (const { name, type } of OPTIONAL_COLUMNS) {
        if (existing.has(name)) continue;
        try {
          await conn.query(`ALTER TABLE \`${TABLE}\` ADD COLUMN ${name} ${type}`);
        } catch {
          /* column added elsewhere or unsupported type */
        }
      }
      return true;
    } catch (e) {
      console.error("[ensureIncompleteServiceReportsTable]", e?.message || e);
      tableReadyPromise = null;
      return false;
    }
  })();
  return tableReadyPromise;
}

export const INCOMPLETE_SERVICE_REPORTS_TABLE = TABLE;