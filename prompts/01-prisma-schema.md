阅读 `AGENTS.md`、`docs/03-domain-model.md`、`docs/04-state-machines.md` 和 `docs/06-database-design.md`。

任务：设计并实现第一版 Prisma Schema 与 PostgreSQL migration。

优先模型：

users, organizations, memberships, campaigns, campaign_members, tasks, task_requirements, applications, invitations, collaborations, requirement_snapshots, submissions, submission_assets, review_rounds, review_issues, review_issue_events, commercial_agreements, price_items, change_proposals, payment_orders, fund_allocations, settlements, publications, disputes, evidences, domain_events, outbox_events, operation_logs, idempotency_records。

要求：

- 金额为 BigInt 整数分。
- 时间为 UTC timestamptz。
- 核心聚合有 version。
- 添加所有明确的唯一约束、外键和高频索引。
- append-only 表在 repository/service 层禁止 update/delete。
- Prisma 不支持的 CHECK 约束使用手写 migration SQL。
- 生成 seed，能创建一个商家组织、一个达人组织、一个 Quick Campaign 和一个 Task。
- 输出 ER 关系摘要、迁移风险及尚未实现的延后表。

MCN 正式能力：

- 加入 creator_management_relations、campaign_participants、collaboration_participants、commercial_versions、settlement_lines、settlement_attempts。
- PriceItem 必须有 payerOrganizationId、beneficiaryOrganizationId、calculation fields、visibility、refundable、earnedCondition、sourcePriceItemId。
- FundAllocation 必须有 beneficiaryOrganizationId、allocationType、priceItemId。
- 添加 MCN_SERVICE_FEE、MCN_COMMISSION 及相关枚举。
- Seed 增加一个 MCN 组织、一个达人关系和两种收费示例。
- 先阅读 `docs/12-mcn-commercial-model.md`，不得退化为单收款方 Settlement。
