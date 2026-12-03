-- Indexes to speed up /api/employee-leads JOIN query
-- Run once on the live database. Each statement uses IF NOT EXISTS to be safe.

-- 1. customers.lead_campaign — used in WHERE c.lead_campaign = 'social_media'
ALTER TABLE customers
  ADD INDEX IF NOT EXISTS idx_customers_lead_campaign (lead_campaign);

-- 2. customers.assigned_to — used in WHERE c.assigned_to = ?
ALTER TABLE customers
  ADD INDEX IF NOT EXISTS idx_customers_assigned_to (assigned_to);

-- 3. quotations_records.customer_id — used in LEFT JOIN ON q.customer_id = c.customer_id
ALTER TABLE quotations_records
  ADD INDEX IF NOT EXISTS idx_quotations_customer_id (customer_id);

-- 4. neworder.quote_number — used in LEFT JOIN ON o.quote_number = q.quote_number
ALTER TABLE neworder
  ADD INDEX IF NOT EXISTS idx_neworder_quote_number (quote_number);

-- 5. neworder.account_status — used in LEFT JOIN ... AND o.account_status = 1
ALTER TABLE neworder
  ADD INDEX IF NOT EXISTS idx_neworder_account_status (account_status);
