# Zero Noise repository instructions

GitHub is the source of truth for Zero Noise code and documentation. Include any related documentation and operational settings in the same pull request as the implementation. Record production changes and verification in [project history](docs/project-history.md). Keep [deployment instructions](docs/deployment.md) current when Cloudflare settings or deployment steps change. Keep secret values outside GitHub source and documentation.

Apply code changes through GitHub and verify the live site after deployment. If a production incident requires a direct Cloudflare change, reconcile it with GitHub and document it during the same task so a later deployment preserves the fix.
