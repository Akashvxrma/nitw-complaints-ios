DROP INDEX `notifications_pending_idx`;--> statement-breakpoint
CREATE INDEX `notifications_inbox_idx` ON `notifications` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `notifications_pending_idx` ON `notifications` (`created_at`) WHERE dispatched_at IS NULL;--> statement-breakpoint
CREATE INDEX `issues_open_idx` ON `issues` (`hostel_code`,`created_at`) WHERE status NOT IN ('Resolved', 'Archived');--> statement-breakpoint
CREATE INDEX `issues_escalation_idx` ON `issues` (`sla_due_at`) WHERE status NOT IN ('Resolved', 'Archived') AND escalation_tier < 3;