-- READ ONLY. Existing business rows must match while ALL staging writers are fenced.
-- Backup/restore ledger rows match exactly; migration adds one reviewed ledger row.
-- Old columns only: new nullable endsAt is checked separately after migration.
START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY;
SELECT 'Swap' AS table_name,COUNT(*) AS rows_count FROM Swap
UNION ALL SELECT 'SwapSession',COUNT(*) FROM SwapSession
UNION ALL SELECT 'SessionConfirmation',COUNT(*) FROM SessionConfirmation
UNION ALL SELECT 'Review',COUNT(*) FROM Review
UNION ALL SELECT 'User',COUNT(*) FROM User
UNION ALL SELECT 'SwapRequest',COUNT(*) FROM SwapRequest
UNION ALL SELECT 'Message',COUNT(*) FROM Message
UNION ALL SELECT 'AuthSession',COUNT(*) FROM AuthSession
UNION ALL SELECT 'RegistrationConsent',COUNT(*) FROM RegistrationConsent;
SELECT 'Swap' AS table_name,id,SHA2(CAST(JSON_ARRAY(id,status,requesterId,receiverId,offeredSkillId,wantedSkillId,
 requestId,integrityVerified,agreementVersion,requesterApprovedAt,receiverApprovedAt,completedAt,cancelledAt,
 duration,sessions,requesterSessions,receiverSessions,createdAt,updatedAt) AS CHAR),256) AS row_sha256
FROM Swap ORDER BY id;
SELECT 'SwapSession' AS table_name,id,SHA2(CAST(JSON_ARRAY(id,swapId,sessionNumber,scheduledAt,meetingLink,createdAt,updatedAt) AS CHAR),256) AS row_sha256
FROM SwapSession ORDER BY id;
SELECT 'SessionConfirmation' AS table_name,id,SHA2(CAST(JSON_ARRAY(id,swapId,participantId,sessionNumber,confirmedAt) AS CHAR),256) AS row_sha256
FROM SessionConfirmation ORDER BY id;
SELECT 'Review' AS table_name,id,SHA2(CAST(JSON_ARRAY(id,swapId,reviewerId,revieweeId,rating,isValidated,comment,createdAt) AS CHAR),256) AS row_sha256
FROM Review ORDER BY id;
SELECT migration_name,SHA2(CAST(JSON_ARRAY(id,checksum,finished_at,migration_name,logs,rolled_back_at,started_at,applied_steps_count) AS CHAR),256) AS row_sha256
FROM _prisma_migrations ORDER BY migration_name,id;
-- These output SQL statements only. Review/run them privately in this client:
-- all-table counts and extended checksums establish the backup/restore baseline.
SELECT CONCAT('SELECT ',QUOTE(TABLE_NAME),' AS table_name, COUNT(*) AS rows_count FROM `',TABLE_NAME,'`;') AS count_statement,
       CONCAT('CHECKSUM TABLE `',TABLE_NAME,'` EXTENDED;') AS checksum_statement
FROM information_schema.tables WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME;
ROLLBACK;
