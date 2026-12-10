# Deploy and operate Zero Noise

## Deploy the Worker

Production uses Worker `z`, serves assets from `public/`, and reads the `snapshot` key through the `NEWS_KV` binding. Wrangler schedules collection at minute zero every two hours (UTC). [Production configuration](../wrangler.toml)

1. Install Node.js 22. From the repository root, run `npm install`, `npm test`, then `npx wrangler deploy --dry-run`.
2. Run `npx wrangler login` on an authorized machine and confirm the intended account with `npx wrangler whoami`.
3. For a production redeploy, reuse the namespace ID in `wrangler.toml`. For a separate environment, create its own Worker and KV namespace and bind that namespace as `NEWS_KV` in its configuration.
4. For manual refresh, configure a high-entropy Worker secret named `ADMIN_REFRESH_TOKEN` (minimum 32 characters) using `npx wrangler secret put ADMIN_REFRESH_TOKEN`. Reuse the existing secret on redeploy. The optional briefing uses `GEMINI_API_KEY`; the Worker also recognizes the older `Gemini_API_key` binding.
5. Confirm the Cloudflare Access application covers the production hostname and `/api/admin/refresh`, with a Service Auth policy allowing the intended service token. The Cloudflare Access application `zeronoise-cyber - Cloudflare Workers` is managed in Cloudflare. Its public path overrides are `/`, `/index.html`, `/styles.css`, `/app.js`, `/api/intel`, `/api/health`, and `/api/archive`. The exact archive path also handles the `day` query parameter. Keep `/api/admin/refresh` protected by Access and the Worker token. [Cloudflare service tokens](https://developers.cloudflare.com/cloudflare-one/access-controls/service-credentials/service-tokens/)
6. Run `npm run deploy`. Verify the public endpoints below after the next scheduled run or an authorized manual refresh. See the [security review](security-review.md) for outstanding release checks, including edge rate limiting.

## Run a diagnostic refresh from PowerShell

Use PowerShell 7 (`pwsh`). Supply the three process environment variables from your credential store. `CF_ACCESS_CLIENT_ID` and `CF_ACCESS_CLIENT_SECRET` identify the Access service token. `ADMIN_REFRESH_TOKEN` must match the Worker secret. The command contacts the production Worker, refreshes feeds and writes a snapshot when collection succeeds.

```powershell
$base = 'https://z.zero-noise.workers.dev'
$headers = @{
    'CF-Access-Client-Id'     = $env:CF_ACCESS_CLIENT_ID
    'CF-Access-Client-Secret' = $env:CF_ACCESS_CLIENT_SECRET
    'Authorization'           = "Bearer $env:ADMIN_REFRESH_TOKEN"
}
if (!$env:CF_ACCESS_CLIENT_ID -or !$env:CF_ACCESS_CLIENT_SECRET -or !$env:ADMIN_REFRESH_TOKEN) {
    throw 'Load the Access credentials and Worker token into this session first.'
}
$result = Invoke-WebRequest -Method Post -Uri "$base/api/admin/refresh" -Headers $headers -MaximumRedirection 0 -SkipHttpErrorCheck
$result.StatusCode
if ($result.Headers['Content-Type'] -match 'application/json') {
    $result.Content | ConvertFrom-Json | ConvertTo-Json -Depth 10
}
```

The response body includes nested `diagnostics.sources` on runs that complete collection. In Worker `z` logs, look near the request time for `refresh_diagnostics` or `refresh_failed`. The `trigger` field distinguishes manual and scheduled runs. Record the time, stage, reason and affected sources when reporting a failure.

| Result | Interpretation and next check |
| --- | --- |
| Access login redirect, HTML response or Access denial | Verify the protected hostname/path, service token and Service Auth policy. A Worker JSON response indicates the request reached the application. |
| 401 with Worker JSON `Unauthorized` | Check the bearer value against the deployed `ADMIN_REFRESH_TOKEN`. A missing or too-short configured secret also yields 401. |
| 503 with `Intelligence storage not configured` | Check the deployed Worker's `NEWS_KV` binding. This response can precede detailed refresh diagnostics. |
| 503 with `no_feed_results` | No usable entries were collected. The previous snapshot is preserved. Inspect each source’s `stage`, `reason`, `httpStatus` and `count` for an upstream denial, redirect, timeout or parsing error. |
| 503 at `kv_read` or `kv_write` | Inspect the binding, namespace and Worker logs for the named storage operation before retrying. |
| 200 with `degraded` | The snapshot was written. Inspect `failed` for feed failures and `gemini` for briefing status. `not_configured` means no key was supplied. For `unavailable`, inspect the Worker’s Gemini diagnostic events. A failed source may contribute retained reports up to seven days old. |

## Confirm what readers see

```powershell
$base = 'https://z.zero-noise.workers.dev'
$health = Invoke-RestMethod "$base/api/health" -SkipHttpErrorCheck
$intel = Invoke-RestMethod "$base/api/intel" -SkipHttpErrorCheck
$archive = Invoke-RestMethod "$base/api/archive"
$archive.days
$health | Select-Object status, updatedAt, failed
$intel | Select-Object updatedAt, stale, failed
$intel.items | Group-Object source | Select-Object Name, Count
```

Compare both public timestamps with the refresh response’s `updatedAt`. Allow for KV propagation and retry the public reads if they still show the prior timestamp. Open the dashboard and confirm its update time and source coverage. A retained article can appear for a failed feed, so check `failed` alongside the article counts.

The archive list should respond with JSON without a sign-in. Its dates cover up to 30 UTC calendar days, with December 9, 2026 as the earliest allowed date. To verify a saved day, open it in Snapshot or request `/api/archive?day=YYYY-MM-DD`. A date in the window can have zero saved reports. A date outside the window returns HTTP 400.

After a classification engine release, verify that live and archive reports expose the current `classification.version`, and that the briefing publication time matches the latest successful refresh. For a stored backfill check, list the namespace's `archive:` keys and verify each retained key has metadata `classificationVersion` equal to the release version. Older days are migrated in groups of four after successful refreshes. The public responses also classify legacy records on read.

Health returns HTTP 503 for missing storage, an unavailable or invalid snapshot, or a snapshot older than three hours. With a valid stale snapshot, the intel endpoint can still serve articles with `stale: true`. Health reports feed freshness and failures independently of Gemini, so a healthy feed snapshot can coexist with an unavailable briefing.

The dashboard uses excerpts. Article-level AI summaries, independent confidence assessment and verified paywall detection remain open product limitations. See the [project history](project-history.md) for recorded production observations.
