import { isSalesRole } from "@/lib/isSalesRole";
import { sqlServiceSupportFollowedByScope } from "@/lib/serviceSupportTeamScope";
import {
  customerPhoneDigitsLast10,
  phoneMatchBlock,
  phoneMatchSqlParams,
} from "@/lib/customerFollowupByContact";

/**
 * Same IDs as view-customer Contact Hierarchy (parent, siblings, direct members).
 */
export async function fetchContactHierarchyCustomerIds(conn, customerId) {
  const ids = new Set();
  const add = (id) => {
    const n = Number(id);
    if (Number.isFinite(n) && n > 0) ids.add(n);
  };

  const cid = Number(customerId);
  if (!Number.isFinite(cid) || cid <= 0) return [];

  add(cid);

  const [selfRows] = await conn.execute(
    `SELECT parent_customer_id FROM customers WHERE customer_id = ? LIMIT 1`,
    [cid],
  );
  const parentId = selfRows[0]?.parent_customer_id;

  if (parentId != null && parentId !== "") {
    add(parentId);
    const [siblingRows] = await conn.execute(
      `SELECT customer_id FROM customers WHERE parent_customer_id = ?`,
      [parentId],
    );
    for (const row of siblingRows || []) add(row.customer_id);
  }

  const [childRows] = await conn.execute(
    `SELECT customer_id FROM customers WHERE parent_customer_id = ?`,
    [cid],
  );
  for (const row of childRows || []) add(row.customer_id);

  return [...ids];
}

export function collectHierarchyCustomerIds({
  customerId,
  parentContact = null,
  siblingContacts = [],
  childContacts = [],
}) {
  const ids = new Set();
  const add = (id) => {
    const n = Number(id);
    if (Number.isFinite(n) && n > 0) ids.add(n);
  };

  add(customerId);
  add(parentContact?.customer_id);
  for (const contact of siblingContacts || []) add(contact?.customer_id);
  for (const contact of childContacts || []) add(contact?.customer_id);

  return [...ids];
}

/** All customer_id rows on `customers` that share the same phone (last 10 digits). */
export async function fetchCustomerIdsSharingPhone(conn, phone) {
  const phoneDigits = customerPhoneDigitsLast10(phone);
  if (phoneDigits.length < 10) return [];

  const [rows] = await conn.execute(
    `SELECT customer_id
     FROM customers
     WHERE ${phoneMatchBlock("phone")}`,
    phoneMatchSqlParams(phoneDigits),
  );

  return [...new Set(
    (rows || [])
      .map((r) => Number(r.customer_id))
      .filter((id) => Number.isFinite(id) && id > 0),
  )];
}

/** Parent/child hierarchy + every customer record with the same phone number. */
export async function collectFollowupCustomerIds(
  conn,
  { customerId, phone, parentContact = null, siblingContacts = [], childContacts = [] },
) {
  const hierarchy = collectHierarchyCustomerIds({
    customerId,
    parentContact,
    siblingContacts,
    childContacts,
  });
  const samePhone = await fetchCustomerIdsSharingPhone(conn, phone);
  return [...new Set([...hierarchy, ...samePhone])];
}

export async function fetchCustomerFollowupHistory(
  conn,
  {
    customerIds,
    phone,
    userRole = "",
    username = "",
    /** When false, same-phone merges do not show extra customer_id / name columns. */
    includeContactLabel: includeContactLabelOpt,
  },
) {
  const ids = [...new Set(customerIds.map(Number).filter((id) => Number.isFinite(id) && id > 0))];
  const phoneDigits = customerPhoneDigitsLast10(phone);
  const matchByContact = phoneDigits.length >= 10;
  if (!ids.length && !matchByContact) return [];

  const placeholders = ids.map(() => "?").join(", ");
  const includeContactLabel =
    includeContactLabelOpt !== undefined ? Boolean(includeContactLabelOpt) : ids.length > 1;
  const selectFields = includeContactLabel
    ? `cf.next_followup_date, cf.service_next_followup, cf.gem_next_followup,
       cf.followed_date, cf.followed_by, cf.notes, cf.comm_mode, cf.communication_mode,
       cf.call_status, cf.expected_date, cf.state, cf.designation, cf.time_stamp,
       cf.multi_tag,
       c.status AS customer_status,
       cf.customer_id,
       TRIM(CONCAT(COALESCE(c.first_name, ''), ' ', COALESCE(c.last_name, ''))) AS contact_name`
    : `cf.next_followup_date, cf.service_next_followup, cf.gem_next_followup,
       cf.followed_date, cf.followed_by, cf.notes, cf.comm_mode, cf.communication_mode,
       cf.call_status, cf.expected_date, cf.state, cf.designation, cf.time_stamp,
       cf.multi_tag,
       c.status AS customer_status`;

  let sql = `SELECT ${selectFields}
     FROM customers_followup cf
     LEFT JOIN customers c ON c.customer_id = cf.customer_id`;

  const scope = [];
  const params = [];
  if (ids.length) {
    scope.push(`cf.customer_id IN (${placeholders})`);
    params.push(...ids);
  }
  if (matchByContact) {
    scope.push(phoneMatchBlock("cf.contact"));
    params.push(...phoneMatchSqlParams(phoneDigits));
  }
  sql += ` WHERE (${scope.join(" OR ")})`;

  if (userRole === "SERVICE SUPPORT") {
    sql += ` AND ${sqlServiceSupportFollowedByScope()}`;
  } else if (userRole === "TEAM LEADER" || userRole === "ACCOUNTANT") {
    sql += " AND cf.followed_by = ?";
    params.push(username);
  } else if (isSalesRole(userRole)) {
    sql += ` AND (
      cf.followed_by IS NULL
      OR cf.followed_by = ''
      OR NOT EXISTS (
        SELECT 1
        FROM rep_list rl
        WHERE rl.username = cf.followed_by
          AND UPPER(TRIM(rl.userRole)) = 'SERVICE SUPPORT'
      )
    )`;
  }

  sql += " ORDER BY cf.time_stamp DESC";

  const [rows] = await conn.execute(sql, params);

  return (rows || []).map((row) => {
    if (!includeContactLabel) return row;
    const contactName = String(row.contact_name || "").trim();
    return {
      ...row,
      contact_name: contactName || `Customer ${row.customer_id}`,
    };
  });
}

/** TL_followups rows shaped like customers_followup for FollowUpHistory. */
export async function fetchCustomerTLFollowupHistory(
  conn,
  { customerIds, includeContactLabel: includeContactLabelOpt },
) {
  const ids = [...new Set(customerIds.map(Number).filter((id) => Number.isFinite(id) && id > 0))];
  if (!ids.length) return [];

  const placeholders = ids.map(() => "?").join(", ");
  const includeContactLabel =
    includeContactLabelOpt !== undefined ? Boolean(includeContactLabelOpt) : ids.length > 1;
  const selectFields = includeContactLabel
    ? `tlf.next_followup_date, tlf.followed_date, tlf.followed_by, tlf.notes,
       tlf.multi_tag, tlf.created_at, tlf.customer_id,
       TRIM(CONCAT(COALESCE(c.first_name, ''), ' ', COALESCE(c.last_name, ''))) AS contact_name`
    : `tlf.next_followup_date, tlf.followed_date, tlf.followed_by, tlf.notes,
       tlf.multi_tag, tlf.created_at, tlf.customer_id`;

  let sql = `SELECT ${selectFields}
     FROM TL_followups tlf`;
  if (includeContactLabel) {
    sql += " LEFT JOIN customers c ON c.customer_id = tlf.customer_id";
  }
  sql += ` WHERE tlf.customer_id IN (${placeholders})
     ORDER BY tlf.created_at DESC`;

  const [rows] = await conn.execute(sql, ids);

  return (rows || []).map((row) => {
    const base = {
      next_followup_date: row.next_followup_date,
      service_next_followup: null,
      gem_next_followup: null,
      followed_date: row.followed_date,
      followed_by: row.followed_by,
      notes: row.notes,
      comm_mode: "TL",
      time_stamp: row.created_at || row.followed_date,
      multi_tag: row.multi_tag,
      customer_id: row.customer_id,
      followup_source: "TL",
    };
    if (!includeContactLabel) {
      const { customer_id: _cid, ...withoutId } = base;
      return withoutId;
    }
    const contactName = String(row.contact_name || "").trim();
    return {
      ...base,
      contact_name: contactName || `Customer ${row.customer_id}`,
    };
  });
}

export function mergeFollowupHistories(employeeRows = [], tlRows = []) {
  const merged = [...(employeeRows || []), ...(tlRows || [])];
  merged.sort(
    (a, b) =>
      new Date(b.time_stamp || b.followed_date || 0).getTime() -
      new Date(a.time_stamp || a.followed_date || 0).getTime(),
  );
  return merged;
}
