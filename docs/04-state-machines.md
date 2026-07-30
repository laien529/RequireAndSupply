# 04 状态机

## Collaboration 主状态

```text
SELECTED
  ↓
IN_PROGRESS
  ↓
CONTENT_SUBMITTED
  ↓
REVISION_REQUIRED ←────────┐
  ↓                        │
CONTENT_SUBMITTED ─────────┘
  ↓
APPROVED_TO_PUBLISH
  ↓
PUBLISHED
  ↓
VERIFYING
  ↓
AWAITING_ACCEPTANCE
  ↓
SETTLING
  ↓
SETTLED
```

异常状态：

```text
CANCELLED
BREACHED
DISPUTED
REFUNDED
PARTIALLY_SETTLED
DISPUTED
```

`DISPUTED` 保存争议开启前状态。争议未决时，自动验收和所有未完成结算行的执行都被阻断；仲裁放行会恢复开启前 Collaboration 状态，并将每个结算行恢复为 block 前的 `PENDING` 或 `FAILED`。仲裁退款保留 `DISPUTED` 作为历史业务结果，未放行结算行继续 `BLOCKED`。

## Review Issue

```text
OPEN
→ IN_PROGRESS
→ RESOLVED
→ VERIFIED
→ CLOSED
```

旁路：

```text
WITHDRAWN
ESCALATED
CLASSIFIED_AS_NEW_REQUIREMENT
```

## Change Proposal

```text
PROPOSED
→ ACCEPTED_PENDING_FUNDING
→ EFFECTIVE
```

其他：

```text
REJECTED
EXPIRED
CANCELLED
```

## Publication

```text
SUBMITTED
→ VERIFYING
→ VERIFIED
→ RETENTION_COMPLETED
```

失败：

```text
FAILED
DELETED
```

## Settlement

```text
PENDING
→ PROCESSING
→ COMPLETED
```

异常：

```text
FAILED
BLOCKED
CANCELLED
```

## Settlement Line

```text
PENDING
→ PROCESSING
→ COMPLETED
```

异常：

```text
FAILED
BLOCKED
CANCELLED
REVERSED
```

Settlement 汇总状态由各行派生：全部完成为 `COMPLETED`；部分完成、部分失败或阻断为 `PARTIALLY_SETTLED`。

## MCN Relation

```text
DRAFT → ACTIVE → SUSPENDED → TERMINATED
```

关系终止只影响未来合作，不得修改已经冻结的合作商业快照。
