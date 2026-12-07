CREATE TABLE `password_resets` (
  `user_id` VARCHAR(36) NOT NULL,
  `digest` CHAR(64) NOT NULL,
  `expires_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`user_id`),
  UNIQUE INDEX `password_resets_digest_key` (`digest`),
  CONSTRAINT `password_resets_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `users` ADD COLUMN `session_version` INTEGER NOT NULL DEFAULT 0;
