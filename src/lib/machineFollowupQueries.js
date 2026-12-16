import { getDbConnection } from "@/lib/db";
import {
  buildWpFilterSql,
  resolveCustomerIdWpMatchKeys,
} from "@/lib/serviceBeforeInstallationFilterSql";
import {
  effectiveTotalRegisteredCustomerId,
  parseSbiFilters,
} from "@/lib/serviceBeforeInstallationFilters";
import { enrichRowsWithLastMachineFollowup } from "@/lib/enrichSbiLastFollowup";
const CUSTOMER_HAS_ID = `c.customer_id IS NOT NULL AND c.customer_id > 0`;

const WP_LIST_SLIM = `
       wp.id,
       wp.serial_number,
       wp.customer_name,
       wp.contact_person,
       wp.model,
       wp.product_name,
       wp.contact,
       wp.email,
       wp.state,
       wp.invoice_number,
       wp.created_by AS registered_by`;

const COUNT_CACHE_TTL_MS = 3 * 60_000;
const COUNT_STALE_MS = 15 * 60_000;
const countCache = new Map();
const countInflight = new Map();

function inPlaceholders(n) {
  return Array(n).fill("?").join(", ");
}

function normKey(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

function phoneKeys(value) {
  const t = String(value ?? "").trim();
  if (!t) return [];
  const digits = t.replace(/\D/g, "");
  const last10 = digits.length >= 10 ? digits.slice(-10) : digits;
  return [...new Set([t, digits, last10].filter(Boolean))];
}

function countCacheKey(filters) {
  const f = parseSbiFilters(filters);
  return JSON.stringify({
    search: f.search || "",
    customerId: f.customerId || "",
    model: f.model || "",
    state: f.state || "",
    serial: f.serial || "",
    from: f.from || "",
    to: f.to || "",
    salesPerson: f.salesPerson || "",
    serviceEngineer: f.serviceEngineer || "",
    thirdPartyEngineer: f.thirdPartyEngineer || "",
  });
}

async function machineFollowupWpFilter(conn, filters) {
  const f = parseSbiFilters(filters);
  let customerIdMatchKeys = null;
  const customerId = effectiveTotalRegisteredCustomerId(filters);
  if (customerId) {
    customerIdMatchKeys = await resolveCustomerIdWpMatchKeys(conn, customerId);
  }
  return buildWpFilterSql(f, { totalRegisteredList: true, customerIdMatchKeys });
}

/**
 * Index-friendly phone/email match.
 * CONVERT only on warranty_products (probe side) so customers.phone / email indexes stay usable.
 */
function customerMatchUnionSql(wpFilterSql, { distinctCustomer = false } = {}) {
  const select = distinctCustomer
    ? "SELECT c.customer_id"
    : "SELECT c.customer_id, wp.id AS wp_id";
  const union = distinctCustomer ? "UNION" : "UNION ALL";
  return `
    ${select}
    FROM warranty_products wp
    STRAIGHT_JOIN customers c ON c.phone = CONVERT(wp.contact USING utf8mb4)
    WHERE ${CUSTOMER_HAS_ID}
      AND wp.contact IS NOT NULL AND wp.contact <> ''
      ${wpFilterSql}
    ${union}
    ${select}
    FROM warranty_products wp
    STRAIGHT_JOIN customers c ON c.email = CONVERT(wp.email USING utf8mb4)
    WHERE ${CUSTOMER_HAS_ID}
      AND wp.email IS NOT NULL AND wp.email <> ''
      ${wpFilterSql}
  `;
}

function machineFollowupCountSql(wpFilterSql, convertProbe = false) {
  const phoneEq = convertProbe
    ? "c.phone = CONVERT(phones.phone USING utf8mb4)"
    : "c.phone = phones.phone";
  const emailEq = convertProbe
    ? "c.email = CONVERT(emails.email USING utf8mb4)"
    : "c.email = emails.email";
  return `
    SELECT COUNT(*) AS cnt
    FROM (
      SELECT c.customer_id
      FROM (
        SELECT DISTINCT TRIM(wp.contact) AS phone
        FROM warranty_products wp
        WHERE wp.contact IS NOT NULL AND TRIM(wp.contact) <> ''
          ${wpFilterSql}
      ) phones
      INNER JOIN customers c ON ${phoneEq}
      WHERE ${CUSTOMER_HAS_ID}
      UNION
      SELECT c.customer_id
      FROM (
        SELECT DISTINCT TRIM(wp.email) AS email
        FROM warranty_products wp
        WHERE wp.email IS NOT NULL AND TRIM(wp.email) <> ''
          ${wpFilterSql}
      ) emails
      INNER JOIN customers c ON ${emailEq}
      WHERE ${CUSTOMER_HAS_ID}
    ) mf_c`;
}

async function computeMachineFollowupCount(filters = {}) {
  const conn = await getDbConnection();
  const wpFilter = await machineFollowupWpFilter(conn, filters);
  const params = [...wpFilter.params, ...wpFilter.params];
  try {
    const [[row]] = await conn.execute(machineFollowupCountSql(wpFilter.sql, false), params);
    return Number(row?.cnt || 0);
  } catch (err) {
    const msg = String(err?.message || err);
    if (!/collation|charset|convert/i.test(msg)) throw err;
    const [[row]] = await conn.execute(machineFollowupCountSql(wpFilter.sql, true), params);
    return Number(row?.cnt || 0);
  }
}

function rememberCount(key, value) {
  countCache.set(key, { value, at: Date.now() });
  if (countCache.size > 40) {
    const oldest = countCache.keys().next().value;
    countCache.delete(oldest);
  }
  return value;
}

function machineFollowupStaleCustomersUnionSql(wpFilterSql, convertProbe = false) {
  const phoneEq = convertProbe
    ? "CONVERT(c.phone USING utf8mb4) COLLATE utf8mb4_unicode_ci = CONVERT(phones.phone USING utf8mb4) COLLATE utf8mb4_unicode_ci"
    : "c.phone = phones.phone";
  const emailEq = convertProbe
    ? "CONVERT(c.email USING utf8mb4) COLLATE utf8mb4_unicode_ci = CONVERT(emails.email USING utf8mb4) COLLATE utf8mb4_unicode_ci"
    : "c.email = emails.email";
  const phoneLink = convertProbe
    ? "CONVERT(wp_phone.phone USING utf8mb4) COLLATE utf8mb4_unicode_ci = CONVERT(phones.phone USING utf8mb4) COLLATE utf8mb4_unicode_ci"
    : "wp_phone.phone = phones.phone";
  const emailLink = convertProbe
    ? "CONVERT(wp_email.email USING utf8mb4) COLLATE utf8mb4_unicode_ci = CONVERT(emails.email USING utf8mb4) COLLATE utf8mb4_unicode_ci"
    : "wp_email.email = emails.email";
  const stalePredicate = `
          mf.id IS NULL
          OR COALESCE(mf.followed_at, mf.created_at) < DATE_SUB(NOW(), INTERVAL ? DAY)`;
  return `
      SELECT c.customer_id, wp_phone.wp_id AS wp_id
      FROM (
        SELECT DISTINCT TRIM(wp.contact) AS phone
        FROM warranty_products wp
        WHERE wp.contact IS NOT NULL AND TRIM(wp.contact) <> ''
          ${wpFilterSql}
      ) phones
      INNER JOIN customers c ON ${phoneEq}
      INNER JOIN (
        SELECT TRIM(wp.contact) AS phone, MAX(wp.id) AS wp_id
        FROM warranty_products wp
        WHERE wp.contact IS NOT NULL AND TRIM(wp.contact) <> ''
          ${wpFilterSql}
        GROUP BY TRIM(wp.contact)
      ) wp_phone ON ${phoneLink}
      LEFT JOIN machines_followup mf ON mf.id = (
        SELECT MAX(mf2.id)
        FROM machines_followup mf2
        WHERE mf2.machine_id = wp_phone.wp_id AND mf2.machine_id > 0
      )
      WHERE ${CUSTOMER_HAS_ID}
        AND (${stalePredicate})
      UNION
      SELECT c.customer_id, wp_email.wp_id AS wp_id
      FROM (
        SELECT DISTINCT TRIM(wp.email) AS email
        FROM warranty_products wp
        WHERE wp.email IS NOT NULL AND TRIM(wp.email) <> ''
          ${wpFilterSql}
      ) emails
      INNER JOIN customers c ON ${emailEq}
      INNER JOIN (
        SELECT TRIM(wp.email) AS email, MAX(wp.id) AS wp_id
        FROM warranty_products wp
        WHERE wp.email IS NOT NULL AND TRIM(wp.email) <> ''
          ${wpFilterSql}
        GROUP BY TRIM(wp.email)
      ) wp_email ON ${emailLink}
      LEFT JOIN machines_followup mf ON mf.id = (
        SELECT MAX(mf2.id)
        FROM machines_followup mf2
        WHERE mf2.machine_id = wp_email.wp_id AND mf2.machine_id > 0
      )
      WHERE ${CUSTOMER_HAS_ID}
        AND (${stalePredicate})`;
}

function machineFollowupStaleFollowupCountSql(wpFilterSql, convertProbe = false) {
  return `
    SELECT COUNT(*) AS cnt
    FROM (
      SELECT customer_id
      FROM (
        ${machineFollowupStaleCustomersUnionSql(wpFilterSql, convertProbe)}
      ) stale_rows
      GROUP BY customer_id
    ) stale_c`;
}

function machineFollowupStaleGroupedListSql(wpFilterSql, convertProbe = false) {
  return `
    SELECT customer_id, MAX(wp_id) AS wp_id, COUNT(DISTINCT wp_id) AS machine_count
    FROM (
      ${machineFollowupStaleCustomersUnionSql(wpFilterSql, convertProbe)}
    ) matched
    GROUP BY customer_id
    ORDER BY wp_id DESC
    LIMIT ? OFFSET ?`;
}

async function computeMachineFollowupNoFollowupOverDays(filters = {}, days = 15) {
  const conn = await getDbConnection();
  const wpFilter = await machineFollowupWpFilter(conn, filters);
  const params = [
    ...wpFilter.params,
    ...wpFilter.params,
    days,
    ...wpFilter.params,
    ...wpFilter.params,
    days,
  ];
  const run = (convertProbe) =>
    conn.execute(machineFollowupStaleFollowupCountSql(wpFilter.sql, convertProbe), params);
  try {
    const [[row]] = await run(false);
    return Number(row?.cnt || 0);
  } catch (err) {
    const msg = String(err?.message || err);
    if (!/collation|charset|convert/i.test(msg)) throw err;
    const [[row]] = await run(true);
    return Number(row?.cnt || 0);
  }
}

export async function countMachineFollowupNoFollowupOver15Days(filters = {}) {
  const key = `${countCacheKey(filters)}:stale15`;
  const now = Date.now();
  const hit = countCache.get(key);
  if (hit && now - hit.at < COUNT_CACHE_TTL_MS) {
    return hit.value;
  }
  const value = await computeMachineFollowupNoFollowupOverDays(filters, 15);
  countCache.set(key, { value, at: Date.now() });
  return value;
}

export async function countMachineFollowupCustomers(filters = {}) {
  const key = countCacheKey(filters);
  const now = Date.now();
  const hit = countCache.get(key);
  if (hit && now - hit.at < COUNT_CACHE_TTL_MS) {
    return hit.value;
  }

  const run = () => {
    const pending = computeMachineFollowupCount(filters)
      .then((value) => {
        rememberCount(key, value);
        countInflight.delete(key);
        return value;
      })
      .catch((err) => {
        countInflight.delete(key);
        throw err;
      });
    countInflight.set(key, pending);
    return pending;
  };

  if (hit && now - hit.at < COUNT_STALE_MS) {
    if (!countInflight.has(key)) void run().catch(() => {});
    return hit.value;
  }

  if (countInflight.has(key)) return countInflight.get(key);
  return run();
}

async function fetchWpDetails(conn, wpIds) {
  const ids = [...new Set(wpIds.map((id) => Number(id)).filter((id) => id > 0))];
  if (!ids.length) return [];
  const [rows] = await conn.execute(
    `SELECT ${WP_LIST_SLIM}
     FROM warranty_products wp
     WHERE wp.id IN (${inPlaceholders(ids.length)})`,
    ids,
  );
  const byId = new Map(rows.map((r) => [Number(r.id), r]));
  return { rows, byId };
}

async function fetchMachineCounts(conn, customerIds, wpFilter) {
  const ids = [...new Set(customerIds.map((id) => Number(id)).filter((id) => id > 0))];
  if (!ids.length) return new Map();
  const [customers] = await conn.execute(
    `SELECT c.customer_id, c.phone, c.email
     FROM customers c
     WHERE c.customer_id IN (${inPlaceholders(ids.length)})`,
    ids,
  );
  const phones = [
    ...new Set(customers.map((c) => String(c.phone ?? "").trim()).filter(Boolean)),
  ];
  const emails = [
    ...new Set(customers.map((c) => String(c.email ?? "").trim()).filter(Boolean)),
  ];
  const byPhone = new Map();
  const byEmail = new Map();
  for (const c of customers) {
    const id = Number(c.customer_id);
    if (!id) continue;
    for (const key of phoneKeys(c.phone)) {
      const k = normKey(key);
      if (k && !byPhone.has(k)) byPhone.set(k, id);
    }
    const email = normKey(c.email);
    if (email && !byEmail.has(email)) byEmail.set(email, id);
  }

  const clauses = [];
  const params = [];
  if (phones.length) {
    clauses.push(`wp.contact IN (${inPlaceholders(phones.length)})`);
    params.push(...phones);
  }
  if (emails.length) {
    clauses.push(`wp.email IN (${inPlaceholders(emails.length)})`);
    params.push(...emails);
  }
  if (!clauses.length) return new Map();

  const [wpRows] = await conn.execute(
    `SELECT wp.id, wp.contact, wp.email
     FROM warranty_products wp
     WHERE (${clauses.join(" OR ")}) ${wpFilter.sql}`,
    [...params, ...wpFilter.params],
  );

  const agg = new Map();
  for (const row of wpRows) {
    const cid = customerIdFromWpRow(row, byPhone, byEmail);
    if (!cid) continue;
    const cur = agg.get(cid) || { machine_count: 0, wp_id: 0 };
    cur.machine_count += 1;
    const wpId = Number(row.id) || 0;
    if (wpId > cur.wp_id) cur.wp_id = wpId;
    agg.set(cid, cur);
  }
  return agg;
}

async function enrichDispatchLite(conn, rows) {
  const serials = [
    ...new Set(rows.map((r) => String(r.serial_number ?? "").trim()).filter(Boolean)),
  ];
  const invoices = [
    ...new Set(rows.map((r) => String(r.invoice_number ?? "").trim()).filter(Boolean)),
  ];

  for (const row of rows) {
    if (row.order_id === undefined) row.order_id = null;
    if (row.order_sales_person === undefined) {
      row.order_sales_person = row.registered_by ?? null;
    }
    if (row.delivery_address === undefined) row.delivery_address = null;
    if (row.delivery_date === undefined) row.delivery_date = null;
  }

  if (serials.length) {
    const [dispatchRows] = await conn.execute(
      `SELECT
         d.serial_no,
         no.created_by,
         no.order_id,
         no.delivery_location AS delivery_address,
         DATE_FORMAT(NULLIF(no.delivery_date, '0000-00-00'), '%Y-%m-%d') AS delivery_date
       FROM dispatch d
       INNER JOIN neworder no ON no.quote_number = d.quote_number
       WHERE d.serial_no IN (${inPlaceholders(serials.length)})
       ORDER BY no.id DESC`,
      serials,
    );
    const seen = new Set();
    const bySerial = new Map();
    for (const r of dispatchRows) {
      const key = normKey(r.serial_no);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      bySerial.set(key, r);
    }
    for (const row of rows) {
      const hit = bySerial.get(normKey(row.serial_number));
      if (!hit) continue;
      const name = String(hit.created_by || "").trim();
      const orderId = String(hit.order_id ?? "").trim();
      const deliveryAddress = String(hit.delivery_address || "").trim();
      if (name) row.order_sales_person = name;
      if (orderId) row.order_id = orderId;
      if (deliveryAddress) row.delivery_address = deliveryAddress;
      if (hit.delivery_date) row.delivery_date = hit.delivery_date;
    }
  }

  const missingInvoice = rows.filter(
    (row) =>
      String(row.invoice_number || "").trim() &&
      (!String(row.order_id || "").trim() || !String(row.delivery_address || "").trim()),
  );
  if (!invoices.length || !missingInvoice.length) return;

  const [invRows] = await conn.execute(
    `SELECT
       no.invoice_number,
       no.created_by,
       no.order_id,
       no.delivery_location AS delivery_address,
       DATE_FORMAT(NULLIF(no.delivery_date, '0000-00-00'), '%Y-%m-%d') AS delivery_date
     FROM neworder no
     WHERE no.invoice_number IN (${inPlaceholders(invoices.length)})
     ORDER BY no.id DESC`,
    invoices,
  );
  const byInvoice = new Map();
  for (const r of invRows) {
    const key = normKey(r.invoice_number);
    if (!key || byInvoice.has(key)) continue;
    byInvoice.set(key, r);
  }
  for (const row of rows) {
    const hit = byInvoice.get(normKey(row.invoice_number));
    if (!hit) continue;
    if (!String(row.order_sales_person || "").trim() && hit.created_by) {
      row.order_sales_person = String(hit.created_by).trim();
    }
    if (!String(row.order_id || "").trim() && hit.order_id) {
      row.order_id = String(hit.order_id).trim();
    }
    if (!String(row.delivery_address || "").trim() && hit.delivery_address) {
      row.delivery_address = String(hit.delivery_address).trim();
    }
    if (!row.delivery_date && hit.delivery_date) {
      row.delivery_date = hit.delivery_date;
    }
  }
}

/** Same source as Open Complaints: machines_followup (not followup_machine). */
async function enrichMachinesFollowupForMachineFollowupList(conn, rows) {
  if (!rows?.length) return;
  try {
    await enrichRowsWithLastMachineFollowup(conn, rows, { machineIdField: "id" });
  } catch (err) {
    console.warn("[machine-followup list] last followup enrich skipped:", err?.message || err);
  }

  const serials = [
    ...new Set(rows.map((r) => String(r.serial_number || "").trim()).filter(Boolean)),
  ];
  const machineIds = [
    ...new Set(
      rows.map((r) => Number(r.id)).filter((id) => Number.isFinite(id) && id > 0),
    ),
  ];
  const nextBySerial = new Map();
  const nextByMachineId = new Map();

  async function loadLatestNext(whereSql, params, groupBySql, targetMap, keyFn) {
    const [mfRows] = await conn.execute(
      `SELECT mf.serial_number, mf.machine_id, mf.next_followup_date
       FROM machines_followup mf
       INNER JOIN (
         SELECT MAX(mf2.id) AS id
         FROM machines_followup mf2
         WHERE ${whereSql}
         GROUP BY ${groupBySql}
       ) latest ON latest.id = mf.id`,
      params,
    );
    for (const r of mfRows || []) {
      if (!r.next_followup_date) continue;
      const key = keyFn(r);
      if (key != null && key !== "") targetMap.set(key, r.next_followup_date);
    }
  }

  if (serials.length) {
    await loadLatestNext(
      `mf2.serial_number IN (${inPlaceholders(serials.length)})`,
      serials,
      "mf2.serial_number",
      nextBySerial,
      (r) => String(r.serial_number || "").trim(),
    );
  }
  if (machineIds.length) {
    await loadLatestNext(
      `mf2.machine_id IN (${inPlaceholders(machineIds.length)})`,
      machineIds,
      "mf2.machine_id",
      nextByMachineId,
      (r) => Number(r.machine_id),
    );
  }

  for (const row of rows) {
    const serial = String(row.serial_number || "").trim();
    const mid = Number(row.id);
    const next =
      (Number.isFinite(mid) && mid > 0 ? nextByMachineId.get(mid) : null) ||
      (serial ? nextBySerial.get(serial) : null);
    row.next_followup_date = next || null;
    row.last_followup_action = String(row.last_followup_notes || "").trim() || null;
  }
}

async function lookupCustomersByContact(conn, phones, emails) {
  const phoneVariants = [
    ...new Set(phones.flatMap((p) => phoneKeys(p))),
  ];
  const emailVariants = [
    ...new Set(emails.map((e) => String(e ?? "").trim().toLowerCase()).filter(Boolean)),
  ];
  const clauses = [];
  const params = [];
  if (phoneVariants.length) {
    clauses.push(`c.phone IN (${inPlaceholders(phoneVariants.length)})`);
    params.push(...phoneVariants);
  }
  if (emailVariants.length) {
    clauses.push(`LOWER(TRIM(c.email)) IN (${inPlaceholders(emailVariants.length)})`);
    params.push(...emailVariants);
  }
  if (!clauses.length) return { byPhone: new Map(), byEmail: new Map() };

  const [customers] = await conn.execute(
    `SELECT c.customer_id, c.phone, c.email
     FROM customers c
     WHERE ${CUSTOMER_HAS_ID}
       AND (${clauses.join(" OR ")})`,
    params,
  );
  const byPhone = new Map();
  const byEmail = new Map();
  for (const c of customers) {
    const id = Number(c.customer_id);
    if (!id) continue;
    for (const key of phoneKeys(c.phone)) {
      const k = normKey(key);
      if (k && !byPhone.has(k)) byPhone.set(k, id);
    }
    const email = normKey(c.email);
    if (email && !byEmail.has(email)) byEmail.set(email, id);
  }
  return { byPhone, byEmail };
}

function customerIdFromWpRow(row, byPhone, byEmail) {
  for (const key of phoneKeys(row.contact)) {
    const id = byPhone.get(normKey(key));
    if (id) return id;
  }
  return byEmail.get(normKey(row.email)) || 0;
}

/** Newest warranty rows first; scan until this page is filled (+1 to know hasMore). */
async function fetchFastCustomerPage(conn, wpFilter, limit, skip) {
  const need = skip + limit + 1;
  const batch = 500;
  const maxBatches = 400;
  const seen = new Map();
  let wpSkip = 0;
  let exhausted = false;

  for (let i = 0; i < maxBatches && seen.size < need; i += 1) {
    const [wpRows] = await conn.execute(
      `SELECT wp.id AS wp_id, wp.contact, wp.email
       FROM warranty_products wp
       WHERE 1=1 ${wpFilter.sql}
       ORDER BY wp.id DESC
       LIMIT ? OFFSET ?`,
      [...wpFilter.params, batch, wpSkip],
    );
    if (!wpRows.length) {
      exhausted = true;
      break;
    }
    wpSkip += wpRows.length;

    const phones = [
      ...new Set(wpRows.map((r) => String(r.contact ?? "").trim()).filter(Boolean)),
    ];
    const emails = [
      ...new Set(wpRows.map((r) => String(r.email ?? "").trim()).filter(Boolean)),
    ];
    const { byPhone, byEmail } = await lookupCustomersByContact(conn, phones, emails);

    for (const row of wpRows) {
      const cid = customerIdFromWpRow(row, byPhone, byEmail);
      if (!cid || seen.has(cid)) continue;
      seen.set(cid, Number(row.wp_id) || 0);
      if (seen.size >= need) break;
    }

    if (wpRows.length < batch) {
      exhausted = true;
      break;
    }
  }

  const all = [...seen.entries()].map(([customer_id, wp_id]) => ({ customer_id, wp_id }));
  return {
    customers: all.slice(skip, skip + limit),
    hasMore: all.length > skip + limit || (!exhausted && all.length >= skip + limit),
  };
}

async function fetchGroupedCustomerPage(conn, wpFilter, limit, skip) {
  const [rows] = await conn.execute(
    `SELECT customer_id, MAX(wp_id) AS wp_id, COUNT(DISTINCT wp_id) AS machine_count
     FROM (
       ${customerMatchUnionSql(wpFilter.sql)}
     ) matched
     GROUP BY customer_id
     ORDER BY wp_id DESC
     LIMIT ? OFFSET ?`,
    [...wpFilter.params, ...wpFilter.params, limit, skip],
  );
  return rows.map((r) => ({
    customer_id: Number(r.customer_id),
    wp_id: Number(r.wp_id),
    machine_count: Number(r.machine_count || 0),
  }));
}

function machineFollowupStaleListParams(wpFilter, days = 15) {
  return [
    ...wpFilter.params,
    ...wpFilter.params,
    days,
    ...wpFilter.params,
    ...wpFilter.params,
    days,
  ];
}

async function fetchGroupedStaleCustomerPage(conn, wpFilter, limit, skip, days = 15) {
  const baseParams = machineFollowupStaleListParams(wpFilter, days);
  const params = [...baseParams, limit, skip];
  const run = (convertProbe) =>
    conn.execute(machineFollowupStaleGroupedListSql(wpFilter.sql, convertProbe), params);
  let rows;
  try {
    [rows] = await run(false);
  } catch (err) {
    const msg = String(err?.message || err);
    if (!/collation|charset|convert/i.test(msg)) throw err;
    [rows] = await run(true);
  }
  return rows.map((r) => ({
    customer_id: Number(r.customer_id),
    wp_id: Number(r.wp_id),
    machine_count: Number(r.machine_count || 0),
  }));
}

async function assembleRows(conn, pageCustomers, wpFilter) {
  if (!pageCustomers.length) return [];
  const counts = pageCustomers[0].machine_count
    ? null
    : await fetchMachineCounts(
        conn,
        pageCustomers.map((r) => r.customer_id),
        wpFilter,
      );

  const wpIds = pageCustomers.map((r) => {
    const fromCount = counts?.get(r.customer_id)?.wp_id;
    return fromCount || r.wp_id;
  });
  const { byId } = await fetchWpDetails(conn, wpIds);

  const rows = [];
  for (const item of pageCustomers) {
    const wpId = counts?.get(item.customer_id)?.wp_id || item.wp_id;
    const wp = byId.get(wpId);
    if (!wp) continue;
    const machineCount =
      item.machine_count || counts?.get(item.customer_id)?.machine_count || 1;
    rows.push({
      ...wp,
      customer_id: item.customer_id,
      machine_count: machineCount,
      order_id: null,
      order_sales_person: wp.registered_by ?? null,
      delivery_address: null,
      delivery_date: null,
    });
  }
  return rows;
}

export async function fetchMachineFollowupPage(
  conn,
  filters,
  limit,
  skip,
  { skipTotal = false } = {},
) {
  const wpFilter = await machineFollowupWpFilter(conn, filters);
  const staleOnly = parseSbiFilters(filters).machineFollowupStaleOnly === "1";

  let total = null;
  if (!skipTotal) {
    total = staleOnly
      ? await countMachineFollowupNoFollowupOver15Days(filters)
      : await countMachineFollowupCustomers(filters);
  }

  let pageCustomers;
  let hasMore;
  if (staleOnly) {
    const grouped = await fetchGroupedStaleCustomerPage(conn, wpFilter, limit + 1, skip);
    hasMore = grouped.length > limit;
    pageCustomers = grouped.slice(0, limit);
  } else if (skipTotal) {
    const fast = await fetchFastCustomerPage(conn, wpFilter, limit, skip);
    pageCustomers = fast.customers;
    hasMore = fast.hasMore;
  } else {
    const grouped = await fetchGroupedCustomerPage(conn, wpFilter, limit + 1, skip);
    hasMore = grouped.length > limit;
    pageCustomers = grouped.slice(0, limit);
  }

  const rows = await assembleRows(conn, pageCustomers, wpFilter);
  await enrichDispatchLite(conn, rows);
  await enrichMachinesFollowupForMachineFollowupList(conn, rows);

  if (total != null) {
    hasMore = skip + rows.length < total;
  }

  return {
    total: total ?? undefined,
    data: rows,
    hasMore,
  };
}

export async function fetchMachineFollowupPageStandalone(filters, limit, skip, options = {}) {
  const conn = await getDbConnection();
  return fetchMachineFollowupPage(conn, filters, limit, skip, options);
}
