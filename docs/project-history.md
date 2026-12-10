# Zero Noise project history

## December 8, 2026 · Eastern time

| Milestone | Change and evidence |
| --- | --- |
| Initial dashboard | Merged the static dashboard and Worker for RSS collection, KV snapshots, CVE grouping and optional evidence-linked briefings. The baseline included input validation, retained reports, regression tests and CI checks for syntax, packaging and dependencies. [Merged implementation and review](https://github.com/ic266/zeronoise-cyber/pull/1) |
| Production storage and refresh | Bound the Worker to the existing KV namespace and added a bearer-protected manual refresh alongside the scheduled job. [KV binding](https://github.com/ic266/zeronoise-cyber/commit/755395d20ec775f422e9105de033add92f83295e) · [Refresh implementation](https://github.com/ic266/zeronoise-cyber/commit/ed4d85893a34cf9270757ec867da9ad6eef5c891) |
| Refresh troubleshooting | An operator saw HTTP 503 with “Refresh failed; previous snapshot preserved.” The error alone did not identify a cause. Added per-source results, refresh stages and timings, and enabled Worker logs in configuration. [Source diagnostics](https://github.com/ic266/zeronoise-cyber/commit/e9b7739c3b0d812bf0ae0a272a46e235e4520b0c) · [Stage diagnostics](https://github.com/ic266/zeronoise-cyber/commit/bc6fb9134ec650c2eef02bda6a8220d81b53ed20) · [Log configuration](https://github.com/ic266/zeronoise-cyber/commit/185af19b03ea0d94c73663447683f2091e0b3926) |
| Optional Gemini briefing | Added support for the deployed secret name, provider status logging, a model fallback and diagnostics for redirects and invalid key headers. These changes document troubleshooting work. The six-feed check below verifies ingestion only. [Secret binding](https://github.com/ic266/zeronoise-cyber/commit/1c7940f171e30373e766bcbbe6f875ee8f39a10c) · [Provider status](https://github.com/ic266/zeronoise-cyber/commit/3beba06362809f22ddc6212efeb43e6cf85beb51) · [Model and response handling](https://github.com/ic266/zeronoise-cyber/commit/fbd1c1630c48a29b522d69f2e85239bce995054b) · [Request diagnostics](https://github.com/ic266/zeronoise-cyber/commit/08a76893fc985bbacd0deb122382ed72292ee53c) |
| Public launch identity | Renamed the site to Zero Noise and updated Wrangler to target Worker `z`. The public dashboard is at https://z.zero-noise.workers.dev/. [Site rename](https://github.com/ic266/zeronoise-cyber/commit/9e9bd04127dca9ca0a8085cb056f3583c0c5592f) · [Worker rename](https://github.com/ic266/zeronoise-cyber/commit/323bfe71d9dc238189925e79ec17e53cf403df3e) |
| Feed replacement and production check | BleepingComputer returned HTTP 403 from the production Worker. SecurityWeek replaced it. The recorded production check found six successful feeds and 60 displayed reports, including 10 from SecurityWeek. [Feed change](https://github.com/ic266/zeronoise-cyber/commit/be998a3cdaa98f172fd2d00a2f61abf9538c2f77) · [Recorded result](https://github.com/ic266/zeronoise-cyber/commit/a72fd48a4add2322233ccf2addb4b58cd851a6bb) |
| Operations handoff | Added the protected PowerShell refresh procedure, diagnostic interpretation and public snapshot checks. Updated the security review to identify the scope of the production check. [Deployment guide](deployment.md) · [Security review](security-review.md) |

## December 9, 2026 (Eastern time)

- Confined Latest Intelligence to a keyboard-focusable scroll panel on every topic and moved Cross-source correlations above it in Vulnerabilities.
- Restored public archive reads by adding the exact `/api/archive` path to the Cloudflare Access application. The dashboard opened the December 9 UTC snapshot with 191 reports. An unauthenticated manual refresh still went to Cloudflare Access.
- Set December 9, 2026 UTC as the earliest Snapshot date, within the existing 30-day window. The live archive API returned December 9 and 10 UTC and rejected December 8.

## December 10, 2026 (Eastern time)

- Classification engine upgrade. The IIS2Bleed report exposed a headline-only classification rule that missed “Windows flaw,” and the older sidebar vocabulary missed the same report. The upgrade uses normalized publisher categories, headline and excerpt evidence, multiple topic memberships, bounded AI topic review, and separate evidence rules for active exploitation. It reclassifies existing archive records in place and classifies live reports before synthesis. The regression suite covers IIS2Bleed, uncertain status, AI evidence checks, and live and historical storage. See [classification behavior](intelligence-filters.md) and [production verification](deployment.md#confirm-what-readers-see).

- Verified [PR #21](https://github.com/ic266/zeronoise-cyber/pull/21) through the [production deployment](https://github.com/ic266/zeronoise-cyber/actions/runs/48491145850). IIS2Bleed appeared under Vulnerabilities in Live Intelligence and in the December 9 UTC archive. The live review also identified additional affirmative wording used by UK NCSC and CISA. Follow-up regression coverage checks those forms alongside explicitly negated claims.

- [PR #22](https://github.com/ic266/zeronoise-cyber/pull/22) deployed the revised exploitation wording. All 150 live reports returned the updated classification version. The December 9 UTC closed archive was migrated with the released backfill code. The migration preserved its 215 stored records, timestamp and expiration. The public archive displayed 191 reports from configured sources.
- A refresh rehearsal used the Workers AI provider and a copy of the production snapshot. It reviewed six ambiguous reports, retained 150 distinct URLs and produced a source-linked AI brief. The rehearsal writes went to an in-memory store.

- [PR #24](https://github.com/ic266/zeronoise-cyber/pull/24) adopted the brand catchphrase “Maximum signal. Zero noise.” below the dashboard title. All 58 tests passed. After the [production deploy](https://github.com/ic266/zeronoise-cyber/actions/runs/48550296764), the public homepage returned the new catchphrase in the masthead.

## Keeping this log current

For each production change or incident, record the date and time zone, what changed, why, the commit or pull request, what was checked and the observed result. Include a follow-up when the cause or outcome is still unknown. For dashboard-only changes, identify the Worker or Access application and summarize the setting changed. Keep credentials and raw request headers out of the record.
