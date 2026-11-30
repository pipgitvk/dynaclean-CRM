/**
 * Pure role string normalization — safe to import from Client Components.
 * (No DB / Node-only deps — keep it that way.)
 */
export function normalizeRoleKey(role) {
  if (role == null || role === "") return "";
  return String(role).trim().replace(/\s+/g, " ").toUpperCase();
}

/**
 * JWT `payload.role` comes from DB `userRole` (exact string). Treat ACCOUNTANT and
 * variants such as PRODUCTION ACCOUNTANT the same for Main Expenses admin routes.
 */
export function isJwtAccountingRole(role) {
  const k = normalizeRoleKey(role || "");
  if (k === "SUPERADMIN") return true;
  if (k === "ACCOUNTANT") return true;
  return /\bACCOUNTANT\b/.test(k);
}

/** Expense Pay Now — same roles as accounts-dashboard expenses table. */
export function canProcessExpensePaymentRole(role) {
  const k = normalizeRoleKey(role || "");
  if (isJwtAccountingRole(role)) return true;
  return k === "ADMIN";
}

/** Order actions: accountant may only upload/view invoice report (not booking/dispatch). */
export function isAccountantOnlyMenuRole(role) {
  const k = normalizeRoleKey(role || "");
  if (k === "SUPERADMIN" || k === "DIRECTOR" || k === "ADMIN") return false;
  return /\bACCOUNTANT\b/.test(k) || k === "ACCOUNTANT";
}

function isSuperAdminRoleKey(k) {
  if (!k) return false;
  if (k === "SUPERADMIN") return true;
  return k.replace(/\s/g, "") === "SUPERADMIN";
}

export function isSuperAdminRole(role) {
  return isSuperAdminRoleKey(normalizeRoleKey(role || ""));
}

/** Order list: view delivery details (read-only) for admin and accountant (not superadmin). */
export function canViewOrderDeliveryDetailsRole(role) {
  const k = normalizeRoleKey(role || "");
  if (isSuperAdminRoleKey(k)) return false;
  if (k === "ADMIN") return true;
  return /\bACCOUNTANT\b/.test(k) || k === "ACCOUNTANT";
}

/** Mark delivery / update proof on any order (not limited to booking_by). */
export function canManageAnyOrderDeliveryRole(role) {
  const k = normalizeRoleKey(role || "");
  if (isSuperAdminRoleKey(k)) return true;
  return k === "ADMIN";
}

/** Save dispatch rows, prepare selection, complete dispatch (warehouse + leadership). */
export function canMutateDispatchRole(role) {
  const k = normalizeRoleKey(role || "");
  return (
    k === "WAREHOUSE INCHARGE" ||
    k === "ADMIN" ||
    isSuperAdminRoleKey(k) ||
    k === "DIRECTOR" ||
    k === "TEAM LEADER"
  );
}

/** Return booking on order list — admin, superadmin, team leader. */
export function canManageReturnBookingRole(role) {
  const k = normalizeRoleKey(role || "");
  if (isSuperAdminRoleKey(k)) return true;
  if (k === "ADMIN") return true;
  if (k === "TEAM LEADER") return true;
  return false;
}

/** View Credit Note on order list — superadmin, admin, and accountant roles. */
export function canViewOrderCreditNoteRole(role) {
  const k = normalizeRoleKey(role || "");
  if (k === "SUPERADMIN" || k === "ADMIN") return true;
  return /\bACCOUNTANT\b/.test(k) || k === "ACCOUNTANT";
}

/** All credit notes list page — superadmin and accountant roles. */
export function canListAllCreditNotesRole(role) {
  const k = normalizeRoleKey(role || "");
  if (isSuperAdminRoleKey(k)) return true;
  return /\bACCOUNTANT\b/.test(k) || k === "ACCOUNTANT";
}

/** Edit customer → reassign sales / service / GEM lead source (customer PATCH). */
export function canManageCustomerLeadReassignRole(role) {
  const k = normalizeRoleKey(role);
  if (isSuperAdminRoleKey(k)) return true;
  return (
    k === "ADMIN" ||
    k === "DIRECTOR" ||
    k === "EA" ||
    k === "SALES CUM BACKOFFICE" ||
    k === "SALES"
  );
}
