# Temporary staging student verification — implementation for review

2026-11-18. **Implemented locally; disabled; not deployed or activated. No hosted database/API calls, student approvals or account changes were performed for this task.**

## Proposed operation

Use a private local administrator CLI, not a new public HTTP endpoint or global login exception. Students register through the existing `/signup` using eligible institutional addresses, passwords, an allowed college/year and explicit consent. Existing registration already persists an unverified account when delivery fails and honestly returns `verificationSent: false`. Login remains blocked until normal mailbox verification or this separately authorized staging procedure succeeds.

The CLI authenticates the existing staging password administrator using the normal HTTPS login, ADMIN-protected directory and session-status APIs. It also checks the administrator's live role, suspension, token version, session revocation, idle and absolute expiry inside the database transaction. A student, anonymous caller or expired administrator cannot authorize verification.

For an approved **exact User ID + institutional email**, the tool checks password-based STUDENT (`USER`) role, no linked Google identity, suspension, approved academic selection, and an existing acceptance record for the actual approved notice version. It does not create accounts, fabricate consent, set passwords, grant roles or enable Google. Only `User.emailVerifiedAt` is assigned during verification. Existing login, authorization, 30-minute/eight-hour student sessions, skill/profile/exchange rules remain authoritative.

This is **administrator-authorized staging test verification**, not evidence of inbox delivery, genuine mailbox ownership, current enrollment, university approval or participant evaluation results. Keep all such accounts and research artifacts isolated from production. No test status, profiles, swaps or ratings may be copied into production as genuine verified data.

## Isolation and default-disabled gates

- `KNOXITE_STAGING_STUDENT_VERIFICATION_ENABLED` must equal `true` **only in the local operator terminal**. Unset, false or malformed values refuse operation before opening a database connection.
- `KNOXITE_OPERATOR_CONTEXT=staging` is also required. Production NODE_ENV, Render/Vercel execution, local OAuth and synthetic sandbox execution contexts are refused.
- API `loadConfig` refuses the operator flag entirely, even on staging. **Never add it to Render, Vercel or production settings.** With it unset, API authentication behavior is unchanged. No public verification endpoint was added.
- Reuses the existing guarded staging target: exact `https://knoxite.vercel.app`, `https://knoxite-backend-staging.onrender.com`, independent Railway server UUID/schema identity, strict CA/hostname/leaf pin, restricted application account, schema-scoped DML grants, release migration checksum and session/consent schema checks. No root or dotenv fallback.
- Private reviews require the exact administrator ID, server UUID, eligible unique account IDs/emails, genuine per-account approval references, actual notice version and a defined expiry. Private review changes do not require source changes.
- No schema migration, server-side bypass, application verification flag change, email-delivery integration or hosted setting change is needed to use this local operator procedure after authorization. The small server startup guard takes effect only in a later authorized release; the CLI is not imported by API routes.

## Future operator instructions — do not execute until separately authorized

Use the Windows account that owns the protected staging administrator receipt. Do not run from a hosted shell. The existing administrator's DPAPI-encrypted password is reused privately; it is never printed or saved in the review or audit. The normal HTTPS session created by this CLI is logged out in `finally`.

```powershell
cd C:\KNOXITE\SkillSwap\knoxite-backend
npm run build
node dist/scripts/staging-student-verification.js prepare
```

`prepare` creates only a protected, **incomplete** `%LOCALAPPDATA%\Knoxite\staging-admin\student-review.private.json`. It creates no session, connection, approval or account. It refuses overwrite, and refuses replacing a review/key where audit history exists. This command has not been run for this task.

Privately complete these fields; do not paste the file into chat or Git:

- `approvalReference`: actual testing authorization, responsible reviewer and date; no fabricated enrollment/subject approvals.
- `expiresAt`: actual approved testing-window end in UTC ISO format.
- `noticeVersion`: exact current approved value returned by staging `/api/auth/academic-options` under `registrationPolicy.noticeVersion`. Do not invent a version or approve placeholder legal text.
- `accounts`: objects with `userId`, normalized `email`, and an individual `approvalReference`. Use IDs from the existing ADMIN Student Management directory after normal student registration. Confirm each tester's authorization privately. The CLI has no arbitrary-name/email-only approval, wildcard or automatic registration path.

Generated target/admin identity fields and `auditKey` remain intact. Do not rotate the signing key over existing audit history. The prepared template starts with no accounts and empty review fields, so it cannot authorize anyone unchanged.

Only after separate owner authorization, in that local terminal:

```powershell
$env:KNOXITE_OPERATOR_CONTEXT = 'staging'
$env:KNOXITE_STAGING_STUDENT_VERIFICATION_ENABLED = 'true'
node dist/scripts/staging-student-verification.js plan <APPROVED_STUDENT_UUID>
node dist/scripts/staging-student-verification.js verify <APPROVED_STUDENT_UUID>
```

Replace the UUID placeholder; do not put email addresses, passwords or tokens in command arguments. `plan` performs no student changes, but **does create and revoke its own normal administrator AuthSession**. Therefore even plan requires the separate activation authorization. `verify` additionally requires the displayed `VERIFY STAGING TEST STUDENT` confirmation and rechecks the administrator session afterward. The user then logs in normally using their existing password. No fake email-success message is produced. Password reset/recovery emails remain unavailable until delivery is genuinely configured; this mechanism supplies no password-reset bypass.

Only one operator action may run at a time. An exclusive private lock prevents concurrent audit writes. An abandoned lock causes refusal; verify the recorded process has ended and review the audit before a separately authorized local lock-file cleanup. Never force-remove a live lock or alter account data to get past a failed guard.

**Academic catalog prerequisite:** registration still requires configured programs and allowed years. This task neither inspects nor initializes hosted academic records. If the new staging catalog is empty, its separate approved ADMIN initialization must happen before registration can work. BSIT/BSIHM-CA/BSIHM-HACLO remain first-year-only. Real reviewed Terms/Privacy metadata must also already be configured.

## Audit and failure handling

Protected local `student-verification.audit.private.jsonl` is append-only in the operator workflow, HMAC-chained with an independent private key and bound to the staging server UUID. Events record actor/subject IDs, real timestamps, exact verification stamp, review hash and intent/outcome. No passwords, session/verification tokens, answer keys or full emails appear in it. The private review contains the approval evidence; retain its reviewed revisions privately with the audit under the team's actual retention decision.

An intent is fsynced before database mutation. The User change and (for cleanup) session revocation occur in a serializable transaction under the participant/administrator row locks. A committed outcome is appended after the database commit. Duplicate verification of the same recorded test stamp is a no-op; genuine existing verification is refused, never overwritten.

Local files and MySQL cannot share one atomic commit. An interrupted operation, transaction failure after intent, or failed final audit append therefore stops later actions for that subject until an administrator reconciles the signed intent and actual database state. Do not erase an intent, rotate the audit key, claim success, or retry blindly. A failed logout also produces a failure and requires review of that operator session. No automatic account deletion/reset is attempted.

## Removal and cleanup

**Important:** the flag and review expiry stop **new** test-verification operations. They do not automatically undo a previously stored verification timestamp or expire student access. No new scheduler or hidden attendance/enrollment policy was introduced. The following cleanup is mandatory before declaring the temporary test access removed:

1. Stop new tester approvals and review the private audit for every outstanding test-verification stamp.
2. With separate authorization and the local operator flag, run for each recorded account:

   ```powershell
   node dist/scripts/staging-student-verification.js revoke <APPROVED_STUDENT_UUID>
   ```

   Confirm `REVOKE STAGING TEST STUDENT`. Cleanup remains possible after the review expires and does not require the old notice to remain current. It clears verification **only if** the exact stamp is still owned by this audit, increments the student's token version and revokes their sessions. Accounts, passwords, profiles, skills, attempts, swaps, reviews and history are not deleted.
3. If genuine mailbox verification subsequently changed the timestamp, a Google identity was linked, or the role/email changed, automatic cleanup refuses. Preserve legitimate verification and obtain a specific human review instead of forcing a downgrade.
4. Check normal login now requires real verification for cleaned accounts and old tokens are rejected. Then remove the local environment flags:

   ```powershell
   Remove-Item Env:KNOXITE_STAGING_STUDENT_VERIFICATION_ENABLED -ErrorAction SilentlyContinue
   Remove-Item Env:KNOXITE_OPERATOR_CONTEXT -ErrorAction SilentlyContinue
   ```

5. Archive the private approval revisions, audit and signing key securely under approved retention. Do not delete history or copy it to Git/production. A later separately reviewed source cleanup can remove the temporary CLI/service/tests and server flag guard. When Resend is genuinely ready, use existing mailbox verification/recovery normally; do not label previous test actions as delivered mail.

## Implementation and validation

Files changed:

- `.gitignore`: exclude the new private JSONL audit format from Git as an additional safeguard; the CLI always writes it outside the repository.
- `knoxite-backend/lib/config.ts`: reject the operator-only activation flag in API startup; default authentication unchanged.
- `knoxite-backend/scripts/staging-admin.ts`: expose existing guarded target opener and share private administrator-credential checks; no relaxed target/TLS/account/schema guards or bootstrap account changes.
- `knoxite-backend/services/stagingStudentVerification.ts`: exact reviewed account checks, active ADMIN/session/consent checks, audit, idempotent test verification and constrained cleanup.
- `knoxite-backend/scripts/staging-student-verification.ts`: private operator CLI, normal admin login/logout, confirmation, lock and protected review template.
- `knoxite-backend/tests/staging-student-verification.test.ts`: 14 new synthetic tests; no hosted resources used.
- This document.

Fresh verification: backend build passed; **26 focused tests passed** (14 new plus 12 existing staging bootstrap/identity/grant tests). The synthetic HTTP test exercises real existing registration/login/session/role/logout handlers with in-memory database fixtures and simulated unavailable delivery. It does not represent a real institutional account, real email, hosted browser test or complete student swap evaluation. Profiles/swaps, OAuth, WRMR, assessment code and schema were not changed.

Existing Google signature/configuration, login-throttle, domain/consent/configuration and student/admin session regressions: **31 tests passed**. Combined focused execution: **57 tests passed, zero failures**. The disabled CLI check returned `STAGING_STUDENT_VERIFICATION_DISABLED` before any connection; this expected refusal is not a failed test.

No activation flag, review template or new audit file was installed privately during this task; no hosted calls, account creation, verification or cleanup command was run. No frontend checks were needed because no frontend source changed. No live MySQL/browser or full swap workflow test was run; activation and hosted student-flow verification require separate authorization.
