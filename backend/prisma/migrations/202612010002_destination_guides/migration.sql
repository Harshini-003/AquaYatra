CREATE TABLE `destinations` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `region_slug` VARCHAR(80) NOT NULL,
    `slug` VARCHAR(80) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `type` VARCHAR(80) NOT NULL,
    `image` VARCHAR(80) NOT NULL,
    `alt` VARCHAR(200) NOT NULL,
    `description` VARCHAR(300) NOT NULL,
    `detail` TEXT NOT NULL,
    `display_order` INTEGER NOT NULL,
    UNIQUE INDEX `destinations_region_slug_slug_key`(`region_slug`, `slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `destinations` ADD CONSTRAINT `destinations_region_slug_fkey` FOREIGN KEY (`region_slug`) REFERENCES `regions`(`slug`) ON DELETE RESTRICT ON UPDATE CASCADE;
