# Phase 11 — public URL verification

## Recorded product decision

V1 validates only the public HTTPS URL submitted by the creator. It does not log in, scrape
private content, request OAuth, infer platform identity, inspect aesthetics, or automatically
approve a publication. It records only availability, final URL, check time, HTTP status, and
failure evidence.

## Model and invariants

Publication submission creates one durable URL-check job in its existing serializable business
transaction. The worker claims jobs with `FOR UPDATE SKIP LOCKED`; every attempt writes one
append-only `publication_url_checks` row. Retryable transport/5xx failures use bounded
exponential backoff; objective unavailable results and successful 2xx responses complete the
job. Existing platform `verify()` remains the sole action that transitions publication or
collaboration state.

Only public HTTPS URLs are accepted. The worker resolves every initial and redirect host and
rejects loopback, private/link-local IPv4 and common private IPv6 ranges before requesting it;
redirects are limited to five and may not downgrade from HTTPS.
