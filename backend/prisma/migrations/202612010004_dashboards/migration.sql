CREATE TABLE operator_profiles (
  user_id VARCHAR(36) NOT NULL,
  business VARCHAR(120) NOT NULL,
  status ENUM('PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
  submitted_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  reviewed_at DATETIME(3) NULL,
  PRIMARY KEY (user_id),
  INDEX operator_profiles_status_submitted_at_idx (status, submitted_at),
  CONSTRAINT operator_profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE boats
  ADD COLUMN operator_id VARCHAR(36) NULL,
  ADD COLUMN amenities VARCHAR(300) NOT NULL DEFAULT '',
  ADD INDEX boats_operator_id_idx (operator_id),
  ADD CONSTRAINT boats_operator_id_fkey FOREIGN KEY (operator_id) REFERENCES operator_profiles (user_id) ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE audit_events (
  id INTEGER NOT NULL AUTO_INCREMENT,
  actor_id VARCHAR(36) NOT NULL,
  action VARCHAR(60) NOT NULL,
  subject VARCHAR(100) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  INDEX audit_events_actor_id_idx (actor_id),
  CONSTRAINT audit_events_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
