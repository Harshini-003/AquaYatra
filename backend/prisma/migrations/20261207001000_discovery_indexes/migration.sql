CREATE INDEX `destinations_discovery_idx` ON `destinations` (`region_slug`, `type`, `display_order`);
CREATE INDEX `availability_slots_discovery_idx` ON `availability_slots` (`start_at`, `boat_id`);
