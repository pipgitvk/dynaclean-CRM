import { getDbConnection } from "@/lib/db";

export const ACCOUNTANT_HR_SUMMARY_ACCESS_COLUMN =
  "empcrm_hr_summary_cards_enabled";
let accessColumnEnsured = false;

export function isAccountantRole(role) {
  return String(role || "").trim().toUpperCase().includes("ACCOUNTANT");
}

/** HR summary KPI cards on accounts-dashboard — same pages, accountant URL prefix. */
export const ACCOUNTANT_HR_SUMMARY_CARD_HREFS = {
  attendance: "/accounts-dashboard/attendance-regularization",
  autoCheckout: "/accounts-dashboard/auto-checkout-approvals",
  leave: "/accounts-dashboard/leave",
};

export async function ensureAccountantHrSummaryAccessColumn(db) {
  if (accessColumnEnsured) return;
  const [columns] = await db.query(
    `SELECT COLUMN_NAME
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'rep_list'
       AND COLUMN_NAME = ?`,
    [ACCOUNTANT_HR_SUMMARY_ACCESS_COLUMN],
  );
  if (!columns.length) {
    try {
      await db.query(
        `ALTER TABLE rep_list
         ADD COLUMN ${ACCOUNTANT_HR_SUMMARY_ACCESS_COLUMN} TINYINT(1) NOT NULL DEFAULT 0`,
      );
    } catch (error) {
      if (!String(error?.message || "").toLowerCase().includes("duplicate column")) {
        throw error;
      }
    }
  }
  accessColumnEnsured = true;
}

export async function hasAccountantHrSummaryAccess(username, role) {
  if (!isAccountantRole(role) || !String(username || "").trim()) return false;
  const db = await getDbConnection();
  await ensureAccountantHrSummaryAccessColumn(db);
  const [rows] = await db.execute(
    `SELECT ${ACCOUNTANT_HR_SUMMARY_ACCESS_COLUMN} AS enabled
     FROM rep_list
     WHERE username = ?
     LIMIT 1`,
    [String(username).trim()],
  );
  return Number(rows[0]?.enabled) === 1;
}
