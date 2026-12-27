-- Audit rows are append-only. The BEFORE INSERT triggers close INSERT OR REPLACE, which deletes the old row
-- without firing delete triggers.
CREATE TRIGGER `status_history_no_update` BEFORE UPDATE ON `status_history`
BEGIN
  SELECT RAISE(ABORT, 'status_history is append-only');
END;
--> statement-breakpoint
CREATE TRIGGER `status_history_no_delete` BEFORE DELETE ON `status_history`
BEGIN
  SELECT RAISE(ABORT, 'status_history is append-only');
END;
--> statement-breakpoint
CREATE TRIGGER `status_history_no_replace` BEFORE INSERT ON `status_history`
WHEN EXISTS (SELECT 1 FROM `status_history` WHERE `id` = NEW.`id`)
BEGIN
  SELECT RAISE(ABORT, 'status_history is append-only');
END;
--> statement-breakpoint
CREATE TRIGGER `escalation_logs_no_update` BEFORE UPDATE ON `escalation_logs`
BEGIN
  SELECT RAISE(ABORT, 'escalation_logs is append-only');
END;
--> statement-breakpoint
CREATE TRIGGER `escalation_logs_no_delete` BEFORE DELETE ON `escalation_logs`
BEGIN
  SELECT RAISE(ABORT, 'escalation_logs is append-only');
END;
--> statement-breakpoint
CREATE TRIGGER `escalation_logs_no_replace` BEFORE INSERT ON `escalation_logs`
WHEN EXISTS (SELECT 1 FROM `escalation_logs` WHERE `id` = NEW.`id`)
BEGIN
  SELECT RAISE(ABORT, 'escalation_logs is append-only');
END;
--> statement-breakpoint
CREATE TRIGGER `moderation_actions_no_update` BEFORE UPDATE ON `moderation_actions`
BEGIN
  SELECT RAISE(ABORT, 'moderation_actions is append-only');
END;
--> statement-breakpoint
CREATE TRIGGER `moderation_actions_no_delete` BEFORE DELETE ON `moderation_actions`
BEGIN
  SELECT RAISE(ABORT, 'moderation_actions is append-only');
END;
--> statement-breakpoint
CREATE TRIGGER `moderation_actions_no_replace` BEFORE INSERT ON `moderation_actions`
WHEN EXISTS (SELECT 1 FROM `moderation_actions` WHERE `id` = NEW.`id`)
BEGIN
  SELECT RAISE(ABORT, 'moderation_actions is append-only');
END;
--> statement-breakpoint
CREATE TRIGGER `role_grants_no_update` BEFORE UPDATE ON `role_grants`
BEGIN
  SELECT RAISE(ABORT, 'role_grants is append-only');
END;
--> statement-breakpoint
CREATE TRIGGER `role_grants_no_delete` BEFORE DELETE ON `role_grants`
BEGIN
  SELECT RAISE(ABORT, 'role_grants is append-only');
END;
--> statement-breakpoint
CREATE TRIGGER `role_grants_no_replace` BEFORE INSERT ON `role_grants`
WHEN EXISTS (SELECT 1 FROM `role_grants` WHERE `id` = NEW.`id`)
BEGIN
  SELECT RAISE(ABORT, 'role_grants is append-only');
END;
--> statement-breakpoint
CREATE TRIGGER `room_assignments_no_update` BEFORE UPDATE ON `room_assignments`
BEGIN
  SELECT RAISE(ABORT, 'room_assignments is append-only');
END;
--> statement-breakpoint
CREATE TRIGGER `room_assignments_no_delete` BEFORE DELETE ON `room_assignments`
BEGIN
  SELECT RAISE(ABORT, 'room_assignments is append-only');
END;
--> statement-breakpoint
CREATE TRIGGER `room_assignments_no_replace` BEFORE INSERT ON `room_assignments`
WHEN EXISTS (SELECT 1 FROM `room_assignments` WHERE `id` = NEW.`id`
  -- REPLACE would also delete the row that a unique partial index protects.
  OR (NEW.`source` IN ('REGISTER', 'SELF_CHANGE') AND `user_id` = NEW.`user_id` AND `source` = NEW.`source`))
BEGIN
  SELECT RAISE(ABORT, 'room_assignments is append-only');
END;
