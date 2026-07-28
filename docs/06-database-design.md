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
publications
publication_checks
disputes
evidences
arbitration_decisions
domain_events
outbox_events
processed_events
operation_logs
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

## 新增约束

- 同一有效期内，同一 MCN–达人–关系类型不得出现重叠的 ACTIVE 关系。
- 百分比费率使用 basis points，范围 `0..10000`。
- `MCN_COMMISSION` 不得使达人应收小于零。
- 任何减少达人应收的 Price Item 必须为达人可见。
- 每个 Settlement Line 的 completed/reversed 金额不得超过 line amount。
- `SUM(fund allocations)` 不得超过实际托管可用金额。
- 结算快照必须记录来源 Commercial Version ID。
