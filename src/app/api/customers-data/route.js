// app/api/customers-data/route.js
import { getDbConnection } from "@/lib/db";
import { NextResponse } from "next/server";
import { getSessionPayload } from "@/lib/auth";
import {
  buildGemCustomerScopeWhere,
  buildOwnershipWhere,
  canViewAllCustomers,
  getScopedUsername,
} from "@/lib/dataScope";
import { normalizeRoleKey } from "@/lib/roleKeyUtils";
import { isGemRole } from "@/lib/isGemRole";
import {
  isServiceSupportRole,
  sqlServiceSupportCustomerScope,
  SQL_ACTIVE_SERVICE_SUPPORT_USERNAMES,
} from "@/lib/serviceSupportTeamScope";
import {
  attachHeaderFollowupFields,
  dedupeCustomersByPhoneForSearch,
  latestEmployeeFollowupsByCustomerIds,
  latestTlFollowupsByCustomerIds,
} from "@/lib/customerHeaderSearchFollowup";

export async function GET(req) {
  const conn = await getDbConnection();

  try {
    const payload = await getSessionPayload();
    if (!payload) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const role = String(payload.role || payload.userRole || "");
    const username = getScopedUsername(payload);

    const { searchParams } = new URL(req.url);
    const mode = searchParams.get("mode") || "table";
    const globalSearch = searchParams.get("global") === "1";

    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const leadCampaign = searchParams.get("leadCampaign");
    const status = searchParams.get("status");
    const employeeName = searchParams.get("employeeName");
    const stage = searchParams.get("stage");
    const contactedTimeFilter = searchParams.get("contactedTimeFilter");
    const page = Math.max(parseInt(searchParams.get("page") || "1", 10), 1);
    const pageSizeRaw = parseInt(searchParams.get("pageSize") || "50", 10);
    const pageSize = Math.min(Math.max(pageSizeRaw || 50, 10), 200);

    const [employeeRows] = await conn.execute(
      `SELECT username FROM rep_list where status = 1 `
    );
    let employees = employeeRows.map((row) => row.username);

    // Employee filter dropdown:
    // Privileged roles can filter by any rep; everyone else should only see themselves.
    if (!canViewAllCustomers(role)) {
      if (isServiceSupportRole(role)) {
        const [ssRows] = await conn.execute(SQL_ACTIVE_SERVICE_SUPPORT_USERNAMES);
        employees = ssRows.map((row) => row.username).filter(Boolean);
      } else {
        employees = username ? [username] : [];
      }
    }

    let hasServiceLeadSourceColumn = false;
    try {
      const [serviceLeadColRows] = await conn.execute(
        "SHOW COLUMNS FROM customers LIKE 'service_lead_source'",
      );
      hasServiceLeadSourceColumn = serviceLeadColRows.length > 0;
    } catch {
      hasServiceLeadSourceColumn = false;
    }

    let whereClause = " WHERE 1=1";
    const params = [];

    if (startDate && endDate) {
      const startDateTime = `${startDate} 00:00:00`;
      const endDateTime = `${endDate} 23:59:59`;

      whereClause += " AND date_created BETWEEN ? AND ?";
      params.push(startDateTime, endDateTime);
    }

    if (leadCampaign && leadCampaign !== "all") {
      whereClause += " AND lead_campaign = ?";
      params.push(leadCampaign);
    }
    if (status && status !== "all") {
      whereClause += " AND status = ?";
      params.push(status);
    }
    if (stage && stage !== "all") {
      whereClause += " AND stage = ?";
      params.push(stage);
    }

    // Data visibility:
    // Privileged roles (incl. SALES CUM BACKOFFICE) → all rows incl. Denied
    // SERVICE SUPPORT (incl. header search global=1) → service_lead_source team pool + team follow-ups
    // GEM → own customers (lead_source, gem_lead_source, assignment, follow-up)
    // everyone else → only rows assigned/owned by them (or deny if username missing)
    if (!canViewAllCustomers(role)) {
      const normalizedRole = normalizeRoleKey(role);

      if (normalizedRole === "SERVICE SUPPORT") {
        whereClause += ` AND ${sqlServiceSupportCustomerScope()}`;
      } else if (isGemRole(role)) {
        const gemScope = buildGemCustomerScopeWhere({ username });
        whereClause += ` AND ${gemScope.sql}`;
        params.push(...gemScope.params);
      } else {
        const ownership = buildOwnershipWhere({
          role,
          username,
          columns: ["lead_source", "sales_representative", "assigned_to"],
        });
        if (ownership.sql) {
          whereClause += ` AND ${ownership.sql}`;
          params.push(...ownership.params);
        }
      }
    }

    // Optional employee filter (only within already-visible rows)
    if (employeeName && employeeName !== "all") {
      whereClause += " AND (lead_source = ? OR sales_representative = ? OR assigned_to = ?)";
      params.push(employeeName, employeeName, employeeName);
    }

    
    // search functionality (ID, phone, name, email, GSTIN - matches All Clients)
    const search = searchParams.get("search");
    const isExactSalesRole = normalizeRoleKey(role) === "SALES";

    if (search && search.trim()) {
      const like = `%${search.trim()}%`;
      const assignmentSearchColumn =
        globalSearch && isServiceSupportRole(role) && hasServiceLeadSourceColumn
          ? "service_lead_source"
          : "lead_source";

      if (isExactSalesRole && !globalSearch) {
        whereClause += `
    AND (
      first_name LIKE ?
      OR last_name LIKE ?
      OR company LIKE ?
      OR email LIKE ?
      OR CAST(phone AS CHAR) LIKE ?
      OR CAST(customer_id AS CHAR) LIKE ?
      OR ${assignmentSearchColumn} LIKE ?
      OR sales_representative LIKE ?
      OR assigned_to LIKE ?
      OR gstin LIKE ?
      OR products_interest LIKE ?
      OR state LIKE ?
      OR tags LIKE ?
      OR lead_campaign LIKE ?
      OR status LIKE ?
      OR CAST(date_created AS CHAR) LIKE ?
    )
  `;
        params.push(
          like, like, like, like, like, like, like, like,
          like, like, like, like, like, like, like, like
        );
      } else {
        whereClause += `
    AND (
      first_name LIKE ?
      OR last_name LIKE ?
      OR company LIKE ?
      OR email LIKE ?
      OR CAST(phone AS CHAR) LIKE ?
      OR CAST(customer_id AS CHAR) LIKE ?
      OR ${assignmentSearchColumn} LIKE ?
      OR sales_representative LIKE ?
      OR assigned_to LIKE ?
      OR gstin LIKE ?
    )
  `;
        params.push(like, like, like, like, like, like, like, like, like, like);
      }
    }

    const cardFilter = isExactSalesRole
      ? String(searchParams.get("cardFilter") || "").trim().toLowerCase()
      : "";
    const tagOutcome = isExactSalesRole
      ? String(searchParams.get("tagOutcome") || "").trim().toLowerCase()
      : "";
    const callStatusFilter = isExactSalesRole
      ? String(searchParams.get("callStatus") || "").trim()
      : "";
    const hasCallStatusFilter = Boolean(
      callStatusFilter && callStatusFilter.toLowerCase() !== "all"
    );
    const tagFilter = isExactSalesRole
      ? String(searchParams.get("tagFilter") || "").trim()
      : "";
    const hasTagFilter = Boolean(
      tagFilter && tagFilter.toLowerCase() !== "all"
    );
    const includeCallStatus =
      isExactSalesRole && searchParams.get("includeCallStatus") === "1";

    const targetReassignUser =
      employeeName && employeeName !== "all"
        ? String(employeeName).trim()
        : !canViewAllCustomers(role) && username
          ? String(username).trim()
          : "";

    const buildCfLatestJoin = (alias, withCallStatus = false) =>
      " LEFT JOIN (" +
      `SELECT cf.customer_id AS cf_customer_id, cf.multi_tag AS cf_multi_tag${
        withCallStatus ? ", cf.call_status AS cf_call_status" : ""
      }, ` +
      "ROW_NUMBER() OVER (PARTITION BY cf.customer_id ORDER BY cf.time_stamp DESC, cf.s_no DESC) AS rn " +
      "FROM customers_followup cf" +
      `) cf_latest ON cf_latest.cf_customer_id = ${alias}.customer_id AND cf_latest.rn = 1`;

    const buildOrderProcessJoin = (alias) =>
      " LEFT JOIN (" +
      "SELECT DISTINCT cid AS op_cid FROM (" +
      "SELECT customer_id AS cid FROM neworder " +
      "WHERE customer_id IS NOT NULL AND customer_id > 0 " +
      "AND COALESCE(is_cancelled, 0) = 0 " +
      "AND (approval_status IS NULL OR approval_status <> 'rejected') " +
      "UNION " +
      "SELECT qr.customer_id AS cid FROM neworder no " +
      "INNER JOIN quotations_records qr ON no.quote_number = qr.quote_number " +
      "WHERE qr.customer_id IS NOT NULL AND qr.customer_id > 0 " +
      "AND COALESCE(no.is_cancelled, 0) = 0 " +
      "AND (no.approval_status IS NULL OR no.approval_status <> 'rejected')" +
      ") op_u" +
      `) op_orders ON op_orders.op_cid = ${alias}.customer_id`;

    const buildReceivedOrderTagCond = (alias) => {
      const expr = `LOWER(CONCAT_WS(',', COALESCE(${alias}.tags, ''), COALESCE(cf_latest.cf_multi_tag, '')))`;
      return `(${expr} LIKE '%order%receiv%' OR ${expr} LIKE '%order%reciev%' OR ${expr} LIKE '%receiv%order%' OR ${expr} LIKE '%reciev%order%')`;
    };

    const buildCancelOrderTagCond = (alias) => {
      const expr = `LOWER(CONCAT_WS(',', COALESCE(${alias}.tags, ''), COALESCE(cf_latest.cf_multi_tag, '')))`;
      return `${expr} LIKE '%cancel%order%'`;
    };

    const buildOutcomeCond = (outcome, alias) => {
      if (outcome === "won") {
        return "op_orders.op_cid IS NOT NULL";
      }
      if (outcome === "lost") {
        return `(op_orders.op_cid IS NULL AND (${buildCancelOrderTagCond(alias)} OR ${buildReceivedOrderTagCond(alias)}))`;
      }
      return "";
    };

    const buildTagFilterSql = (rawTag, alias) => {
      const low = String(rawTag || "").trim().toLowerCase();
      if (!low || low === "all") return { sql: "", params: [] };
      if (
        low === "received order" ||
        low === "order received" ||
        low === "order-received" ||
        low === "order-recieved"
      ) {
        return { sql: buildReceivedOrderTagCond(alias), params: [] };
      }
      if (low === "cancel order" || low === "cancel-order") {
        return { sql: buildCancelOrderTagCond(alias), params: [] };
      }
      const expr = `LOWER(CONCAT_WS(',', COALESCE(${alias}.tags, ''), COALESCE(cf_latest.cf_multi_tag, '')))`;
      return { sql: `${expr} LIKE LOWER(?)`, params: [`%${rawTag.trim()}%`] };
    };

    if (mode === "charts") {
      const useTagWonLost =
        searchParams.get("tagWonLost") === "1" && isExactSalesRole;

      const chartNeedsCfJoin =
        useTagWonLost || hasCallStatusFilter || hasTagFilter;
      const cfLatestJoin = chartNeedsCfJoin
        ? buildCfLatestJoin("customers", hasCallStatusFilter)
        : "";
      const chartFilterJoin =
        hasCallStatusFilter || hasTagFilter ? cfLatestJoin : "";
      let chartWhereClause = whereClause;
      const chartParams = [...params];
      if (hasCallStatusFilter) {
        chartWhereClause +=
          " AND UPPER(TRIM(COALESCE(cf_latest.cf_call_status, ''))) = UPPER(TRIM(?))";
        chartParams.push(callStatusFilter);
      }
      if (hasTagFilter) {
        const tf = buildTagFilterSql(tagFilter, "customers");
        if (tf.sql) {
          chartWhereClause += ` AND ${tf.sql}`;
          chartParams.push(...tf.params);
        }
      }

      const chartOpJoin = useTagWonLost
        ? buildOrderProcessJoin("customers")
        : "";
      const wonCond = useTagWonLost
        ? buildOutcomeCond("won", "customers")
        : "stage = 'Won (Order Received)'";
      const lostCond = useTagWonLost
        ? buildOutcomeCond("lost", "customers")
        : "stage = 'Lost'";

      const statusSql =
        "SELECT status, COUNT(*) as count FROM customers" +
        chartFilterJoin +
        chartWhereClause +
        " GROUP BY status";
      const campaignSql =
        "SELECT lead_campaign as campaign, COUNT(*) as count, " +
        `SUM(CASE WHEN ${wonCond} THEN 1 ELSE 0 END) as won, ` +
        `SUM(CASE WHEN ${lostCond} THEN 1 ELSE 0 END) as lost ` +
        "FROM customers" +
        cfLatestJoin +
        chartOpJoin +
        chartWhereClause +
        " GROUP BY lead_campaign";
      const stageSql =
        "SELECT stage, COUNT(*) as count FROM customers" +
        chartFilterJoin +
        chartWhereClause +
        " GROUP BY stage";

      const reassignSql =
        "SELECT COUNT(*) as count, " +
        `SUM(CASE WHEN ${wonCond} THEN 1 ELSE 0 END) as won, ` +
        `SUM(CASE WHEN ${lostCond} THEN 1 ELSE 0 END) as lost ` +
        "FROM customers" +
        cfLatestJoin +
        chartOpJoin +
        chartWhereClause +
        " AND customer_id IN (SELECT customer_id FROM bulk_lead_reassign_history WHERE lead_type = 'sales'" +
        (targetReassignUser
          ? " AND LOWER(TRIM(COALESCE(assigned_to, ''))) = LOWER(?)"
          : "") +
        ")";
      const reassignParams = targetReassignUser
        ? [...chartParams, targetReassignUser]
        : [...chartParams];

      const tagRowsPromise = useTagWonLost
        ? conn
            .execute(
              "SELECT COALESCE(tags, '') AS tags, COALESCE(cf_latest.cf_multi_tag, '') AS multi_tag " +
                "FROM customers" +
                cfLatestJoin +
                chartWhereClause,
              chartParams
            )
            .catch(() => [[]])
        : Promise.resolve([[]]);

      const [
        [statusRows],
        [campaignRows],
        [stageRows],
        [reassignRows],
        [rawTagRows],
      ] = await Promise.all([
        conn.execute(statusSql, chartParams),
        conn.execute(campaignSql, chartParams),
        conn.execute(stageSql, chartParams),
        conn
          .execute(reassignSql, reassignParams)
          .catch(() => [[{ count: 0, won: 0, lost: 0 }]]),
        tagRowsPromise,
      ]);

      let tagStats = [];
      if (useTagWonLost && Array.isArray(rawTagRows) && rawTagRows.length > 0) {
        const normalizeTagLabel = (raw) => {
          const s = String(raw || "").trim();
          if (!s) return "";
          const k = s.toLowerCase();
          if (k === "n/a" || k === "na" || k === "clear" || k === "-") return "";
          if (
            k.includes("order received") ||
            k.includes("received order") ||
            k.includes("order-receiv") ||
            k.includes("order-reciev") ||
            k.includes("order recieved") ||
            k.includes("recieved order")
          ) {
            return "Received Order";
          }
          if (k.includes("cancel order") || k.includes("cancel-order")) {
            return "Cancel Order";
          }
          if (k === "running orders" || k === "running order") {
            return "Running Order";
          }
          if (k === "repeat order") return "Repeat Order";
          if (k === "strong followup" || k === "strong follow-up") {
            return "Strong Follow-Up";
          }
          return s;
        };
        const countsMap = new Map();
        for (const row of rawTagRows) {
          const seen = new Set();
          const combined = `${row.tags || ""},${row.multi_tag || ""}`;
          for (const part of combined.split(",")) {
            const label = normalizeTagLabel(part);
            if (!label || seen.has(label)) continue;
            seen.add(label);
            countsMap.set(label, (countsMap.get(label) || 0) + 1);
          }
        }
        tagStats = [...countsMap.entries()]
          .map(([tag, count]) => ({ tag, count }))
          .sort((a, b) => b.count - a.count);
      }

      return NextResponse.json({
        employees,
        statusStats: statusRows,
        campaignStats: campaignRows,
        stageStats: stageRows,
        tagStats,
        reassignedCount: Number(reassignRows?.[0]?.count || 0),
        reassignedWon: Number(reassignRows?.[0]?.won || 0),
        reassignedLost: Number(reassignRows?.[0]?.lost || 0),
      });
    }

    let tableWhereClause = whereClause;
    const tableParams = [...params];
    const needsTagJoin =
      isExactSalesRole &&
      (hasCallStatusFilter || hasTagFilter || tagOutcome === "lost");
    const needsOpJoin =
      isExactSalesRole && (tagOutcome === "won" || tagOutcome === "lost");
    const tableCfJoin = needsTagJoin
      ? buildCfLatestJoin("c", hasCallStatusFilter)
      : "";
    const tableOpJoin = needsOpJoin ? buildOrderProcessJoin("c") : "";
    const callStatusSelect = isExactSalesRole
      ? hasCallStatusFilter
        ? "COALESCE(cf_latest.cf_call_status, '') AS call_status,"
        : includeCallStatus
          ? "COALESCE((SELECT cf_cs.call_status FROM customers_followup cf_cs WHERE cf_cs.customer_id = c.customer_id ORDER BY cf_cs.time_stamp DESC, cf_cs.s_no DESC LIMIT 1), '') AS call_status,"
          : ""
      : "";
    const extraSalesColsSelect = isExactSalesRole
      ? tableCfJoin
        ? "c.products_interest, COALESCE(c.tags, '') AS tags, COALESCE(cf_latest.cf_multi_tag, '') AS multi_tag,"
        : "c.products_interest, COALESCE(c.tags, '') AS tags, COALESCE((SELECT cf_mt.multi_tag FROM customers_followup cf_mt WHERE cf_mt.customer_id = c.customer_id ORDER BY cf_mt.time_stamp DESC, cf_mt.s_no DESC LIMIT 1), '') AS multi_tag,"
      : "";

    if (isExactSalesRole) {
      if (hasCallStatusFilter) {
        tableWhereClause +=
          " AND UPPER(TRIM(COALESCE(cf_latest.cf_call_status, ''))) = UPPER(TRIM(?))";
        tableParams.push(callStatusFilter);
      }

      if (hasTagFilter) {
        const tf = buildTagFilterSql(tagFilter, "c");
        if (tf.sql) {
          tableWhereClause += ` AND ${tf.sql}`;
          tableParams.push(...tf.params);
        }
      }

      if (cardFilter === "india_mart") {
        tableWhereClause +=
          " AND LOWER(TRIM(COALESCE(c.lead_campaign, ''))) = 'india_mart'";
      } else if (cardFilter === "manager_assigned") {
        tableWhereClause +=
          " AND LOWER(TRIM(COALESCE(c.lead_campaign, ''))) = 'manager_assigned'";
      } else if (cardFilter === "marketing") {
        tableWhereClause +=
          " AND LOWER(TRIM(COALESCE(c.lead_campaign, ''))) IN ('social_media', 'google_ads', 'website_visit')";
      } else if (cardFilter === "reassigned") {
        tableWhereClause +=
          " AND c.customer_id IN (SELECT customer_id FROM bulk_lead_reassign_history WHERE lead_type = 'sales'" +
          (targetReassignUser
            ? " AND LOWER(TRIM(COALESCE(assigned_to, ''))) = LOWER(?)"
            : "") +
          ")";
        if (targetReassignUser) tableParams.push(targetReassignUser);
      }

      const outcomeCond = buildOutcomeCond(tagOutcome, "c");
      if (outcomeCond) {
        tableWhereClause += ` AND ${outcomeCond}`;
      }
    }

    const countSql =
      "SELECT COUNT(*) as total FROM customers c" +
      tableCfJoin +
      tableOpJoin +
      tableWhereClause;
    const [countRows] = await conn.execute(countSql, tableParams);
    const total = countRows[0]?.total || 0;
    const totalPages =
      total === 0 ? 1 : Math.max(Math.ceil(total / pageSize), 1);
    const currentPage = Math.min(page, totalPages);
    const offset = (currentPage - 1) * pageSize;

    const serviceLeadSourceColumn = hasServiceLeadSourceColumn
      ? "c.service_lead_source,"
      : "";
    
    let orderByClause = " ORDER BY c.date_created DESC";
    const orderByParams = [];
    if (globalSearch && search && search.trim()) {
      const term = search.trim();
      if (/^\d{5,9}$/.test(term)) {
        const id = parseInt(term, 10);
        if (!Number.isNaN(id)) {
          orderByClause =
            " ORDER BY CASE WHEN c.customer_id = ? THEN 0 ELSE 1 END, c.date_created DESC";
          orderByParams.push(id);
        }
      } else if (/^\d{10}$/.test(term)) {
        orderByClause =
          " ORDER BY CASE WHEN RIGHT(REPLACE(REPLACE(REPLACE(CAST(c.phone AS CHAR), ' ', ''), '-', ''), '+91', ''), 10) = ? THEN 0 ELSE 1 END, c.date_created DESC";
        orderByParams.push(term);
      }
    }

    const dataSql =
      "SELECT c.customer_id, c.date_created, c.lead_campaign, c.first_name, c.last_name, c.company, c.phone, c.email, c.status, " + callStatusSelect + extraSalesColsSelect + " c.lead_source, c.address, c.state, " + serviceLeadSourceColumn + " c.stage, " +
      "(SELECT MIN(cf.followed_date) FROM customers_followup cf WHERE cf.customer_id = c.customer_id) as contacted_time, " +
      "(SELECT cf.next_followup_date FROM customers_followup cf WHERE cf.customer_id = c.customer_id AND cf.next_followup_date IS NOT NULL ORDER BY cf.followed_date ASC LIMIT 1) as next_followup_time, " +
      "(SELECT COUNT(*) FROM customers_followup cf WHERE cf.customer_id = c.customer_id) as followup_count " +
      "FROM customers c" +
      tableCfJoin +
      tableOpJoin +
      tableWhereClause +
      orderByClause +
      " LIMIT ? OFFSET ?";

    const dataParams = [...tableParams, ...orderByParams, pageSize, offset];
    const [customerRows] = await conn.execute(dataSql, dataParams);

    let rowsForResponse = customerRows;
    if (globalSearch && search?.trim() && customerRows.length > 0) {
      const ids = customerRows.map((c) => c.customer_id);
      const [empById, tlById] = await Promise.all([
        latestEmployeeFollowupsByCustomerIds(conn, ids),
        latestTlFollowupsByCustomerIds(conn, ids),
      ]);
      rowsForResponse = dedupeCustomersByPhoneForSearch(
        customerRows.map((c) => {
          const key = String(c.customer_id);
          return attachHeaderFollowupFields(
            c,
            tlById.get(key),
            empById.get(key),
          );
        }),
      );
    }

    // Apply contacted time filter in application layer
    let filteredCustomers = rowsForResponse;
    if (contactedTimeFilter && contactedTimeFilter !== "all") {
      const timeLimits = {
        "1min": 1,
        "2min": 2,
        "3min": 3,
        "4min": 4,
        "5min": 5,
        "10min": 10,
        "15min": 15,
        "20min": 20,
        "30min": 30,
        "1hour": 60,
        "2hour": 120,
        "3hour": 180,
        "4hour": 240,
        "5hour": 300
      };
      
      if (contactedTimeFilter === "morethan5hour") {
        filteredCustomers = customerRows.filter(customer => {
          if (!customer.contacted_time || !customer.next_followup_time) return false;
          const diffMs = new Date(customer.next_followup_time) - new Date(customer.contacted_time);
          const diffMinutes = Math.floor(diffMs / (1000 * 60));
          return diffMinutes > 300;
        });
      } else if (timeLimits[contactedTimeFilter]) {
        const maxMinutes = timeLimits[contactedTimeFilter];
        filteredCustomers = customerRows.filter(customer => {
          if (!customer.contacted_time || !customer.next_followup_time) return false;
          const diffMs = new Date(customer.next_followup_time) - new Date(customer.contacted_time);
          const diffMinutes = Math.floor(diffMs / (1000 * 60));
          return diffMinutes <= maxMinutes;
        });
      }
    }

    return NextResponse.json({
      customers: filteredCustomers,
      employees,
      total,
      totalPages,
      currentPage,
      pageSize,
    });
  } catch (error) {
    console.error("Database query error:", error);

    return NextResponse.json(
      { error: "Failed to fetch data" },
      { status: 500 }
    );
  }
}
