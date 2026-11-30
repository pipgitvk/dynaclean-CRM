export function trimSalesUsername(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

export function salesLeadSourcesDiffer(a, b) {
  const x = trimSalesUsername(a).toLowerCase();
  const y = trimSalesUsername(b).toLowerCase();
  if (!x || !y) return x !== y;
  return x !== y;
}

/** Match rep_list.username by case-insensitive trim (stores/returns trimmed casing). */
export async function resolveSalesLeadSourceUsername(conn, raw) {
  const t = trimSalesUsername(raw);
  if (!t) return "";
  const [rows] = await conn.execute(
    `SELECT TRIM(username) AS username FROM rep_list
     WHERE LOWER(TRIM(username)) = LOWER(?)
     LIMIT 1`,
    [t],
  );
  if (rows[0]?.username) return trimSalesUsername(rows[0].username);
  return t;
}

/** Active sales reps for lead-source / reassign dropdowns (includes current owner if inactive). */
export async function fetchSalesLeadSourceOptions(conn, extraUsernames = []) {
  const extras = [
    ...new Set(extraUsernames.map((u) => trimSalesUsername(u)).filter(Boolean)),
  ];
  const [rows] = await conn.execute(
    `SELECT TRIM(username) AS username
     FROM rep_list
     WHERE UPPER(TRIM(userRole)) IN ('SALES', 'SALES CUM BACKOFFICE')
       AND COALESCE(status, 1) = 1
     ORDER BY TRIM(username) ASC`,
  );
  const set = new Set(rows.map((r) => trimSalesUsername(r.username)).filter(Boolean));
  for (const u of extras) set.add(u);
  return [...set].sort((a, b) => a.localeCompare(b));
}