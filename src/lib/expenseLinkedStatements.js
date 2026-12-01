/** True when expense has at least one linked statement id stored. */
export function expenseHasLinkedStatements(row) {
  const raw = row?.linked_statement_ids;
  if (raw == null || raw === "") return false;
  const s = String(raw).trim();
  if (!s || s === "[]" || s === "null") return false;
  try {
    const linked = JSON.parse(s);
    if (Array.isArray(linked)) return linked.length > 0;
  } catch {
    return false;
  }
  return false;
}