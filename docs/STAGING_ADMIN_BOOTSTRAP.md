# First staging administrator — guarded operator procedure

2026-11-18. Owner-authorized staging only: frontend `https://knoxite.vercel.app`, API `https://knoxite-backend-staging.onrender.com`, owner-confirmed Railway schema `railway`.

**Status: tool prepared; no staging administrator created.** Live public checks: frontend `/login` 200, backend `/api/health` 200/ok, unauthenticated `/api/admin/assessments` 401. These do not prove the backend's database identity or an authenticated administrator login.

## Current blocker

The owner-downloaded certificate does not cover the public proxy hostname. The last live TLS-only probe also returned `SELF_SIGNED_CERT_IN_CHAIN`. No database authentication or write was attempted. The new tool refuses to load/send application passwords until strict certificate, hostname and owner-leaf verification passes. Do not use `accept_invalid_certs`, disable Node TLS validation, reuse root or redirect the localhost administrator tool.

An owner-authorized infrastructure correction or another independently verified secure operator route is required before actual provisioning. This task did not authorize/perform certificate replacement, service changes or redeployment. An existing SSH tunnel alone does not establish strict MySQL TLS for the deployed application. See [Railway verification](RAILWAY_READ_ONLY_TLS_VERIFICATION.md). Do not blindly replace trusted certificates with certificates obtained from the failing public endpoint.

## Prerequisites

- Independently authenticated owner evidence binding the actual Railway service/server UUID to these staging web services. The existing private profile supplies the owner-obtained UUID and public certificate hashes; it is not treated as live verification by itself.
- Corrected trusted certificates/profile and successful native strict TLS verification.
- The existing private credentials file must contain the **actually installed** `knoxite_staging_app` credentials. Its existence alone is not evidence that the SQL user was provisioned. The utility checks `CURRENT_USER()`, schema-scoped DML grants and the server UUID. No SQL accounts/grants are created.
- The exact completed release migration/checksum, session-timeout column and consent constraints must already exist. No migration/reset/synchronization occurs.
- For this initial bootstrap procedure, User, ExternalIdentity and AuthSession must all be empty. If students or any administrator already exist, it stops: report only the safe error; obtain a target-specific preservation review rather than deleting users or overriding this guard.
- Choose a separate administrator email you control. In your private terminal record the genuine identity/control review reference and date. Explicitly attest initial ADMIN verification. This is an **owner-attested administrator bootstrap**, not delivered mailbox verification, faculty approval or fabricated student consent. If you cannot make this attestation, stop; normal real mailbox verification remains necessary.

## Commands — your own Windows terminal only

The utility runs locally; no Git push, hosted utility endpoint or backend redeployment is necessary. It never reads an inherited DATABASE_URL or dotenv file.

```powershell
cd C:\KNOXITE\SkillSwap\knoxite-backend
npm run build
node dist/scripts/staging-admin.js configure
node dist/scripts/staging-admin.js check
```

Configure prompts for file **paths**, not credential contents:

- Owner profile: `C:\Users\Admin\AppData\Local\Knoxite\railway-staging-readonly\profile.private.json`.
- Existing credentials: `C:\Users\Admin\AppData\Local\Temp\knoxite-staging-release-2NQe6o\staging-credentials.private.json`.
- Independently confirmed SQL account (`CURRENT_USER()`), normally `knoxite_staging_app@%`; do not guess if the account host differs.
- Actual target ownership review reference/date, without secrets.

Local target metadata is saved exclusively under `%LOCALAPPDATA%\Knoxite\staging-admin\target.private.json`, restricted to the Windows operator. No passwords are copied into this file. Configuration refuses overwrite. `check` performs read-only database/schema/grant/account preflight. **The present certificates will block it. Do not proceed to creation unless it passes.**

After a genuine successful `check`, using the owner's explicit authorization for this one staging ADMIN:

```powershell
node dist/scripts/staging-admin.js create
```

Privately enter the separate admin email/name and actual identity-review reference/date. Confirm the exact displayed target and owner-attestation statement by typing the requested phrase. The utility generates a 48-character cryptographic password, bcrypt-hashes at cost 12, protects the password with Windows CurrentUser DPAPI and writes an exclusive private receipt **before** attempting the insert. Neither password nor JWT/database credentials are printed. No new Google identity is created.

Within one serializable transaction it rechecks database identity, release/schema readiness, scoped grants and empty-account preconditions, then inserts exactly one ADMIN User. It never promotes/updates an existing user or seeds academic/assessment data. `emailVerifiedAt` records the explicitly attested initial-admin trust decision; the private receipt preserves its precise basis and timestamp.

It then uses normal HTTPS password login, verifies the same User ID/ADMIN role, reads the authorized assessment directory, verifies 15-minute idle/four-hour absolute session limits, logs out and checks the token is rejected. No secret responses/question banks are printed or stored. API verification creates/revokes only its own admin test session. If verification fails **after creation**, the new account may exist; the output says so. Do not rerun `create`, overwrite receipts, reset the database or provision a second administrator.

```powershell
node dist/scripts/staging-admin.js verify
node dist/scripts/staging-admin.js copy-password
```

`verify` retries normal authentication checks using the existing receipt; it does not recreate accounts. `copy-password` checks current DB identity, role, bcrypt password and lack of Google identities, prints the admin email only in your terminal and copies the password without printing it. Use the same Windows user. Keep the private receipt outside Git and store credentials in your password manager.

Open an InPrivate window at `https://knoxite.vercel.app/login`, use email/password, and clear your clipboard. Open `/admin/assessments?section=academic` only after successful administrator verification. **Academic initialization has not been executed by this procedure.** Inspect existing program state before any separately authorized initialization.

## Failure, audit and preservation

- Private audit/credential receipt: `%LOCALAPPDATA%\Knoxite\staging-admin\administrator.private.json`. It includes target UUID, new User ID, identity/ownership reference, real timestamp, migration hash, explicit verification-method description and DPAPI ciphertext. Do not share its contents. A pre-insert receipt may exist after a rolled-back/failed attempt; it is an intent record, not proof of account creation.
- No overwrites/retries/promotions on conflicting identities. Existing localhost accounts, OAuth allowlist, production, main, recovery-1 and original DB are not accessed.
- Transaction failure rolls back its insert. Failure after commit does not trigger account deletion, role changes or whole-database rollback. Diagnose privately; any account suspension/revocation/recovery must target only the newly created staging admin and requires its own reviewed action.
- On failed API logout, review/revoke that newly generated administrator test session through an authorized operator procedure. The tool does not claim verified logout when it failed.
- Only the operator's provisioning intent is recorded locally; no new audit schema/table or security exception was added to the server. Student registration, verification, consent and role restrictions remain unchanged.

## Files and verification

- `knoxite-backend/scripts/staging-admin.ts`: guarded operator CLI; existing role, bcrypt and authentication architecture; no API route or business-rule changes.
- `knoxite-backend/tests/staging-admin.test.ts`: eight synthetic tests for target restrictions, protected databases, empty-account/conflict guards, ADMIN-only insert, API role checks, timeout policy and revocation. No live accounts or database used.
- This document.

Backend build passed. **12 focused tests passed** (eight new bootstrap tests plus four existing staging identity/grant tests). All account/API verification in those tests is mocked and is not a claim that a hosted administrator exists. Live authenticated tests and account creation remain blocked on secure connectivity and private operator inputs. No commit, push, migration or deployment performed.
