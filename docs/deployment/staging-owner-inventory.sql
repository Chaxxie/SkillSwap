-- OWNER READ-ONLY INVENTORY. Do not run using unreviewed/privileged credentials.
-- An authorized owner must confirm effective privilege coverage before interpreting zero.
-- No object bodies, passwords, tokens or live query text are requested.
SELECT DATABASE() AS database_name,@@server_uuid AS server_uuid,VERSION() AS mysql_version,
       CURRENT_USER() AS authenticated_account,CURRENT_ROLE() AS active_roles;
SHOW SESSION STATUS WHERE Variable_name IN ('Ssl_version','Ssl_cipher');
SHOW GLOBAL VARIABLES WHERE Variable_name IN ('event_scheduler','require_secure_transport');
SHOW GRANTS;
SELECT EVENT_SCHEMA,EVENT_NAME,STATUS,EVENT_TYPE,EXECUTE_AT,INTERVAL_VALUE,INTERVAL_FIELD,
       STARTS,ENDS,LAST_EXECUTED
FROM information_schema.events WHERE EVENT_SCHEMA='railway' ORDER BY EVENT_NAME;
SELECT COUNT(*) AS visible_event_count FROM information_schema.events WHERE EVENT_SCHEMA='railway';
SELECT TRIGGER_SCHEMA,TRIGGER_NAME,EVENT_OBJECT_SCHEMA,EVENT_OBJECT_TABLE,ACTION_TIMING,EVENT_MANIPULATION
FROM information_schema.triggers WHERE TRIGGER_SCHEMA='railway' ORDER BY TRIGGER_NAME;
SELECT COUNT(*) AS visible_trigger_count FROM information_schema.triggers WHERE TRIGGER_SCHEMA='railway';
SELECT ROUTINE_SCHEMA,ROUTINE_NAME,ROUTINE_TYPE,SECURITY_TYPE,CREATED,LAST_ALTERED
FROM information_schema.routines WHERE ROUTINE_SCHEMA='railway' ORDER BY ROUTINE_TYPE,ROUTINE_NAME;
SELECT COUNT(*) AS visible_routine_count FROM information_schema.routines WHERE ROUTINE_SCHEMA='railway';
-- OPTIONAL: run the following separately only with established PROCESS visibility.
-- This cannot discover every service that may reconnect later. Never select INFO.
-- SELECT USER,COMMAND,COUNT(*) AS connections FROM information_schema.PROCESSLIST
-- WHERE DB='railway' GROUP BY USER,COMMAND ORDER BY USER,COMMAND;
