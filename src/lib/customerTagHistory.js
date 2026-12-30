let tableEnsured = false;

export function normalizeTagString(raw) {
  return String(raw ?? "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean)
    .join(", ");
}

function tagSetKey(raw) {
  return String(raw ?? "")
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
    .sort()
    .join("|");
}

export async function ensureCustomerTagHistoryTable(conn) {
  if (tableEnsured) return;
  await conn.execute(`
    CREATE TABLE IF NOT EXISTS customer_tag_history (
      id INT AUTO_INCREMENT PRIMARY KEY,
      customer_id INT NOT NULL,
      tag VARCHAR(500) NOT NULL,
      previous_tag VARCHAR(500) NULL,
      changed_by VARCHAR(100) NULL,
      source VARCHAR(50) NOT NULL DEFAULT 'followup',
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_cth_customer (customer_id),
      INDEX idx_cth_created (created_at)
    )
  `);
  tableEnsured = true;
}

export async function recordCustomerTagHistory(
  conn,
  {
    customerId,
    newTagsRaw,
    previousTagsRaw = null,
    changedBy = null,
    source = "followup",
  },
) {
  const cid = Number(customerId);
  if (!Number.isFinite(cid) || cid <= 0) return false;

  const newTags = normalizeTagString(newTagsRaw);
  const prevTags = normalizeTagString(previousTagsRaw);

  if (!newTags) return false;
  if (tagSetKey(newTags) === tagSetKey(prevTags)) return false;

  await ensureCustomerTagHistoryTable(conn);
  await conn.execute(
    `INSERT INTO customer_tag_history
       (customer_id, tag, previous_tag, changed_by, source)
     VALUES (?, ?, ?, ?, ?)`,
    [
      cid,
      newTags.slice(0, 500),
      prevTags ? prevTags.slice(0, 500) : null,
      changedBy ? String(changedBy).trim().slice(0, 100) : null,
      String(source || "followup").slice(0, 50),
    ],
  );
  return true;
}

export async function fetchCustomerTagHistory(conn, customerId) {
  const cid = Number(customerId);
  if (!Number.isFinite(cid) || cid <= 0) return [];
  await ensureCustomerTagHistoryTable(conn);
  const [rows] = await conn.execute(
    `SELECT id, customer_id, tag, previous_tag, changed_by, source, created_at
     FROM customer_tag_history
     WHERE customer_id = ?
     ORDER BY created_at DESC, id DESC
     LIMIT 200`,
    [cid],
  );
  return rows || [];
}
