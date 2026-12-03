/** User who assigned the service engineer (`service_records.engineer_assigned_by`). */
export function engineerAssignedByLabel(row) {
  const fromSr = String(row?.engineer_assigned_by ?? "").trim();
  if (fromSr) return fromSr;
  return String(row?.assigned_by ?? "").trim();
}

/** Whether a service record has a real engineer (not placeholder / empty). */
export function isServiceRecordAssigned(assignedTo) {
  const value = String(assignedTo ?? "").trim();
  if (!value) return false;
  const normalized = value.toUpperCase().replace(/[\s_-]+/g, " ");
  if (normalized === "NOT ASSIGNED") return false;
  return true;
}
