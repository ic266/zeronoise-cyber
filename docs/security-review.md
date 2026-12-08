# Security and reliability review

## Addressed
- Bound feed response bytes while streaming; reject DTDs, entities, malformed XML, excessive nesting and tag counts.
- Reject invalid/future dates and feeds without valid entries; select Atom alternate links.
- Preserve recent reports from failed feeds with a retained label; preserve the whole snapshot on total failure.
- Health endpoint reflects missing, stale and degraded data; API responses have defensive headers and method restrictions.
- Reject malformed, truncated, cross-topic and out-of-range model citations; deduplicate evidence references. Citation validation does not establish factual accuracy.
- Add 14 regression tests for the above paths.

## Release gates
- Review dependency advisories and generate a lockfile; verify Wrangler build and actual asset headers.
- Verify live feed URLs, redirect requirements, source rights and excerpt licensing. Redirects remain blocked deliberately.
- Configure KV, Gemini secret and Cloudflare edge rate limiting; use access-controlled staging before public deployment.
- Validate model factual accuracy and prompt injection resistance with real examples; no independent confidence or paywall guarantees.
- Exercise browser accessibility and end-to-end scheduled refresh. No penetration test or production validation performed.
