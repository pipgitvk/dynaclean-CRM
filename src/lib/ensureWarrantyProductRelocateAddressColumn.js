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

async function hasHistoryColumn(conn, column) {
  const [rows] = await conn.execute(
    `SELECT 1 AS ok
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'warranty_product_relocation_history'
       AND COLUMN_NAME = ?
     LIMIT 1`,
    [column],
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
      site_person VARCHAR(255) NULL,
      site_contact VARCHAR(255) NULL,
      relocated_by VARCHAR(255) NULL,
      relocated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_wprh_serial_relocated_at (serial_number, relocated_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  );

  for (const column of ["site_person", "site_contact"]) {
    if (!(await hasHistoryColumn(conn, column))) {
      try {
        await conn.execute(
          `ALTER TABLE warranty_product_relocation_history
             ADD COLUMN ${column} VARCHAR(255) NULL`,
        );
      } catch (error) {
        if (!(await hasHistoryColumn(conn, column))) {
          throw error;
        }
      }
    }
  }

  for (const { name, ddl } of [
    { name: "site_email", ddl: "VARCHAR(255) NULL" },
    { name: "site_person_designation", ddl: "VARCHAR(255) NULL" },
    { name: "assign_followup_mode", ddl: "VARCHAR(32) NULL" },
    { name: "change_source", ddl: "VARCHAR(32) NULL" },
  ]) {
    if (!(await hasHistoryColumn(conn, name))) {
      try {
        await conn.execute(
          `ALTER TABLE warranty_product_relocation_history
             ADD COLUMN ${name} ${ddl}`,
        );
      } catch (error) {
        if (!(await hasHistoryColumn(conn, name))) {
          throw error;
        }
      }
    }
  }

  relocateAddressColumnReady = true;
}
