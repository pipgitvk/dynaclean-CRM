import { parseIncompleteServiceReportSparesList } from "@/lib/incompleteServiceReportsHub";
import { formatCrmDateOnly } from "@/lib/crmDateFormat";

export const ISR_STANDARD_CHECKLIST_ITEMS = [
  "Voltage (V)",
  "Condition of Motor",
  "Check Squeegee blades / Adjust",
  "Amperages (Amps)",
  "Greasing Cleaned / Done",
  "Condition of Handle",
  "Switches Checked",
  "Filters Cleaned / Checked",
  "Condition of Wheels",
  "Condition of Elec Cable",
  "Condition of Belt",
  "Check Oil / TOP UP Done",
  "Fuse Checked",
  "Condition of Coupling / Drive Disk",
  "Check Battery Condition / Electrolyte",
  "Condition of Carbon Brush",
  "Condition of Rubber Brush",
  "Check Brush Condition",
];

/** Human labels for ISR columns (snapshot + status metadata). */
export const ISR_FIELD_LABELS = {
  service_id: "Service ID",
  service_type: "Service type",
  service_record_status: "Service record status",
  pending_status: "Pending status",
  engineer_status: "Engineer status",
  service_engineer_status: "Service engineer acknowledged",
  service_date: "Service date",
  created_at: "Saved at",
  status_note: "Status note",
  checklist: "Checklist / spares",
  nature_of_complaint: "Nature of complaint",
  observation: "Observation",
  action_taken: "Action taken",
  engineer_notes: "Engineer notes",
  spare_replaced: "Spare replaced",
  spare_to_be_replaced: "Spare to be replaced",
  defects_on_inspection: "Defects on inspection",
  engineer_remarks: "Engineer remarks",
  service_rating: "Service rating",
  customer_feedback: "Customer feedback",
  authorized_person_name: "Authorized person",
  authorized_person_designation: "Authorized designation",
  authorized_person_mobile: "Authorized mobile",
  authorized_person_sign: "Authorized signature",
  customer_name: "Customer name",
  customer_designation: "Customer designation",
  customer_mobile: "Customer mobile",
  customer_sign: "Customer signature",
  trainees_json: "Trainees",
  attachments: "Attachments",
  latitude: "Latitude",
  longitude: "Longitude",
  location_address: "Location",
  reschedule_date: "Reschedule date",
  reschedule_note: "Reschedule note",
  reschedule_approval_status: "Reschedule approval",
};

const HIDDEN_ISR_KEYS = new Set(["id"]);
const SECTION_ISR_KEYS = new Set(["checklist", "trainees_json", "attachments"]);

export function isIsrValueEmpty(value) {
  if (value == null) return true;
  if (typeof value === "number") return false;
  const s = String(value).trim();
  if (!s || s === "null" || s === "undefined") return true;
  return false;
}

export function parseIsrChecklistCheckedSet(raw) {
  const items = parseIncompleteServiceReportSparesList(raw);
  return new Set(items.map((x) => String(x).trim()).filter(Boolean));
}

function formatScalarValue(key, value) {
  if (key === "service_date" || key === "reschedule_date" || key === "created_at") {
    const formatted = formatCrmDateOnly(value);
    return formatted || String(value).trim();
  }
  if (key === "service_engineer_status") {
    const n = Number(value);
    if (n === 1) return "Yes";
    if (n === 0) return "No";
    return String(value);
  }
  return String(value).trim();
}

export function isrImageFieldKey(key) {
  return key === "authorized_person_sign" || key === "customer_sign";
}

export function isrAttachmentFieldKey(key) {
  return key === "attachments";
}

export function parseIsrTrainees(raw) {
  const s = String(raw ?? "").trim();
  if (!s) return [];
  try {
    const parsed = JSON.parse(s);
    if (Array.isArray(parsed)) return parsed;
    if (parsed && typeof parsed === "object") return [parsed];
  } catch {
    /* plain text */
  }
  return [{ note: s }];
}

export function listFilledIsrFields(row) {
  if (!row || typeof row !== "object") return [];
  const keys = Object.keys(row).filter((k) => !HIDDEN_ISR_KEYS.has(k));
  const ordered = [
    ...Object.keys(ISR_FIELD_LABELS),
    ...keys.filter((k) => !(k in ISR_FIELD_LABELS)),
  ];
  const seen = new Set();
  const out = [];
  for (const key of ordered) {
    if (seen.has(key) || HIDDEN_ISR_KEYS.has(key)) continue;
    seen.add(key);
    if (!(key in row)) continue;
    if (SECTION_ISR_KEYS.has(key)) continue;
    const value = row[key];
    if (isIsrValueEmpty(value)) continue;
    out.push({
      key,
      label: ISR_FIELD_LABELS[key] || key.replace(/_/g, " "),
      value: formatScalarValue(key, value),
      raw: value,
    });
  }
  return out;
}

export function splitIsrAttachmentUrls(raw) {
  return String(raw ?? "")
    .split(/[,|]/)
    .map((p) => p.trim())
    .filter(Boolean);
}