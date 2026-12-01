/** Split search input into trimmed tokens (comma or semicolon separated). */
export function splitInvoiceSearchTokens(search) {
  return String(search)
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Comma/semicolon-separated terms → AND (term1 OR term2 OR …) on invoice/buyer/company */
export function appendInvoiceTableSearchWhere(search, where, values) {
  const tokens = splitInvoiceSearchTokens(search);
  if (tokens.length === 0) return where;

  const clauseForToken = `(
    invoice_number LIKE ?
    OR customer_name LIKE ?
    OR EXISTS (
      SELECT 1 FROM customers c
      WHERE c.customer_id = invoices.customer_id
        AND c.company LIKE ?
    )
  )`;

  for (const token of tokens) {
    const term = `%${token}%`;
    values.push(term, term, term);
  }

  if (tokens.length === 1) {
    return `${where} AND ${clauseForToken}`;
  }

  const parts = tokens.map(() => clauseForToken);
  return `${where} AND (${parts.join(" OR ")})`;
}

/** Same multi-token logic for invoice-list / export (aliased columns). */
export function appendInvoiceListSearchWhere(search, whereClause, values) {
  const tokens = splitInvoiceSearchTokens(search);
  if (tokens.length === 0) return whereClause;

  const clauseForToken = `(
    i.invoice_number LIKE ? OR
    i.customer_name LIKE ? OR
    i.gst_number LIKE ? OR
    i.employee_name LIKE ? OR
    ii.item_code LIKE ? OR
    ii.item_name LIKE ? OR
    ii.hsn_code LIKE ?
  )`;

  for (const token of tokens) {
    const searchPattern = `%${token}%`;
    values.push(
      searchPattern,
      searchPattern,
      searchPattern,
      searchPattern,
      searchPattern,
      searchPattern,
      searchPattern,
    );
  }

  if (tokens.length === 1) {
    return `${whereClause} AND ${clauseForToken}`;
  }

  const parts = tokens.map(() => clauseForToken);
  return `${whereClause} AND (${parts.join(" OR ")})`;
}