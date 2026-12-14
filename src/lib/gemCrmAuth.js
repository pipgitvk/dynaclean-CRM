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

/** @deprecated Prefer {@link canSeeAllGemSupportWork} — kept for bid-create paths. */
export function isGemSupportSuperAdmin(role) {
  const key = normalizeRoleKey(role) || String(role || "").trim().toUpperCase();
  if (key === "SUPERADMIN") return true;
  return key.replace(/\s/g, "") === "SUPERADMIN";
}

export function isGemSupportSeeAllRole(role) {
  return isGemSupportApiRole(role);
}

/**
 * Scope for GEM Support lists/stats — all allowed roles see the same data as SUPERADMIN.
 * @returns {{ restrict: boolean, empId: number|null, noAccess: boolean, ownerIds: number[] }}
 */
function collectNumericIds(...values) {
  const out = new Set();
  for (const v of values) {
    if (v == null || v === "") continue;
    const n = Number(v);
    if (Number.isFinite(n)) out.add(n);
  }
  return [...out];
}

/** All employee keys that may appear in bids.created_by / assigned_employee_id or L1 created_by. */
export async function resolveGemSupportOwnerIds(payload) {
  const ids = new Set(collectNumericIds(payload?.empId, payload?.id));

  const username = String(payload?.username || "").trim();
  if (username) {
    const empRows = await dbExecute(
      `SELECT empId, client_index FROM emplist WHERE LOWER(username) = LOWER(?) LIMIT 1`,
      [username],
    );
    const emp = empRows?.[0];
    if (emp) {
      for (const n of collectNumericIds(emp.empId, emp.client_index)) ids.add(n);
    }
    const repRows = await dbExecute(
      `SELECT empId FROM rep_list WHERE LOWER(username) = LOWER(?) LIMIT 1`,
      [username],
    );
    for (const n of collectNumericIds(repRows?.[0]?.empId)) ids.add(n);
  }

  return [...ids];
}

export async function gemSupportBidScopeForPayload(payload) {
  const role = payload?.role ?? payload?.userRole;
  if (!isGemSupportApiRole(role)) {
    return { restrict: true, empId: null, noAccess: true, ownerIds: [] };
  }
  return { restrict: false, empId: null, noAccess: false, ownerIds: [] };
}

/** SQL fragment + params to restrict bids alias `b` to one employee. */
export function appendGemSupportBidEmployeeFilter(conditions, params, scope, alias = "b") {
  if (!scope?.restrict) return;
  if (scope.noAccess) {
    conditions.push("1=0");
    return;
  }
  const ownerIds =
    scope.ownerIds?.length > 0
      ? scope.ownerIds
      : collectNumericIds(scope.empId);
  if (!ownerIds.length) {
    conditions.push("1=0");
    return;
  }
  const ph = ownerIds.map(() => "?").join(", ");
  conditions.push(
    `(${alias}.assigned_employee_id IN (${ph}) OR ${alias}.created_by IN (${ph}))`,
  );
  params.push(...ownerIds, ...ownerIds);
}

/** SQL fragment — L1 sales/direct rows use created_by (empty alias for unqualified column). */
export function appendGemSupportL1CreatedByFilter(conditions, params, scope, alias = "l") {
  if (!scope?.restrict) return;
  if (scope.noAccess) {
    conditions.push("1=0");
    return;
  }
  const ownerIds =
    scope.ownerIds?.length > 0
      ? scope.ownerIds
      : collectNumericIds(scope.empId);
  if (!ownerIds.length) {
    conditions.push("1=0");
    return;
  }
  const col = alias ? `${alias}.created_by` : "created_by";
  const ph = ownerIds.map(() => "?").join(", ");
  conditions.push(`${col} IN (${ph})`);
  params.push(...ownerIds);
}

/** Whether a GEM Support L1 row is visible under employee scope. */
export function gemSupportL1RowAllowed(row, scope) {
  if (!scope?.restrict) return true;
  if (scope.noAccess) return false;
  const ownerIds =
    scope.ownerIds?.length > 0
      ? scope.ownerIds
      : collectNumericIds(scope.empId);
  const owner = row?.created_by != null ? Number(row.created_by) : NaN;
  return (
    Number.isFinite(owner) &&
    ownerIds.some((id) => Number(id) === owner)
  );
}

export async function resolveGemCrmEmployeeId(payload) {
  const ownerIds = await resolveGemSupportOwnerIds(payload);
  if (ownerIds.length) {
    const username = String(payload?.username || "").trim();
    if (username) {
      const empRows = await dbExecute(
        `SELECT empId FROM emplist WHERE LOWER(username) = LOWER(?) LIMIT 1`,
        [username],
      );
      if (empRows?.[0]?.empId != null) return empRows[0].empId;
    }
    return ownerIds[0];
  }
  return payload?.empId || payload?.id || null;
}
