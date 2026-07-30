# Phase 12 — 搜索与基础匹配

## 范围与产品决定

本阶段为达人提供 `GET /marketplace/task-matches`。它只读取可重建的
`marketplace_task_search_projections`，筛选条件为标题、币种、达人报酬（minor
unit）区间和需求类型。一个结果表示它同时满足所有调用方明确提供的条件；固定返回的
`matchedCriteria` 说明这一点。

“匹配”不是推荐、资格判断或自动选择。没有达人画像、相似度模型、隐式偏好、抓取、
规则 DSL 或自动发起申请；达人仍使用既有显式申请动作，商家仍使用既有显式选择动作。
`organization_credit_metrics` 不参与查询、过滤、排序或决策。

## 投影与一致性

Worker 以新的、幂等的 `marketplace-task-search-projection` outbox consumer 处理每个
既有 domain event。其唯一键仍是 `(consumer_name, event_id)`；和其他消费者一起成功后
才会标记 outbox 行为已发布。投影从当前 task、requirements、escrow 与 collaboration
事实重建，保存：任务与推广 ID、标题、报酬与币种、容量/剩余名额、需求快照、是否招募、
是否有可用托管余额、最后事件时间和投影更新时间。

迁移会为已发布的历史 outbox 之前已有的任务回填同一个可重建投影。读 API 永远不回读
领域表，因而刚写入的任务或名额变化会在 outbox 消费前短暂滞后；响应中的
`lastEventOccurredAt` 和 `projectionUpdatedAt` 使这一点可见。

## 不变量

1. 搜索投影不是资金、任务、申请、协作或结算的事实来源，不能改变任何领域状态。
2. 只显示 `isRecruiting`、`isEscrowFunded` 且 `availableSlots > 0` 的任务；实际申请时仍由
   原有事务、乐观锁、幂等和容量/托管校验最终裁决。
3. 报酬筛选使用无浮点的 `BIGINT` minor-unit 字符串；查询不读取、不返回信用指标。
4. 不改变 outbox payload、领域事件、资金、争议、商业版本或结算不变量。
