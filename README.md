# Zero Noise

Zero Noise is a small public dashboard for people who follow cybersecurity news. It puts reporting and advisories from several sources into one searchable feed, with links back to the original articles.

[Open the live dashboard](https://z.zero-noise.workers.dev/)

## What it does

- A Cloudflare Worker checks 15 RSS feeds every two hours and removes duplicate items. The public dashboard lists the newest reports first and offers topic filters.
- The latest usable snapshot is stored in Workers KV. The dashboard shows when it was refreshed and whether any sources failed. The Snapshot menu offers a rolling 30-day window of UTC archive dates starting December 9, 2026. Dates with no saved reports show an empty archive.
- Latest Intelligence scrolls within its own panel across all topics. In Vulnerabilities, Cross-source correlations appears above the article panel.
- Reports that mention the same CVE are grouped together. Each feed refresh builds a threat brief with links to the source reporting. Workers AI generates the brief, with Gemini available as a secondary provider.
- The dashboard is available without an account. Refreshing it by hand requires Cloudflare Access and an admin token.

## Sources

Zero Noise collects advisories and reporting from the feeds listed in [`worker/feeds.js`](worker/feeds.js), including CISA, SecurityWeek, The Hacker News, and KrebsOnSecurity.

On December 8, 2026, the production dashboard refreshed successfully from all six feeds and showed 60 reports, including 10 from SecurityWeek.

## Running it locally

Node.js 22 is recommended.

```sh
npm install
npm test
npm run dev
```

The [deployment and operations guide](docs/deployment.md) covers redeployment, protected refreshes, troubleshooting, and checking the public snapshot. The [project history](docs/project-history.md) has a short record of decisions and changes made along the way.

## A few limits

Zero Noise publishes reports from its configured sources. It uses a source digest when AI providers are unavailable. Follow the original links to read the full reporting.
