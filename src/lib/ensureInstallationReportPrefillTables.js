import { getDbConnection } from "@/lib/db";

let prefillTablesReady = false;

const CREATE_BY_VIDEO = `
CREATE TABLE IF NOT EXISTS installation_report_by_video (
  service_id INT NOT NULL,
  installation_completion_date DATE NOT NULL,
  completed_by_service_engineer VARCHAR(255) NOT NULL,
  google_feedback_collected VARCHAR(8) NOT NULL,
  google_feedback_collection VARCHAR(80) NULL,
  google_feedback_proof VARCHAR(255) NULL,
  installation_outcome VARCHAR(20) NOT NULL,
  created_by VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (service_id)
)`;

const CREATE_UPLOAD_PREFILL = `
CREATE TABLE IF NOT EXISTS installation_report_upload_prefill (
  service_id INT NOT NULL,
  installation_completion_date DATE NOT NULL,
  completed_by_service_engineer VARCHAR(255) NOT NULL,
  google_feedback_collected VARCHAR(8) NOT NULL,
  google_feedback_collection VARCHAR(80) NULL,
  google_feedback_proof VARCHAR(255) NULL,
  uploaded_report_file VARCHAR(255) NOT NULL,
  created_by VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (service_id)
)`;

export async function ensureInstallationReportPrefillTables(conn) {
  if (prefillTablesReady) return;
  const db = conn || (await getDbConnection());
  await db.execute(CREATE_BY_VIDEO);
  await db.execute(CREATE_UPLOAD_PREFILL);
  prefillTablesReady = true;
}