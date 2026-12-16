import {
  UTF8_COLLATE,
  sqlTrimUtf8EqColumns,
  sqlUtf8HasText,
  sqlUtf8TrimExpr,
} from "@/lib/sqlUtf8Compare";
import { parseSbiFilters } from "@/lib/serviceBeforeInstallationFilters";
import {
  INSTALLED_AFTER_REGISTERED_SQL,
  INSTALLATION_PENDING_AFTER_REGISTERED_SQL,
} from "@/lib/serviceBeforeInstallationWpExpressions";
import {
  U_ACTUALLY_DELIVERED_SQL,
  U_DELIVERED_INSTALLATION_PENDING_SQL,
  U_DELIVERY_PENDING_AFTER_DISPATCH_SQL,
  U_OPEN_INSTALLATION_MARKED_COMPLETE_SQL,
  U_OPEN_INSTALLATION_ORDER_SQL,
  U_INSTALLATION_PLANNED_SQL,
  U_NO_TEMP_DISPATCH_SERIAL_SQL,
} from "@/lib/openInstallationKpiSql";
import { U_OVERDUE_DELAYED_INSTALLATION_SQL } from "@/lib/openInstallationOverdueDelayedSql";

const DISPATCH_ON_ORDER_QUOTE = sqlTrimUtf8EqColumns("d.quote_number", "no.quote_number");

/** Exact numeric customer_id — PK lookup, not a table scan. */
function exactCustomerIdFromSearch(raw) {
  const s = String(raw || "").trim();
  return /^\d+$/.test(s) ? s : "";
}

function inPlaceholders(n) {
  return Array(n).fill("?").join(", ");
}

/** IN (?) with utf8mb4_unicode_ci on column and each bound value. */
function sqlUtf8BoundIn(columnExpr, values) {
  const list = (values || []).map((v) => String(v ?? "").trim()).filter(Boolean);
  if (!list.length) return null;
  const col = `${sqlUtf8TrimExpr(columnExpr)} COLLATE ${UTF8_COLLATE}`;
  const ph = list.map(() => `TRIM(CONVERT(? USING utf8mb4)) COLLATE ${UTF8_COLLATE}`).join(", ");
  return { sql: `${col} IN (${ph})`, params: list };
}

/** Cheap PK lookup + that customer's order serials/invoices — never a per-row dispatch scan. */
export async function resolveCustomerIdWpMatchKeys(conn, customerId) {
  const id = exactCustomerIdFromSearch(customerId);
  if (!id) return { phones: [], emails: [], serials: [], invoices: [] };

  const [[custRows], [quoteRows]] = await Promise.all([
    conn.execute(
      `SELECT TRIM(c.phone) AS phone, TRIM(c.email) AS email
       FROM customers c WHERE c.customer_id = ? LIMIT 1`,
      [id],
    ),
    conn.execute(
      `SELECT quote_number FROM neworder WHERE CAST(customer_id AS CHAR) = ?
       UNION
       SELECT quote_number FROM quotations_records WHERE CAST(customer_id AS CHAR) = ?
       LIMIT 500`,
      [id, id],
    ),
  ]);

  const cust = custRows?.[0];
  const phones = String(cust?.phone || "").trim() ? [String(cust.phone).trim()] : [];
  const emails = String(cust?.email || "").trim() ? [String(cust.email).trim()] : [];
  const quotes = [
    ...new Set(
      (quoteRows || [])
        .map((r) => String(r.quote_number || "").trim())
        .filter(Boolean),
    ),
  ];

  let serials = [];
  let invoices = [];
  if (quotes.length) {
    const ph = inPlaceholders(quotes.length);
    const [[dispRows], [invRows]] = await Promise.all([
      conn.execute(
        `SELECT serial_no FROM dispatch WHERE quote_number IN (${ph}) LIMIT 2000`,
        quotes,
      ),
      conn.execute(
        `SELECT invoice_number FROM neworder
         WHERE quote_number IN (${ph}) OR CAST(customer_id AS CHAR) = ?
         LIMIT 2000`,
        [...quotes, id],
      ),
    ]);
    serials = [
      ...new Set((dispRows || []).map((r) => String(r.serial_no || "").trim()).filter(Boolean)),
    ];
    invoices = [
      ...new Set((invRows || []).map((r) => String(r.invoice_number || "").trim()).filter(Boolean)),
    ];
  }

  return { phones, emails, serials, invoices };
}

/** All warranty products linked to a CRM customer (phone/email/order serials). */
export async function listWarrantyProductsForCustomerId(conn, customerId) {
  const id = exactCustomerIdFromSearch(customerId);
  if (!id) return [];
  const keys = await resolveCustomerIdWpMatchKeys(conn, id);
  const { sql, params } = wpCustomerIdKeysFilterSql(keys);
  const [rows] = await conn.execute(
    `SELECT
       wp.id,
       wp.serial_number,
       wp.model,
       wp.product_name,
       wp.customer_name,
       wp.customer_address,
       wp.state,
       wp.invoice_number,
       wp.contact,
       wp.site_contact,
       wp.email,
       wp.created_by AS registered_by
     FROM warranty_products wp
     WHERE 1=1 ${sql}
     ORDER BY wp.serial_number ASC
     LIMIT 500`,
    params,
  );
  return rows || [];
}

function wpCustomerIdKeysFilterSql(keys) {
  const parts = [];
  const params = [];
  const phoneIn = sqlUtf8BoundIn("wp.contact", keys.phones);
  if (phoneIn) {
    parts.push(phoneIn.sql);
    params.push(...phoneIn.params);
  }
  const emailIn = sqlUtf8BoundIn("wp.email", keys.emails);
  if (emailIn) {
    parts.push(emailIn.sql);
    params.push(...emailIn.params);
  }
  const serialIn = sqlUtf8BoundIn("wp.serial_number", keys.serials);
  if (serialIn) {
    parts.push(serialIn.sql);
    params.push(...serialIn.params);
  }
  const invoiceIn = sqlUtf8BoundIn("wp.invoice_number", keys.invoices);
  if (invoiceIn) {
    parts.push(invoiceIn.sql);
    params.push(...invoiceIn.params);
  }
  if (!parts.length) return { sql: " AND 0=1", params: [] };
  return { sql: ` AND (${parts.join(" OR ")})`, params };
}

/** Fast fallback: customers PK only (no dispatch/neworder scan). Skip empty phone/email. */
function wpCustomerIdFastFilterSql(customerId) {
  const id = exactCustomerIdFromSearch(customerId);
  if (!id) return { sql: "", params: [] };
  return {
    sql: ` AND (
      (
        TRIM(COALESCE((SELECT TRIM(c.phone) FROM customers c WHERE c.customer_id = ? LIMIT 1), '')) <> ''
        AND wp.contact = (SELECT TRIM(c.phone) FROM customers c WHERE c.customer_id = ? LIMIT 1)
      )
      OR (
        TRIM(COALESCE((SELECT TRIM(c.email) FROM customers c WHERE c.customer_id = ? LIMIT 1), '')) <> ''
        AND wp.email = (SELECT TRIM(c.email) FROM customers c WHERE c.customer_id = ? LIMIT 1)
      )
    )`,
    params: [id, id, id, id],
  };
}

function customerIdScalarMatchSql(contactExpr, emailExpr, companyExpr) {
  const parts = [];
  if (contactExpr) {
    parts.push(
      `${contactExpr} = (SELECT TRIM(c.phone) FROM customers c WHERE c.customer_id = ? LIMIT 1)`,
    );
  }
  if (emailExpr) {
    parts.push(
      `${emailExpr} = (SELECT TRIM(c.email) FROM customers c WHERE c.customer_id = ? LIMIT 1)`,
    );
  }
  if (companyExpr) {
    parts.push(
      `${companyExpr} = (SELECT TRIM(c.company) FROM customers c WHERE c.customer_id = ? LIMIT 1)`,
    );
  }
  return {
    sql: parts.length ? ` OR ${parts.join(" OR ")}` : "",
    paramCount: parts.length,
  };
}

export function buildWpFilterSql(
  filters,
  {
    dateExpr = "COALESCE(wp.installation_date, wp.invoice_date)",
    omitTeamFilters = false,
    omitRegisteredInstallation = false,
    totalRegisteredList = false,
    customerIdMatchKeys = null,
  } = {},
) {
  const f = parseSbiFilters(filters);
  let sql = "";
  const params = [];

  const effectiveCustomerId = f.customerId;
  const effectiveDateExpr = totalRegisteredList
    ? "COALESCE(wp.created_at, wp.invoice_date)"
    : dateExpr;

  if (f.search) {
    const term = `%${f.search}%`;
    const customerId = exactCustomerIdFromSearch(f.search);
    const customerMatch = customerId
      ? customerIdScalarMatchSql("wp.contact", "wp.email", "wp.customer_name")
      : { sql: "", paramCount: 0 };
    sql += ` AND (
      wp.serial_number LIKE ? OR wp.customer_name LIKE ? OR wp.model LIKE ?
      OR wp.contact LIKE ? OR wp.invoice_number LIKE ? OR wp.product_name LIKE ?
      OR wp.installed_address LIKE ? OR wp.email LIKE ? OR wp.state LIKE ?
      OR wp.specification LIKE ? OR wp.contact_person LIKE ?
      OR wp.customer_address LIKE ? OR wp.site_person LIKE ? OR wp.site_contact LIKE ?
      OR wp.site_email LIKE ? OR wp.created_by LIKE ?
      ${customerMatch.sql}
    )`;
    params.push(...Array(16).fill(term));
    if (customerId) params.push(...Array(customerMatch.paramCount).fill(customerId));
  }
  if (f.model) {
    sql += ` AND wp.model LIKE ?`;
    params.push(`%${f.model}%`);
  }
  if (f.state) {
    sql += ` AND wp.state LIKE ?`;
    params.push(`%${f.state}%`);
  }
  if (f.serial) {
    sql += ` AND wp.serial_number LIKE ?`;
    params.push(`%${f.serial}%`);
  }
  if (customerIdMatchKeys) {
    const customerFilter = wpCustomerIdKeysFilterSql(customerIdMatchKeys);
    sql += customerFilter.sql;
    params.push(...customerFilter.params);
  } else if (effectiveCustomerId) {
    const customerFilter = wpCustomerIdFastFilterSql(effectiveCustomerId);
    sql += customerFilter.sql;
    params.push(...customerFilter.params);
  }
  if (f.from) {
    sql += ` AND DATE(${effectiveDateExpr}) >= ?`;
    params.push(f.from);
  }
  if (f.to) {
    sql += ` AND DATE(${effectiveDateExpr}) <= ?`;
    params.push(f.to);
  }

  if (!omitTeamFilters) {
    const nameEq = `TRIM(CONVERT(? USING utf8mb4)) COLLATE ${UTF8_COLLATE}`;

    if (f.salesPerson) {
      sql += ` AND (
        ${sqlUtf8TrimExpr("wp.created_by")} COLLATE ${UTF8_COLLATE} = ${nameEq}
        OR EXISTS (
          SELECT 1
          FROM dispatch d
          INNER JOIN neworder no
            ON ${sqlTrimUtf8EqColumns("no.quote_number", "d.quote_number")}
          WHERE ${sqlTrimUtf8EqColumns("d.serial_no", "wp.serial_number")}
            AND ${sqlUtf8TrimExpr("no.created_by")} COLLATE ${UTF8_COLLATE} = ${nameEq}
        )
        OR EXISTS (
          SELECT 1
          FROM neworder no
          WHERE ${sqlUtf8HasText("wp.invoice_number")}
            AND ${sqlTrimUtf8EqColumns("no.invoice_number", "wp.invoice_number")}
            AND ${sqlUtf8TrimExpr("no.created_by")} COLLATE ${UTF8_COLLATE} = ${nameEq}
        )
      )`;
      params.push(f.salesPerson, f.salesPerson, f.salesPerson);
    }
    if (f.serviceEngineer) {
      sql += ` AND EXISTS (
        SELECT 1
        FROM service_records sr
        WHERE ${sqlTrimUtf8EqColumns("sr.serial_number", "wp.serial_number")}
          AND UPPER(TRIM(COALESCE(sr.service_type, ''))) = 'INSTALLATION'
          AND UPPER(TRIM(COALESCE(sr.assigned_to, ''))) NOT IN ('', 'NOT ASSIGNED', 'UNASSIGNED')
          AND LOWER(TRIM(COALESCE(sr.assigned_to_type, 'internal'))) <> 'third_party'
          AND ${sqlUtf8TrimExpr("sr.assigned_to")} COLLATE ${UTF8_COLLATE} = ${nameEq}
      )`;
      params.push(f.serviceEngineer);
    }
    if (f.thirdPartyEngineer) {
      sql += ` AND EXISTS (
        SELECT 1
        FROM service_records sr
        WHERE ${sqlTrimUtf8EqColumns("sr.serial_number", "wp.serial_number")}
          AND UPPER(TRIM(COALESCE(sr.service_type, ''))) = 'INSTALLATION'
          AND UPPER(TRIM(COALESCE(sr.assigned_to, ''))) NOT IN ('', 'NOT ASSIGNED', 'UNASSIGNED')
          AND LOWER(TRIM(COALESCE(sr.assigned_to_type, ''))) = 'third_party'
          AND ${sqlUtf8TrimExpr("sr.assigned_to")} COLLATE ${UTF8_COLLATE} = ${nameEq}
      )`;
      params.push(f.thirdPartyEngineer);
    }
  }

  if (!omitRegisteredInstallation) {
    if (f.registeredInstallation === "pending") {
      sql += ` AND ${INSTALLATION_PENDING_AFTER_REGISTERED_SQL}`;
    } else if (f.registeredInstallation === "completed") {
      sql += ` AND ${INSTALLED_AFTER_REGISTERED_SQL}`;
    }
  }

  return { sql, params };
}

export function buildUpcomingInstallationListFilterSql(
  filters,
  { omitOpenInstallationBucket = false, omitTeamFilters = false } = {},
) {
  const f = parseSbiFilters(filters);
  let sql = "";
  const params = [];

  if (f.search) {
    const term = `%${f.search}%`;
    const customerId = exactCustomerIdFromSearch(f.search);
    const customerMatch = customerId
      ? customerIdScalarMatchSql("u.contact", "", "u.company_name")
      : { sql: "", paramCount: 0 };
    sql += ` AND (
      u.order_id LIKE ? OR u.quote_number LIKE ? OR u.company_name LIKE ?
      OR u.contact LIKE ? OR u.invoice_number LIKE ? OR u.delivery_address LIKE ?
      OR u.model LIKE ? OR u.name LIKE ? OR u.serial_number LIKE ? OR u.emp_name LIKE ?
      OR u.state LIKE ? OR u.order_sales_person LIKE ? OR u.assigned_by LIKE ?
      OR u.registered_by LIKE ?
      OR u.service_engineer LIKE ? OR u.third_party_engineer LIKE ?
      OR u.completed_by_service_engineer LIKE ? OR u.installation_report_engineer LIKE ?
      OR CAST(u.service_id AS CHAR) LIKE ?
      ${customerMatch.sql}
    )`;
    params.push(...Array(18).fill(term));
    if (customerId) params.push(...Array(customerMatch.paramCount).fill(customerId));
  }
  if (f.model) {
    sql += ` AND u.model LIKE ?`;
    params.push(`%${f.model}%`);
  }
  if (f.state) {
    sql += ` AND u.state LIKE ?`;
    params.push(`%${f.state}%`);
  }
  if (f.serial) {
    sql += ` AND (u.serial_number LIKE ? OR u.invoice_number LIKE ? OR u.order_id LIKE ?)`;
    params.push(`%${f.serial}%`, `%${f.serial}%`, `%${f.serial}%`);
  }
  if (f.from) {
    sql += ` AND DATE(u.delivery_date) >= ?`;
    params.push(f.from);
  }
  if (f.to) {
    sql += ` AND DATE(u.delivery_date) <= ?`;
    params.push(f.to);
  }

  if (f.warrantyRegistration === "registered") {
    sql += ` AND COALESCE(u.warranty_registered, 0) = 1`;
  } else if (f.warrantyRegistration === "not_registered") {
    sql += ` AND COALESCE(u.warranty_registered, 0) = 0`;
  }

  if (f.orderDeliveryStatus === "delivered") {
    sql += ` AND ${U_ACTUALLY_DELIVERED_SQL}`;
  } else if (f.orderDeliveryStatus === "not_delivered") {
    sql += ` AND NOT ${U_ACTUALLY_DELIVERED_SQL}`;
  }

  if (f.dispatchStatus === "not_completed") {
    sql += ` AND COALESCE(u.order_dispatch_status, 0) = 0`;
  } else if (f.dispatchStatus === "completed") {
    sql += ` AND COALESCE(u.order_dispatch_status, 0) = 1`;
  }

  if (f.serviceStatus) {
    if (f.serviceStatus === "__no_installation_service__") {
      sql += ` AND NOT EXISTS (
        SELECT 1
        FROM dispatch d_svc
        INNER JOIN service_records sr_svc
          ON ${sqlTrimUtf8EqColumns("sr_svc.serial_number", "d_svc.serial_no")}
        WHERE ${sqlTrimUtf8EqColumns("d_svc.quote_number", "u.quote_number")}
          AND UPPER(TRIM(COALESCE(sr_svc.service_type, ''))) = 'INSTALLATION'
      )`;
    } else {
      sql += ` AND EXISTS (
        SELECT 1
        FROM dispatch d_svc
        INNER JOIN service_records sr_svc
          ON ${sqlTrimUtf8EqColumns("sr_svc.serial_number", "d_svc.serial_no")}
        WHERE ${sqlTrimUtf8EqColumns("d_svc.quote_number", "u.quote_number")}
          AND UPPER(TRIM(COALESCE(sr_svc.service_type, ''))) = 'INSTALLATION'
          AND UPPER(TRIM(COALESCE(sr_svc.status, ''))) = UPPER(TRIM(?))
      )`;
      params.push(f.serviceStatus);
    }
  }

  if (!omitOpenInstallationBucket && !f.openInstallationBucket) {
    sql += ` AND ${U_OPEN_INSTALLATION_ORDER_SQL}`;
  }

  if (!omitOpenInstallationBucket) {
    if (f.openInstallationBucket === "delivered_pending") {
      sql += ` AND ${U_DELIVERED_INSTALLATION_PENDING_SQL}`;
    } else if (f.openInstallationBucket === "overdue_delayed") {
      sql += ` AND ${U_OVERDUE_DELAYED_INSTALLATION_SQL}`;
    } else if (f.openInstallationBucket === "delivery_pending") {
      sql += ` AND ${U_DELIVERY_PENDING_AFTER_DISPATCH_SQL}`;
    } else if (f.openInstallationBucket === "installation_planned") {
      sql += ` AND ${U_INSTALLATION_PLANNED_SQL}`;
    } else if (f.openInstallationBucket === "completed") {
      sql += ` AND ${U_OPEN_INSTALLATION_MARKED_COMPLETE_SQL}`;
    }
  }

  if (!omitTeamFilters) {
    const nameEq = `TRIM(CONVERT(? USING utf8mb4)) COLLATE ${UTF8_COLLATE}`;
    if (f.salesPerson) {
      sql += ` AND ${sqlUtf8TrimExpr("u.order_sales_person")} COLLATE ${UTF8_COLLATE} = ${nameEq}`;
      params.push(f.salesPerson);
    }
    if (f.serviceEngineer) {
      sql += ` AND ${sqlUtf8TrimExpr("u.service_engineer")} COLLATE ${UTF8_COLLATE} = ${nameEq}`;
      params.push(f.serviceEngineer);
    }
    if (f.thirdPartyEngineer) {
      sql += ` AND ${sqlUtf8TrimExpr("u.third_party_engineer")} COLLATE ${UTF8_COLLATE} = ${nameEq}`;
      params.push(f.thirdPartyEngineer);
    }
    if (f.instCompletedBy) {
      sql += ` AND (
        ${sqlUtf8TrimExpr("u.service_engineer")} COLLATE ${UTF8_COLLATE} = ${nameEq}
        OR ${sqlUtf8TrimExpr("u.third_party_engineer")} COLLATE ${UTF8_COLLATE} = ${nameEq}
        OR ${sqlUtf8TrimExpr("u.completed_by_service_engineer")} COLLATE ${UTF8_COLLATE} = ${nameEq}
        OR ${sqlUtf8TrimExpr("u.installation_report_engineer")} COLLATE ${UTF8_COLLATE} = ${nameEq}
      )`;
      params.push(f.instCompletedBy, f.instCompletedBy, f.instCompletedBy, f.instCompletedBy);
    }
    if (f.assignedBy) {
      sql += ` AND ${sqlUtf8TrimExpr("u.assigned_by")} COLLATE ${UTF8_COLLATE} = ${nameEq}`;
      params.push(f.assignedBy);
    }
    if (f.registeredBy) {
      sql += ` AND ${sqlUtf8TrimExpr("u.registered_by")} COLLATE ${UTF8_COLLATE} = ${nameEq}`;
      params.push(f.registeredBy);
    }
  }

  return { sql, params };
}

export function buildServiceRecordFilterSql(filters, { dateExpr = "sr.complaint_date" } = {}) {
  const f = parseSbiFilters(filters);
  let sql = "";
  const params = [];

  if (f.search) {
    const term = `%${f.search}%`;
    const customerId = exactCustomerIdFromSearch(f.search);
    const customerMatch = customerId
      ? customerIdScalarMatchSql("wp.contact", "wp.email", "wp.customer_name")
      : { sql: "", paramCount: 0 };
    sql += ` AND (
      sr.serial_number LIKE ? OR sr.service_id LIKE ? OR sr.service_type LIKE ?
      OR sr.complaint_summary LIKE ? OR sr.status LIKE ? OR sr.status_description LIKE ?
      OR sr.assigned_to LIKE ? OR sr.completed_by_service_engineer LIKE ?
      OR sr.engineer_assigned_by LIKE ?
      OR wp.customer_name LIKE ? OR wp.model LIKE ? OR wp.serial_number LIKE ?
      OR wp.contact LIKE ? OR wp.state LIKE ? OR wp.installed_address LIKE ?
      OR wp.contact_person LIKE ? OR wp.email LIKE ?
      ${customerMatch.sql}
    )`;
    params.push(...Array(17).fill(term));
    if (customerId) params.push(...Array(customerMatch.paramCount).fill(customerId));
  }
  if (f.model) {
    sql += ` AND wp.model LIKE ?`;
    params.push(`%${f.model}%`);
  }
  if (f.assignedTo) {
    sql += ` AND sr.assigned_to LIKE ?`;
    params.push(`%${f.assignedTo}%`);
  } else if (f.state) {
    sql += ` AND (wp.state LIKE ? OR sr.assigned_to LIKE ?)`;
    params.push(`%${f.state}%`, `%${f.state}%`);
  }
  if (f.serviceStatus) {
    sql += ` AND sr.status LIKE ?`;
    params.push(`%${f.serviceStatus}%`);
  }
  if (f.serial) {
    sql += ` AND (sr.serial_number LIKE ? OR wp.serial_number LIKE ?)`;
    params.push(`%${f.serial}%`, `%${f.serial}%`);
  }
  if (f.from) {
    sql += ` AND DATE(${dateExpr}) >= ?`;
    params.push(f.from);
  }
  if (f.to) {
    sql += ` AND DATE(${dateExpr}) <= ?`;
    params.push(f.to);
  }
  if (f.assignedBy) {
    sql += ` AND ${sqlUtf8TrimExpr("sr.engineer_assigned_by")} COLLATE ${UTF8_COLLATE} = TRIM(?)`;
    params.push(f.assignedBy);
  }

  return { sql, params };
}

export function buildOrderFilterSql(filters) {
  const f = parseSbiFilters(filters);
  let sql = "";
  const params = [];

  if (f.search) {
    const term = `%${f.search}%`;
    sql += ` AND (
      no.order_id LIKE ? OR no.quote_number LIKE ? OR no.company_name LIKE ?
      OR no.contact LIKE ? OR no.invoice_number LIKE ? OR no.delivery_location LIKE ?
    )`;
    params.push(...Array(6).fill(term));
  }
  if (f.model) {
    const term = `%${f.model}%`;
    sql += ` AND EXISTS (
      SELECT 1 FROM dispatch d
      LEFT JOIN quotation_items qi
        ON ${sqlTrimUtf8EqColumns("qi.quote_number", "d.quote_number")}
       AND ${sqlTrimUtf8EqColumns("qi.item_code", "d.item_code")}
      WHERE ${DISPATCH_ON_ORDER_QUOTE}
        AND COALESCE(d.stock_deducted, 0) = 1
        AND (
          d.item_code LIKE ? OR d.item_name LIKE ?
          OR qi.item_code LIKE ? OR qi.item_name LIKE ?
        )
    )`;
    params.push(term, term, term, term);
  }
  if (f.itemType === "products") {
    sql += ` AND EXISTS (
      SELECT 1 FROM dispatch d
      INNER JOIN products_list pl
        ON ${sqlTrimUtf8EqColumns("pl.item_code", "d.item_code")}
      WHERE ${DISPATCH_ON_ORDER_QUOTE}
        AND COALESCE(d.stock_deducted, 0) = 1
    )`;
  } else if (f.itemType === "spares") {
    sql += ` AND EXISTS (
      SELECT 1 FROM dispatch d
      INNER JOIN spare_list sl
        ON ${sqlTrimUtf8EqColumns("sl.spare_number", "d.item_code")}
      WHERE ${DISPATCH_ON_ORDER_QUOTE}
        AND COALESCE(d.stock_deducted, 0) = 1
    )`;
  }
  if (f.state) {
    sql += ` AND no.state LIKE ?`;
    params.push(`%${f.state}%`);
  }
  if (f.serial) {
    sql += ` AND (no.invoice_number LIKE ? OR no.order_id LIKE ?)`;
    params.push(`%${f.serial}%`, `%${f.serial}%`);
  }
  if (f.from) {
    sql += ` AND DATE(no.delivery_date) >= ?`;
    params.push(f.from);
  }
  if (f.to) {
    sql += ` AND DATE(no.delivery_date) <= ?`;
    params.push(f.to);
  }

  return { sql, params };
}

export function buildAmcFilterSql(filters) {
  const f = parseSbiFilters(filters);
  let sql = "";
  const params = [];

  if (f.search) {
    const term = `%${f.search}%`;
    sql += ` AND (
      serial_number LIKE ? OR company_name LIKE ? OR contact LIKE ? OR email LIKE ?
      OR model LIKE ? OR created_by LIKE ?
    )`;
    params.push(...Array(6).fill(term));
  }
  if (f.model) {
    sql += ` AND model LIKE ?`;
    params.push(`%${f.model}%`);
  }
  if (f.state) {
    sql += ` AND company_name LIKE ?`;
    params.push(`%${f.state}%`);
  }
  if (f.serial) {
    sql += ` AND serial_number LIKE ?`;
    params.push(`%${f.serial}%`);
  }
  if (f.from) {
    sql += ` AND DATE(amc_start_datetime) >= ?`;
    params.push(f.from);
  }
  if (f.to) {
    sql += ` AND DATE(amc_start_datetime) <= ?`;
    params.push(f.to);
  }

  return { sql, params };
}
