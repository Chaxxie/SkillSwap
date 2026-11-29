ALTER TABLE `StudentSuspension`
    MODIFY COLUMN `durationDays` INTEGER NULL,
    ADD COLUMN `durationMinutes` INTEGER NULL AFTER `durationDays`,
    ADD CONSTRAINT `StudentSuspension_duration_unit_check` CHECK (
        (`durationDays` IS NOT NULL AND `durationMinutes` IS NULL)
        OR (`durationDays` IS NULL AND `durationMinutes` IS NOT NULL AND `durationMinutes` IN (60, 180))
    );
