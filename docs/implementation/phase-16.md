# Phase 16 — Task closure and uncommitted escrow refund

Phase 16 implements the confirmed D16-1 through D16-6 boundary. It is an
explicit Task-level close action, not an accepted-collaboration cancellation.

```text
all Collaboration obligations terminal
  → brand closes Task
  → immutable refund instructions by original FundingOrder
  → bounded worker dispatch
  → signed provider callback
  → append REFUND_DEBIT + refund attempt + event/outbox/audit
```

The only eligible Collaboration history is `SETTLED` or
`NEGOTIATION_CLOSED`. Any selected, active, disputed, partially settled, failed
or otherwise outstanding payment path rejects Task closure. The refundable
amount is `funded − released − refunded`; it is split deterministically over
successful original funding orders, never exposed as a wallet balance and never
redirected to another beneficiary.

`task_escrow_refunds` is an immutable source instruction except for its narrow
delivery lifecycle. `task_escrow_refund_attempts` is append-only. The provider
callback is the only path that writes a `REFUND_DEBIT` or increments the Task
escrow's refunded amount. Failed instructions remain retryable; completed ones
are never dispatched again.

Excluded: accepted-work cancellation, frozen-allocation refund, clawback,
recipient replacement, proportional automatic refunds, cross-Task netting and
any bypass of an open dispute or Phase 7 arbitration.
