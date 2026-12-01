CREATE TABLE IF NOT EXISTS gem_bid_followups (
  followup_id INT NOT NULL AUTO_INCREMENT,
  bid_id INT NOT NULL,
  note TEXT NULL,
  call_status ENUM('call', 'message', 'mail', 'google_meet') NULL,
  next_followup_date DATETIME NULL,
  followed_date DATETIME NULL,
  created_by VARCHAR(255) NULL,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (followup_id),
  KEY idx_gem_bid_followups_bid (bid_id)
);