CREATE TABLE `reporter_identity_escrow` (
	`reporter_hmac` text PRIMARY KEY NOT NULL,
	`encrypted_user_id` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`email_domain` text NOT NULL,
	`email_hash` text NOT NULL,
	`display_name` text NOT NULL,
	`role` text DEFAULT 'STUDENT' NOT NULL,
	`assigned_hostels` text,
	`assigned_categories` text,
	`is_suspended_until` integer,
	`notification_frequency` text DEFAULT 'INSTANT' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_hash_unique` ON `users` (`email_hash`);--> statement-breakpoint
CREATE TABLE `hostels` (
	`hostel_code` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`short_name` text NOT NULL,
	`levels` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `place_overrides` (
	`place_id` text PRIMARY KEY NOT NULL,
	`label` text,
	`beds` integer,
	`active` integer DEFAULT true NOT NULL,
	`updated_by` text NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`place_id`) REFERENCES `places`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `places` (
	`id` text PRIMARY KEY NOT NULL,
	`hostel_code` text NOT NULL,
	`block` text NOT NULL,
	`floor` integer NOT NULL,
	`kind` text NOT NULL,
	`label` text NOT NULL,
	`beds` integer NOT NULL,
	FOREIGN KEY (`hostel_code`) REFERENCES `hostels`(`hostel_code`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `places_floor_idx` ON `places` (`hostel_code`,`block`,`floor`,`kind`);--> statement-breakpoint
CREATE TABLE `residences` (
	`user_id` text PRIMARY KEY NOT NULL,
	`place_id` text NOT NULL,
	`since` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`place_id`) REFERENCES `places`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `residences_place_idx` ON `residences` (`place_id`);--> statement-breakpoint
CREATE TABLE `room_assignments` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`from_place_id` text,
	`to_place_id` text,
	`source` text NOT NULL,
	`note` text,
	`actor_user_id` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`from_place_id`) REFERENCES `places`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`to_place_id`) REFERENCES `places`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`actor_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "room_assignments_shape" CHECK(("room_assignments"."source" = 'REGISTER' AND "room_assignments"."from_place_id" IS NULL AND "room_assignments"."to_place_id" IS NOT NULL)
      OR ("room_assignments"."source" = 'SELF_CHANGE' AND "room_assignments"."from_place_id" IS NOT NULL AND "room_assignments"."to_place_id" IS NOT NULL)
      OR ("room_assignments"."source" = 'STAFF_MOVE' AND "room_assignments"."note" IS NOT NULL AND ("room_assignments"."from_place_id" IS NOT NULL OR "room_assignments"."to_place_id" IS NOT NULL)))
);
--> statement-breakpoint
CREATE INDEX `room_assignments_user_idx` ON `room_assignments` (`user_id`,`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `room_assignments_register_uq` ON `room_assignments` (`user_id`) WHERE source = 'REGISTER';--> statement-breakpoint
CREATE UNIQUE INDEX `room_assignments_self_change_uq` ON `room_assignments` (`user_id`) WHERE source = 'SELF_CHANGE';--> statement-breakpoint
CREATE TABLE `issue_upvotes` (
	`issue_id` text NOT NULL,
	`voter_hmac` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`issue_id`, `voter_hmac`),
	FOREIGN KEY (`issue_id`) REFERENCES `issues`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `issues` (
	`id` text PRIMARY KEY NOT NULL,
	`public_id` text NOT NULL,
	`category` text NOT NULL,
	`title` text(120) NOT NULL,
	`description` text(2000) NOT NULL,
	`severity` text NOT NULL,
	`status` text DEFAULT 'Open' NOT NULL,
	`moderation_state` text DEFAULT 'published' NOT NULL,
	`hostel_code` text NOT NULL,
	`block` text NOT NULL,
	`floor` integer NOT NULL,
	`place_id` text NOT NULL,
	`place_kind` text NOT NULL,
	`spot_note` text,
	`creator_user_id` text,
	`is_pseudonymous` integer DEFAULT false NOT NULL,
	`reporter_hmac` text,
	`primary_image_key` text,
	`upvote_count` integer DEFAULT 0 NOT NULL,
	`detail_count` integer DEFAULT 0 NOT NULL,
	`verified_count` integer DEFAULT 0 NOT NULL,
	`disputed_count` integer DEFAULT 0 NOT NULL,
	`reopen_count` integer DEFAULT 0 NOT NULL,
	`resolution_cycle` integer DEFAULT 1 NOT NULL,
	`resolved_by_user_id` text,
	`verified_at` integer,
	`chronic_reopen` integer DEFAULT false NOT NULL,
	`pending_photo_proof` integer DEFAULT false NOT NULL,
	`archive_reason` text,
	`sla_due_at` integer,
	`sla_started_at` integer,
	`sla_paused_until` integer,
	`sla_pause_reason` text,
	`waiting_parts_eta` integer,
	`sla_pause_total_days` integer DEFAULT 0 NOT NULL,
	`escalation_tier` integer DEFAULT 1 NOT NULL,
	`external_ticket_ref` text,
	`merged_into_issue_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`acknowledged_at` integer,
	`resolved_at` integer,
	FOREIGN KEY (`hostel_code`) REFERENCES `hostels`(`hostel_code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`place_id`) REFERENCES `places`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`creator_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`resolved_by_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`merged_into_issue_id`) REFERENCES `issues`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "issues_escalation_tier_range" CHECK("issues"."escalation_tier" BETWEEN 1 AND 4),
	CONSTRAINT "issues_no_anonymous_bedroom" CHECK(NOT ("issues"."is_pseudonymous" = 1 AND "issues"."place_kind" = 'ROOM')),
	CONSTRAINT "issues_pseudonymity" CHECK("issues"."is_pseudonymous" = 0 OR "issues"."creator_user_id" IS NULL)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `issues_public_id_unique` ON `issues` (`public_id`);--> statement-breakpoint
CREATE INDEX `issues_feed_new_idx` ON `issues` (`hostel_code`,`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `issues_feed_top_idx` ON `issues` (`hostel_code`,`upvote_count`,`created_at`);--> statement-breakpoint
CREATE INDEX `issues_floor_idx` ON `issues` (`hostel_code`,`block`,`floor`,`status`);--> statement-breakpoint
CREATE INDEX `issues_place_idx` ON `issues` (`place_id`,`status`);--> statement-breakpoint
CREATE INDEX `issues_status_sla_idx` ON `issues` (`status`,`sla_due_at`);--> statement-breakpoint
CREATE INDEX `issues_creator_idx` ON `issues` (`creator_user_id`);--> statement-breakpoint
CREATE INDEX `issues_merged_idx` ON `issues` (`merged_into_issue_id`) WHERE merged_into_issue_id IS NOT NULL;--> statement-breakpoint
CREATE TABLE `ai_analyses` (
	`id` text PRIMARY KEY NOT NULL,
	`issue_id` text,
	`evidence_media_id` text,
	`owner_tag` text,
	`model_name` text NOT NULL,
	`suggested_category` text,
	`suggested_severity` text,
	`confidence` real,
	`bboxes_json` text,
	`user_accepted` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`issue_id`) REFERENCES `issues`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`evidence_media_id`) REFERENCES `evidence_media`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `escalation_contacts` (
	`id` text PRIMARY KEY NOT NULL,
	`hostel_code` text,
	`category` text,
	`tier` integer NOT NULL,
	`role_title` text NOT NULL,
	`office_name` text NOT NULL,
	`officer_name` text,
	`email` text,
	`phone` text,
	`whatsapp_enabled` integer DEFAULT false NOT NULL,
	`sla_ack_hours` integer NOT NULL,
	`sla_resolve_hours` integer NOT NULL,
	`verified_at` integer,
	`active` integer DEFAULT true NOT NULL,
	`department` text,
	FOREIGN KEY (`hostel_code`) REFERENCES `hostels`(`hostel_code`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `escalation_contacts_route_idx` ON `escalation_contacts` (`hostel_code`,`category`,`tier`);--> statement-breakpoint
CREATE TABLE `escalation_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`issue_id` text NOT NULL,
	`contact_id` text NOT NULL,
	`tier` integer NOT NULL,
	`channel` text NOT NULL,
	`triggered_by` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`issue_id`) REFERENCES `issues`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`contact_id`) REFERENCES `escalation_contacts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `escalation_logs_issue_idx` ON `escalation_logs` (`issue_id`);--> statement-breakpoint
CREATE TABLE `evidence_media` (
	`id` text PRIMARY KEY NOT NULL,
	`issue_id` text NOT NULL,
	`report_id` text,
	`storage_key` text NOT NULL,
	`public_url` text NOT NULL,
	`media_type` text NOT NULL,
	`phase` text NOT NULL,
	`bytes` integer NOT NULL,
	`width` integer,
	`height` integer,
	`redacted_client_side` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`issue_id`) REFERENCES `issues`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`report_id`) REFERENCES `issue_reports`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `evidence_media_issue_idx` ON `evidence_media` (`issue_id`,`phase`);--> statement-breakpoint
CREATE INDEX `evidence_media_key_idx` ON `evidence_media` (`storage_key`);--> statement-breakpoint
CREATE TABLE `issue_reports` (
	`id` text PRIMARY KEY NOT NULL,
	`issue_id` text NOT NULL,
	`author_user_id` text,
	`is_pseudonymous` integer DEFAULT false NOT NULL,
	`author_label` text NOT NULL,
	`kind` text NOT NULL,
	`body` text,
	`severity_vote` text,
	`reporter_hmac` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`issue_id`) REFERENCES `issues`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`author_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "issue_reports_author_pseudonymity" CHECK(("issue_reports"."is_pseudonymous" = 1 AND "issue_reports"."author_user_id" IS NULL) OR ("issue_reports"."is_pseudonymous" = 0 AND "issue_reports"."author_user_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE INDEX `issue_reports_issue_idx` ON `issue_reports` (`issue_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `issue_reports_author_idx` ON `issue_reports` (`author_user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `issue_reports_issue_voter_uq` ON `issue_reports` (`issue_id`,`reporter_hmac`) WHERE "issue_reports"."reporter_hmac" IS NOT NULL;--> statement-breakpoint
CREATE TABLE `notifications` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`issue_id` text,
	`type` text NOT NULL,
	`title` text NOT NULL,
	`body` text NOT NULL,
	`read_at` integer,
	`created_at` integer NOT NULL,
	`dispatched_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`issue_id`) REFERENCES `issues`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `notifications_user_idx` ON `notifications` (`user_id`,`read_at`);--> statement-breakpoint
CREATE INDEX `notifications_pending_idx` ON `notifications` (`user_id`) WHERE dispatched_at IS NULL;--> statement-breakpoint
CREATE TABLE `status_history` (
	`id` text PRIMARY KEY NOT NULL,
	`issue_id` text NOT NULL,
	`event_type` text NOT NULL,
	`from_status` text,
	`to_status` text,
	`note` text,
	`actor_role` text,
	`actor_label` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`issue_id`) REFERENCES `issues`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `status_history_issue_idx` ON `status_history` (`issue_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `verifications` (
	`id` text PRIMARY KEY NOT NULL,
	`issue_id` text NOT NULL,
	`resolution_cycle` integer NOT NULL,
	`voter_hmac` text NOT NULL,
	`verdict` text NOT NULL,
	`comment` text,
	`evidence_media_id` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`issue_id`) REFERENCES `issues`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`evidence_media_id`) REFERENCES `evidence_media`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `verifications_issue_cycle_voter_uq` ON `verifications` (`issue_id`,`resolution_cycle`,`voter_hmac`);--> statement-breakpoint
CREATE TABLE `auth_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`refresh_token_hash` text NOT NULL,
	`expires_at` integer NOT NULL,
	`revoked_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `auth_sessions_user_idx` ON `auth_sessions` (`user_id`);--> statement-breakpoint
CREATE TABLE `rate_limit_hits` (
	`key` text NOT NULL,
	`at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `rate_limit_hits_key_at_idx` ON `rate_limit_hits` (`key`,`at`);--> statement-breakpoint
CREATE TABLE `contact_reports` (
	`id` text PRIMARY KEY NOT NULL,
	`contact_id` text NOT NULL,
	`reporter_hmac` text NOT NULL,
	`note` text,
	`created_at` integer NOT NULL,
	`resolved_at` integer,
	FOREIGN KEY (`contact_id`) REFERENCES `escalation_contacts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `contact_reports_open_uq` ON `contact_reports` (`contact_id`,`reporter_hmac`) WHERE resolved_at IS NULL;--> statement-breakpoint
CREATE TABLE `emergency_overrides` (
	`id` text PRIMARY KEY NOT NULL,
	`issue_id` text NOT NULL,
	`resolution_cycle` integer NOT NULL,
	`requested_by` text NOT NULL,
	`note` text NOT NULL,
	`requested_at` integer NOT NULL,
	`approved_by` text,
	`approved_at` integer,
	FOREIGN KEY (`issue_id`) REFERENCES `issues`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`requested_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`approved_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "emergency_overrides_two_people" CHECK("emergency_overrides"."approved_by" IS NULL OR "emergency_overrides"."approved_by" <> "emergency_overrides"."requested_by")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `emergency_overrides_cycle_uq` ON `emergency_overrides` (`issue_id`,`resolution_cycle`);--> statement-breakpoint
CREATE TABLE `issue_flags` (
	`id` text PRIMARY KEY NOT NULL,
	`issue_id` text NOT NULL,
	`reporter_hmac` text NOT NULL,
	`reason` text NOT NULL,
	`note` text,
	`created_at` integer NOT NULL,
	`reviewed_at` integer,
	FOREIGN KEY (`issue_id`) REFERENCES `issues`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `issue_flags_issue_voter_uq` ON `issue_flags` (`issue_id`,`reporter_hmac`);--> statement-breakpoint
CREATE TABLE `moderation_actions` (
	`id` text PRIMARY KEY NOT NULL,
	`issue_id` text NOT NULL,
	`moderator_user_id` text NOT NULL,
	`action` text NOT NULL,
	`reason_code` text,
	`note` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`issue_id`) REFERENCES `issues`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`moderator_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `moderation_actions_issue_idx` ON `moderation_actions` (`issue_id`);--> statement-breakpoint
CREATE TABLE `role_grants` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`actor_user_id` text,
	`from_role` text,
	`to_role` text NOT NULL,
	`assigned_hostels` text NOT NULL,
	`assigned_categories` text NOT NULL,
	`note` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`actor_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `role_grants_user_idx` ON `role_grants` (`user_id`);