# Zero Noise

Zero Noise is a public cybersecurity news dashboard for security practitioners and general readers. It brings advisories and independent reporting into one searchable feed, with links to the original sources.

[Open the live dashboard](https://z.zero-noise.workers.dev/)

## How it works

- A Cloudflare Worker collects six RSS feeds every two hours, validates the entries, and removes duplicates.
- Workers KV stores the latest usable snapshot. The public dashboard reads it through an API and shows when it was updated and which sources were unavailable. A refresh with no usable articles preserves the previous snapshot.
- The dashboard groups reports that mention the same CVE. When Gemini is available, it also displays an AI-assisted briefing with links to supporting reporting.
- Readers can browse without an account. Manual refresh requires Cloudflare Access and an admin token. The Worker logs per-source refresh results for troubleshooting.

## Sources

CISA, SecurityWeek, The Hacker News, KrebsOnSecurity, Dark Reading, and WIRED Security. The [feed configuration](worker/feeds.js) lists the exact endpoints. SecurityWeek replaced BleepingComputer after the latter returned HTTP 403 from the production Worker.

On December 8, 2026, a production check confirmed that all six feeds refreshed successfully and that the dashboard displayed 60 reports, including 10 from SecurityWeek.

## Run locally

Requires Node.js 22. Install dependencies, run the tests, and start the local Worker.

```sh
npm install
npm test
npm run dev
```

See the [deployment and operations guide](docs/deployment.md) to redeploy, run a protected refresh from PowerShell, diagnose a failure or verify the public snapshot. The [project history](docs/project-history.md) records milestones and production observations. The [security review](docs/security-review.md) tracks outstanding checks, and the [security policy](SECURITY.md) explains how to report an issue.

## Limitations

The dashboard aggregates published reporting. Source confidence and paywall status are unverified. Readers can follow the original links for context and use the AI-assisted briefing as a starting point.
