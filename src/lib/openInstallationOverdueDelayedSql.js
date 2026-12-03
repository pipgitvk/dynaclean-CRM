import {
  NO_TEMP_DISPATCH_SERIAL_SQL,
  U_NO_TEMP_DISPATCH_SERIAL_SQL,
  isTempSerialNumber,
} from "@/lib/openInstallationKpiSql";

/** Pending installation orders with delivery date older than this many days. */
export const OVERDUE_DELAYED_INSTALLATION_DAYS = 2;

const FOLLOWUP_IN_CHUNK = 400;
const OVERDUE_QUOTE_SCAN_LIMIT = 8000;

function placeholders(n) {
  return Array(n).fill("?").join(", ");
}

function chunk(arr, size = FOLLOWUP_IN_CHUNK) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

function normKey(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

function parseFollowupTime(value) {
  if (value == null || value === "") return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime()) || value.getFullYear() < 2000) return null;
    return value.getTime();
  }
  const raw = String(value).trim();
  if (!raw || raw.startsWith("0000-00-00") || raw.startsWith("1000-01-01")) return null;
  const t = Date.parse(raw.includes("T") ? raw : raw.replace(" ", "T"));
  if (!Number.isFinite(t) || t < Date.parse("2000-01-01")) return null;
  return t;
}

function orderDeliveryAnchorTime(row) {
  return (
    parseFollowupTime(row?.delivered_on) ??
    parseFollowupTime(row?.delivery_date) ??
    Date.parse("1970-01-01")
  );
}

/** Cheap overdue predicate — no correlated follow-up scans (`neworder` alias `no`). */
export const NO_OVERDUE_DELAYED_INSTALLATION_SQL = `(
  COALESCE(no.installation_status, 0) = 0
  AND no.delivery_date IS NOT NULL
  AND no.delivery_date < DATE_SUB(CURDATE(), INTERVAL ${OVERDUE_DELAYED_INSTALLATION_DAYS} DAY)
  AND ${NO_TEMP_DISPATCH_SERIAL_SQL}
)`;

/** Same on upcoming-installations inner alias `u`. */
export const U_OVERDUE_DELAYED_INSTALLATION_SQL = `(
  COALESCE(u.order_installation_status, 0) = 0
  AND u.delivery_date IS NOT NULL
  AND u.delivery_date < DATE_SUB(CURDATE(), INTERVAL ${OVERDUE_DELAYED_INSTALLATION_DAYS} DAY)
  AND ${U_NO_TEMP_DISPATCH_SERIAL_SQL}
)`;

/**
 * Quotes that already have at least one follow-up on/after delivery.
 * Batched IN lookups (indexed) instead of per-order EXISTS + TRIM joins.
 */
export async function loadQuoteKeysWithPostDeliveryFollowup(conn, orders) {
  const withFollowup = new Set();
  if (!orders?.length) return withFollowup;

  const byQuote = new Map();
  const quoteValues = [];
  const contactValues = [];
  const emailValues = [];

  for (const row of orders) {
    const quote = String(row?.quote_number ?? "").trim();
    if (!quote) continue;
    const key = normKey(quote);
    if (byQuote.has(key)) continue;
    byQuote.set(key, {
      quoteKey: quote,
      deliveryT: orderDeliveryAnchorTime(row),
      contact: String(row?.contact ?? "").trim(),
      email: String(row?.email ?? "").trim().toLowerCase(),
    });
    quoteValues.push(quote);
    const contact = String(row?.contact ?? "").trim();
    if (contact) contactValues.push(contact);
    const email = String(row?.email ?? "").trim();
    if (email) emailValues.push(email);
  }

  if (!quoteValues.length) return withFollowup;

  const serialToQuotes = new Map();
  const serialInValues = [];
  for (const part of chunk(quoteValues)) {
    const [dispatchRows] = await conn.execute(
      `SELECT quote_number, serial_no
       FROM dispatch
       WHERE quote_number IN (${placeholders(part.length)})
         AND serial_no IS NOT NULL
         AND TRIM(serial_no) <> ''`,
      part,
    );
    for (const d of dispatchRows || []) {
      const serial = String(d.serial_no ?? "").trim();
      if (!serial || isTempSerialNumber(serial)) continue;
      const rec = byQuote.get(normKey(d.quote_number));
      if (!rec) continue;
      const sKey = normKey(serial);
      let list = serialToQuotes.get(sKey);
      if (!list) {
        list = [];
        serialToQuotes.set(sKey, list);
        serialInValues.push(serial);
      }
      list.push(rec);
    }
  }

  const serials = serialInValues;
  const hitIfAfterDelivery = (rec, followedAt) => {
    const t = parseFollowupTime(followedAt);
    if (t == null || t < rec.deliveryT) return;
    withFollowup.add(rec.quoteKey);
  };

  for (const part of chunk(serials)) {
    const [mfRows] = await conn.execute(
      `SELECT serial_number, followed_at, created_at
       FROM machines_followup
       WHERE serial_number IN (${placeholders(part.length)})
         AND (
           (followed_at IS NOT NULL AND followed_at > '2000-01-01')
           OR (created_at IS NOT NULL AND created_at > '2000-01-01')
         )`,
      part,
    );
    for (const r of mfRows || []) {
      const recs = serialToQuotes.get(normKey(r.serial_number));
      if (!recs) continue;
      const at = r.followed_at || r.created_at;
      for (const rec of recs) hitIfAfterDelivery(rec, at);
    }
  }

  if (serials.length) {
    for (const part of chunk(serials)) {
      const [srRows] = await conn.execute(
        `SELECT serial_number, service_followup_at
         FROM service_records
         WHERE serial_number IN (${placeholders(part.length)})
           AND service_followup_at IS NOT NULL
           AND service_followup_at > '2000-01-01'`,
        part,
      );
      for (const r of srRows || []) {
        const recs = serialToQuotes.get(normKey(r.serial_number));
        if (!recs) continue;
        for (const rec of recs) hitIfAfterDelivery(rec, r.service_followup_at);
      }
    }
  }

  const uniqueContacts = [...new Set(contactValues)];
  if (uniqueContacts.length) {
    const contactToQuotes = new Map();
    for (const rec of byQuote.values()) {
      if (!rec.contact) continue;
      const k = normKey(rec.contact);
      let list = contactToQuotes.get(k);
      if (!list) {
        list = [];
        contactToQuotes.set(k, list);
      }
      list.push(rec);
    }
    for (const part of chunk(uniqueContacts)) {
      const [cfRows] = await conn.execute(
        `SELECT contact, followed_date, time_stamp
         FROM customers_followup
         WHERE contact IN (${placeholders(part.length)})
           AND COALESCE(followed_date, time_stamp) IS NOT NULL`,
        part,
      );
      for (const r of cfRows || []) {
        const recs = contactToQuotes.get(normKey(r.contact));
        if (!recs) continue;
        const at = r.followed_date || r.time_stamp;
        for (const rec of recs) hitIfAfterDelivery(rec, at);
      }
    }
  }

  const uniqueEmails = [...new Set(emailValues.map((e) => e.trim()).filter(Boolean))];
  if (uniqueEmails.length) {
    const emailToQuotes = new Map();
    for (const rec of byQuote.values()) {
      if (!rec.email) continue;
      let list = emailToQuotes.get(rec.email);
      if (!list) {
        list = [];
        emailToQuotes.set(rec.email, list);
      }
      list.push(rec);
    }
    for (const part of chunk(uniqueEmails)) {
      const [cfRows] = await conn.execute(
        `SELECT email, followed_date, time_stamp
         FROM customers_followup
         WHERE email IN (${placeholders(part.length)})
           AND COALESCE(followed_date, time_stamp) IS NOT NULL`,
        part,
      );
      for (const r of cfRows || []) {
        const recs = emailToQuotes.get(String(r.email ?? "").trim().toLowerCase());
        if (!recs) continue;
        const at = r.followed_date || r.time_stamp;
        for (const rec of recs) hitIfAfterDelivery(rec, at);
      }
    }
  }

  return withFollowup;
}

export async function filterOrdersWithoutPostDeliveryFollowup(conn, orders) {
  if (!orders?.length) return [];
  const withFollowup = await loadQuoteKeysWithPostDeliveryFollowup(conn, orders);
  if (!withFollowup.size) return orders;
  const skip = new Set([...withFollowup].map((q) => normKey(q)));
  return orders.filter((row) => !skip.has(normKey(row?.quote_number)));
}

export const OVERDUE_DELAYED_QUOTE_SCAN_LIMIT = OVERDUE_QUOTE_SCAN_LIMIT;
