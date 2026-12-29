import { getDbConnection } from "@/lib/db";

const BASE_QR_SELECT = `
  SELECT
    s.id AS spare_id,
    s.spare_number,
    s.item_name,
    s.image,
    COALESCE(ss.total_quantity, 0) AS available_qty,
    COALESCE(ss.Delhi, 0) AS delhi_qty,
    COALESCE(ss.South, 0) AS south_qty,
    COALESCE(sl.location, '') AS location,
    ss.updated_at
  FROM spare_list s
  LEFT JOIN stock_summary ss
    ON ss.spare_id = s.id
  LEFT JOIN stock_list sl
    ON sl.id = (
      SELECT id
      FROM stock_list
      WHERE spare_id = s.id
        AND UPPER(stock_status) = 'IN'
      ORDER BY created_at DESC, id DESC
      LIMIT 1
    )
`;

function normalizeRow(row) {
  if (!row) return null;
  return {
    spare_id: Number(row.spare_id),
    spare_number: row.spare_number || "",
    item_name: row.item_name || "",
    image: row.image || "",
    available_qty: Number(row.available_qty ?? 0),
    delhi_qty: Number(row.delhi_qty ?? 0),
    south_qty: Number(row.south_qty ?? 0),
    location: row.location ? String(row.location).trim() : "",
    updated_at: row.updated_at || null,
  };
}

export async function getSpareQrById(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    return null;
  }

  const db = await getDbConnection();
  const [rows] = await db.execute(
    `${BASE_QR_SELECT} WHERE s.id = ? LIMIT 1`,
    [id]
  );

  return rows.length > 0 ? normalizeRow(rows[0]) : null;
}

export async function getAllSparesQrData() {
  const db = await getDbConnection();
  const [rows] = await db.execute(
    `${BASE_QR_SELECT} ORDER BY s.item_name ASC, s.id ASC`
  );

  return rows.map(normalizeRow);
}
