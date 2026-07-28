# 12 MCN 收益、分账与结算模型

## 1. 目标

使 MCN 在平台中不仅能管理达人和项目，也能通过透明、可追溯、可冻结、可退款和可结算的方式获得收益。

V1 支持两种模式：

### MCN_SERVICE_FEE

商家在达人合作费之外额外支付固定管理服务费。

示例：

```text
达人合作费      ¥5,000
MCN 服务费        ¥500
平台服务费        ¥200
商家总支付      ¥5,700
达人应收        ¥5,000
MCN 应收          ¥500
平台应收          ¥200
```

### MCN_COMMISSION

从达人合作收入中按固定比例或固定金额扣除。

示例：

```text
商家达人预算    ¥5,000
MCN 佣金 20%    ¥1,000
达人应收        ¥4,000
```

## 2. 关键原则

1. 默认关系规则不是结算依据。
2. 达人接受合作时冻结单笔商业快照。
3. 任何降低达人应收的费用必须对达人可见并被接受。
4. Price Item 显式记录付款方和受益方。
5. Fund Allocation 按受益组织拆分。
6. Settlement 按受益方生成独立结算行。
7. 原始账目不可修改；更正通过 REVERSAL/REFUND 项完成。
8. 退款和收益确认必须由 earned condition 与 refund policy 决定。

## 3. 关系模型

`CreatorManagementRelation` 表示 MCN 与达人组织之间的业务关系。

推荐字段：

```text
id
mcnOrganizationId
creatorOrganizationId
relationshipType
feeMode
commissionRateBasisPoints
fixedFeeAmountMinor
currency
effectiveFrom
effectiveTo
status
contractReference
version
createdAt
updatedAt
```

RelationshipType：

```text
EXCLUSIVE_SIGNED
NON_EXCLUSIVE
PROJECT_BASED
MANAGED_ACCOUNT
```

FeeMode：

```text
NONE
PERCENTAGE
FIXED_PER_COLLABORATION
```

默认规则用于生成 Commercial Preview；用户可以在单笔合作范围内覆盖，但必须有权限和审计记录。

## 4. 项目参与角色

```text
BRAND_OWNER
PR_OPERATOR
MCN_OPERATOR
MCN_SUPPLIER
CREATOR_PERFORMER
```

组织类型不等于项目角色。MCN 可能只供应达人，也可能代品牌运营项目。

## 5. Commercial Preview

选择达人后、达人接受前，系统生成预览：

```text
Merchant payable
Creator receivable
MCN receivable
Platform receivable
Price Items
Funding sufficiency
Visibility per party
Commercial hash
```

预览必须有版本和 hash。达人接受时提交 `acceptedCommercialVersionId` 与 `acceptedCommercialHash`，防止接受过程中价格被替换。

## 6. Price Item

核心字段：

```text
commercialVersionId
type
payerOrganizationId
beneficiaryOrganizationId
amountMinor
currency
calculationMode
calculationBaseAmountMinor
rateBasisPoints
visibilityScope
refundable
refundPolicy
earnedCondition
sourcePriceItemId
metadataJson
createdAt
```

CalculationMode：

```text
FIXED
PERCENTAGE
DERIVED
```

VisibilityScope：

```text
ALL_PARTIES
MERCHANT_AND_MCN
MCN_AND_CREATOR
MERCHANT_ONLY
PLATFORM_ONLY
```

强制覆盖规则：凡减少达人应收者，无论 visibilityScope 如何配置，达人都必须可见。

EarnedCondition 建议 V1 枚举：

```text
COLLABORATION_ACCEPTED
CONTENT_APPROVED
PUBLICATION_VERIFIED
RESULT_ACCEPTED
```

RefundPolicy 建议 V1 枚举：

```text
NON_REFUNDABLE_AFTER_EARNED
PRO_RATA_UNEARNED
FULLY_REFUNDABLE_UNTIL_EARNED
ARBITRATION_DECIDES
```

## 7. 接受合作事务

在一个 PostgreSQL 事务中：

1. 锁定 Collaboration、Task 和相关资金记录。
2. 验证 expectedVersion、确认期限和名额。
3. 验证 Commercial Preview 仍是当前版本。
4. 校验 MCN 关系在报价生成时有效。
5. 计算达人、MCN、平台收益以及商家总支付。
6. 校验托管资金充足。
7. 创建 Requirement Snapshot。
8. 创建 Commercial Agreement 和不可变 Commercial Version。
9. 创建全部 Price Items。
10. 按受益组织创建 Fund Allocations。
11. 更新 Collaboration 状态和版本。
12. 写 Domain Event 与 Outbox Event。

## 8. 资金分配

AllocationType：

```text
CREATOR_EARNING
MCN_SERVICE_FEE
MCN_COMMISSION
PLATFORM_FEE
REFUND_RESERVE
```

一笔合作允许多个 Allocation，但总额不得超过托管可用金额。

MCN_COMMISSION 如果从达人收入扣除，可以有两种账务表现：

- 商家托管总额仍按达人标价进入，随后拆为达人和 MCN 两个受益分配；推荐该方式。
- 先生成达人 BASE，再生成达人到 MCN 的扣除；不推荐形成实际二次付款链。

V1 使用第一种：平台在托管结算层直接拆分受益方，但商业明细明确展示其来源是达人收入抽佣。

## 9. 结算

```text
Settlement
├── SettlementLine(CREATOR)
├── SettlementLine(MCN)
├── SettlementLine(PLATFORM)
└── SettlementAttempt[]
```

每个 Line 独立执行和重试。幂等键至少包含 settlementLineId 与外部收款渠道。

整体状态：

```text
PENDING
PROCESSING
COMPLETED
PARTIALLY_SETTLED
BLOCKED
FAILED
CANCELLED
```

已完成 Line 不因其他 Line 失败而回滚，也不得在整体重试时重复支付。

## 10. 退款与争议

退款通过新增负向或冲销 Price Items 表达，禁止修改原记录。

默认行为：

- 未达到 earned condition 的费用按 refund policy 退款。
- 已达到 earned condition 的费用通常保留，除非仲裁决定冲销。
- MCN_SERVICE_FEE 和 MCN_COMMISSION 可以拥有不同的 earned condition。
- 争议开启后，所有未完成 Settlement Lines 进入 BLOCKED。

仲裁输出应明确：

```text
creator adjustment
mcn adjustment
platform adjustment
merchant refund
```

## 11. 权限

- MCN 管理员：管理达人关系、查看本组织收益和结算。
- 达人：查看所有影响自身应收的费用及冻结版本。
- 商家：查看自身总支付和授权可见的费用项目。
- 平台财务：查看完整资金链和付款尝试。
- 仲裁员：查看完整商业快照、证据和调整记录。

## 12. V1 验收标准

至少能够完整演示两条路径：

1. 商家额外支付 ¥500 MCN 服务费，达人收入不受影响，三方正确结算。
2. 达人 ¥5,000 合作收入被 MCN 按 20% 抽佣，达人明确接受 ¥4,000 实收，结算时达人和 MCN 独立放款；模拟 MCN 放款失败后可单独重试且不会重复支付达人。
