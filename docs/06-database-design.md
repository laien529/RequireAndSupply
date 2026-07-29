# 06 数据库设计摘要

## V1 核心表

```text
users
organizations
memberships
roles
permissions
role_permissions
campaigns
campaign_members
tasks
task_requirements
applications
invitations
collaborations
requirement_snapshots
submissions
submission_assets
review_rounds
review_issues
review_issue_events
commercial_agreements
commercial_versions
price_items
change_proposals
payment_orders
payment_attempts
fund_allocations
refunds
settlements
task_escrow_refunds
task_escrow_refund_attempts
publications
publication_checks
disputes
evidences
arbitration_decisions
domain_events
outbox_events
processed_events
operation_logs
notifications
user_inbox_entries
campaign_progress_projections
organization_credit_metrics
```

## Append-only

严格只追加：

- requirement_snapshots
- commercial_versions
- price_items
- review_issue_events
- publication_checks
- domain_events
- operation_logs
- processed_events

`notifications` 与 `processed_events` 为追加式记录；收件箱已读状态、Campaign 进度和信用
指标是可重建投影，绝不用于改写合作、资金、结算或争议事实。

最终状态后不可修改核心字段：

- submissions
- evidences
- arbitration_decisions
- settlements
- payment_attempts

## 关键数据库约束

- `UNIQUE(task_id, creator_organization_id)` 防止重复合作。
- `UNIQUE(collaboration_id, version)` 用于快照与 Submission 版本。
- `released + refunded <= allocated`。
- 同一幂等键只能生成一个支付或结算结果。
- 核心聚合有 `version INT`。

## JSON 使用范围

允许：

- 完整需求快照
- 商业版本快照
- 仲裁事实
- 外部平台响应摘要
- 低频扩展字段

高频过滤字段必须结构化。

## MCN 与多受益方新增表

```text
creator_management_relations
campaign_participants
collaboration_participants
settlement_lines
settlement_attempts
```

`creator_management_relations` 关键字段：

```text
mcn_organization_id
creator_organization_id
relationship_type
fee_mode
commission_rate_basis_points
fixed_fee_amount_minor
currency
effective_from
effective_to
status
version
```

`price_items` 增加：

```text
payer_organization_id
beneficiary_organization_id
calculation_mode
calculation_base_amount_minor
rate_basis_points
visibility_scope
refundable
earned_condition
source_price_item_id
```

## Phase 5 Change Proposal

`change_proposals` 以 `source_review_issue_id` 一对一连接 Phase 4 已分类的新增需求；不得引用开放、
已验证或历史 Submission。提案保存不可重写的需求文本、追加达人/MCN费用、币种、延期和有效期；仅
`status`、`version`、决策时间及最终 Commercial Version 引用可推进。`EXTRA` 与 `REVERSAL` 都是
新的 append-only Price Item，后者显式使用 `source_price_item_id`，不得修改原始账目。

`fund_allocations` 增加：

```text
beneficiary_organization_id
allocation_type
price_item_id
```

`settlement_lines`：

```text
settlement_id
beneficiary_organization_id
line_type
amount_minor
currency
status
snapshot_json
version
```

`settlement_attempts` 保存每次外部付款尝试，最终状态后不可修改核心字段。

## Task 关闭与未承诺托管退款

`task_escrow_refunds` 是按原始 `funding_order` 创建的退款指令，保存付款方、正
`amount_minor`、币种、支付渠道及稳定的 provider refund reference。其金额/来源不可
改写；只有投递状态、版本和完成时间可变化。`task_escrow_refund_attempts` 严格只追加。

成功回调必须在同一事务中追加关联 `task_escrow_refund_id` 的 `REFUND_DEBIT`、更新
`escrow_balances.refunded_amount_minor`，并受既有 `released + refunded <= funded` 约束。
不得从 Fund Allocation、Price Item 或已完成 payout 推导或扣回退款。

## 新增约束

- 同一有效期内，同一 MCN–达人–关系类型不得出现重叠的 ACTIVE 关系。
- 百分比费率使用 basis points，范围 `0..10000`。
- `MCN_COMMISSION` 不得使达人应收小于零。
- 任何减少达人应收的 Price Item 必须为达人可见。
- 每个 Settlement Line 的 completed/reversed 金额不得超过 line amount。
- `SUM(fund allocations)` 不得超过实际托管可用金额。
- 结算快照必须记录来源 Commercial Version ID。

## Phase 7：争议、仲裁与运营

`disputes` 是独立聚合，保存开启人、原因码、不可重写的主张、开启前 Collaboration 状态，以及有限的生命周期。每个 Collaboration 同时最多一个 `OPEN` 争议。`dispute_evidences`、`arbitration_decisions`、`dispute_settlement_blocks`、`dispute_settlement_releases` 与 `financial_adjustments` 均为 append-only 表，数据库 trigger 禁止修改或删除。

开启争议时，所有 `PENDING` / `FAILED` Settlement Line 都会创建一条 block 记录，记录原始可重试状态后变为 `BLOCKED`；`COMPLETED` 行不受影响。放行时新增 release 记录，并只恢复该 block 所保存的状态。不存在通过修改历史付款记录来“解冻”的路径。

仲裁商家退款必须同时追加：新的 `CommercialVersion`、`REVERSAL` PriceItem、显式 payer/beneficiary 的 `financial_adjustments`，以及关联 adjustment 的 `REFUND_DEBIT` escrow ledger entry。金额使用正 `BIGINT` minor units，付款方向只由 payer/beneficiary 表达；来源 Price Item 的累计调整和可用托管余额都不能被超出。

## Phase 1 落地说明

- `users.email` 使用 PostgreSQL `CITEXT` 唯一约束；`memberships` 使用 `UNIQUE(user_id, organization_id)`，并为 Membership 保留独立 `version`。
- `roles`、`permissions`、`role_permissions`、`membership_roles` 是显式 RBAC 关系，未使用通用关系表。
- `campaigns` 与 `collaborations` 在本阶段只建立身份/版本列及参与方外键，业务字段和工作流仍属于 Phase 2/3。
- `creator_management_relations` 的 `fixed_fee_amount_minor` 是 `BIGINT`，费率是 `INT basis points`；手写 CHECK 保证收费模式与字段形状匹配。
- PostgreSQL `btree_gist` 排他约束阻止相同 MCN、达人和关系类型的 `ACTIVE` 有效期重叠。数据库同时检查有效期、币种格式、版本正值和 MCN/达人组织不同。
- `domain_events`、`operation_logs` 与 `idempotency_records` 有数据库级 append-only trigger；`outbox_events` 禁止删除，更新 trigger 只允许单调递增投递次数，以及 `published_at` 从空值变为确定时间。
