export const DIRECT_L1_STATUSES = ["pending", "won", "lost"];

export const DIRECT_L1_CALL_STATUSES = ["call", "message", "mail", "google_meet"];

export function formatDirectL1Code(numericId) {
  const year = new Date().getFullYear();
  const seq = String(numericId).padStart(5, "0");
  return `ODL1-${year}-${seq}`;
}

export function labelDirectL1Status(status) {
  const key = String(status || "").toLowerCase();
  const map = {
    pending: "Pending",
    won: "Won",
    lost: "Lost",
  };
  return map[key] || status || "—";
}

export function labelDirectCallStatus(status) {
  const key = String(status || "").toLowerCase();
  const map = {
    call: "Call",
    message: "Message",
    mail: "Mail",
    google_meet: "Google Meet",
  };
  return map[key] || status || "—";
}

/** Ensure Direct L1 (own orders) tables exist. */
export async function ensureGemDirectL1LinksTables(conn) {
  await conn.execute(`
    CREATE TABLE IF NOT EXISTS gem_direct_l1_links (
      id INT NOT NULL AUTO_INCREMENT,
      direct_l1_id VARCHAR(32) NOT NULL,
      l1_creation_date DATE NULL,
      dept_company VARCHAR(255) NULL,
      dept_client_name VARCHAR(255) NULL,
      dept_contact VARCHAR(255) NULL,
      dept_email VARCHAR(255) NULL,
      customer_id INT NULL,
      gem_customer_id INT NULL,
      product_model TEXT NULL,
      order_value DECIMAL(15, 2) NULL DEFAULT 0,
      l1_link_url TEXT NULL,
      status ENUM('pending', 'won', 'lost') NOT NULL DEFAULT 'pending',
      call_status ENUM('call', 'message', 'mail', 'google_meet') NULL,
      last_followup_note TEXT NULL,
      gem_executive VARCHAR(255) NULL,
      bid_id INT NULL,
      gem_bid_no VARCHAR(255) NULL,
      gem_order_id VARCHAR(128) NULL,
      order_id VARCHAR(128) NULL,
      created_by INT NULL,
      created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_gem_direct_l1_id (direct_l1_id),
      KEY idx_gem_direct_l1_status (status),
      KEY idx_gem_direct_l1_created (l1_creation_date)
    )
  `);

  try {
    await conn.execute(`ALTER TABLE gem_direct_l1_links MODIFY COLUMN product_model TEXT NULL`);
    await conn.execute(
      `ALTER TABLE gem_direct_l1_links ADD COLUMN IF NOT EXISTS customer_id INT NULL`,
    );
    await conn.execute(
      `ALTER TABLE gem_direct_l1_links ADD COLUMN IF NOT EXISTS gem_customer_id INT NULL`,
    );
    await conn.execute(
      `ALTER TABLE gem_direct_l1_links ADD INDEX IF NOT EXISTS idx_gem_direct_l1_customer (customer_id)`,
    );
    await conn.execute(
      `ALTER TABLE gem_direct_l1_links ADD INDEX IF NOT EXISTS idx_gem_direct_l1_gem_customer (gem_customer_id)`,
    );
    await conn.execute(`ALTER TABLE gem_direct_l1_links ADD COLUMN IF NOT EXISTS bid_id INT NULL`);
    await conn.execute(
      `ALTER TABLE gem_direct_l1_links ADD COLUMN IF NOT EXISTS gem_bid_no VARCHAR(255) NULL`,
    );
    await conn.execute(
      `ALTER TABLE gem_direct_l1_links ADD INDEX IF NOT EXISTS idx_gem_direct_l1_bid (bid_id)`,
    );
    await conn.execute(
      `ALTER TABLE gem_direct_l1_links ADD COLUMN IF NOT EXISTS gem_order_id VARCHAR(128) NULL`,
    );
    await conn.execute(
      `ALTER TABLE gem_direct_l1_links ADD COLUMN IF NOT EXISTS order_id VARCHAR(128) NULL`,
    );
    await conn.execute(
      `ALTER TABLE gem_direct_l1_links ADD COLUMN IF NOT EXISTS created_by INT NULL`,
    );
  } catch {
    /* non-MySQL 8+ or column already exists */
  }

  await conn.execute(`
    CREATE TABLE IF NOT EXISTS gem_direct_l1_followups (
      followup_id INT NOT NULL AUTO_INCREMENT,
      direct_l1_row_id INT NOT NULL,
      note TEXT NULL,
      call_status ENUM('call', 'message', 'mail', 'google_meet') NULL,
      created_by VARCHAR(255) NULL,
      created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (followup_id),
      KEY idx_direct_l1_followup_row (direct_l1_row_id)
    )
  `);

  await conn.execute(`
    CREATE TABLE IF NOT EXISTS gem_direct_l1_documents (
      document_id INT NOT NULL AUTO_INCREMENT,
      direct_l1_row_id INT NOT NULL,
      document_name VARCHAR(255) NULL,
      file_url TEXT NULL,
      uploaded_by VARCHAR(255) NULL,
      created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (document_id),
      KEY idx_direct_l1_doc_row (direct_l1_row_id)
    )
  `);
}
