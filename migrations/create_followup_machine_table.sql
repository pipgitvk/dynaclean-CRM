-- Per-customer machine follow-up (one hub row per customer_id; representative machine from warranty_products).
CREATE TABLE IF NOT EXISTS followup_machine (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  customer_id INT UNSIGNED NOT NULL,
  machine_id INT UNSIGNED NULL COMMENT 'warranty_products.id — representative row',
  serial_number VARCHAR(150) NULL,
  next_followup_date DATETIME NULL,
  last_followup_action VARCHAR(255) NULL,
  last_followup_at DATETIME NULL,
  notes TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  added_by VARCHAR(100) NULL,
  PRIMARY KEY (id),
  KEY idx_followup_machine_customer (customer_id),
  KEY idx_followup_machine_next (next_followup_date),
  KEY idx_followup_machine_machine (machine_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;