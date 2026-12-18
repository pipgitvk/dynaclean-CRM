async function columnExists(conn, table, name) {
  const [rows] = await conn.execute(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND COLUMN_NAME = ?`,
    [table, name],
  );
  return rows.length > 0;
}

let warrantyDesignationReady = false;
let serviceFollowupModeReady = false;
let serviceInstallationModeReady = false;

export async function ensureWarrantySitePersonDesignationColumn(conn) {
  if (warrantyDesignationReady) return;
  if (!(await columnExists(conn, "warranty_products", "site_person_designation"))) {
    try {
      await conn.execute(
        `ALTER TABLE warranty_products
         ADD COLUMN site_person_designation VARCHAR(255) NULL
         AFTER site_person`,
      );
    } catch (e) {
      console.error("ensureWarrantySitePersonDesignationColumn:", e?.message);
    }
  }
  warrantyDesignationReady = true;
}

export async function ensureServiceRecordsAssignFollowupModeColumn(conn) {
  if (serviceFollowupModeReady) return;
  if (!(await columnExists(conn, "service_records", "assign_followup_mode"))) {
    try {
      await conn.execute(
        `ALTER TABLE service_records
         ADD COLUMN assign_followup_mode VARCHAR(32) NULL
         COMMENT 'call or message at installation assign'
         AFTER engineer_assigned_by`,
      );
    } catch (e) {
      console.error("ensureServiceRecordsAssignFollowupModeColumn:", e?.message);
    }
  }
  serviceFollowupModeReady = true;
}

export async function ensureServiceRecordsInstallationModeColumn(conn) {
  if (serviceInstallationModeReady) return;
  if (!(await columnExists(conn, "service_records", "installation_mode"))) {
    try {
      await conn.execute(
        `ALTER TABLE service_records
         ADD COLUMN installation_mode VARCHAR(32) NULL
         COMMENT 'video_call or site_visit at assign'
         AFTER assign_followup_mode`,
      );
    } catch (e) {
      console.error("ensureServiceRecordsInstallationModeColumn:", e?.message);
    }
  }
  serviceInstallationModeReady = true;
}