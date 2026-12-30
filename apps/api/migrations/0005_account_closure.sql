ALTER TABLE `users` ADD `closed_at` integer;--> statement-breakpoint
-- The history stays append-only but for one thing: a name can be taken out when its owner deletes their account.
DROP TRIGGER `status_history_no_update`;
--> statement-breakpoint
CREATE TRIGGER `status_history_no_update` BEFORE UPDATE ON `status_history`
WHEN NOT (
  NEW.`actor_label` = 'Former resident'
  AND NEW.`id` IS OLD.`id` AND NEW.`issue_id` IS OLD.`issue_id` AND NEW.`event_type` IS OLD.`event_type`
  AND NEW.`from_status` IS OLD.`from_status` AND NEW.`to_status` IS OLD.`to_status` AND NEW.`note` IS OLD.`note`
  AND NEW.`actor_role` IS OLD.`actor_role` AND NEW.`created_at` IS OLD.`created_at`
)
BEGIN
  SELECT RAISE(ABORT, 'status_history is append-only');
END;
