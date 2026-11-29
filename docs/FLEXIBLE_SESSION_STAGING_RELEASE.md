# Flexible sessions: encrypted-file staging backup and release

Updated 2026-11-22. **Preparation and synthetic tests only. No real backup,
real-data restore, Railway modification, service suspension, migration or release
is authorized/executed by this document.** Earlier read-only staging checks remain
point-in-time evidence; revalidate in the approved window.

## Decision and current gates

Use encrypted backup FILES on the existing unencrypted NTFS C: drive. BitLocker,
VeraCrypt, EFS and encrypted volumes are NOT required. Use dedicated user-only
ACL folders outside Git. This replaces the previous encrypted-volume procedure;
**do not use its former --result-file=before-flex.sql / docker-cp plaintext steps**.

The encrypted-file tooling has passed synthetic tests. A real backup remains
BLOCKED: the owner has not established complete event/trigger/routine visibility,
all writers, or their suspension. Event scheduler is ON. Known writer: the Render
staging API; Railway tools, other clients, local scripts and teammates remain to
be checked. A build hold and Auto-Deploy OFF do not stop existing API writes.

Known staging facts: railway / MySQL 8.4.13 / knoxite_staging_app, 31 InnoDB tables,
3 agreements, 2 schedules; baseline 20261117000000_current_release; flexible
migration not applied. These are not frozen backup counts. Strict client TLS and
saved owner identity were verified previously and are rechecked by the backup
helper. No privileged credentials are accessed for this preparation.

require_secure_transport=OFF is intentional and remains unchanged. It is still
an owner security gate before reopening staging. It does not waive strict TLS
for any backup connection. No transport/credential policy is changed here.

## Encryption, key custody and persistence boundaries

`knoxite-backend/development/encryptedStagingBackup.cjs` uses existing Node 22
`node:crypto`: a random 256-bit data key, fresh 96-bit nonce and full 128-bit tag
for AES-256-GCM. The key is saved only in a portable encrypted key-wrap file:
scrypt (N=131072,r=8,p=1, random salt) derives an AES-GCM wrapping key from the
owner's hidden recovery passphrase. No new npm dependency or disk software.

- Choose a strong unique recovery passphrase (minimum 20 characters). It is never
  accepted in argv, printed, written to the repository or sent to MySQL.
- Keep the encrypted key-wrap file separately from backups, with another offline
  recovery copy; keep the passphrase in the owner's existing password manager or
  separate secure recovery record. The helper rejects overlapping key/backup
  directory trees. Folder separation alone is not a second physical recovery copy.
- Retain the reviewed helper/version and key-wrap recovery copy. Recovery is not
  tied to the original Windows account, DPAPI, server certificate or Railway login.
  Lost passphrase/key-wrap means no recovery; there is no password-reset backdoor.
- mysqldump bytes are bounded in RAM (64 MiB SQL; 8 MiB metadata/output limits).
  Export must exit successfully and source row/schema fingerprints must match
  before/after. Only then is AES-GCM ciphertext written and a SHA-256 sidecar
  published. No .sql dump, plaintext metadata bundle or decrypted file is written
  to persistent Windows storage. Oversized/interrupted operations fail, not truncate.
- Docker clients have logging disabled, read-only root filesystems and tmpfs
  scratch/config files; credentials enter via stdin, not argv/Docker environment.
  This prevents Docker's normal stdout logging from recording the SQL dump.
- Verify checks file SHA-256, then authenticates the ENTIRE ciphertext before
  releasing any SQL. The authenticated bundle also binds SQL length/SHA-256,
  source identity, approval evidence hash and table fingerprints.
- Restore accepts no database URL/target override. It creates a NEW owned tmpfs
  fixture, verifies labels/image/loopback port/pristine schemas, then passes the
  already-authenticated SQL directly to its mysql client stdin. No plaintext
  SQL dump file is needed even in that container. Database/scratch paths are
  verified tmpfs, container swap is disabled, logs are disabled and the image
  layer is read-only. Success/failure removes only that verified container.
- Practical limit: plaintext exists in process memory. This tool does not control
  Windows paging, hibernation, crash dumps or VM-host memory handling; it cannot
  give a forensic guarantee about OS-managed memory persistence on unencrypted
  media. It guarantees no application-created plaintext SQL files or Docker logs.
  No OS encryption/memory setting is changed or required by these commands.

Node's authenticated-decryption contract requires discarding plaintext on a failed
`final()`; the helper follows it before database import. [Node crypto documentation](https://nodejs.org/docs/latest-v22.x/api/crypto.html).

Portable format v1: ASCII KNXBAK01 + 16-byte key ID + 12-byte nonce, followed by
AES-GCM ciphertext and a 16-byte tag. The full 36-byte header is authenticated AAD.
Authenticated plaintext is a 4-byte big-endian metadata length, JSON metadata,
then SQL bytes. The separate JSON key-wrap records fixed algorithm/KDF parameters,
salt, nonce, ciphertext and tag; arbitrary/memory-exhausting KDF parameters are
rejected. Retain this format description and reviewed helper for recovery.

## Exact PowerShell preparation and recovery commands

Use the existing reviewed dev-justine checkout, Node 22 and the installed Docker
mysql:8.4 image (8.4.13, pinned by the helper). No passwords/keys in arguments.
The commands accept file PATHS only. Existing folders must already have user-only
ACLs; new dedicated folders are created/protected by the helper. Use local NTFS
for atomic ciphertext publication. No actual owner key was generated by this task.

```powershell
Set-Location C:\KNOXITE\SkillSwap\knoxite-backend
$keyFile = Join-Path $env:LOCALAPPDATA 'Knoxite\backup-keys\staging.keywrap.json'
$backupFile = Join-Path $env:LOCALAPPDATA 'Knoxite\staging-backups\approved-window.knoxite.enc'
$approvalFile = Join-Path $env:LOCALAPPDATA 'Knoxite\staging-backup-review\approval.private.json'

# Local key preparation only: choose/confirm the passphrase at hidden prompts.
node development/encryptedStagingBackup.cjs key-create --key $keyFile
```

Do not overwrite an existing key or backup. Choose a new approved-window filename
for each backup. Preserve the .sha256 sidecar WITH its encrypted backup. Preserve
the key-wrap and recovery passphrase SEPARATELY. Verify the offline key-wrap copy
can unlock a backup before relying on it for disaster recovery.

**Only after a genuine complete owner review, write suspension and separate real
backup authorization**, create the private approval record from the UNAPPROVED
template `docs/deployment/staging-encrypted-backup-approval.example.json` outside
Git. Fill only actual reviewer/date/evidence/target information. Do not fill
confirmed=true merely to satisfy a guard. Object review/authorization must be
within 24 hours, the suspended-writer confirmation within 30 minutes, and the
approval expiry no later than 24 hours from execution. If any object exists,
stop: this narrow table-only dump is not a complete backup of that database.

```powershell
# NOT AUTHORIZED NOW. Run only in the separately approved backup window.
$previousBackupAck = $env:KNOXITE_STAGING_BACKUP_APPROVED
try {
  $env:KNOXITE_STAGING_BACKUP_APPROVED = 'true'
  node development/encryptedStagingBackup.cjs backup --key $keyFile --backup $backupFile --approval $approvalFile
  if ($LASTEXITCODE -ne 0) { throw 'No verified backup; stop.' }
} finally { $env:KNOXITE_STAGING_BACKUP_APPROVED = $previousBackupAck }
```

Real backup is disabled by default. The flag alone is insufficient: missing,
incomplete, expired or wrong-target approval, TLS/UUID/account/grants/history/
schema mismatch, visible unsupported objects or changed source fingerprints fail
closed. Existing app credentials come only from the approved private staging
operator configuration; there is no dotenv/root/production fallback.

Offline authenticated verification/decryption check (no database or Docker needed
beyond installed repository dependencies; encrypted artifacts only):

```powershell
node development/encryptedStagingBackup.cjs verify --key $keyFile --backup $backupFile
if ($LASTEXITCODE -ne 0) { throw 'Incorrect key, corrupted/incomplete artifact, or failed authentication.' }
Get-FileHash -Algorithm SHA256 -LiteralPath $backupFile
```

**Only after separate approval for restoring real staging data into a disposable
local fixture** (this never points at Railway):

```powershell
$previousRestoreAck = $env:KNOXITE_STAGING_RESTORE_APPROVED
try {
  $env:KNOXITE_STAGING_RESTORE_APPROVED = 'true'
  node development/encryptedStagingBackup.cjs restore --key $keyFile --backup $backupFile
  if ($LASTEXITCODE -ne 0) { throw 'Restore not verified; do not migrate staging.' }
} finally { $env:KNOXITE_STAGING_RESTORE_APPROVED = $previousRestoreAck }
```

Both recovery commands ask for the hidden passphrase. Restore checks the entire
bundle first, creates its own new fixture (no reuse of protected/existing databases),
compares the full dataset and removes the fixture even on a failed import.
Do not pipe a decoder into mysql manually: unauthenticated GCM plaintext must
never be imported before the final tag is verified. No app, email or Google login
is started against the restored real account data.

## Integrity, preservation and source backup prerequisites

For every base table the helper captures column names, row count, sorted SHA-256
fingerprints of ALL columns of ALL rows (including NULL, decimal, Unicode and
binary-safe representations), and SHOW CREATE TABLE SHA-256. The aggregate and
full schema fingerprints are authenticated/encrypted with the dump. The restore
must match every table/schema/count/data hash exactly; this includes users,
agreements, schedules, confirmations, reviews, consent and migration history.
A same-count data change is detected. SQL errors, missing rows/tables and schema
changes fail verification. Existing records are not modified to fit a baseline.

The previous fixed-format read-only SQL files remain available for manual
inspection and later migration comparison. In a pre-migration backup/restore,
require the entire migration ledger unchanged. After a later authorized flexible
migration, require original ledger/business rows unchanged plus exactly one
successful reviewed new migration. Do not force future counts back to 3/2.

The helper independently checks strict native TLS with owner CA/leaf/hostname,
restricted application identity/UUID/version, schema-only grants, exact successful
baseline checksum and pre-flexible/session-consent schema. It rejects views,
non-InnoDB tables, visible triggers/routines/events and cross-schema references.
But restricted visibility does NOT establish complete absence: the owner review
below remains mandatory. It does not disable the event scheduler or change
require_secure_transport. Human suspension is still necessary: matching snapshots
can detect net changes but cannot prove no writer ran and reverted its changes.

### Owner-only read-only inventory — not performed by the assistant

Use an ALREADY-authorized account/session with sufficient metadata visibility;
do not grant new privileges or give the app global access. Use the same strict
TLS and saved staging UUID checks. Run
`docs/deployment/staging-owner-inventory.sql` privately. It contains SELECT/SHOW
only and intentionally omits event/routine/trigger bodies and live query text.

1. Check database railway, server UUID, TLS, CURRENT_USER/CURRENT_ROLE and effective
   grants. Account selection/privilege coverage must be established before counts
   can be interpreted. Review grants supplied by active roles too.
2. EVENT covering railway is needed for event visibility; TRIGGER covering every
   staging table is needed for triggers. SHOW_ROUTINE (or an existing equivalent
   owner privilege) establishes visibility across all routines. Merely being a
   routine definer/seeing some routines is not enough for database-wide absence.
   Do not run GRANT/SET ROLE as part of this read-only script. If active privileges
   are insufficient, request a provider-owner inventory/attestation instead.
   In an already-approved native mysql session, run
   `SOURCE C:/KNOXITE/SkillSwap/docs/deployment/staging-owner-inventory.sql;`
   (or `SOURCE /ops/staging-owner-inventory.sql;` if the approved client has that
   read-only mount). This does not ask the assistant to obtain privileged access.
3. Record complete counts and the names/statuses of any objects in the owner's
   private evidence, with reviewer/date/reference. A zero result with unproven
   privilege coverage remains UNKNOWN. Any nonzero object blocks this narrow
   backup; separately review capture/restore requirements rather than skip it.
4. Optional connection summary requires an already-authorized PROCESS-capable
   owner session. Do not print full PROCESSLIST/SQL text, tokens or student data.
   Connections are only an observation, not proof of no future reconnects/jobs.

Official visibility references: [MySQL INFORMATION_SCHEMA privileges](https://dev.mysql.com/doc/refman/8.4/en/information-schema-introduction.html),
[events](https://dev.mysql.com/doc/refman/8.4/en/information-schema-events-table.html),
[triggers](https://dev.mysql.com/doc/refman/8.4/en/information-schema-triggers-table.html),
[routines](https://dev.mysql.com/doc/refman/8.4/en/stored-routines-privileges.html).

### Owner writer checklist — all still require confirmation

- Render knoxite-backend-staging, every running instance/replica and worker/cron
  service using staging credentials. Include auth activity/logout, registration,
  Google onboarding, profile/admin edits, requests, schedules, confirmations,
  reviews, chat/forum and assessment writes through the API.
- MySQL events/jobs when event_scheduler=ON; identify all enabled events and
  relevant routine/trigger entry points. Do not disable global settings now.
- Railway Data/SQL editors, DBeaver/workbench, Prisma Studio (all machines), local
  scripts, migrators, verification/provisioning tools and teammate connections.
- Other services/automations/CI using any staging writer account; establish who
  holds those credentials without copying or exposing passwords.
- Assign an owner/contact and pause/drain/reconnect plan to every writer; record
  evidence and confirm suspension immediately before capture. API Auto-Deploy OFF
  and Vercel build hold do not suspend existing requests or direct DB clients.
- Separately authorize staging-only suspension and wait for in-flight work/DDL to
  finish. The app lacks PROCESS visibility; obtain owner confirmation. Never use
  frontend closure alone or revoke/change credentials as an improvised fence.

## Synthetic validation and limits

Run only synthetic tests with:

```powershell
node --test --test-concurrency=1 development/encryptedStagingBackup.test.cjs
node --test dist/tests/ci-isolation.test.js
```

Encryption tests cover round trip, wrong passphrase/key, altered key envelope,
corrupted ciphertext/header/tag, truncated artifact, checksum mismatch, no overwrite,
key/backup separation, interrupted/empty exports, source changes, default refusal
of real operations and missing owner review. Real local MySQL tests use synthetic
records only, including decimal/NULL/Unicode, varied durations and full row/schema
fingerprints. An authenticated but incomplete SQL import and an SQL error must
fail and remove only the newly owned fixture.

Final run: **10 passed, 0 failed, 0 skipped** (73.5 seconds), including successful
synthetic MySQL export/restore and both failed-restore cases. The same-count
decimal change altered the row fingerprint while schema/counts stayed unchanged.
The existing CI-isolation guard tests also passed **2/2**. Node syntax checks passed.
Two initial platform-check failures were corrected: Windows PowerShell module
autoload was avoided by using its native ACL API; Docker's --tmpfs entries are
validated in HostConfig.Tmpfs and with actual Linux filesystem-type checks.
No ACL, tmpfs or isolation check was removed or weakened. No full app/UI suite
was rerun because application code and business rules were unchanged.

Files changed for this encrypted-file preparation: the encryptedStagingBackup.cjs
helper and its .test.cjs; the existing fourBlockersEnvironment.cjs (opt-in private
ACL/no-log/read-only/tmpfs/no-container-swap mode, default behavior unchanged);
this runbook; staging-owner-inventory.sql; the unapproved JSON template; and the
release manifest hashes/readiness metadata. No package dependency was added.

No real Railway backup, privileged inventory access, Render suspension, migration,
credential/transport change, commit, push or deployment occurred in this task.

## Release scope and local evidence

Base commit: `de7ec03196e8ba1d28d0b9fe34b91cefd9ea13a0`, branch `dev-justine`.
`main` remains `7065ebf60b3c966c72bcca24c24b15f447b6490d`.
The exact 19 feature files plus 2 required loader dependencies and their SHA-256
hashes are in `docs/deployment/FLEXIBLE_SESSION_RELEASE_MANIFEST.json`.
Include this runbook, its two SQL inspection files and the manifest as operator
documentation when reviewing the eventual release; no files are staged now.

- Current agreement/calendar files import untracked `PageSkeleton.tsx`, which
  imports the existing Skeleton primitive. Include it and the primitive's
  reduced-motion change. This is the selected release scope; do not include all
  other skeleton wiring, legal/signup/tour/admin UI changes as a side effect.
- Existing committed `useLiveSwap`, ReciprocalExchange, theme, auth, scoring,
  CI and dependency-security work already provide the other dependencies.
- Exclude unrelated `lib/config.ts` temporary-verification guard, provisioning
  scripts/tests, `.gitignore` edits, TLS-profile tooling/backups, private review
  files, assessment content and unfinished UI work. Existing ignored private
  files must remain ignored; never use `git add .` or force-add secrets.
- An isolated export of HEAD plus only the 21 selected files passed frontend
  TypeScript/build, backend TypeScript compilation, and **8/8 focused desktop/
  mobile browser tests**. It shares installed dependency directories, not .env
  files or private settings; it is not evidence of a fresh npm install.
- Reuse the **9/9 disposable MySQL 8.4 integration passes** documented in
  `FLEXIBLE_SESSION_AGREEMENTS.md`; they were not rerun for this documentation.
  Vite's existing large-bundle advisory remains.

Migration SHA-256:
`623cbcee093ccad1468558e314e0c73fd3ce7456ecbcae4735a757e9c49ef718`.
It contains exactly:

```sql
ALTER TABLE `Swap` MODIFY `duration` INTEGER NULL DEFAULT NULL;
ALTER TABLE `SwapSession` ADD COLUMN `endsAt` DATETIME(3) NULL;
```

No other columns, data updates, indexes or keys change. Earlier applied migrations
are unchanged. The real rehearsal compared old/new rows, all other columns, keys
and indexes, and verified zero Prisma schema drift.
This checkout has `core.autocrlf=true`; the rehearsed migration currently uses LF.
Verify the byte checksum again in the operator checkout and reviewed Git blob
before execution. A `git archive` export preserves committed bytes. Do not accept
a CRLF-converted checksum or edit previously applied migrations to make it pass.

Local verification commands (no hosted access):

```powershell
Set-Location C:\KNOXITE\SkillSwap
Get-FileHash -Algorithm SHA256 knoxite-backend/prisma/release/migrations/20261121000000_flexible_session_ranges/migration.sql
git diff --check
git diff -- knoxite-backend/prisma/migrations knoxite-backend/prisma/release/migrations/20261117000000_current_release/migration.sql
```

Before any future staging, recheck all manifest hashes. The manifest also includes
documentation whose hashes must be refreshed if edited. Future selective Git
staging/commit/push must receive separate authorization; do not infer it here.

## Later authorized migration and coordinated release

First repeat identity/TLS/grant inspection for the restricted staging migrator
using its separate private client file; its expected grants are schema-scoped
SELECT/INSERT/UPDATE/DELETE/CREATE/ALTER/DROP/INDEX/REFERENCES, no root/global/grant
option. Stop if locked or unavailable; unlocking needs owner authorization.
The backup is not usable for rollback until the isolated comparison passes.

After explicit migration authorization only, the operator supplies the existing
strict-TLS migrator DATABASE_URL into this process environment privately, using
the approved secret mechanism. Do not write .env, pass a URL in argv, echo it,
or replace Render's application credentials. First validate it with the existing
`validateStagingUrl` function and a reviewed private StagingTarget record (role
`migration`, exact host/port/railway/UUID/CURRENT_USER/CA hash). The populated
target must pass `inspectFreshReleaseTarget`, NOT the empty-only inspector.

```powershell
# ONLY after the read-only migrator identity/grant checks, restore proof,
# writer fence and separate migration authorization. No URL is passed in argv.
$priorReleaseDbUrl = [Environment]::GetEnvironmentVariable('DATABASE_URL','Process')
$priorReleaseTarget = $env:KNOXITE_STAGING_TARGET_FILE
$priorReleaseAck = $env:KNOXITE_RELEASE_PREFLIGHT_APPROVED
$env:KNOXITE_STAGING_TARGET_FILE = Read-Host 'Absolute reviewed migrator StagingTarget JSON path'
$privateReleaseUrl = Read-Host 'Existing restricted migrator strict-TLS URL (private local prompt)' -AsSecureString
$releaseBstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($privateReleaseUrl)
try {
 $env:DATABASE_URL = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($releaseBstr)
 @'
const fs=require('fs'),path=require('path');
const {validateStagingUrl}=require('./dist/scripts/staging-preflight.js');
const c=JSON.parse(fs.readFileSync(path.join(process.env.LOCALAPPDATA,'Knoxite/staging-admin/target.private.json'),'utf8'));
const p=JSON.parse(fs.readFileSync(c.ownerProfilePath,'utf8'));
const t=JSON.parse(fs.readFileSync(process.env.KNOXITE_STAGING_TARGET_FILE,'utf8'));
if(t.role!=='migration'||t.database!=='railway'||t.host!==p.host||t.port!==p.port||t.serverUuid!==p.serverUuid||t.caSha256!==p.caSha256||!/^knoxite_staging_migrator@/.test(t.currentUser))throw Error('Private staging target mismatch');
validateStagingUrl(process.env.DATABASE_URL,t);
console.log('Restricted strict-TLS staging migration URL validated; no write executed.');
'@ | node
 if ($LASTEXITCODE -ne 0) { throw 'Invalid staging migrator URL; no migration.' }
 $env:KNOXITE_RELEASE_PREFLIGHT_APPROVED = 'true'
 node dist/scripts/release-preflight.js
 if ($LASTEXITCODE -ne 0) { throw 'Unknown or inconsistent release history.' }
 node node_modules/prisma/build/index.js migrate deploy --schema prisma/release/schema.prisma
 if ($LASTEXITCODE -ne 0) { throw 'Keep writers fenced; inspect partial DDL.' }
} finally {
 [Environment]::SetEnvironmentVariable('DATABASE_URL',$priorReleaseDbUrl,'Process')
 $env:KNOXITE_STAGING_TARGET_FILE=$priorReleaseTarget
 $env:KNOXITE_RELEASE_PREFLIGHT_APPROVED=$priorReleaseAck
 [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($releaseBstr)
 $privateReleaseUrl.Dispose()
}
```

No generic db push/reset, historical-chain deploy, baseline/resolve, account
initialization or automatic migrations in hosting build/start. Clear the
process-only secret variables when done. After the authorized migration,
repeat the two inspection SQL files with an `after.private.log` tee. Expect the
second successful ledger row with the exact reviewed checksum, duration nullable/
null default, endsAt nullable DATETIME(3); all existing endsAt values null and all
old row hashes/counts/keys/indexes unchanged. Do not start the backend on a partial
schema. MySQL ALTER statements autocommit; do not blindly retry/resolve failures.
For the ledger hashes, require the original baseline row unchanged plus exactly
one successful reviewed flexible-session row after migration. For backup versus
pre-migration restore, require the entire ledger hash list unchanged. Do not force
later counts back to today's 3 agreements/2 schedules: preserve the new frozen
window's complete source dataset, with all 31 (or separately reviewed changed)
base-table counts/checksums matched. Fail on any unexplained difference.
Before reopening writes also require zero from
`SELECT COUNT(*) FROM SwapSession WHERE endsAt IS NOT NULL;` in the post-migration
mysql session. Repeat the native TLS probe immediately before a migration window;
stop if the target, certificates, client file or network route changed.

| Target | Later approved settings/order |
|---|---|
| Render staging | `knoxite-backend-staging`, dev-justine, root `knoxite-backend`; build `npm ci --include=dev && npm run db:generate && npm run build`; start `npm start`; NODE_ENV=production, HOST=0.0.0.0, provider PORT. Preserve strict-TLS app URL, JWT, OAuth, timeout, consent and CORS settings. New startup requires the migrated schema. Health plus authorized DB reads must pass before frontend promotion. |
| Vercel staging | Only project serving knoxite.vercel.app; Vite/repo root, npm ci, npm run build, dist. Verify actual environment has `VITE_API_BASE_URL=https://knoxite-backend-staging.onrender.com/api`. Rebuild at the exact reviewed commit after backend verification, then promote only within staging. Vercel's environment may be named Production for this separate staging project; do not edit the real production project. |

Until reopening, permit only approved smoke operators through the chosen write
fence. Platform stop/suspend/build-hold controls and any network restriction must
be verified by the owner; no hosted capability or current setting was inspected.
If selective smoke access is unavailable, approve a controlled alternate sequence
before the window. Do not claim a Vercel password page secures the API.

## Post-release acceptance and rollback

- Approved synthetic test identities only: login; student/admin separation;
  unchanged session deadlines. Never generate history on real student accounts.
- New agreement: only Total Sessions, valid bounds, explicit consent, bilateral
  same-version approvals; stale/changed terms cannot retain obsolete approvals.
- Schedule two different durations; local/UTC values survive refresh and Back.
  Missing/invalid ends, past starts, unapproved/closed exchanges, outsiders and
  invalid numbers fail. Acknowledged schedules remain locked.
- Before end: confirmation blocked. At/after end: each participant confirms;
  repeats are idempotent; elapsed time never auto-confirms. 3/5 shows 60%.
- Sessions complete: reviews available, exchange still ongoing until both valid
  reviews. Closed agreement stays read-only. Existing fixed-hour agreements and
  historical schedules remain unchanged/readable; no synthetic retroactive edits.
- Verify frontend Network calls reach staging API only; check mobile/desktop,
  both themes, fresh/stale tabs, assessments and unchanged scoring displays.
- Before any flexible writes, previous app/verified backup may support an
  approved rollback. After null-duration agreements or ranges exist, old code
  can reject/misinterpret them: fence writes and prefer a forward fix. Do not
  drop endsAt, fill fake hours or restore an old backup over newer history.
  Any restore/down-migration requires a separate data-recovery decision.

**Remaining approval gates:** owner recovery-passphrase/key custody and private
output folders, owner-complete object/writer inventory, write suspension/window,
actual encrypted backup and isolated real-data restore. Disk encryption is NOT
a prerequisite. Previous read-only Railway checks remain point-in-time evidence;
revalidate inside the approved window. Deployment holds are
owner-confirmed, not dashboard-inspected here. Migration, release scope,
commit/push, Render/Vercel rollout, smoke-test data and reopening require later
separate authorization. require_secure_transport=OFF remains an owner security
gate before reopening. No real backup, real-data restore, migration or rollout is
claimed complete by this runbook.
