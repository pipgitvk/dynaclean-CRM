import { L1_CALL_STATUSES, labelCallStatus } from "@/lib/gemSalesL1Links";
import { ensureBidFinancialRankingColumns } from "@/lib/gemBidFinancialRanking";

export const BID_FOLLOWUP_CALL_STATUSES = L1_CALL_STATUSES;

export function labelBidFollowupCallStatus(status) {
  return labelCallStatus(status);
}

export function datetimeLocalToMysql(value) {
  const s = String(value || "").trim();
  if (!s) return null;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function mysqlDatetimeToDatetimeLocal(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatBidNextFollowupDisplay(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN");
}

export const formatBidFollowedDisplay = formatBidNextFollowupDisplay;

/** Value for `<input type="datetime-local" />` from current time. */
export function nowDatetimeLocal() {
  return mysqlDatetimeToDatetimeLocal(new Date());
}

export function parseFollowupInstant(value) {
  if (!value) return null;
  const d = new Date(String(value).replace(" ", "T"));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function isNextFollowupBeforeFollowed(nextRaw, followedRaw) {
  const next = parseFollowupInstant(nextRaw);
  const followed = parseFollowupInstant(followedRaw);
  if (!next || !followed) return false;
  return next.getTime() < followed.getTime();
}

/** Current scheduled next follow-up on the bid row (for lists). */
export async function ensureBidNextFollowupDateColumn(conn) {
  try {
    const [tableInfo] = await conn.execute("DESCRIBE bids");
    const existing = new Set(tableInfo.map((row) => row.Field));
    if (!existing.has("next_followup_date")) {
      await conn.execute(`ALTER TABLE bids ADD COLUMN next_followup_date DATETIME NULL`);
    }
    return true;
  } catch (e) {
    console.warn("[gemBidFollowups] bids.next_followup_date:", e.message);
    return false;
  }
}

/** Follow-up history for GEM bids (separate from bids row). */
export async function ensureGemBidFollowupsTables(conn) {
  await conn.execute(`
    CREATE TABLE IF NOT EXISTS gem_bid_followups (
      followup_id INT NOT NULL AUTO_INCREMENT,
      bid_id INT NOT NULL,
      note TEXT NULL,
      call_status ENUM('call', 'message', 'mail', 'google_meet') NULL,
      next_followup_date DATETIME NULL,
      followed_date DATETIME NULL,
      created_by VARCHAR(255) NULL,
      created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (followup_id),
      KEY idx_gem_bid_followups_bid (bid_id)
    )
  `);

  try {
    const [tableInfo] = await conn.execute("DESCRIBE gem_bid_followups");
    const existing = new Set(tableInfo.map((row) => row.Field));
    if (!existing.has("next_followup_date")) {
      await conn.execute(
        `ALTER TABLE gem_bid_followups ADD COLUMN next_followup_date DATETIME NULL`,
      );
    }
    if (!existing.has("followed_date")) {
      await conn.execute(`ALTER TABLE gem_bid_followups ADD COLUMN followed_date DATETIME NULL`);
    }
  } catch {
    /* column may already exist */
  }

  await ensureBidNextFollowupDateColumn(conn);
  await ensureBidSubmitStatusColumns(conn);
  await ensureBidFinancialRankingColumns(conn);
}

/** Current bid submit status on bid row; history on each follow-up row. */
export async function ensureBidSubmitStatusColumns(conn) {
  try {
    const [bidInfo] = await conn.execute("DESCRIBE bids");
    const bidCols = new Set(bidInfo.map((row) => row.Field));
    if (!bidCols.has("bid_submit_status")) {
      await conn.execute(`ALTER TABLE bids ADD COLUMN bid_submit_status VARCHAR(64) NULL`);
    }
  } catch (e) {
    console.warn("[gemBidFollowups] bids.bid_submit_status:", e.message);
  }

  try {
    const [fuInfo] = await conn.execute("DESCRIBE gem_bid_followups");
    const fuCols = new Set(fuInfo.map((row) => row.Field));
    if (!fuCols.has("bid_submit_status")) {
      await conn.execute(`ALTER TABLE gem_bid_followups ADD COLUMN bid_submit_status VARCHAR(64) NULL`);
    }
  } catch (e) {
    console.warn("[gemBidFollowups] gem_bid_followups.bid_submit_status:", e.message);
  }
}