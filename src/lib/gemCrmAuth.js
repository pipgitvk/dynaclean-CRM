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
