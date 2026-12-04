let relocateAddressColumnReady = false;

async function hasRelocateAddressColumn(conn) {
  const [rows] = await conn.execute(
    `SELECT 1 AS ok
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'warranty_products'
       AND COLUMN_NAME = 'relocate_address'
     LIMIT 1`,
  );
  return Boolean(rows?.length);
}

export async function ensureWarrantyProductRelocateAddressColumn(conn) {
  if (relocateAddressColumnReady) return;

  if (!(await hasRelocateAddressColumn(conn))) {
    try {
      await conn.execute(
        `ALTER TABLE warranty_products
         ADD COLUMN relocate_address TEXT NULL
         AFTER installed_address`,
      );
    } catch (error) {
      if (!(await hasRelocateAddressColumn(conn))) {
        throw error;
      }
    }
  }

  await conn.execute(
    `CREATE TABLE IF NOT EXISTS warranty_product_relocation_history (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      serial_number VARCHAR(255) NOT NULL,
      previous_address TEXT NULL,
      relocate_address TEXT NOT NULL,
      relocated_by VARCHAR(255) NULL,
      relocated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_wprh_serial_relocated_at (serial_number, relocated_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  );

  relocateAddressColumnReady = true;
}
