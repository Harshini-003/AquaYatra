CREATE TABLE `boats` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `slug` VARCHAR(80) NOT NULL,
  `name` VARCHAR(100) NOT NULL,
  `description` VARCHAR(500) NOT NULL,
  `capacity` INTEGER NOT NULL,
  `demo` BOOLEAN NOT NULL DEFAULT true,
  `destination_id` INTEGER NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `boats_slug_key` (`slug`),
  INDEX `boats_destination_id_idx` (`destination_id`),
  CONSTRAINT `boats_capacity_check` CHECK (`capacity` BETWEEN 1 AND 100),
  CONSTRAINT `boats_destination_id_fkey` FOREIGN KEY (`destination_id`) REFERENCES `destinations` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `availability_slots` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `boat_id` INTEGER NOT NULL,
  `start_at` DATETIME(3) NOT NULL,
  `end_at` DATETIME(3) NOT NULL,
  `price` DECIMAL(12,2) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `availability_slots_boat_id_start_at_end_at_key` (`boat_id`, `start_at`, `end_at`),
  CONSTRAINT `availability_slots_time_check` CHECK (`end_at` > `start_at`),
  CONSTRAINT `availability_slots_price_check` CHECK (`price` >= 0),
  CONSTRAINT `availability_slots_boat_id_fkey` FOREIGN KEY (`boat_id`) REFERENCES `boats` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `bookings` (
  `id` VARCHAR(36) NOT NULL,
  `customer_id` VARCHAR(36) NOT NULL,
  `slot_id` INTEGER NOT NULL,
  `request_key` VARCHAR(36) NOT NULL,
  `guests` INTEGER NOT NULL,
  `total` DECIMAL(12,2) NOT NULL,
  `status` ENUM('RESERVED', 'CANCELLED') NOT NULL DEFAULT 'RESERVED',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `cancelled_at` DATETIME(3) NULL,
  `active_slot_id` INTEGER GENERATED ALWAYS AS (CASE WHEN `status` = 'RESERVED' THEN `slot_id` ELSE NULL END) STORED,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `bookings_customer_id_request_key_key` (`customer_id`, `request_key`),
  UNIQUE INDEX `bookings_active_slot_id_key` (`active_slot_id`),
  INDEX `bookings_customer_id_created_at_id_idx` (`customer_id`, `created_at`, `id`),
  INDEX `bookings_slot_id_status_idx` (`slot_id`, `status`),
  CONSTRAINT `bookings_guests_check` CHECK (`guests` BETWEEN 1 AND 100),
  CONSTRAINT `bookings_total_check` CHECK (`total` >= 0),
  CONSTRAINT `bookings_cancellation_check` CHECK ((`status` = 'CANCELLED') = (`cancelled_at` IS NOT NULL)),
  CONSTRAINT `bookings_customer_id_fkey` FOREIGN KEY (`customer_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `bookings_slot_id_fkey` FOREIGN KEY (`slot_id`) REFERENCES `availability_slots` (`id`) ON DELETE RESTRICT ON UPDATE RESTRICT
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
