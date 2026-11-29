# Authentication security review

## Login and recovery limits

Password login retains its shared connection budget of ten failures per 15-minute window. In-flight attempts reserve capacity. Successful requests release their reservation without clearing prior failures. The existing 429 response and retry countdown remain in place. Students using a shared university address can sign in repeatedly with valid credentials, but a burst of failures on that address can temporarily block others. Across Render clients, the same contention can occur when Express sees a shared proxy address.

The recovery and Google limits now key off each registered route. Express matches case and trailing-slash variants by default, so checking the incoming path could skip recovery throttling or create separate Google buckets for the same operation. The request limit, window, and response remain the same. Google link and unlink retain a shared path budget. The limiter remains process-local.

Express proxy trust stays disabled. [Render's web-service documentation](https://render.com/docs/web-services) describes TLS termination at the load balancer, and [Render's proxy guidance](https://render.com/articles/how-to-proxy-analytics-through-your-own-domain) describes forwarded headers and cautions operators to verify actual ingress. Neither establishes Knoxite's service-specific ingress paths or trusted peers. Before enabling proxy trust, verify the direct Render and any custom-domain or private paths, identify the actual trusted peers, and confirm how supplied forwarding headers are handled end to end. Do this with an authorized staging diagnostic that records only the topology/outcome, with no account data or credentials. Leave the current setting in place if any supported path is ambiguous. No manual Render setting is required for the route fix.

## Browser session and proposed CSP

Knoxite's bearer JWT is in localStorage, where JavaScript running in the app origin can read it. The API client restricts credentialed requests to the configured API and protects against stale 401/logout responses clearing a newer login. Server HS256 verification, role checks, revocation and expiry remain authoritative. A CSP reduces script execution paths while localStorage remains readable to scripts the browser permits.

Proposed Vercel response header value for the current built document, with the actual API origin substituted for the placeholder:

```text
script-src 'self' 'sha256-PKypuqC/dU9Pq0tquiKYrt+zAfkVvrSwzts1+BElelU=' https://accounts.google.com/gsi/client; script-src-attr 'none'; connect-src 'self' https://<approved-api-host> https://accounts.google.com/gsi/; frame-src https://accounts.google.com/gsi/; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'
```

The hash authorizes the existing inline theme bootstrap. Recompute it from the exact delivered script contents (including whitespace, with browser-normalized line endings) whenever that block changes. This deliberately scoped policy has no default, style or image directive. Knoxite uses dynamic styles, and profile avatars can refer to user-provided HTTPS origins. The policy uses neither a wildcard nor inline/eval script exemptions. The Google paths follow [Google Identity Services CSP guidance](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid#content_security_policy).

Local Chromium validation applied this policy as an enforcing HTTP header to a production build with a synthetic API origin and mocked Google SDK/API responses. Twelve desktop/mobile cases passed for login cooldown, password recovery, reset submission, Google login and user/admin session timing. This does not establish compatibility with live Google prompts or deployment-injected scripts.

Before turning on enforcement, verify the exact Vercel production and preview API origins, injected scripts such as the Vercel toolbar if enabled, the delivered theme hash, and the Google popup/FedCM flow where approved. Use `Content-Security-Policy-Report-Only` on the authorized staging project first and review violations privately in DevTools. Then verify login, Google sign-in, password recovery, session expiry/logout, and theme initialization under enforcement. Preserve the existing COOP header. No Vercel header configuration was changed.

## Performance review

- Leaderboards load all eligible candidates, then fetch concluded exchanges and review fields for the candidate set. Both endpoints can repeat the work, and the mentors endpoint may make a separate metrics query when the viewer is outside that set. Full candidate history and partner aggregates need to be considered before ranking or paginating results.
- Swap and swap-request lists return the signed-in participant's complete history, ordered by date. Payloads can grow for long-running accounts, though each query is scoped to that participant. A cap without client pagination could hide records used by existing views.
- Synthetic in-memory aggregation of 500 students and 10,000 concluded exchanges took 12–15 ms across five warmed runs on this workstation. This excludes database scans, transfers, cold starts and concurrent load. The query shapes merit observation as history grows. No database or hosted latency regression was demonstrated, so queries and ranking calculations remain as they were.

The repository records the suspension migration and compatible recovery launcher. The hosted artifact, migration application, backup/restore evidence and current creation flag were not independently verified. See [the recovery runbook](SUSPENSION_RECOVERY_ROLLBACK.md) for the owner-controlled rollout checks.
