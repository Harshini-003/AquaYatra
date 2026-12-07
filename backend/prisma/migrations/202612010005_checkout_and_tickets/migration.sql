CREATE TABLE payments (
  booking_id VARCHAR(36) NOT NULL,
  order_id VARCHAR(80) NOT NULL,
  payment_id VARCHAR(80) NULL,
  amount_minor INTEGER NOT NULL,
  status ENUM('OPEN', 'PAID', 'REVIEW') NOT NULL DEFAULT 'OPEN',
  captured_at DATETIME(3) NULL,
  PRIMARY KEY (booking_id),
  UNIQUE INDEX payments_order_id_key (order_id),
  UNIQUE INDEX payments_payment_id_key (payment_id),
  CONSTRAINT payments_amount_check CHECK (amount_minor > 0),
  CONSTRAINT payments_booking_id_fkey FOREIGN KEY (booking_id) REFERENCES bookings (id) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE tickets (
  booking_id VARCHAR(36) NOT NULL,
  token VARCHAR(48) NOT NULL,
  issued_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (booking_id),
  UNIQUE INDEX tickets_token_key (token),
  CONSTRAINT tickets_booking_id_fkey FOREIGN KEY (booking_id) REFERENCES bookings (id) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE booking_notices (
  id INTEGER NOT NULL AUTO_INCREMENT,
  booking_id VARCHAR(36) NOT NULL,
  kind ENUM('RESERVED', 'CANCELLED', 'PAYMENT_RECEIVED', 'PAYMENT_REVIEW') NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  read_at DATETIME(3) NULL,
  PRIMARY KEY (id),
  UNIQUE INDEX booking_notices_booking_id_kind_key (booking_id, kind),
  CONSTRAINT booking_notices_booking_id_fkey FOREIGN KEY (booking_id) REFERENCES bookings (id) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
