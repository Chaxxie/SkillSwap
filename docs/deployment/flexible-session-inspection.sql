-- READ ONLY. For a later separately authorized staging inspection.
-- Capture output privately. Never paste private target metadata into public logs.
START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY;
SELECT DATABASE() AS schema_name, @@server_uuid AS server_uuid,
       VERSION() AS mysql_version, CURRENT_USER() AS database_account;
SHOW SESSION STATUS WHERE Variable_name IN ('Ssl_cipher','Ssl_version');
SHOW GLOBAL VARIABLES WHERE Variable_name IN ('require_secure_transport','event_scheduler','gtid_mode');
SHOW GRANTS;
SELECT migration_name, checksum, finished_at, rolled_back_at, applied_steps_count
FROM _prisma_migrations ORDER BY migration_name;
SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT, DATETIME_PRECISION
FROM information_schema.columns WHERE TABLE_SCHEMA=DATABASE()
AND ((TABLE_NAME='Swap' AND COLUMN_NAME='duration')
 OR (TABLE_NAME='SwapSession' AND COLUMN_NAME='endsAt')
 OR (TABLE_NAME='AuthSession' AND COLUMN_NAME='lastInteractiveAt')
 OR TABLE_NAME='RegistrationConsent') ORDER BY TABLE_NAME,ORDINAL_POSITION;
SELECT TABLE_NAME, TABLE_TYPE, ENGINE FROM information_schema.tables
WHERE TABLE_SCHEMA=DATABASE() ORDER BY TABLE_NAME;
SELECT 'triggers' AS object_type, COUNT(*) AS object_count FROM information_schema.triggers WHERE TRIGGER_SCHEMA=DATABASE()
UNION ALL SELECT 'routines',COUNT(*) FROM information_schema.routines WHERE ROUTINE_SCHEMA=DATABASE()
UNION ALL SELECT 'events',COUNT(*) FROM information_schema.events WHERE EVENT_SCHEMA=DATABASE();
SELECT TABLE_NAME,CONSTRAINT_NAME,COLUMN_NAME,ORDINAL_POSITION,REFERENCED_TABLE_SCHEMA,REFERENCED_TABLE_NAME,REFERENCED_COLUMN_NAME
FROM information_schema.key_column_usage WHERE TABLE_SCHEMA=DATABASE()
ORDER BY TABLE_NAME,CONSTRAINT_NAME,ORDINAL_POSITION;
SELECT TABLE_NAME,INDEX_NAME,NON_UNIQUE,SEQ_IN_INDEX,COLUMN_NAME
FROM information_schema.statistics WHERE TABLE_SCHEMA=DATABASE()
ORDER BY TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX;
SHOW CREATE TABLE Swap;
SHOW CREATE TABLE SwapSession;
ROLLBACK;
