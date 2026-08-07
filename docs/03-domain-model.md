# 03 领域模型与聚合边界

## Campaign 聚合

包含 Campaign 与 Task 的项目管理状态，不包含全部 Collaboration 子对象。

## Collaboration 聚合

负责：

- 合作状态
- 当前需求快照
- 当前 Submission
- 发布与验收状态
- 截止时间
- 活动争议
- 商业协议引用

核心字段应包含 `version`，用于乐观锁。

## Submission 聚合

Submission 创建后内容不可覆盖。修改时创建 V2、V3。

## Review 聚合

ReviewIssue 独立存在，可跨多个 Submission 版本。

```text
Issue opened on V1
Issue unresolved on V2
Issue resolved by V3
```

## Commercial 聚合

```text
CommercialAgreement
├── CommercialVersion
├── PriceItem
└── ChangeProposal
```

## Payment 与 Settlement

Commercial 回答“应该付多少”。

Payment 回答“钱实际发生了什么”。

Settlement 保存结算时的不可变商业快照。

## Dispute 聚合

独立管理争议主张、证据、规则、责任和财务调整。

争议开启后，自动验收和结算必须暂停。

## Creator Management Relation

```text
CreatorManagementRelation
├── MCN organization
├── Creator organization
├── relationship type
├── default fee mode
├── default rate/fixed amount
├── effective period
└── status
```

它只提供创建报价时的默认规则，不是结算依据。

## MCN Creator Roster

`McnCreatorRecord` 是服务商私有达人档案，可关联已注册达人组织，也可仅记录外部达人。外部档案不会创建用户、组织或平台合作资格；在关联到有效达人组织后才可通过现有关系与报价流程进入新的平台合作。

`McnCreatorAssessment` 保存服务商手动追加的 `PREFERRED`、`CAUTION` 或 `NOT_RECOMMENDED` 评估，必须有理由，可选关联既有合作。评估为 append-only，仅所属服务商可读，不得作为平台公共黑名单、自动拒绝或跨组织信用判断。

## 多方 Commercial 模型

`PriceItem` 必须显式表达：

- payerOrganizationId
- beneficiaryOrganizationId
- type
- amountMinor / currency
- calculationMode
- calculationBaseAmountMinor
- rateBasisPoints（如适用）
- visibilityScope
- refundable
- earnedCondition
- sourcePriceItemId（冲销时）

新增类型：

- MCN_SERVICE_FEE
- MCN_COMMISSION
- PR_MANAGEMENT_FEE（预留，可不在首批 UI 开放）

## Funding 与 Settlement 扩展

FundAllocation 按受益组织拆分，不再假设一笔 Collaboration 只有一个最终收款方。

```text
Settlement
├── immutable commercial snapshot
├── SettlementLine: Creator
├── SettlementLine: MCN
├── SettlementLine: Platform
└── SettlementAttempt[] per line
```

单个结算行失败不得回滚已经完成的其他结算行；整体可进入 `PARTIALLY_SETTLED`。
