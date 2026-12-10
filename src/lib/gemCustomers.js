/**
 * Shared helpers for the dedicated `gem_customers` table (GEM Support module).
 * Used by the GEM customers API and the support bid department section.
 */

/** Formats the auto-increment id as the display code, e.g. 1 -> GEM-001. */
export function formatGemCustomerCode(id) {
  return `GEM-${String(id).padStart(3, "0")}`;
}

/** Creates the `gem_customers` table on demand (no migration required). */
export async function ensureGemCustomersTable(conn) {
  await conn.execute(`
    CREATE TABLE IF NOT EXISTS gem_customers (
      gem_customer_id INT NOT NULL AUTO_INCREMENT,
      company_name VARCHAR(255) NOT NULL,
      person_name VARCHAR(255) NOT NULL,
      designation VARCHAR(100) NULL,
      contact VARCHAR(20) NOT NULL,
      email VARCHAR(255) NOT NULL,
      created_by VARCHAR(255) NULL,
      created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (gem_customer_id),
      KEY idx_gem_customers_company_contact (company_name, contact)
    )
  `);
}

/** Finds an existing GEM customer matching both company and contact. */
export async function findGemCustomerByCompanyContact(conn, company, contact) {
  const [rows] = await conn.execute(
    `SELECT gem_customer_id, company_name, person_name, designation, contact, email
     FROM gem_customers
     WHERE company_name = ? AND contact = ?
     LIMIT 1`,
    [company, contact],
  );
  return rows[0] || null;
}

/** When contact is missing, match on company + person name. */
export async function findGemCustomerByCompanyPerson(conn, company, personName) {
  const [rows] = await conn.execute(
    `SELECT gem_customer_id, company_name, person_name, designation, contact, email
     FROM gem_customers
     WHERE company_name = ? AND person_name = ?
     LIMIT 1`,
    [company, personName],
  );
  return rows[0] || null;
}

/**
 * Creates the GEM customer when company + contact do not already exist.
 * Returns { customerId, customerCode, created }.
 */
export async function upsertGemCustomer(
  conn,
  { company, personName, designation, contact, email, createdBy },
) {
  const existing = contact
    ? await findGemCustomerByCompanyContact(conn, company, contact)
    : await findGemCustomerByCompanyPerson(conn, company, personName);
  if (existing) {
    return {
      customerId: existing.gem_customer_id,
      customerCode: formatGemCustomerCode(existing.gem_customer_id),
      created: false,
      record: existing,
    };
  }

  const [result] = await conn.execute(
    `INSERT INTO gem_customers
      (company_name, person_name, designation, contact, email, created_by)
    VALUES (?, ?, ?, ?, ?, ?)`,
    [company, personName, designation || null, contact || "", email || "", createdBy],
  );

  return {
    customerId: result.insertId,
    customerCode: formatGemCustomerCode(result.insertId),
    created: true,
    record: {
      gem_customer_id: result.insertId,
      company_name: company,
      person_name: personName,
      designation,
      contact,
      email,
    },
  };
}
