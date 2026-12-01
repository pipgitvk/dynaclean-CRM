import {
  SBI_EXPENSE_MODE_OPTIONS,
  SBI_SERVICE_TYPE_OPTIONS,
} from "@/lib/sbiExpenseFilterOptions";

export function normalizeSbiExpenseMode(expense) {
  return String(expense?.expense_status || "").trim().toLowerCase();
}

export function isSbiExpenseRecord(expense) {
  const mode = normalizeSbiExpenseMode(expense);
  const serviceType = String(expense?.service_type || "").trim();
  return Boolean(mode) || Boolean(serviceType);
}

export function labelForExpenseMode(value) {
  const v = String(value || "").trim().toLowerCase();
  const found = SBI_EXPENSE_MODE_OPTIONS.find((o) => o.value === v);
  return found?.label || value || "—";
}

export function labelForServiceType(value) {
  const v = String(value || "").trim();
  const found = SBI_SERVICE_TYPE_OPTIONS.find(
    (o) => o.value.toLowerCase() === v.toLowerCase(),
  );
  return found?.label || value || "—";
}

export function displayOrDash(value) {
  const s = String(value ?? "").trim();
  return s || "—";
}