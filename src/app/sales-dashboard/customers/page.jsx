import { getDbConnection } from "@/lib/db";
import CustomerTable from "./CustomerTable";
import { redirect } from "next/navigation";
import { getSessionPayload } from "@/lib/auth";
import { notesLanguageExistsSql } from "@/constants/notesLanguageOptions";
import {
  mysqlBoundsForIstDateRange,
  mysqlUpperBoundIstDayEnd,
} from "@/lib/timezone";
import {
  appendCustomerOwnedByUserFilter,
  appendVeryGoodFollowupTodayFilter,
} from "@/lib/veryGoodFollowupTodaySql";
import { getTodayYmdIST } from "@/lib/prospectCommitmentRules";
import {
  appendLatestFollowedDateIstFilter,
  latestFollowedDateSelectSql,
} from "@/lib/customerFollowupNotesLanguage";
import { appendCustomerListSearchFilter } from "@/lib/customerListSearch";

export const dynamic = "force-dynamic";

const JWT_SECRET = process.env.JWT_SECRET || "your-secret";

/** Legacy filter slugs from older dropdown values — DB stores title-case labels */
const STATUS_QUERY_ALIASES = {
  verygud: "Very Good",
  average: "Average",
  poor: "Poor",
  denied: "Denied",
  old_reassign: "old_reassign",
};

function resolveStatusForQuery(raw) {
  if (!raw) return "";
  return STATUS_QUERY_ALIASES[raw] ?? raw;
}

/** Extra URL filters on TL reporting view → normal list with employee (cf) follow-ups */
function salesCustomerListHasExtraFilters(params) {
  const skip = new Set(["filter", "page"]);
  for (const [key, raw] of Object.entries(params || {})) {
    if (skip.has(key)) continue;
    if (raw == null) continue;
    if (String(raw).trim() !== "") return true;
  }
  return false;
}

export default async function CustomersPage({ searchParams }) {
  const searchParamsResolved = await searchParams;
  const {
    status: statusParam,
    call_status,
    state: stateFilter,
    stage,
    product,
    lead_campaign,
    lead_source,
    search,
    date_from,
    date_to,
    sort,
    next_follow_date,
    followed_date,
    employee,
    tags,
    tag_filter,
    notes_language,
    filter,
    reporting_date_from,
    reporting_date_to,
    page = '1'
  } = searchParamsResolved;

  const status = resolveStatusForQuery(statusParam);
  const isVeryGoodFollowupToday = filter === "very_good_followup_today";
  const isNotFollowed15d = filter === "not_followed_15d";
  const isOverdueFollowup = filter === "overdue_followup";
  const todayIst = getTodayYmdIST();
  const isTodayReportingTlList =
    filter === "today_reporting" &&
    !salesCustomerListHasExtraFilters(searchParamsResolved);

  if (
    !isVeryGoodFollowupToday &&
    status === "Very Good" &&
    date_from === todayIst &&
    date_to === todayIst
  ) {
    redirect("/sales-dashboard/customers?filter=very_good_followup_today");
  }

  const currentPage = parseInt(page);
  const pageSize = 50;
  const offset = (currentPage - 1) * pageSize;
  let totalRecords = 0;
  let totalPages = 1;

  let username = "Unknown";
  let userRole = null;
  const payload = await getSessionPayload();
  if (!payload) {
    // You can handle unauthorized access here, e.g., redirect or return an error
    return null;
  }
  username = payload.username;
  userRole = payload.role;

  const conn = await getDbConnection();

  const customerConditions = [];
  const customerParams = [];
  const baseOwnerConditions = [];
  const baseOwnerParams = [];

  // SALES CUM BACKOFFICE: show ALL customers (no ownership restriction)
  const isSalesCumBackoffice = userRole === "SALES CUM BACKOFFICE";

  if (isSalesCumBackoffice) {
    // No condition added — all customers visible, same as SUPERADMIN
  } else if (
    !isVeryGoodFollowupToday &&
    userRole !== "ADMIN" &&
    userRole !== "SUPERADMIN" &&
    userRole !== "SERVICE HEAD" &&
    userRole !== "TEAM LEADER" &&
    userRole !== "EA"
  ) {
    // Only filter by assigned fields for non-admin roles
    const ownCond = "(c.lead_source = ? OR c.sales_representative = ? OR c.assigned_to = ?)";
    customerConditions.push(ownCond);
    customerParams.push(username, username, username);
    baseOwnerConditions.push(ownCond);
    baseOwnerParams.push(username, username, username);
  }

  // Card filters: Not Followed Up (> 15 days) & Overdue Follow-ups
  if (isNotFollowed15d) {
    customerConditions.push(
      "COALESCE(cf.followed_date, c.date_created) < DATE_SUB(NOW(), INTERVAL 15 DAY)"
    );
    customerConditions.push(
      "UPPER(TRIM(COALESCE(c.status, ''))) NOT IN ('DENIED', 'INVALID', 'DISQUALIFIED')"
    );
  } else if (isOverdueFollowup) {
    customerConditions.push(
      "cf.next_followup_date IS NOT NULL AND cf.next_followup_date < NOW()"
    );
    customerConditions.push(
      "UPPER(TRIM(COALESCE(c.status, ''))) NOT IN ('DENIED', 'INVALID', 'DISQUALIFIED')"
    );
    customerConditions.push(
      "UPPER(TRIM(COALESCE(c.stage, ''))) NOT IN ('WON (ORDER RECEIVED)', 'LOST', 'DISQUALIFIED / INVALID LEAD')"
    );
  }

  // effectiveStatus: SALES CUM BACKOFFICE can also filter by status from UI
  const effectiveStatus = status;

  // Employee filter (only for ADMIN, SUPERADMIN, TEAM LEADER, EA)
  if (employee && (userRole === "ADMIN" || userRole === "SUPERADMIN" || userRole === "TEAM LEADER" || userRole === "EA")) {
    customerConditions.push("(c.lead_source = ? OR c.sales_representative = ? OR c.assigned_to = ?)");
    customerParams.push(employee, employee, employee);
  }

  let joinClause = "";
  const followupConditions = [];
  const followupParams = [];

  if (isVeryGoodFollowupToday) {
    appendVeryGoodFollowupTodayFilter({
      conditions: customerConditions,
      params: customerParams,
    });
    if (!isSalesCumBackoffice) {
      appendCustomerOwnedByUserFilter({
        conditions: customerConditions,
        params: customerParams,
        username,
      });
    }
  }

  // TL reporting: latest TL follow-up with next date on or before today (IST)
  if (isTodayReportingTlList) {
    joinClause = `
      INNER JOIN (
        SELECT customer_id, MAX(id) as latest_id
        FROM TL_followups
        GROUP BY customer_id
      ) tlf_latest ON c.customer_id = tlf_latest.customer_id
      INNER JOIN TL_followups tlf ON tlf.id = tlf_latest.latest_id
    `;
    const reportingThrough = mysqlUpperBoundIstDayEnd(todayIst) ?? `${todayIst} 23:59:59`;
    followupConditions.push(
      "tlf.next_followup_date IS NOT NULL AND tlf.next_followup_date <= ?",
    );
    followupParams.push(reportingThrough);
  }

  // Latest customers_followup row is exposed as cf (or tlf for today_reporting).
  if (next_follow_date) {
    if (isTodayReportingTlList) {
      followupConditions.push("DATE(tlf.next_followup_date) = ?");
      followupParams.push(next_follow_date);
    } else {
      customerConditions.push("DATE(cf.next_followup_date) = ?");
      customerParams.push(next_follow_date);
    }
  }

  if (tags) {
    const tagPattern = `%${tags}%`;
    if (isTodayReportingTlList) {
      followupConditions.push("tlf.multi_tag LIKE ?");
      followupParams.push(tagPattern);
    } else {
      customerConditions.push("cf.multi_tag LIKE ?");
      customerParams.push(tagPattern);
    }
  }

  if (tag_filter) {
    customerConditions.push("c.tags LIKE ?");
    customerParams.push(`%${tag_filter}%`);
  }

  // Notes language: any follow-up row with matching notes_language
  if (notes_language) {
    customerConditions.push(notesLanguageExistsSql("?"));
    customerParams.push(notes_language);
  }

  if (effectiveStatus) {
    customerConditions.push("c.status = ?");
    customerParams.push(effectiveStatus);
  }
  if (call_status && !isTodayReportingTlList) {
    customerConditions.push("UPPER(TRIM(COALESCE(cf.call_status, ''))) = UPPER(TRIM(?))");
    customerParams.push(String(call_status).trim());
  }
  if (stateFilter) {
    customerConditions.push("TRIM(c.state) = ?");
    customerParams.push(String(stateFilter).trim());
  }
  if (stage) {
    customerConditions.push("c.stage = ?");
    customerParams.push(stage);
  }
  if (product) {
    customerConditions.push("c.products_interest = ?");
    customerParams.push(product);
  }
  if (lead_campaign) {
    customerConditions.push("TRIM(c.lead_campaign) = ?");
    customerParams.push(String(lead_campaign).trim());
  }
  if (lead_source && isSalesCumBackoffice) {
    customerConditions.push("c.lead_source = ?");
    customerParams.push(lead_source);
  }

  if (search && String(search).trim()) {
    const trimmedSearch = String(search).trim();
    const term = `%${trimmedSearch}%`;
    // Match everything visible in the table (including state, stage, lead_campaign, call_status, and follow-up multi_tag)
    customerConditions.push(
      `(CAST(c.customer_id AS CHAR) LIKE ? OR c.first_name LIKE ? OR c.last_name LIKE ? OR c.email LIKE ? OR c.phone LIKE ? OR c.address LIKE ? OR c.company LIKE ? OR c.lead_source LIKE ? OR c.lead_campaign LIKE ? OR c.status LIKE ? OR c.state LIKE ? OR c.stage LIKE ? OR c.products_interest LIKE ? OR c.tags LIKE ? OR c.notes LIKE ? OR c.date_created LIKE ? ${
        isTodayReportingTlList ? "OR tlf.multi_tag LIKE ?" : "OR cf.multi_tag LIKE ? OR cf.call_status LIKE ?"
      })`
    );
    customerParams.push(
      term, term, term, term, term, term, term, term, term,
      term, term, term, term, term, term, term, term
    );
    if (!isTodayReportingTlList) {
      customerParams.push(term);
    }
  }

  if (date_from && date_to) {
    const createdBounds = mysqlBoundsForIstDateRange(date_from, date_to);
    if (createdBounds) {
      customerConditions.push("c.date_created >= ? AND c.date_created <= ?");
      customerParams.push(createdBounds.start, createdBounds.end);
    }
  } else if (date_from) {
    const createdBounds = mysqlBoundsForIstDateRange(date_from, date_from);
    if (createdBounds) {
      customerConditions.push("c.date_created >= ?");
      customerParams.push(createdBounds.start);
    }
  } else if (date_to) {
    const createdBounds = mysqlBoundsForIstDateRange(date_to, date_to);
    if (createdBounds) {
      customerConditions.push("c.date_created <= ?");
      customerParams.push(createdBounds.end);
    }
  }

  if (reporting_date_from && reporting_date_to) {
    const reportingTable = isTodayReportingTlList ? "tlf" : "tl_report";
    customerConditions.push(`DATE(${reportingTable}.next_followup_date) BETWEEN ? AND ?`);
    customerParams.push(reporting_date_from, reporting_date_to);
  }

  if (followed_date) {
    appendLatestFollowedDateIstFilter({
      conditions: customerConditions,
      params: customerParams,
      followedDateYmd: followed_date,
    });
  }

  // Combine all WHERE clauses
  let allWhereConditions = [...customerConditions];
  if (followupConditions.length > 0) {
    allWhereConditions.push(...followupConditions);
  }
  let whereClauseString = allWhereConditions.length > 0 
    ? allWhereConditions.join(" AND ") 
    : "1=1"; // Default to always true if no conditions

  // Construct final SQL query
  let sql = `
    SELECT
      c.customer_id,
      c.first_name,
      c.email,
      c.phone,
      c.status,
      c.state,
      c.stage,
      c.notes,
      c.date_created,
      c.lead_source,
      c.lead_campaign,
      c.products_interest,
      COALESCE(c.tags, '') AS tags,
      COALESCE(${isTodayReportingTlList ? "tlf.multi_tag" : "cf.multi_tag"}, '') AS multi_tag,
      ${isTodayReportingTlList ? "''" : "COALESCE(cf.call_status, '')"} AS call_status,
      ${isTodayReportingTlList ? "tlf.next_followup_date" : "cf.next_followup_date"} AS next_follow_date,
      ${isTodayReportingTlList ? "tlf.notes" : "cf.notes"} AS latest_followup_notes,
      COALESCE(${isTodayReportingTlList ? "tlf" : "tl_report"}.next_followup_date, '') AS reporting_date,
      ${latestFollowedDateSelectSql}
    FROM customers c
    ${isTodayReportingTlList ? "" : `
    LEFT JOIN (
      SELECT 
        customer_id,
        multi_tag,
        call_status,
        followed_date,
        next_followup_date,
        notes,
        ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY time_stamp DESC) AS rn
      FROM customers_followup
    ) cf ON c.customer_id = cf.customer_id AND cf.rn = 1
    `}
    LEFT JOIN (
      SELECT 
        customer_id,
        next_followup_date,
        ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY id DESC) AS rn
      FROM TL_followups
    ) tl_report ON c.customer_id = tl_report.customer_id AND tl_report.rn = 1
    ${joinClause}
    WHERE ${whereClauseString}
  `;

  let orderBy = "c.date_created DESC"; // default
  if (sort === "oldest") {
    orderBy = "c.date_created ASC";
  } else if (sort === "first_name") {
    orderBy = "c.first_name ASC";
  }

  // Combine all parameters for the execute function
  const allParams = [...customerParams, ...followupParams];

  try {
    // Get total count for pagination
    let countSql = `
      SELECT COUNT(*) as total
      FROM customers c
      ${isTodayReportingTlList ? "" : `
      LEFT JOIN (
        SELECT 
          customer_id,
          multi_tag,
          call_status,
          followed_date,
          next_followup_date,
          notes,
          ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY time_stamp DESC) AS rn
        FROM customers_followup
      ) cf ON c.customer_id = cf.customer_id AND cf.rn = 1
      `}
      LEFT JOIN (
        SELECT 
          customer_id,
          next_followup_date,
          ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY id DESC) AS rn
        FROM TL_followups
      ) tl_report ON c.customer_id = tl_report.customer_id AND tl_report.rn = 1
      ${joinClause}
      WHERE ${whereClauseString}
    `;

    // Summary card counts (scoped to user ownership, independent of active card filter)
    const cardWhereClause =
      baseOwnerConditions.length > 0 ? baseOwnerConditions.join(" AND ") : "1=1";
    const cardCountsSql = `
      SELECT
        SUM(
          CASE
            WHEN COALESCE(cf.followed_date, c.date_created) < DATE_SUB(NOW(), INTERVAL 15 DAY)
              AND UPPER(TRIM(COALESCE(c.status, ''))) NOT IN ('DENIED', 'INVALID', 'DISQUALIFIED')
            THEN 1 ELSE 0
          END
        ) AS notFollowed15d,
        SUM(
          CASE
            WHEN cf.next_followup_date IS NOT NULL
              AND cf.next_followup_date < NOW()
              AND UPPER(TRIM(COALESCE(c.status, ''))) NOT IN ('DENIED', 'INVALID', 'DISQUALIFIED')
              AND UPPER(TRIM(COALESCE(c.stage, ''))) NOT IN ('WON (ORDER RECEIVED)', 'LOST', 'DISQUALIFIED / INVALID LEAD')
            THEN 1 ELSE 0
          END
        ) AS overdueFollowup
      FROM customers c
      LEFT JOIN (
        SELECT
          customer_id,
          followed_date,
          next_followup_date,
          ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY time_stamp DESC) AS rn
        FROM customers_followup
      ) cf ON c.customer_id = cf.customer_id AND cf.rn = 1
      WHERE ${cardWhereClause}
    `;

    sql += ` ORDER BY ${orderBy} LIMIT ? OFFSET ?`;
    const paginatedParams = [...allParams, pageSize, offset];

    const stateWhere =
      baseOwnerConditions.length > 0
        ? `${baseOwnerConditions.join(" AND ")} AND c.state IS NOT NULL AND TRIM(c.state) != ''`
        : "c.state IS NOT NULL AND TRIM(c.state) != ''";

    const campaignWhere =
      baseOwnerConditions.length > 0
        ? `${baseOwnerConditions.join(" AND ")} AND c.lead_campaign IS NOT NULL AND TRIM(c.lead_campaign) != ''`
        : "c.lead_campaign IS NOT NULL AND TRIM(c.lead_campaign) != ''";

    const [[countResult], [rows], [cardCountRows], [stateRows], [campaignRows]] = await Promise.all([
      conn.execute(countSql, allParams),
      conn.execute(sql, paginatedParams),
      conn.execute(cardCountsSql, baseOwnerParams),
      conn.execute(
        `SELECT DISTINCT TRIM(c.state) AS st FROM customers c WHERE ${stateWhere} ORDER BY st ASC`,
        baseOwnerParams
      ),
      conn.execute(
        `SELECT DISTINCT TRIM(c.lead_campaign) AS lc FROM customers c WHERE ${campaignWhere} ORDER BY lc ASC`,
        baseOwnerParams
      ),
    ]);

    const states = (stateRows || []).map((r) => r.st).filter(Boolean);
    const campaigns = (campaignRows || []).map((r) => r.lc).filter(Boolean);

    totalRecords = countResult[0].total;
    totalPages = Math.ceil(totalRecords / pageSize);
    const cardCounts = {
      notFollowed15d: Number(cardCountRows?.[0]?.notFollowed15d || 0),
      overdueFollowup: Number(cardCountRows?.[0]?.overdueFollowup || 0),
    };

    // Fetch lead sources for Sales cum Backoffice filter
    let leadSources = [];
    if (isSalesCumBackoffice) {
      const [sourceRows] = await conn.execute(
        `SELECT DISTINCT lead_source FROM customers
         WHERE lead_source IS NOT NULL AND TRIM(lead_source) != ''
         ORDER BY lead_source`,
      );
      leadSources = sourceRows.map((r) => r.lead_source);
    }

    // Fetch employees for employee filter (only for roles that can see it)
    let employees = [];
    if (userRole === "ADMIN" || userRole === "SUPERADMIN" || userRole === "TEAM LEADER" || userRole === "EA") {
      const [employeeRows] = await conn.execute(
        `SELECT DISTINCT lead_source FROM customers WHERE lead_source IS NOT NULL ORDER BY lead_source`
      );
      employees = employeeRows.map((r) => r.lead_source);
    }

    return (
      <div className="font-plus-jakarta w-full p-1 sm:p-2 text-slate-800">
        <h1 className="sr-only">
          {filter === "very_good_followup_today"
            ? "Very Good Customers (Today's Follow-up)"
            : isNotFollowed15d
              ? "Customers (Not Followed Up > 15 Days)"
              : isOverdueFollowup
                ? "Customers (Overdue Follow-ups)"
                : "Customers"}
        </h1>
        <CustomerTable
          rows={rows}
          searchParams={searchParamsResolved}
          currentPage={currentPage}
          totalPages={totalPages}
          totalRecords={totalRecords}
          pageSize={pageSize}
          userRole={userRole}
          employees={employees}
          leadSources={leadSources}
          states={states}
          campaigns={campaigns}
          isSalesCumBackoffice={isSalesCumBackoffice}
          cardCounts={cardCounts}
        />
      </div>
    );
  } catch (error) {
    console.error("Database query error:", error.message);

    return (
      <div className="p-6 text-red-600 font-semibold">
        ❌ Error fetching customers: {error.message}
      </div>
    );
  }
}
