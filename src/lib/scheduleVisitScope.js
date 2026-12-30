import { mustScopeGemL1CustomersToAssignee, normalizeRoleKey } from "@/lib/roleKeyUtils";
import { buildGemCustomerScopeWhere, getScopedUsername } from "@/lib/dataScope";
import { isGemRole } from "@/lib/isGemRole";
import { sqlServiceSupportCustomerScope } from "@/lib/serviceSupportTeamScope";

export function isScheduleVisitSuperAdmin(role) {
  return normalizeRoleKey(role) === "SUPERADMIN";
}

/** Schedule Visit on customer profile — Sales, Superadmin, Service dashboards only. */
export function canShowScheduleVisitOnCustomerProfile(role) {
  const k = normalizeRoleKey(role);
  if (k === "SUPERADMIN") return true;
  if (k.includes("SALES")) return true;
  if (k.includes("SERVICE")) return true;
  return false;
}

function buildCustomerOwnershipSql({ role, username }) {
  const roleKey = normalizeRoleKey(role);

  if (roleKey === "SERVICE SUPPORT") {
    return { sql: sqlServiceSupportCustomerScope(), params: [] };
  }

  const u = String(username ?? "").trim();
  if (!u) {
    return { sql: "1=0", params: [] };
  }

  if (isGemRole(role)) {
    const gemScope = buildGemCustomerScopeWhere({ username: u });
    return { sql: gemScope.sql, params: gemScope.params };
  }

  return {
    sql: "(lead_source = ? OR sales_representative = ? OR assigned_to = ?)",
    params: [u, u, u],
  };
}

/**
 * Visibility for schedule_visit list/count.
 * SUPERADMIN → all. Others → own customers OR visits created/assigned to self or reportees.
 */
export function buildScheduleVisitVisibilityWhere({ role, username, reportees = [] }) {
  if (isScheduleVisitSuperAdmin(role)) {
    return { whereClause: "", params: [], join: "" };
  }

  const u = String(username ?? "").trim();
  if (!u) {
    return { whereClause: "AND 1=0", params: [], join: "" };
  }

  // Exact SALES role: strictly only their own visits
  if (normalizeRoleKey(role) === "SALES") {
    return {
      whereClause: `AND (
        LOWER(TRIM(COALESCE(schedule_visit.created_by, ''))) = LOWER(?)
        OR LOWER(TRIM(COALESCE(schedule_visit.assigned_to, ''))) = LOWER(?)
        OR LOWER(TRIM(COALESCE(schedule_visit.visited_by, ''))) = LOWER(?)
      )`,
      params: [u, u, u],
      join: "",
    };
  }

  const visibleUsers = [...new Set([u, ...reportees.filter(Boolean)])];
  const placeholders = visibleUsers.map(() => "?").join(",");
  const ownership = buildCustomerOwnershipSql({ role, username });

  const whereClause = `AND (
    schedule_visit.created_by IN (${placeholders})
    OR schedule_visit.assigned_to IN (${placeholders})
    OR schedule_visit.customer_id IN (
      SELECT customer_id FROM customers WHERE ${ownership.sql}
    )
  )`;

  return {
    whereClause,
    params: [...visibleUsers, ...visibleUsers, ...ownership.params],
    join: "",
  };
}

/**
 * Ownership WHERE fragment on customers table (no alias) — for customer search.
 */
export function buildCustomerOwnershipWhere({ role, username }) {
  if (isScheduleVisitSuperAdmin(role)) {
    return { whereClause: "", params: [] };
  }

  const ownership = buildCustomerOwnershipSql({ role, username });
  if (ownership.sql === "1=0") {
    return { whereClause: "AND 1=0", params: [] };
  }

  return {
    whereClause: `AND ${ownership.sql}`,
    params: ownership.params,
  };
}

export { mustScopeGemL1CustomersToAssignee as mustScopeCustomersToGemAssignee } from "@/lib/roleKeyUtils";

export async function userOwnsCustomer(conn, customerId, payload) {
  if (isScheduleVisitSuperAdmin(payload?.role)) return true;

  const username = getScopedUsername(payload);
  const ownership = buildCustomerOwnershipWhere({
    role: payload?.role ?? payload?.userRole,
    username,
  });

  const [rows] = await conn.execute(
    `SELECT customer_id FROM customers WHERE customer_id = ? ${ownership.whereClause} LIMIT 1`,
    [customerId, ...ownership.params]
  );

  return rows.length > 0;
}

/** GEM / GEM Portal: CRM customer must be assigned to the current user. */
export async function ensureGemAssignableCrmCustomer(conn, customerId, payload) {
  const role = payload?.role ?? payload?.userRole;
  if (!mustScopeGemL1CustomersToAssignee(role)) {
    return { ok: true };
  }
  const id = parseInt(String(customerId ?? "").trim(), 10);
  if (!id || Number.isNaN(id)) {
    return { ok: false, status: 400, error: "Invalid customer_id" };
  }
  const owns = await userOwnsCustomer(conn, id, payload);
  if (!owns) {
    return {
      ok: false,
      status: 403,
      error: "This customer is not assigned to your GEM account.",
    };
  }
  return { ok: true };
}
