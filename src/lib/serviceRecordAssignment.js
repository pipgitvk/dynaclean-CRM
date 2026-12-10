/** User who assigned the service engineer (`service_records.engineer_assigned_by`). */
export function engineerAssignedByLabel(row) {
  const fromSr = String(row?.engineer_assigned_by ?? "").trim();
  if (fromSr) return fromSr;
  return String(row?.assigned_by ?? "").trim();
}

/** Warranty registration creator (`warranty_products.created_by` as `registered_by`). */
export function serviceRecordRegisteredByLabel(row) {
  return String(row?.registered_by ?? "").trim();
}

function isCompletedServiceRecordStatus(status) {
  return String(status ?? "").trim().toUpperCase() === "COMPLETED";
}

/**
 * Assigned By column: engineer assigner when present; for completed rows without one,
 * show warranty registration creator with a "Registered by" label.
 */
export function serviceRecordAssignedByColumnDisplay(row) {
  const assignedBy = engineerAssignedByLabel(row);
  if (assignedBy) {
    return { mode: "assigned", value: assignedBy };
  }
  if (!isCompletedServiceRecordStatus(row?.status)) {
    return { mode: "empty", value: "" };
  }
  const registeredBy = serviceRecordRegisteredByLabel(row);
  if (registeredBy) {
    return { mode: "registered", value: registeredBy };
  }
  return { mode: "empty", value: "" };
}

/** Completed By column: prefer `assigned_to`, then `completed_by_service_engineer`. */
export function serviceRecordCompletedByLabel(row) {
  if (isServiceRecordAssigned(row?.assigned_to)) {
    return String(row.assigned_to).trim();
  }
  const recorded = String(row?.completed_by_service_engineer ?? "").trim();
  return recorded || "";
}

/** Whether a service record has a real engineer (not placeholder / empty). */
export function isServiceRecordAssigned(assignedTo) {
  const value = String(assignedTo ?? "").trim();
  if (!value) return false;
  const normalized = value.toUpperCase().replace(/[\s_-]+/g, " ");
  if (normalized === "NOT ASSIGNED") return false;
  return true;
}
