let ensured = false;

/** Creates product_stock_edit_history table if missing (once per process). */
export async function ensureProductStockEditHistoryTable(conn) {
  if (ensured) return;
  await conn.execute(`
    CREATE TABLE IF NOT EXISTS product_stock_edit_history (
      id INT PRIMARY KEY AUTO_INCREMENT,
      product_code VARCHAR(100) NOT NULL,
      item_name VARCHAR(255),
      edited_by VARCHAR(100) NOT NULL,
      old_delhi INT,
      new_delhi INT,
      old_south INT,
      new_south INT,
      old_min_qty INT,
      new_min_qty INT,
      old_max_qty INT,
      new_max_qty INT,
      change_description TEXT,
      edited_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_product_code (product_code),
      INDEX idx_edited_by (edited_by),
      INDEX idx_edited_at (edited_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  ensured = true;
}

/**
 * Records a product edit in the stock edit history.
 * Best-effort: never throws (a failed log must not break the actual update).
 */
export async function logProductStockEdit(
  conn,
  { productCode, itemName = null, editedBy = "Unknown", description }
) {
  try {
    if (!productCode || !description) return;
    await ensureProductStockEditHistoryTable(conn);
    await conn.execute(
      `INSERT INTO product_stock_edit_history
         (product_code, item_name, edited_by, change_description, edited_at)
       VALUES (?, ?, ?, ?, NOW())`,
      [String(productCode), itemName, editedBy || "Unknown", description]
    );
  } catch (e) {
    console.warn("Failed to log product stock edit history:", e?.message || e);
  }
}
