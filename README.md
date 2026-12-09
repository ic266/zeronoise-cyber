# Zero Noise

Zero Noise is a small public dashboard for people who follow cybersecurity news. It puts reporting and advisories from several sources into one searchable feed, with links back to the original articles.

[Open the live dashboard](https://z.zero-noise.workers.dev/)

## What it does

- A Cloudflare Worker checks six RSS feeds every two hours and removes duplicate items.
- The latest usable snapshot is stored in Workers KV. The dashboard shows when it was refreshed and whether any sources failed.
- Reports that mention the same CVE are grouped together. If Gemini is configured, Zero Noise also adds a short AI-assisted briefing with links to the source reporting.
- The dashboard is available without an account. Refreshing it by hand requires Cloudflare Access and an admin token.

## Sources

Zero Noise currently includes CISA, SecurityWeek, The Hacker News, KrebsOnSecurity, Dark Reading, and WIRED Security. You can find the exact feed URLs in [`worker/feeds.js`](worker/feeds.js).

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

This dashboard organizes reporting that has already been published. It does not independently verify the confidence of every source or check whether an article is behind a paywall. Follow the original links for full context, and treat the AI-assisted briefing as a starting point rather than a final assessment.
