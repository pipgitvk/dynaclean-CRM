/**
 * Shared SQL fragments that identify the customer behind a GEM support bid row.
 * All fragments require table aliases: `b` = bids, `c` = customers.
 *
 * Department fields win over the linked customers row, matching what the
 * Department Information step stores.
 */

/** Company name used to group a bid's customer. */
export const GEM_BID_COMPANY_EXPR = `COALESCE(NULLIF(TRIM(b.dept_company), ''), NULLIF(TRIM(c.company), ''), '')`;

/** Contact number used to group a bid's customer. */
export const GEM_BID_CONTACT_EXPR = `COALESCE(NULLIF(TRIM(b.dept_contact), ''), NULLIF(TRIM(c.phone), ''), '')`;

/**
 * Digits-only, last-10 form of the bid contact.
 * Matches how `gem_customers.contact` is stored (normalizePhone).
 */
export const GEM_BID_CONTACT_DIGITS_EXPR = `RIGHT(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(${GEM_BID_CONTACT_EXPR}, ' ', ''), '-', ''), '+', ''), '(', ''), ')', ''), '.', ''), ',', ''), 10)`;

/**
 * Groups bids that belong to the same customer (company + contact).
 * Bids with no customer information at all stay in their own group.
 */
export const GEM_BID_CUSTOMER_KEY_SQL = `CASE
  WHEN ${GEM_BID_COMPANY_EXPR} = '' AND ${GEM_BID_CONTACT_EXPR} = ''
    THEN CONCAT('__bid__', b.bid_id)
  ELSE CONCAT(${GEM_BID_COMPANY_EXPR}, '|', ${GEM_BID_CONTACT_EXPR})
END`;

/** Same grouping rule, but built from raw request values instead of a table row. */
export function gemBidCustomerKeyFromValues(company, contact) {
  const c = String(company || "").trim();
  const p = String(contact || "").trim();
  if (!c && !p) return null;
  return `${c}|${p}`;
}

/**
 * CRM sales person username on a bid (aliases: `b`, `sc` = support CRM customer, `c` = bid customer).
 * Matches {@link resolveCrmSalesPersonLabel} in SupportCrmCustomerIdCell.
 */
export const GEM_BID_CRM_SALES_PERSON_EXPR = `COALESCE(
  NULLIF(TRIM(
    CASE
      WHEN b.support_crm_customer_id IS NOT NULL AND TRIM(CAST(b.support_crm_customer_id AS CHAR)) <> ''
      THEN COALESCE(
        NULLIF(TRIM(sc.sales_representative), ''),
        NULLIF(TRIM(sc.assigned_to), ''),
        NULLIF(TRIM(sc.lead_source), '')
      )
      ELSE NULL
    END
  ), ''),
  NULLIF(TRIM(c.sales_representative), ''),
  NULLIF(TRIM(c.assigned_to), ''),
  NULLIF(TRIM(c.lead_source), '')
)`;

/** Bid has a linked CRM customer id (support link or bid customer_id). */
export const GEM_BID_HAS_CRM_CUSTOMER_SQL = `(
  (b.support_crm_customer_id IS NOT NULL AND TRIM(CAST(b.support_crm_customer_id AS CHAR)) <> '')
  OR (b.customer_id IS NOT NULL AND TRIM(CAST(b.customer_id AS CHAR)) <> '')
)`;
