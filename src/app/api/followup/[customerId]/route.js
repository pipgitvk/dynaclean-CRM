import { getDbConnection } from "@/lib/db";
import { cookies } from "next/headers";
import { jwtVerify } from "jose";
import { convertISTtoUTC } from "@/lib/timezone";
import { ensureCustomersServiceColumns } from "@/lib/ensureCustomersServiceColumns";
import { ensureCustomersGemColumns } from "@/lib/ensureCustomersGemColumns";
import { ensureCustomersFollowupNotesText } from "@/lib/ensureCustomersFollowupNotesText";
import { isGemRole } from "@/lib/isGemRole";
import { updateCustomerNotesLanguage } from "@/lib/customerFollowupNotesLanguage";
import { recordCustomerTagHistory } from "@/lib/customerTagHistory";

const JWT_SECRET = process.env.JWT_SECRET || "your-secret";

async function ensureCustomersFollowupCallStatusColumn(conn) {
  const [cols] = await conn.execute(
    `SHOW COLUMNS FROM customers_followup LIKE 'call_status'`,
  );
  if (!cols || cols.length === 0) {
    await conn.execute(
      `ALTER TABLE customers_followup ADD COLUMN call_status VARCHAR(50) NULL AFTER comm_mode`,
    );
  }
}

async function ensureCustomersFollowupExpectedDateColumn(conn) {
  const [cols] = await conn.execute(
    `SHOW COLUMNS FROM customers_followup LIKE 'expected_date'`,
  );
  if (!cols || cols.length === 0) {
    await conn.execute(
      `ALTER TABLE customers_followup ADD COLUMN expected_date DATE NULL AFTER call_status`,
    );
  }
}

async function ensureCustomersFollowupMunicipalColumns(conn) {
  const [stateCols] = await conn.execute(
    `SHOW COLUMNS FROM customers_followup LIKE 'state'`,
  );
  if (!stateCols || stateCols.length === 0) {
    await conn.execute(
      `ALTER TABLE customers_followup ADD COLUMN state VARCHAR(100) NULL AFTER expected_date`,
    );
  }
  const [desigCols] = await conn.execute(
    `SHOW COLUMNS FROM customers_followup LIKE 'designation'`,
  );
  if (!desigCols || desigCols.length === 0) {
    await conn.execute(
      `ALTER TABLE customers_followup ADD COLUMN designation VARCHAR(150) NULL AFTER state`,
    );
  }
}

async function getLatestSalesMultiTag(conn, customerId) {
  const [rows] = await conn.execute(
    `SELECT multi_tag FROM customers_followup
     WHERE customer_id = ? AND multi_tag IS NOT NULL AND TRIM(multi_tag) != ''
     ORDER BY time_stamp DESC, followed_date DESC
     LIMIT 1`,
    [customerId],
  );
  return rows[0]?.multi_tag ?? null;
}

// GET: Fetch follow-up history for a customer
export async function GET(req, { params }) {
  const { customerId } = await params;

  const cookieStore = await cookies();
  const token = cookieStore.get("token")?.value;
  if (!token) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
    });
  }

  let currentUser = null;
  let userRole = null;
  try {
    const { payload } = await jwtVerify(
      token,
      new TextEncoder().encode(JWT_SECRET),
    );
    currentUser = payload.username || null;
    userRole = payload.role || null;
  } catch (e) {
    return new Response(JSON.stringify({ error: "Invalid token" }), {
      status: 401,
    });
  }

  const conn = await getDbConnection();
  await ensureCustomersFollowupNotesText(conn);
  await ensureCustomersFollowupCallStatusColumn(conn);
  await ensureCustomersFollowupExpectedDateColumn(conn);
  await ensureCustomersFollowupMunicipalColumns(conn);

  let sql = `SELECT 
      followed_date,
      next_followup_date,
      service_next_followup,
      gem_next_followup,
      comm_mode,
      call_status,
      expected_date,
      state,
      designation,
      notes,
      notes_language,
      followed_by,
      time_stamp,
      multi_tag
     FROM customers_followup
     WHERE customer_id = ?`;

  let queryParams = [customerId];

  // Team Leader and Accountant can only see their own follow-up history for this customer
  if (userRole === "TEAM LEADER" || userRole === "ACCOUNTANT") {
    sql += ` AND followed_by = ?`;
    queryParams.push(currentUser);
  }

  sql += ` ORDER BY time_stamp DESC, followed_date DESC`;

  const [rows] = await conn.execute(sql, queryParams);

  return new Response(JSON.stringify({ success: true, history: rows || [] }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

export async function POST(req, { params }) {
  const { customerId } = await params;
  const data = await req.json();

  // Identify current user from JWT cookie
  const cookieStore = await cookies();
  const token = cookieStore.get("token")?.value;
  if (!token) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
    });
  }

  let followedBy = null;
  let userRole = null;
  try {
    const { payload } = await jwtVerify(
      token,
      new TextEncoder().encode(JWT_SECRET),
    );
    followedBy = payload.username || null;
    userRole = payload.role || null;
  } catch (e) {
    return new Response(JSON.stringify({ error: "Invalid token" }), {
      status: 401,
    });
  }

  const conn = await getDbConnection();
  await ensureCustomersServiceColumns(conn);
  await ensureCustomersGemColumns(conn);
  await ensureCustomersFollowupNotesText(conn);
  await ensureCustomersFollowupCallStatusColumn(conn);
  await ensureCustomersFollowupExpectedDateColumn(conn);
  await ensureCustomersFollowupMunicipalColumns(conn);

  // First try to get from customers_followup (existing records), fallback to customers table
  let [rows] = await conn.execute(
    "SELECT name, contact, email FROM customers_followup WHERE customer_id = ? ORDER BY followed_date DESC LIMIT 1",
    [customerId],
  );

  let name, contact, email;

  if (rows.length > 0) {
    ({ name, contact, email } = rows[0]);
  } else {
    // Fallback to customers table
    const [customerRows] = await conn.execute(
      "SELECT first_name, phone, email FROM customers WHERE customer_id = ? LIMIT 1",
      [customerId],
    );

    if (customerRows.length === 0) {
      return new Response(JSON.stringify({ error: "Customer not found" }), { status: 404 });
    }

    ({ first_name: name, phone: contact, email } = customerRows[0]);
  }

  // Convert IST datetime to UTC before storing
  const followedDateUTC = convertISTtoUTC(data.followed_date);
  
  let nextFollowupDateUTC;
  let serviceNextFollowupUTC = null;
  let gemNextFollowupUTC = null;
  
  // If status is Denied, automatically set next follow-up date to 4 days from now (UTC)
  if (data.status === "Denied") {
    const now = new Date();
    const fourDaysLater = new Date(now.getTime() + 4 * 24 * 60 * 60 * 1000);
    nextFollowupDateUTC = fourDaysLater.toISOString();
  } else {
    nextFollowupDateUTC = data.next_followup_date
      ? convertISTtoUTC(data.next_followup_date)
      : null;
  }

  // Convert service_next_followup if provided (SERVICE SUPPORT)
  if (data.service_next_followup) {
    serviceNextFollowupUTC = convertISTtoUTC(data.service_next_followup);
  }

  // Convert gem_next_followup if provided (GEM)
  if (data.gem_next_followup) {
    gemNextFollowupUTC = convertISTtoUTC(data.gem_next_followup);
  }

  // Fetch the latest existing service_next_followup and gem_next_followup
  // so that when Sales inserts, we preserve GEM/Service dates (don't NULL them out)
  // and when SERVICE SUPPORT inserts, we preserve Sales next_followup_date, etc.
  const [latestFollowup] = await conn.execute(
    `SELECT next_followup_date, service_next_followup, gem_next_followup 
     FROM customers_followup 
     WHERE customer_id = ? 
     AND (next_followup_date IS NOT NULL OR service_next_followup IS NOT NULL OR gem_next_followup IS NOT NULL)
     ORDER BY followed_date DESC LIMIT 1`,
    [customerId]
  );
  const latestDates = latestFollowup[0] || {};

  let insertNextDate = null;
  let insertServiceNext = null;
  let insertGemNext = null;

  if (userRole === "SERVICE SUPPORT") {
    // SERVICE SUPPORT role - update service_next_followup, preserve others
    insertServiceNext = serviceNextFollowupUTC || latestDates.service_next_followup || null;
    insertNextDate = latestDates.next_followup_date || null;
    insertGemNext = latestDates.gem_next_followup || null;
  } else if (isGemRole(userRole)) {
    // GEM / GEM PORTAL - update gem_next_followup, preserve others
    insertGemNext = gemNextFollowupUTC || latestDates.gem_next_followup || null;
    insertNextDate = latestDates.next_followup_date || null;
    insertServiceNext = latestDates.service_next_followup || null;
  } else {
    // Sales / normal role - update next_followup_date, preserve others
    insertNextDate =
      data.status === "Denied"
        ? null
        : nextFollowupDateUTC || latestDates.next_followup_date || null;
    insertServiceNext = latestDates.service_next_followup || null; // preserve Service date
    insertGemNext = latestDates.gem_next_followup || null;         // preserve GEM date
  }

  const notesLanguage = String(data.notes_language || "").trim().slice(0, 10);
  if (!notesLanguage) {
    return new Response(JSON.stringify({ error: "Language is required." }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
  const purpose = data.purpose ? data.purpose.slice(0, 100) : null;
  const callStatus = String(data.call_status || "").trim().slice(0, 50) || null;
  const expectedDateRaw = String(data.expected_date || "").trim();
  const expectedDate = /^\d{4}-\d{2}-\d{2}$/.test(expectedDateRaw)
    ? expectedDateRaw
    : null;
  const municipalState =
    String(data.municipal_state || data.state || "").trim().slice(0, 100) || null;
  const municipalDesignation =
    String(data.municipal_designation || data.designation || "").trim().slice(0, 150) ||
    null;
  const isServiceSupport = userRole === "SERVICE SUPPORT";
  const serviceStatus = isServiceSupport
    ? String(data.service_status || "").trim().slice(0, 50) || null
    : null;
  const serviceStage = isServiceSupport
    ? String(data.service_stage || "").trim().slice(0, 100) || null
    : null;
  const serviceTags = isServiceSupport
    ? String(data.service_tags || "").trim().slice(0, 255) || null
    : null;
  const isGEM = isGemRole(userRole);
  const gemStatus = isGEM
    ? String(data.gem_status || "").trim().slice(0, 50) || null
    : null;
  const gemStage = isGEM
    ? String(data.gem_stage || "").trim().slice(0, 100) || null
    : null;
  const gemTags = isGEM
    ? String(data.gem_tags || "").trim().slice(0, 255) || null
    : null;

  const previousSalesMultiTag = await getLatestSalesMultiTag(conn, customerId);
  let insertMultiTag = null;
  let tagHistoryNew = null;
  let tagHistoryPrev = null;
  let tagHistorySource = "followup";

  if (isServiceSupport) {
    insertMultiTag = previousSalesMultiTag;
    if (data.service_tags !== undefined) {
      const [prevSvcRows] = await conn.execute(
        `SELECT service_tags FROM customers WHERE customer_id = ? LIMIT 1`,
        [customerId],
      );
      tagHistoryPrev = prevSvcRows[0]?.service_tags ?? null;
      tagHistoryNew = serviceTags;
      tagHistorySource = "service_followup";
    }
  } else if (isGEM) {
    insertMultiTag = previousSalesMultiTag;
    if (data.gem_tags !== undefined) {
      const [prevGemRows] = await conn.execute(
        `SELECT gem_tags FROM customers WHERE customer_id = ? LIMIT 1`,
        [customerId],
      );
      tagHistoryPrev = prevGemRows[0]?.gem_tags ?? null;
      tagHistoryNew = gemTags;
      tagHistorySource = "gem_followup";
    }
  } else {
    const submitted = String(data.multi_tag ?? "").trim();
    insertMultiTag = submitted || previousSalesMultiTag;
    if (data.multi_tag !== undefined && submitted) {
      tagHistoryPrev = previousSalesMultiTag;
      tagHistoryNew = submitted;
      tagHistorySource = "followup";
    }
  }

  await conn.execute(
    `INSERT INTO customers_followup 
    (customer_id, name, contact, email, next_followup_date, service_next_followup, gem_next_followup, followed_date, comm_mode, call_status, expected_date, state, designation, notes, notes_language, followed_by, multi_tag, purpose)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      customerId,
      name,
      contact,
      email,
      insertNextDate,
      insertServiceNext,
      insertGemNext,
      followedDateUTC,
      data.communication_mode,
      callStatus,
      expectedDate,
      municipalState,
      municipalDesignation,
      data.notes,
      notesLanguage,
      followedBy,
      insertMultiTag,
      purpose,
    ],
  );

  await updateCustomerNotesLanguage(conn, customerId, notesLanguage);

  if (tagHistoryNew) {
    await recordCustomerTagHistory(conn, {
      customerId,
      newTagsRaw: tagHistoryNew,
      previousTagsRaw: tagHistoryPrev,
      changedBy: followedBy,
      source: tagHistorySource,
    });
  }

  if (isServiceSupport) {
    await conn.execute(
      `UPDATE customers SET service_status = COALESCE(?, service_status), service_stage = COALESCE(?, service_stage), service_tags = COALESCE(?, service_tags) WHERE customer_id = ?`,
      [serviceStatus, serviceStage, serviceTags, customerId],
    );
  }

  if (isGEM) {
    await conn.execute(
      `UPDATE customers SET gem_status = COALESCE(?, gem_status), gem_stage = COALESCE(?, gem_stage), gem_tags = COALESCE(?, gem_tags) WHERE customer_id = ?`,
      [gemStatus, gemStage, gemTags, customerId],
    );
  }

  // If status is Denied, insert second follow-up row with employee name + notes + client name + contact
  if (data.status === "Denied") {
    const currentDateTime = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
    const secondRowNotes = `(${followedBy}) marked (${name}-${contact}) as Denied dated (${currentDateTime}), ${data.notes}`;
    await conn.execute(
      `INSERT INTO customers_followup 
      (customer_id, name, contact, email, next_followup_date, service_next_followup, gem_next_followup, followed_date, comm_mode, call_status, notes, notes_language, followed_by, multi_tag, purpose)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        customerId,
        name,
        contact,
        email,
        nextFollowupDateUTC,
        null,
        null,
        followedDateUTC,
        data.communication_mode,
        callStatus,
        secondRowNotes,
        notesLanguage,
        followedBy,
        insertMultiTag,
        purpose,
      ],
    );
  }

  // Only update sales status/stage on customers table (not SERVICE SUPPORT or GEM roles)
  if ((data.status || data.stage) && userRole !== "SERVICE SUPPORT" && !isGemRole(userRole)) {
    await conn.execute(
      `UPDATE customers SET status = COALESCE(?, status), stage = COALESCE(?, stage) WHERE customer_id = ?`,
      [data.status || null, data.stage || null, customerId],
    );
  }

  return new Response(JSON.stringify({ success: true }), { status: 200 });
}
