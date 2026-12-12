import { dbExecute } from "@/lib/db";
import { getSessionPayload } from "@/lib/auth";
import { normalizeRoleKey } from "@/lib/roleKeyUtils";

/** GEM Support pages + `/api/gem-crm/support/*` */
export function isGemSupportApiRole(role) {
  const key = normalizeRoleKey(role) || String(role || "").trim().toUpperCase();
  return (
    key === "SUPERADMIN" ||
    key === "DIRECTOR" ||
    key === "GEM" ||
    key === "GEM PORTAL"
  );
}

export async function assertGemSupportApiAccess() {
  const payload = await getSessionPayload();
  if (!payload) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }
  const role = payload.role ?? payload.userRole;
  if (!isGemSupportApiRole(role)) {
    return {
      ok: false,
      status: 403,
      error: "Forbidden — SUPERADMIN, Director, or GEM only",
    };
  }
  return { ok: true, payload, role };
}

export function isGemCrmRoleAllowed(role) {
  return isGemSupportApiRole(role);
}

export function isGemCrmAdmin(role) {
  return ["SUPERADMIN", "DIRECTOR"].includes(
    String(role || "").trim().toUpperCase()
  );
}

/** GEM Support submissions: only SUPERADMIN sees all bids. */
export function isGemSupportSuperAdmin(role) {
  const key = normalizeRoleKey(role) || String(role || "").trim().toUpperCase();
  if (key === "SUPERADMIN") return true;
  return key.replace(/\s/g, "") === "SUPERADMIN";
}

/**
 * Scope for GEM Support bid list/stats — non–super-admins only see bids assigned to them.
 * @returns {{ restrict: boolean, empId: number|null, noAccess: boolean }}
 */
export async function gemSupportBidScopeForPayload(payload) {
  const role = payload?.role ?? payload?.userRole;
  if (isGemSupportSuperAdmin(role)) {
    return { restrict: false, empId: null, noAccess: false };
  }
  const empId = await resolveGemCrmEmployeeId(payload);
  if (!empId) {
    return { restrict: true, empId: null, noAccess: true };
  }
  return { restrict: true, empId, noAccess: false };
}

/** SQL fragment + params to restrict bids alias `b` to one employee. */
export function appendGemSupportBidEmployeeFilter(conditions, params, scope, alias = "b") {
  if (!scope?.restrict) return;
  if (scope.noAccess) {
    conditions.push("1=0");
    return;
  }
  conditions.push(`${alias}.assigned_employee_id = ?`);
  params.push(scope.empId);
}

/** SQL fragment — L1 sales/direct rows use created_by (empty alias for unqualified column). */
export function appendGemSupportL1CreatedByFilter(conditions, params, scope, alias = "l") {
  if (!scope?.restrict) return;
  if (scope.noAccess) {
    conditions.push("1=0");
    return;
  }
  const col = alias ? `${alias}.created_by` : "created_by";
  conditions.push(`${col} = ?`);
  params.push(scope.empId);
}

/** Whether a GEM Support L1 row is visible under employee scope. */
export function gemSupportL1RowAllowed(row, scope) {
  if (!scope?.restrict) return true;
  if (scope.noAccess) return false;
  const owner = row?.created_by != null ? Number(row.created_by) : NaN;
  return Number.isFinite(owner) && owner === Number(scope.empId);
}

export async function resolveGemCrmEmployeeId(payload) {
  const direct = payload?.empId || payload?.id || null;
  if (direct) return direct;

  const username = String(payload?.username || "").trim();
  if (!username) return null;

  const empRows = await dbExecute(
    "SELECT empId FROM emplist WHERE LOWER(username) = LOWER(?) LIMIT 1",
    [username]
  );
  if (empRows?.[0]?.empId) return empRows[0].empId;

  const repRows = await dbExecute(
    "SELECT empId FROM rep_list WHERE LOWER(username) = LOWER(?) LIMIT 1",
    [username]
  );
  return repRows?.[0]?.empId || null;
}
