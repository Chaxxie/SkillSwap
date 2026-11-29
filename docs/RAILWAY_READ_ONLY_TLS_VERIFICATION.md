# Railway MySQL connection verification — read only

2026-11-18 · `dev-justine` · target owner-confirmed service `knoxite-staging`, MySQL 8.4, database **`railway`**.

**Live connection status: NOT YET VERIFIED.** No private Railway profile existed when this work started. No Railway credential, certificate, endpoint or database was inspected remotely by the assistant. Local diagnostic/test files were prepared; no deployment, migration, user creation, database change or protected local configuration change occurred.

## Why there are two preflights

`scripts/staging-preflight.ts` is the later, restricted-account/empty-schema gate. It deliberately rejects root and excess privileges. Keep it unchanged; its refusal of initial Railway root credentials would not establish a TLS defect.

`development/railwayTlsCheck.cjs` is a separate **operator-only read-only diagnostic**. It can inspect the existing owner account, never provisions accounts and is not imported by the application. No dotenv or inherited DATABASE_URL is used. Passwords are entered only in your terminal and never saved, logged or passed as command arguments. The profile contains endpoint/user metadata, downloaded public certificate hashes and an owner-obtained UUID, **not the password or connection URL**. This is not a new application authentication method.

Prisma/Client are pinned to **6.19.3**. Prisma v6 supports `sslcert` and `sslaccept=strict`; its documented default is not a substitute for strict validation. A TCP proxy transports MySQL but does not prove that this instance has a trusted certificate matching the public hostname. [Prisma v6 TLS options](https://www.prisma.io/docs/orm/v6/overview/databases/mysql), [Railway MySQL](https://docs.railway.com/databases/mysql).

## 1. Obtain three public/identity files through trusted owner access

Use your authenticated Railway account and verify the exact project, environment, MySQL service, attached volume and mount path. Do not assume the environment itself is named staging; confirm its identity in the dashboard. Download only:

- `ca.pem` — CA public certificate.
- `server-cert.pem` — public server certificate, not its private key.
- `auto.cnf` — server UUID metadata; must belong to this running service's data volume.

**Never download/share `ca-key.pem`, `server-key.pem`, a full database directory, `.mysql_secret`, password files or credential-bearing variables/log dumps.** Do not obtain a CA by connecting to an unauthenticated public endpoint and then blindly trust that result.

For the standard image these files are normally under the `/var/lib/mysql` data directory. Railway volume file commands address paths relative to the selected volume root, so they may appear as `/ca.pem`, etc. If names/mount/configuration differ or files are absent, stop and inspect through existing authorized owner access; do not generate certificates, edit MySQL settings, redeploy or copy a different service's files.

The Railway CLI was **not found on this machine's PATH**. The commands below let you run it locally without adding it to Knoxite's dependencies. First use downloads the CLI into the npm cache and login requires your own browser participation; the assistant has not installed/logged it in. If your existing authorized dashboard/file tool provides the same read-only downloads, you can use it instead. Railway documents volume listing/downloads without requiring a new SSH key. [Volume commands](https://docs.railway.com/cli/volume).

In **your own PowerShell**:

```powershell
$railwayReadOnlyDir = Join-Path $env:LOCALAPPDATA 'Knoxite\railway-staging-readonly\owner-downloads'
New-Item -ItemType Directory -Force -Path $railwayReadOnlyDir | Out-Null
Set-Location $railwayReadOnlyDir
npm exec --yes --package=@railway/cli -- railway login
npm exec --yes --package=@railway/cli -- railway link
npm exec --yes --package=@railway/cli -- railway status
npm exec --yes --package=@railway/cli -- railway volume list
```

Choose **only** the confirmed `knoxite-staging` project/environment/service. Linking writes local CLI context in this private working directory, not in your repository. Confirm the attached volume ID/name privately. Replace `<VOLUME_ID>` in these commands:

```powershell
npm exec --yes --package=@railway/cli -- railway volume files --volume <VOLUME_ID> list /
npm exec --yes --package=@railway/cli -- railway volume files --volume <VOLUME_ID> download /ca.pem ./ca.pem
npm exec --yes --package=@railway/cli -- railway volume files --volume <VOLUME_ID> download /server-cert.pem ./server-cert.pem
npm exec --yes --package=@railway/cli -- railway volume files --volume <VOLUME_ID> download /auto.cnf ./auto.cnf
```

Use download/list only: no upload, edit, rename, delete, volume changes or redeploy. Do not add `--overwrite`; inspect any existing local files first. If access requires a new key, role or service change, stop for separate owner authorization. Existing authenticated SSH/SFTP is another owner-download route; do not register keys or alter service settings automatically. [Railway SSH](https://docs.railway.com/cli/ssh).

## 2. Create the local profile — no network connection

```powershell
Set-Location C:\KNOXITE\SkillSwap
node knoxite-backend/development/railwayTlsCheck.cjs setup
```

The first prompt accepts MYSQL_PUBLIC_URL **privately and without echo**. Paste it only there, never in chat, arguments, screenshots or transcripts. The password is discarded after extracting endpoint/user metadata. Subsequent prompts ask for the three downloaded file paths from `owner-downloads` and provenance confirmation. Quotes around copied absolute paths are accepted. Do not place downloads directly over the generated profile's certificate destinations.

The profile and copied public certificates are created with restricted local access at:

`C:\Users\Admin\AppData\Local\Knoxite\railway-staging-readonly\profile.private.json`

Setup refuses an existing profile rather than replacing settings. It does not touch local sandbox/OAuth profiles. Provenance confirmation is an operator assertion supported by authenticated file download—not a claim that the assistant independently verified Railway ownership. The UUID is checked against the live authenticated server later.

Run offline inspection:

```powershell
node knoxite-backend/development/railwayTlsCheck.cjs inspect
```

This returns hostname/date checks for the **downloaded** certificate, not proof that it is currently active on the endpoint. Auto-generated MySQL certificates often do not match the public proxy hostname. [MySQL certificate/hostname verification](https://dev.mysql.com/doc/refman/8.4/en/using-encrypted-connections.html).

## 3. Verify the actual endpoint before sending credentials

```powershell
node knoxite-backend/development/railwayTlsCheck.cjs tls
```

This reads the MySQL greeting, requires SSL support, sends only an SSLRequest, and performs native Node TLS with trusted CA, hostname verification, TLS 1.2+ and owner-leaf matching. It closes before a MySQL authentication response: **no database password is requested or sent**. Only safe booleans/protocol/error category are printed. No permissive fallback or unauthenticated CA discovery exists.

Expected success includes `tlsAuthorized: true`, `hostnameVerified: true`, `ownerLeafMatches: true`, and `databaseCredentialsSent: false`. Failure is a failure; do not change validation flags to proceed.

## 4. Verify Prisma 6.19.3 and authenticated server identity

Only after the TLS-only check passes:

```powershell
node knoxite-backend/development/railwayTlsCheck.cjs verify
```

This repeats strict pre-auth TLS and **then** prompts for the account password without echo. It is not saved. The diagnostic constructs a private URL with absolute `sslcert`, explicit `sslaccept=strict`, one pooled connection and bounded timeouts. Prisma runs exactly three fixed read-only operations:

1. `SELECT DATABASE(), @@server_uuid, VERSION()` with safe aliases.
2. `SHOW SESSION STATUS` for TLS cipher/version.
3. `SHOW GLOBAL VARIABLES` for `require_secure_transport`.

The result must confirm database `railway`, the downloaded owner UUID, version 8.4 and an encrypted Prisma session. Output exposes no URL, password, user, raw UUID or server certificate. A false `serverRequiresSecureTransport` is an observation, not a request to modify global settings: later restricted users must still use REQUIRE SSL and strict client validation. The root URL remains diagnostic-only and must not go into Render.

## 5. Interpret failures and choose a secure next step

| Safe reason | Meaning / action |
|---|---|
| `PRIVATE_PROFILE_NOT_CREATED_RUN_SETUP` | Finish the trusted-download/setup steps first. |
| `CERTIFICATE_HOSTNAME_MISMATCH` | Live server certificate does not cover the proxy hostname. Obtain an appropriately named server certificate/configuration or choose a verified-TLS endpoint/topology; separate infrastructure approval is needed. |
| `CERTIFICATE_TRUST_CHAIN_FAILED` | Wrong/incomplete CA chain or different endpoint. Recheck trusted owner downloads and actual service; never trust a public-probe certificate as its own evidence. |
| `CERTIFICATE_EXPIRED` / `CERTIFICATE_NOT_YET_VALID` | Certificate validity or local clock needs review. Do not disable verification. |
| `MYSQL_TLS_NOT_ADVERTISED` | Endpoint greeting does not advertise MySQL TLS. Inspect active server configuration through authenticated owner access; no password was sent by the probe. |
| `LIVE_CERTIFICATE_DIFFERS_FROM_OWNER_COPY` | Active certificate and downloaded owner copy differ. Resolve configuration/rotation before authentication. |
| `PROXY_DNS_FAILED` / `PROXY_CONNECTION_FAILED` | Verify the actual TCP proxy host/port, DNS and connectivity; an online service label is not proof of endpoint reachability. |
| `PRISMA_CREDENTIALS_REJECTED` | Strict TLS passed, but authentication failed; inspect credentials privately. No credential reset is performed. |
| `PRISMA_TLS_FAILED` | Native TLS passed but Prisma's TLS path/configuration failed. Inspect absolute CA access and pinned driver settings; do not weaken them. |
| `AUTHENTICATED_DATABASE_IDENTITY_MISMATCH` | Wrong schema/server UUID; stop even if authentication succeeded. |

An authenticated Railway SSH tunnel can provide a secure **owner-inspection** route if already authorized, but it is not evidence that Render's direct public-proxy connection satisfies strict MySQL hostname verification. Private networking alone is also not certificate verification. Secure deployment alternatives require a matching trusted certificate/end-to-end TLS arrangement or an approved provider/topology with a verifiable endpoint. No alternative was activated.

## After a genuine success

Send only the diagnostic JSON summaries or profile **path**, not file contents/credentials. The assistant can run `inspect`/`tls` read-only using that local profile; the password-prompted Prisma check is for your own terminal. Until those actual results exist, this Railway instance remains **unverified**, not confirmed broken or confirmed working.

Once native TLS **and** Prisma identity checks genuinely pass, separately authorize restricted account creation from `staging-credentials.sql.example`, using schema `railway` and unique strong passwords. The application gets DML only; the temporary migrator gets schema-scoped DDL/DML, both REQUIRE SSL. Then the unchanged restricted-account/empty-schema staging preflight applies. No migration, account creation or grants are authorized by running this connection diagnostic.

Local verification of the diagnostic: backend build and **11 focused tests passed**. Synthetic MySQL TLS tests exercise a valid chain/hostname, wrong hostname and untrusted chain without database credentials; SELECT/SHOW-only and identity-mismatch tests passed. An initial synthetic fixture timeout caused by coalesced SSLRequest/ClientHello handling was corrected before the passing run. **These are local synthetic results, not real Railway or live Prisma connection results.** Existing MariaDB 10.4 client and OpenSSL were found; MariaDB is not claimed to be the MySQL 8.4 CLI. No CLI installation/login, Railway connection or database write was performed by the assistant.
