# Phase 11 handoff

## Completed scope

- Public HTTPS URL-only verification with no OAuth, authentication, private-content access, or platform-specific scraping.
- Durable retryable check jobs and append-only evidence for availability, final URL, check time, HTTP status, and failure code.
- SSRF guard for obvious local hosts plus DNS-resolved private/link-local targets and HTTPS-only redirects.
- Participant evidence API, compact UI, migration, OpenAPI, and deferred integration TODO.

## Invariants

1. URL check evidence is append-only and advisory; it never verifies a publication or changes collaboration, money, dispute, or settlement state.
2. The existing platform `verify()` action remains the only publication-state transition.
3. Never add OAuth, private-data access, or platform-specific scraping without a new recorded product/compliance decision.

## Next verified work

Phase 12 — search and basic matching — must query projections only and must not use credit metrics for automatic decisions.

## Validation completed

- Local migration `202607290015_phase11_public_url_verification` deployed with `pnpm db:deploy`.
- `pnpm lint`, `pnpm typecheck`, `pnpm test` (39 tests), `pnpm build`, `pnpm prisma:validate`, and `git diff --check` passed.
