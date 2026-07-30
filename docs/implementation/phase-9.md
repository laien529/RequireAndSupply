# Phase 9 — V1 release readiness and operational recovery

## Boundary

Phase 9 只加固 V1 已有的异步投递路径：平台可以显式重新调度一条失败或停滞的 outbox
投递。它不修改 Domain Event payload、结算、争议、资金或商业模型。

## Required action

`retryOutboxEvent()` 仅平台可用，要求 `expectedVersion` 与 `Idempotency-Key`，在
serializable transaction 内执行并追加 Domain Event、Outbox 和 Operation Log。它只能清除
未发布事件的交付 lease/error 并立即调度，不能减少 attempts、修改不可变 payload 或重试已发布事件。
