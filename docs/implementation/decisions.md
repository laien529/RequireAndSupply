# Implementation decisions

## ADR-001: MCN relation validation at collaboration acceptance

**Decision:** A commercial preview that references an MCN–creator relation is accepted only if that relation remains `ACTIVE` and effective at acceptance time.

**Consequences:** Suspending, terminating, or expiring the relation invalidates unaccepted previews. The client must obtain a new preview before acceptance. The acceptance transaction will verify the relation status, effective period, preview version, and preview hash together.

**Rationale:** This is the conservative interpretation of the V1 rules: terminated relations cannot be used for new collaborations, and money-affecting terms must be explicit and current when the creator accepts.

## ADR-002: Phase 11 public URL-only verification

**Decision:** Validate only the creator-submitted public HTTPS URL. Do not authenticate, fetch private content, request OAuth, or infer aesthetics. Preserve availability, final URL, check time, HTTP status, and failure evidence as append-only records.

**Consequences:** URL checks remain advisory objective evidence. A platform operator's existing explicit verification action remains responsible for publication status transitions.
