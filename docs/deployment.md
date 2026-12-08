# Deployment

1. Install Node 22 and run `npm install` and `npm test`.
2. Run `npx wrangler login` on an authorized machine.
3. Run `npx wrangler kv namespace create NEWS_KV`, then enable the KV binding in wrangler.toml with the returned ID.
4. Optionally configure Gemini via `npx wrangler secret put GEMINI_API_KEY` (never commit it). Verify the configured model is available.
5. Run `npm run deploy`. The scheduled job runs every two hours; wait for the first successful refresh or use Wrangler's scheduled local test mode with configured KV.
6. Verify /api/health, /api/intel, feed coverage and UI. Configure Cloudflare edge rate limiting before launch. Do not enable automatic production deployment until credentials and tests are verified.

Known gaps: excerpt-only deep dive, no article-level AI summaries, no verified paywall detection, confidence unverified, no independent source validation. Feed availability and terms need verification.
