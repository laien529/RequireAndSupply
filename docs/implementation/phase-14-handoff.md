# Phase 14 handoff

## Completed scope

- Added `commercial_offers` and `commercial_offer_mcn_terms` through migration
  `202607290018_phase14_offers_multi_mcn`. Offer terms and snapshots are
  append-only; only explicit decision state/evidence and optimistic-lock
  versions can change.
- Replaced new commercial-preview creation with the bounded `commercial-offers`
  API. It supports a merchant initial offer, one creator structured counter,
  merchant accept/reject, direct-MCN term confirm/reject, platform expiry and
  creator final acceptance.
- Final acceptance locks/revalidates all selected MCN relations, verifies offer
  and requirement hashes plus escrow headroom, then creates the immutable
  commercial ledger, Price Items, allocations and optional Phase 13 stage
  allocations in the same transaction. Unaccepted offers reserve no escrow and
  have no settlement eligibility.
- Enforced at most one commission and one fixed service fee. Commission remains
  a visible creator/MCN/platform direct merchant-escrow split with its explicit
  source Price Item; service fee is merchant-funded. No completed payout is
  clawed back or offset.
- Added API contract, Phase 14 implementation documentation, and pricing policy
  tests covering conservation and prohibited MCN shapes.

## Validation

- `pnpm lint` — passed.
- `pnpm typecheck` — passed.
- `NODE_OPTIONS=--require=/private/tmp/phase14-dns-shim.cjs pnpm test` — passed:
  49 tests across shared, API and worker packages.
- `pnpm build` — passed.
- `git diff --check` — passed.
- `DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/creator_collab pnpm prisma:validate` — passed.
- `DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/creator_collab pnpm db:deploy` — passed; Phase 14 migration applied locally.

The temporary DNS shim is outside the repository. This sandbox has no
`localhost` DNS hosts mapping; the shim maps only `localhost` to `127.0.0.1`
for the test process. Production/application source does not use it.

## Explicitly not implemented

- Third or nested MCNs, multiple commissions, tiered/GMV-dependent fees,
  hidden buyouts, or cross-MCN netting.
- Free-text or repeated negotiation, post-acceptance offer reopening, automatic
  refund allocation, recipient replacement, stage reallocation, or clawbacks.
- A worker-based automatic offer expiry sweep. Expiry is represented by the
  explicit platform action and every action rejects an elapsed offer; scheduling
  such sweeps remains an operational follow-up rather than a new workflow.
