# Security and reliability review

## Addressed
- Bound feed response bytes while streaming; reject DTDs, entities, malformed XML, excessive nesting and tag counts.
- Reject invalid/future dates and feeds without valid entries; select Atom alternate links.
- Preserve recent reports from failed feeds with a retained label; preserve the whole snapshot on total failure.
- Health endpoint reflects missing, stale and degraded data; API responses have defensive headers and method restrictions.
- Reject malformed, truncated, cross-topic and out-of-range model citations; deduplicate evidence references. Citation validation does not establish factual accuracy.
- Add 14 regression tests for the above paths.

## Production evidence

The December 8, 2026 production check recorded all six feeds refreshing successfully and 60 reports on the dashboard, including 10 from SecurityWeek. This establishes feed and display coverage at that time. The record does not identify the refresh trigger or establish Gemini availability. [Recorded production check](https://github.com/ic266/zeronoise-cyber/commit/a72fd48a4add2322233ccf2addb4b58cd851a6bb)

Wrangler declares the production KV binding and two-hour cron. CI defines tests, syntax checks, a Wrangler dry-run build and a high-severity dependency audit. Individual runs provide the results for a particular revision. [Worker configuration](../wrangler.toml) · [CI workflow](../.github/workflows/ci.yml)

## Checks awaiting recorded verification

- Review dependency advisories, verify lockfile coverage and confirm the deployed asset headers.
- Review source rights and excerpt licensing. Monitor feed availability and redirect requirements as upstream endpoints change.
- Verify the deployed Access policy and edge rate limiting. Use access-controlled staging for release testing.
- Verify a scheduled refresh end to end using a scheduled log event and matching public snapshot timestamp. Record optional Gemini availability separately.
- Evaluate briefing accuracy and prompt-injection resistance with real examples. Source confidence and paywall status remain unverified.
- Exercise browser accessibility and record findings. The project record contains no completed penetration test.

[Deployment and diagnostic procedures](deployment.md) · [Project history](project-history.md)
