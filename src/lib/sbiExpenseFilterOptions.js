/** Shared SBI expense form + dashboard filter options */

export const SBI_TRAVEL_MODE_OPTIONS = [
  { value: "Train booked by company", label: "Train booked by company" },
  { value: "Train booked by self", label: "Train booked by self" },
  { value: "By bus-company", label: "By bus-company" },
  { value: "By bus-self", label: "By bus-self" },
  { value: "Auto, rickshaw, cab", label: "Auto, rickshaw, cab" },
  { value: "Bike", label: "Bike" },
];

export const SBI_EXPENSE_MODE_OPTIONS = [
  { value: "travel", label: "Travel" },
  { value: "food", label: "Food" },
  { value: "hotel", label: "Room" },
  { value: "other", label: "Other" },
];

export const SBI_SERVICE_TYPE_OPTIONS = [
  { value: "Installation", label: "Installation" },
  { value: "Complaint", label: "Complaint" },
];

export function sbiExpenseServiceTypeLabel(raw) {
  const u = String(raw || "").trim().toUpperCase();
  if (u === "INSTALLATION") return "Installation";
  if (u === "COMPLAINT") return "Complaint";
  return String(raw || "").trim() || "—";
}

export function sbiExpenseServiceTypeFormValue(raw) {
  const label = sbiExpenseServiceTypeLabel(raw);
  if (label === "Installation" || label === "Complaint") return label;
  return "";
}

export function formatSbiExpenseServiceOptionLabel(row) {
  const id = String(row?.service_id ?? "").trim();
  const typeLabel = sbiExpenseServiceTypeLabel(row?.service_type);
  const customer = String(row?.customer_name || "").trim() || "—";
  return `${id} — ${typeLabel} — ${customer}`;
}

export const SBI_APPROVAL_STATUS_FILTER_OPTIONS = [
  { value: "Pending approval", label: "Pending approval" },
  { value: "Approved", label: "Approved" },
  { value: "Rejected", label: "Rejected" },
];