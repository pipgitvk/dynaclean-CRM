export const L1_LINK_STATUSES = ["pending", "won", "lost"];

export const L1_CALL_STATUSES = ["call", "message", "mail", "google_meet"];

/** Match gem_sales_l1_links.sales_executive to logged-in rep username. */
export function salesExecutiveMatches(username, salesExecutive) {
  const u = String(username || "").trim().toLowerCase();
  const s = String(salesExecutive || "").trim().toLowerCase();
  return Boolean(u) && u === s;
}

export function formatL1LinkCode(numericId) {
  const year = new Date().getFullYear();
  const seq = String(numericId).padStart(5, "0");
  return `L1-${year}-${seq}`;
}

export function labelL1Status(status) {
  const key = String(status || "").toLowerCase();
  const map = {
    pending: "Pending",
    won: "Won",
    lost: "Lost",
    // legacy (pre-migration display)
    created: "Pending",
    shared: "Pending",
    converted: "Won",
  };
  return map[key] || status || "—";
}

function normalizeProductLine(raw) {
  if (!raw || typeof raw !== "object") return null;
  const productCode = String(raw.productCode || raw.item_code || "").trim();
  if (!productCode) return null;
  return {
    productCode,
    imageUrl: raw.imageUrl || raw.image_path || "",
    name: raw.name || raw.item_name || "",
    hsn: raw.hsn || raw.hsn_sac || "",
    specification: raw.specification || "",
    unit: raw.unit || "Nos",
    quantity: Number(raw.quantity) || 1,
    price: Number(raw.price) || 0,
    gem_price: raw.gem_price != null ? Number(raw.gem_price) : 0,
    gem_last_negotiation_price:
      raw.gem_last_negotiation_price != null
        ? Number(raw.gem_last_negotiation_price)
        : 0,
    gst: raw.gst != null ? Number(raw.gst) : 18,
  };
}

/** Full product lines from product_model JSON (supports legacy code-only arrays). */
export function parseProductLines(stored) {
  if (stored == null || stored === "") return [];
  const s = String(stored).trim();
  if (s.startsWith("[")) {
    try {
      const arr = JSON.parse(s);
      if (!Array.isArray(arr)) return [];
      if (arr.length && typeof arr[0] === "object" && arr[0] !== null) {
        return arr.map(normalizeProductLine).filter(Boolean);
      }
      return arr
        .map((c) => normalizeProductLine({ productCode: c, quantity: 1, price: 0, gst: 18 }))
        .filter(Boolean);
    } catch {
      return [];
    }
  }
  return [normalizeProductLine({ productCode: s, quantity: 1, price: 0, gst: 18 })].filter(
    Boolean,
  );
}

export function parseProductModels(stored) {
  return parseProductLines(stored).map((l) => l.productCode);
}

export function serializeProductLines(input) {
  const lines = Array.isArray(input)
    ? input.map(normalizeProductLine).filter(Boolean)
    : parseProductLines(input);
  if (lines.length === 0) return null;
  return JSON.stringify(lines);
}

/** @deprecated use serializeProductLines */
export function serializeProductModels(input) {
  return serializeProductLines(input);
}

export function formatProductModelsDisplay(stored, maxShown = 2) {
  const lines = parseProductLines(stored);
  if (lines.length === 0) return "—";
  const labels = lines.map((l) => l.name || l.productCode);
  if (labels.length <= maxShown) return labels.join(", ");
  return `${labels.slice(0, maxShown).join(", ")} +${labels.length - maxShown} more`;
}

export function labelCallStatus(status) {
  const key = String(status || "").toLowerCase();
  const map = {
    call: "Call",
    message: "Message",
    mail: "Mail",
    google_meet: "Google Meet",
  };
  return map[key] || status || "—";
}

/** Ensure L1 link tables exist (idempotent). */
export async function ensureGemSalesL1LinksTables(conn) {
  await conn.execute(`
    CREATE TABLE IF NOT EXISTS gem_sales_l1_links (
      id INT NOT NULL AUTO_INCREMENT,
      l1_link_id VARCHAR(32) NOT NULL,
      created_date DATE NULL,
      company_name VARCHAR(255) NULL,
      sales_executive VARCHAR(255) NULL,
      product_model TEXT NULL,
      l1_order_value DECIMAL(15, 2) NULL DEFAULT 0,
      l1_link_url TEXT NULL,
      status ENUM('pending', 'won', 'lost') NOT NULL DEFAULT 'pending',
      call_status ENUM('call', 'message', 'mail', 'google_meet') NULL,
      last_followup_note TEXT NULL,
      gem_executive VARCHAR(255) NULL,
      customer_id INT NULL,
      gem_customer_id INT NULL,
      bid_id INT NULL,
      gem_bid_no VARCHAR(255) NULL,
      gem_order_id VARCHAR(128) NULL,
      order_id VARCHAR(128) NULL,
      created_by INT NULL,
      created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_gem_sales_l1_link_id (l1_link_id),
      KEY idx_gem_sales_l1_status (status),
      KEY idx_gem_sales_l1_created_date (created_date),
      KEY idx_gem_sales_l1_customer (customer_id),
      KEY idx_gem_sales_l1_gem_customer (gem_customer_id)
    )
  `);

  try {
    await conn.execute(
      `UPDATE gem_sales_l1_links SET status = 'won' WHERE LOWER(TRIM(status)) IN ('converted')`,
    );
    await conn.execute(
      `UPDATE gem_sales_l1_links SET status = 'pending' WHERE LOWER(TRIM(status)) IN ('created', 'shared')`,
    );
    await conn.execute(
      `ALTER TABLE gem_sales_l1_links MODIFY COLUMN status ENUM('pending', 'won', 'lost') NOT NULL DEFAULT 'pending'`,
    );
  } catch {
    /* migration may fail on fresh DB with correct enum already */
  }

  try {
    await conn.execute(
      `ALTER TABLE gem_sales_l1_links MODIFY COLUMN product_model TEXT NULL`,
    );
    await conn.execute(
      `ALTER TABLE gem_sales_l1_links ADD COLUMN IF NOT EXISTS customer_id INT NULL`,
    );
    await conn.execute(
      `ALTER TABLE gem_sales_l1_links ADD INDEX IF NOT EXISTS idx_gem_sales_l1_customer (customer_id)`,
    );
    await conn.execute(
      `ALTER TABLE gem_sales_l1_links ADD COLUMN IF NOT EXISTS gem_customer_id INT NULL`,
    );
    await conn.execute(
      `ALTER TABLE gem_sales_l1_links ADD INDEX IF NOT EXISTS idx_gem_sales_l1_gem_customer (gem_customer_id)`,
    );
    await conn.execute(`ALTER TABLE gem_sales_l1_links ADD COLUMN IF NOT EXISTS bid_id INT NULL`);
    await conn.execute(
      `ALTER TABLE gem_sales_l1_links ADD COLUMN IF NOT EXISTS gem_bid_no VARCHAR(255) NULL`,
    );
    await conn.execute(
      `ALTER TABLE gem_sales_l1_links ADD INDEX IF NOT EXISTS idx_gem_sales_l1_bid (bid_id)`,
    );
    await conn.execute(
      `ALTER TABLE gem_sales_l1_links ADD COLUMN IF NOT EXISTS gem_order_id VARCHAR(128) NULL`,
    );
    await conn.execute(
      `ALTER TABLE gem_sales_l1_links ADD COLUMN IF NOT EXISTS order_id VARCHAR(128) NULL`,
    );
    await conn.execute(
      `ALTER TABLE gem_sales_l1_links ADD COLUMN IF NOT EXISTS created_by INT NULL`,
    );
  } catch {
    /* non-MySQL 8+ or column already indexed */
  }

  await conn.execute(`
    CREATE TABLE IF NOT EXISTS gem_sales_l1_link_followups (
      followup_id INT NOT NULL AUTO_INCREMENT,
      l1_link_row_id INT NOT NULL,
      note TEXT NULL,
      call_status ENUM('call', 'message', 'mail', 'google_meet') NULL,
      created_by VARCHAR(255) NULL,
      created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (followup_id),
      KEY idx_l1_followup_row (l1_link_row_id)
    )
  `);

  await conn.execute(`
    CREATE TABLE IF NOT EXISTS gem_sales_l1_link_documents (
      document_id INT NOT NULL AUTO_INCREMENT,
      l1_link_row_id INT NOT NULL,
      document_name VARCHAR(255) NULL,
      file_url TEXT NULL,
      uploaded_by VARCHAR(255) NULL,
      created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (document_id),
      KEY idx_l1_doc_row (l1_link_row_id)
    )
  `);
}
