# Contributing

1. Fork and clone the repository. Use a maintained Node.js release, version 22 or newer.
2. Run `npm ci --ignore-scripts`, then `npm run check`. The tests use local fixtures and require no account, API key or purchase.
3. Keep changes small. Add coverage for new behavior, including permission denial, cost and cleanup when relevant. Document any user-visible changes.
4. Check `npm audit` and review changes to the lockfile. If updating the catalog, compare it with the [published schemas](https://www.kinshi.app/agents/tools.json) and explain any cost or scope changes.
5. Submit a pull request with context and verification results. Use synthetic data. Never include user identifiers, real transactions, OAuth links, credentials or payment details.

Use the [security channel](SECURITY.md) for sensitive reports. Please be respectful of contributors and users.
