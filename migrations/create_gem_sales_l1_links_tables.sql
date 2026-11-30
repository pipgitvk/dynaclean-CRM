CREATE TABLE IF NOT EXISTS gem_sales_l1_links (
  id INT NOT NULL AUTO_INCREMENT,
  l1_link_id VARCHAR(32) NOT NULL,
  created_date DATE NULL,
  company_name VARCHAR(255) NULL,
  sales_executive VARCHAR(255) NULL,
  product_model VARCHAR(255) NULL,
  l1_order_value DECIMAL(15, 2) NULL DEFAULT 0,
  l1_link_url TEXT NULL,
  status ENUM('pending', 'created', 'shared', 'converted', 'lost') NOT NULL DEFAULT 'pending',
  call_status ENUM('call', 'message', 'mail', 'google_meet') NULL,
  last_followup_note TEXT NULL,
  gem_executive VARCHAR(255) NULL,
  customer_id INT NULL,
  created_by INT NULL,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_gem_sales_l1_link_id (l1_link_id),
  KEY idx_gem_sales_l1_status (status),
  KEY idx_gem_sales_l1_created_date (created_date),
  KEY idx_gem_sales_l1_customer (customer_id)
);

CREATE TABLE IF NOT EXISTS gem_sales_l1_link_followups (
  followup_id INT NOT NULL AUTO_INCREMENT,
  l1_link_row_id INT NOT NULL,
  note TEXT NULL,
  call_status ENUM('call', 'message', 'mail', 'google_meet') NULL,
  created_by VARCHAR(255) NULL,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (followup_id),
  KEY idx_l1_followup_row (l1_link_row_id),
  CONSTRAINT fk_l1_followup_row
    FOREIGN KEY (l1_link_row_id) REFERENCES gem_sales_l1_links (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS gem_sales_l1_link_documents (
  document_id INT NOT NULL AUTO_INCREMENT,
  l1_link_row_id INT NOT NULL,
  document_name VARCHAR(255) NULL,
  file_url TEXT NULL,
  uploaded_by VARCHAR(255) NULL,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (document_id),
  KEY idx_l1_doc_row (l1_link_row_id),
  CONSTRAINT fk_l1_doc_row
    FOREIGN KEY (l1_link_row_id) REFERENCES gem_sales_l1_links (id) ON DELETE CASCADE
);