export const SERVICE_RECORD_INLINE_STATUS_OPTIONS = [
  "PENDING",
  "PLANNED",
  "PENDING FOR SPARES",
  "PENDING BY CUSTOMER",
  "CANCELLED",
  "WORKED",
  "IN PROGRESS",
];

/** Follow-up forms / API — COMPLETED stays available here. */
export const SERVICE_RECORD_FOLLOWUP_STATUS_OPTIONS = [
  ...SERVICE_RECORD_INLINE_STATUS_OPTIONS,
  "COMPLETED",
];

/** Open Installation — status change dropdown: Pending ↔ Planned only. */
export const OPEN_INSTALLATION_INLINE_STATUS_OPTIONS = ["PENDING", "PLANNED"];

/** UI label for service_records.status (DB value unchanged). */
export function serviceRecordStatusDisplayLabel(status) {
  const key = String(status || "").trim().toUpperCase();
  if (key === "PENDING FOR SPARES") return "PENDING BY US";
  const raw = String(status || "").trim();
  return raw || "—";
}

/** Open Installation KPI card colours for status badges (PENDING → amber / Delivered). */
export function serviceRecordStatusBadgeClass(status) {
  const key = String(status || "").trim().toUpperCase();
  if (key === "PENDING") {
    return "border-amber-300 bg-amber-100 text-amber-900";
  }
  if (key === "PLANNED") {
    return "border-violet-300 bg-violet-100 text-violet-900";
  }
  if (key === "COMPLETED" || key === "WORKED") {
    return "border-emerald-300 bg-emerald-100 text-emerald-900";
  }
  if (key === "PENDING BY CUSTOMER") {
    return "border-rose-300 bg-rose-100 text-rose-900";
  }
  if (key === "PENDING BY US" || key === "PENDING FOR SPARES") {
    return "border-orange-300 bg-orange-100 text-orange-900";
  }
  if (key === "IN PROGRESS") {
    return "border-sky-300 bg-sky-100 text-sky-900";
  }
  if (key === "CANCELLED") {
    return "border-slate-300 bg-slate-100 text-slate-600";
  }
  return "border-slate-300 bg-slate-100 text-slate-800";
}

export function serviceRecordStatusBadgeFocusClass(status) {
  const key = String(status || "").trim().toUpperCase();
  if (key === "PENDING") return "focus:ring-amber-400";
  if (key === "PLANNED") return "focus:ring-violet-400";
  if (key === "COMPLETED" || key === "WORKED") return "focus:ring-emerald-400";
  if (key === "PENDING BY CUSTOMER") return "focus:ring-rose-400";
  if (key === "PENDING BY US" || key === "PENDING FOR SPARES") return "focus:ring-orange-400";
  if (key === "IN PROGRESS") return "focus:ring-sky-400";
  return "focus:ring-slate-400";
}

export function plannedDateForInput(value) {
  if (!value) return "";
  const s = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

export function thirdPartyIdFromRecord(record) {
  const tpId =
    record?.third_party_engineer_id ??
    (record?.assigned_to_type === "third_party" ? record?.assigned_to_id : null);
  return tpId != null && tpId !== "" ? String(tpId) : "";
}

export const SERVICE_ASSIGN_TARGET_NONE = "none";
export const SERVICE_ASSIGN_TARGET_INTERNAL = "internal";
export const SERVICE_ASSIGN_TARGET_THIRD_PARTY = "third_party";

/** Which assignee UI to show when opening planned / assign modals. */
export function serviceAssignTargetFromRecord(record) {
  const tp = thirdPartyIdFromRecord(record);
  if (tp) return SERVICE_ASSIGN_TARGET_THIRD_PARTY;
  const assigned = String(record?.assigned_to || "").trim();
  if (assigned && assigned.toUpperCase() !== "NOT ASSIGNED") {
    return SERVICE_ASSIGN_TARGET_INTERNAL;
  }
  return SERVICE_ASSIGN_TARGET_NONE;
}

export function wantsServiceAssign(assignTarget, assignEngineer, thirdPartyId) {
  if (assignTarget === SERVICE_ASSIGN_TARGET_INTERNAL) {
    return String(assignEngineer || "").trim().toUpperCase() !== "NOT ASSIGNED";
  }
  if (assignTarget === SERVICE_ASSIGN_TARGET_THIRD_PARTY) {
    return Boolean(String(thirdPartyId || "").trim());
  }
  return false;
}

/** Map UI assign target + dropdowns to assign API body fields. */
export function resolveServiceAssignFields(
  assignTarget,
  assignEngineer,
  thirdPartyId,
  thirdPartyEngineers = [],
) {
  if (assignTarget === SERVICE_ASSIGN_TARGET_THIRD_PARTY) {
    const id = String(thirdPartyId || "").trim();
    const match = thirdPartyEngineers.find(
      (eng) => String(eng.engineer_id) === id,
    );
    const name = String(match?.name || "").trim() || "Third Party";
    return { assigned_to: name, third_party_engineer_id: id || null };
  }
  if (assignTarget === SERVICE_ASSIGN_TARGET_INTERNAL) {
    return {
      assigned_to: String(assignEngineer || "NOT ASSIGNED").trim() || "NOT ASSIGNED",
      third_party_engineer_id: null,
    };
  }
  return { assigned_to: "NOT ASSIGNED", third_party_engineer_id: null };
}

function firstNonEmpty(...values) {
  for (const value of values) {
    const s = String(value ?? "").trim();
    if (s) return s;
  }
  return "";
}

/** Installation assign payload — order / warranty fields already on the row. */
export function installationSiteFromRecord(record = {}) {
  return {
    installation_address: firstNonEmpty(
      record.installation_address,
      record.installed_address,
      record.installed_address_from_wp,
      record.delivery_address,
    ),
    site_person: firstNonEmpty(
      record.site_person,
      record.contact_person_from_wp,
      record.contact_person,
    ),
    site_email: firstNonEmpty(
      record.site_email,
      record.site_email_from_wp,
      record.email,
    ),
    site_contact: firstNonEmpty(record.site_contact, record.contact),
    site_person_designation: firstNonEmpty(
      record.site_person_designation,
      record.contact_person_designation,
      record.designation,
    ),
    followup_by: firstNonEmpty(record.assign_followup_mode, record.followup_by),
  };
}

/** First delivered-pending assign already stored follow-up + site snapshot. */
export function openInstallationAssignSiteAlreadySaved(site) {
  const mode = String(site?.followup_by || "")
    .trim()
    .toLowerCase();
  return mode === "call" || mode === "message";
}

/** Open-installation delivered bucket — editable assign form (email optional). */
export function openInstallationDeliveredAssignSiteComplete(site) {
  const mode = String(site?.followup_by || "")
    .trim()
    .toLowerCase();
  return Boolean(
    firstNonEmpty(site?.installation_address) &&
      firstNonEmpty(site?.site_person) &&
      firstNonEmpty(site?.site_contact) &&
      firstNonEmpty(site?.site_person_designation) &&
      (mode === "call" || mode === "message"),
  );
}

export function installationSiteComplete(site) {
  return Boolean(
    firstNonEmpty(site?.installation_address) &&
      firstNonEmpty(site?.site_person) &&
      firstNonEmpty(site?.site_contact),
  );
}

/** Both confirm fields required before installation assign. */
export function installationSiteConfirmComplete(confirm) {
  return Boolean(
    firstNonEmpty(confirm?.site_person) && firstNonEmpty(confirm?.site_contact),
  );
}

export function canChangeServiceStatus(role, record) {
  if (record?.status?.toUpperCase() === "COMPLETED") return false;
  const roleNorm = String(role ?? "").trim().replace(/\s+/g, " ").toUpperCase();
  return (
    roleNorm === "ADMIN" ||
    roleNorm === "SUPERADMIN" ||
    roleNorm === "DIRECTOR" ||
    roleNorm === "TEAM LEADER" ||
    roleNorm === "SERVICE HEAD" ||
    roleNorm === "SERVICE SUPPORT" ||
    roleNorm === "SALES CUM BACKOFFICE" ||
    roleNorm === "SERVICE ENGINEER" ||
    roleNorm.includes("SERVICE ENGINEER") ||
    roleNorm === "THIRD PARTY ENGINEER"
  );
}

export function canAssignServiceEngineer(role) {
  const roleNorm = String(role ?? "").trim().toUpperCase();
  return (
    roleNorm === "ADMIN" ||
    roleNorm === "SUPERADMIN" ||
    roleNorm === "TEAM LEADER" ||
    roleNorm === "SERVICE HEAD" ||
    roleNorm === "SERVICE SUPPORT" ||
    roleNorm === "SALES CUM BACKOFFICE"
  );
}

export async function fetchActiveEngineerOptions(record) {
  const [repsRes, tpRes] = await Promise.all([
    fetch("/api/service-engineers/active"),
    fetch("/api/third-party-engineers/active"),
  ]);
  const repsData = await repsRes.json();
  let internalNames =
    repsData.users?.map((u) => u.username).filter(Boolean) || [];
  const currentInternal = record?.assigned_to;
  if (
    currentInternal &&
    currentInternal !== "NOT ASSIGNED" &&
    !internalNames.includes(currentInternal)
  ) {
    internalNames = [currentInternal, ...internalNames];
  }
  const tpData = await tpRes.json().catch(() => []);
  const thirdPartyEngineers = Array.isArray(tpData) ? tpData : [];
  return { internalNames, thirdPartyEngineers };
}

export async function applyServiceStatusUpdate({
  service_id,
  status,
  description = "",
  planned_date = null,
}) {
  const newStatus = String(status || "").trim();
  const requiresDescription = newStatus.toUpperCase() === "PENDING BY CUSTOMER";
  const desc = (description || "").trim();
  const isPlanned = newStatus.toUpperCase() === "PLANNED";
  const plannedDate = isPlanned ? (planned_date || "").trim() : null;

  if (!service_id || !newStatus) {
    throw new Error("Please select a status.");
  }
  if (requiresDescription && !desc) {
    throw new Error("Description is required when status is PENDING BY CUSTOMER.");
  }
  if (isPlanned && !plannedDate) {
    throw new Error("Please select a planned date.");
  }

  const res = await fetch("/api/service-status/update", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      service_id,
      status: newStatus,
      description: requiresDescription ? desc : desc || null,
      planned_date: isPlanned ? plannedDate : null,
    }),
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message || "Failed to update status.");
  }
}

export async function assignServiceRecordEngineer(
  serviceId,
  assignedTo,
  thirdPartyEngineerId,
  installationSite = null,
  extra = null,
) {
  const body = {
    service_id: serviceId,
    assigned_to: assignedTo,
    third_party_engineer_id: thirdPartyEngineerId || null,
  };
  const site = installationSite || {};
  if (installationSite != null && typeof installationSite === "object") {
    body.installation_address = installationSite.installation_address ?? "";
    body.site_person = installationSite.site_person ?? "";
    body.site_email = installationSite.site_email ?? "";
    body.site_contact = installationSite.site_contact ?? "";
    body.site_person_designation =
      installationSite.site_person_designation ?? "";
    body.followup_by = installationSite.followup_by ?? "";
    if (installationSite.open_installation_assign) {
      body.open_installation_assign = true;
    }
  }
  if (extra && typeof extra === "object" && extra.installation_mode) {
    body.installation_mode = extra.installation_mode;
  }
  const res = await fetch("/api/service-status/assign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    throw new Error(d.message || "Failed to assign.");
  }
  return res.json().catch(() => ({}));
}

/** Same site + engineer fields as Open Installation → delivered_pending assign. */
export const ASSIGN_FORM_OPEN_INSTALLATION_DELIVERED =
  "open_installation_delivered";

/** Completed-record edit: change assigned_to only (no site / planned date / status). */
export const ASSIGN_FORM_ASSIGNED_TO_ONLY = "assigned_to_only";

export function assignFormVariantForServiceRecord(record) {
  const type = String(record?.service_type || "").trim().toUpperCase();
  const serial = String(record?.serial_number || "").trim();
  if (
    serial &&
    (type === "COMPLAINT" ||
      type === "INSTALLATION" ||
      type === "PREVENTIVE MAINTENANCE")
  ) {
    return ASSIGN_FORM_OPEN_INSTALLATION_DELIVERED;
  }
  return "default";
}