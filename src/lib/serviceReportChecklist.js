import { parseIncompleteServiceReportSparesList } from "@/lib/incompleteServiceReportsHub";

export const SERVICE_REPORT_CHECKLIST_ITEMS = [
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

export function parseServiceReportChecklist(raw) {
  const fromList = parseIncompleteServiceReportSparesList(raw);
  if (fromList.length) return fromList;
  const s = String(raw ?? "").trim();
  if (!s) return [];
  return s
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

export function serviceReportChecklistSelectedSet(raw) {
  return new Set(parseServiceReportChecklist(raw));
}

export function isServiceReportChecklistItemChecked(raw, item) {
  return serviceReportChecklistSelectedSet(raw).has(item);
}

/** Items saved in checklist that are not standard maintenance rows (e.g. spare names). */
export function serviceReportChecklistExtraItems(raw) {
  const selected = parseServiceReportChecklist(raw);
  const standard = new Set(SERVICE_REPORT_CHECKLIST_ITEMS);
  return selected.filter((item) => !standard.has(item));
}