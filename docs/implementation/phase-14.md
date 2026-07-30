# Phase 14 — 有界商业报价与直接 MCN 扩展

## 已实现边界

Phase 14 implements D14-1 through D14-6 exactly as a small, recorded state
machine. It is not a generic negotiation or workflow engine.

```text
merchant initial offer ──> creator final accept
          │
          └──> creator one structured counter ──> merchant accept / reject
                                                        │
                                                creator final accept
```

For every offer, a directly referenced MCN can independently confirm or reject
only its own terms. It cannot accept for the creator. Before final creator
acceptance, all referenced direct-MCN terms must be confirmed.

- An offer is an immutable snapshot in `commercial_offers`; its mutable fields
  are only the explicit decision status, decision timestamp and version.
- A creator can create exactly one counteroffer (`sequence = 2`, linked to its
  initial parent); a merchant may accept or reject it once. Quotes can expire
  only through the explicit platform expiry action.
- An offer contains at most two direct MCN terms: one `MCN_COMMISSION` and one
  fixed `MCN_SERVICE_FEE`. Two commissions, a percentage service fee, multiple
  levels, tiered pricing, open text bargaining and follow-on rounds are refused.
- The commission is a direct merchant-escrow split, never a creator-to-MCN
  transfer. The creator sees its calculation base, basis points/fixed amount,
  reduced receivable, earning condition and refund policy. Merchant reads do
  not disclose commission-only terms.
- `commercial_offer_mcn_terms` records each relation reference, direct MCN,
  calculation and confirmation evidence. The offer snapshot also stores the
  relation's effective-period/default-rule facts at quote time. Final acceptance
  locks and revalidates every relationship as ACTIVE and effective.

## Funds and freeze point

Offers do not create a Commercial Agreement/Version, Price Item, Fund
Allocation, Payment Stage Allocation, settlement right or escrow reservation.
Only final creator acceptance locks the collaboration, offer, task, escrow and
all direct-MCN terms, verifies the offer/requirement hash and escrow headroom,
then atomically appends the requirement snapshot, accepted commercial version,
Price Items, allocations, optional two-stage allocations, event/audit record
and transactional outbox record.

The accepted ledger snapshot embeds the offer, hash, direct-MCN terms and their
confirmation evidence. No settlement or refund path reads a current MCN default
contract. `collaborations.mcn_relation_id` is retained only as a legacy
single-relation compatibility pointer; the accepted commercial snapshot and
price/allocation rows are authoritative.

For a two-stage offer, every frozen Price Item uses the existing Phase 13 split:
stage 1 rounds down and stage 2 receives the exact remainder. The added MCN
items therefore obey the same stage ratio, earning condition and refund policy
as the base price. Existing dispute/refund code remains item-and-stage scoped:
arbitration names a source Price Item and stage, incomplete lines stay blocked,
and completed payouts are never clawed back or offset against another party.

## API and migration

- Migration: `202607290018_phase14_offers_multi_mcn`
- Contract: [`phase-14.yaml`](../openapi/phase-14.yaml)
- Decision authority: [`phase-14-decision-proposal.md`](./phase-14-decision-proposal.md)

All mutating actions require an `Idempotency-Key`, an expected version, a
transactional event/outbox write, and stable error codes. Offer creation and
countering use collaboration + offer version guards; direct-MCN decisions use
the term's own version because they do not mutate the offer price snapshot.

## Explicit exclusions

No third MCN, second commission, MCN-of-MCN, tiered/GMV commission, hidden
buyout, free-form or repeated negotiation, post-acceptance negotiation,
recipient replacement, cross-stage reallocation, automatic proportional refund,
or payout clawback is implemented.
