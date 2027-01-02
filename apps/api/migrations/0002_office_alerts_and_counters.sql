CREATE TABLE `office_alerts` (
	`id` text PRIMARY KEY NOT NULL,
	`contact_id` text NOT NULL,
	`type` text NOT NULL,
	`title` text NOT NULL,
	`body` text NOT NULL,
	`created_at` integer NOT NULL,
	`claimed_at` integer,
	`sent_at` integer,
	FOREIGN KEY (`contact_id`) REFERENCES `escalation_contacts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `office_alerts_owed_idx` ON `office_alerts` (`created_at`) WHERE sent_at IS NULL;--> statement-breakpoint
CREATE TABLE `rate_limit_counters` (
	`key` text PRIMARY KEY NOT NULL,
	`hits` integer NOT NULL,
	`expires_at` integer NOT NULL
) WITHOUT ROWID;
--> statement-breakpoint
CREATE INDEX `rate_limit_counters_expires_idx` ON `rate_limit_counters` (`expires_at`);--> statement-breakpoint
DROP INDEX `evidence_media_key_idx`;--> statement-breakpoint
CREATE UNIQUE INDEX `evidence_media_key_uq` ON `evidence_media` (`storage_key`);--> statement-breakpoint
ALTER TABLE `auth_sessions` ADD `rotated_at` integer;