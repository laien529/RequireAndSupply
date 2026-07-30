# Phase 14 — 商业谈判与 MCN 扩展：产品与资金决策提案（待确认）

> 状态：**已于 2026-07-29 由产品/资金负责人确认 D14-1 至 D14-6；是 Phase 14
> V1.2 的实现授权。**
>
> 基线：`49acee7`（Phase 13 complete）。在第 6 节全部确认前，不得修改商业、MCN、
> 资金、退款、争议、结算、阶段付款或 Outbox 实现。本记录现为 Phase 14 的实施边界。

## 1. 目标和审计边界

本阶段应解决两件互相耦合的事：在达人接受前以可审计的方式协商一份商业报价，以及让
一份报价能够向有限的多个**直接** MCN 受益方分账。它不能把报价历史改成可编辑的价格，
不能把默认 MCN 合同当成结算来源，也不能以“负数金额”模拟扣款或追回已付款资金。

本提案不包含多级渠道、阶梯/业绩浮动佣金、隐式买断包价、自由无限轮谈判、税务代扣、
跨 Collaboration 净额结算、阶段间重分配、收款人替换、clawback 或通用规则/工作流引擎。

## 2. 已核实的基线事实

| 当前事实 | 依据 | 对 Phase 14 的约束 |
| --- | --- | --- |
| `Collaboration` 只有一个 `mcn_relation_id`；MCN 默认规则只用于报价输入。 | `prisma/schema.prisma`、`apps/api/src/commercial/commercial.service.ts` | 多 MCN 不能覆写或复用这一单一外键，必须有明确的参与方/报价快照结构。 |
| 接受合作时验证关系有效性、冻结 Commercial Version/Price Item/Fund Allocation，之后结算不读取默认合同。 | `AGENTS.md`、`docs/12-mcn-commercial-model.md` | 每个直接 MCN 的关系、收费模式、基数、费率/固定额、可见性和预计应收均须随被接受报价冻结。 |
| 现有 `MCN_COMMISSION` 是由商家托管直接拆给达人和 MCN，而非达人向 MCN 二次付款。 | `docs/12-mcn-commercial-model.md` §8 | 多受益方仍应使用显式 merchant payer 和 beneficiary，不能创建隐藏的二次付款链。 |
| Phase 13 已将每个 Price Item 分为两阶段，阶段 2 不能在阶段 1 全额结算前释放。 | `docs/implementation/phase-13-handoff.md` | 新增 MCN Price Item 必须在报价接受时就有确定的两阶段金额；不可接受后重新分摊。 |
| 争议只阻断未完成行；退款只能从未释放托管追加 REVERSAL/FinancialAdjustment/REFUND_DEBIT。 | `docs/implementation/phase-7-handoff.md`、`phase-13.md` | 多 MCN 不得以“内部抵扣”绕开退款上限、已付款不可追索或阶段资金边界。 |

## 3. 推荐的 V1.2 边界

建议实现一套**有界报价协商 + 最多两个直接 MCN 受益方**的模型：

```text
商家报价 ──→ 达人接受 / 拒绝 / 一次结构化反报价
                         │
                         └─ 商家接受反报价 / 拒绝（拒绝后结束）
                                      │
                                      └─ 达人最终接受冻结版本 → 托管校验 → 合作开始
```

每份报价使用 append-only `CommercialOffer`/版本，而不是编辑既有 Commercial Version。
报价在接受合作前没有 Fund Allocation、没有结算资格，也不改变当前任务托管预留；只有达人
最终接受、且托管覆盖被接受报价总额时，才生成当前已有的不可变商业账本和两阶段分配。

推荐的多 MCN 规则是：一份 Collaboration 最多两个直接 MCN 受益方，但最多只有一个
`MCN_COMMISSION`（从达人收入拆分）；另一个只能是商家额外承担的固定
`MCN_SERVICE_FEE`。两者可以是同一 MCN，也可以是两个不同的直接 MCN。禁止两个抽佣
MCN 共用同一个达人收入基数，因而无需定义抽佣顺序、复利或隐藏净额。

## 4. 必须维持的不变量

1. **报价不等于账本。** 未最终接受的 offer 仅是 append-only 协商事实，不能占用托管、
   生成 Allocation/Settlement 或改写有效 Commercial Version。
2. **最终接受是一笔原子事务。** 锁定 Collaboration、Task、被选 Offer、所有直接 MCN
   关系与 escrow；验证版本/hash、权限、关系有效期、每个金额及阶段总和；再追加需求快照、
   Commercial Version、Price Item、Fund Allocation、Payment Stage Allocation、Event 和 Outbox。
3. **付款方向明确。** 每个 MCN 项显式保存 merchant payer、MCN beneficiary、计算基数、
   固定额或 basis points、可见性、来源 offer 与关系；MCN commission 仅表示 merchant
   escrow 的直接拆分，绝不表示达人实际再次付款。
4. **达人知情同意。** 任何降低达人实收的 MCN_COMMISSION（包括关联的 MCN、基数、费率、
   金额、每阶段金额和 refund policy）必须在最终达人接受前可见并被 hash 绑定。
5. **阶段与多受益方守恒。** 每个 Price Item 的阶段金额总和等于其冻结金额；每阶段中所有
   Fund Allocation 合计不超过该 Task 未预留 escrow；每个受益方的付款行仍可独立失败/重试。
6. **退款与争议追加式。** 退款命名来源 Price Item 和阶段（如适用），上限同时受该项目未
   释放阶段额度和 Task escrow 限制。已完成 MCN、达人或平台付款不回滚、不互相抵扣。

## 5. 推荐的不可跨越项

- 不支持第三个 MCN、MCN 的 MCN、同一达人收入的两个 commission、阶梯/业绩/GMV 佣金。
- 不支持开放式文本议价、无限轮 counteroffer 或接受后重开报价；新增需求仍走既有
  Change Proposal，且 Phase 13 的“只可追加最终未验收阶段”规则继续适用。
- 不支持 MCN 单方代替达人接受任何降低达人应收的条件；也不支持商家在达人最终接受后
  隐藏/替换 MCN 或费率。
- 不支持不同 MCN 的跨阶段不同比例、不同币种、净额抵销或外部二次转账。
- 不支持退款自动按多 MCN 比例分摊；仲裁必须逐个来源 Price Item/阶段明确裁决。

## 6. 必须确认的最小决策项

| ID | 待确认问题 | 推荐选项 | 托管、验收、退款、账本与 MCN 影响 |
| --- | --- | --- | --- |
| D14-1 | 谈判轮次与参与者 | 商家初始报价；达人可一次结构化反报价；商家一次接受或拒绝；直接 MCN 只能确认/拒绝自身条款，不能代替达人最终接受 | 将协商限制为可审计状态机，避免自由多轮议价和通用工作流；未接受 offer 不影响托管或结算。 |
| D14-2 | 多 MCN 上限与角色 | 最多两个直接 MCN：最多一个 `MCN_COMMISSION`，可加一个固定 `MCN_SERVICE_FEE` | 保留明确的达人扣减基数和直接 merchant→beneficiary 分账；不需要抽佣排序。第三方、双 commission 或多级分佣必须另起资金设计。 |
| D14-3 | MCN 条款的报价来源 | Offer 可显式引用每个 ACTIVE/effective MCN 关系并覆盖该单固定额/费率；最终接受冻结全部引用关系与覆盖值 | 默认合同永不回读为结算依据；关系失效、覆盖值变化或 offer hash 变化均要求重新报价。 |
| D14-4 | 可见性与同意 | 达人看到所有影响其应收的 commission；商家看到自己支付的 service fee；commission 默认只对达人、相关 MCN 与平台可见 | 满足知情同意，同时不把 MCN 内部佣金暴露给无权商家；所有例外需明确 visibilityScope。 |
| D14-5 | 多 MCN 项的阶段、earned/refund 规则 | 新 MCN 项与其来源 BASE 使用相同两阶段比例、earned condition 和 refund policy | 避免阶段间重新分配或复杂比例退款；如需平台费/服务费提前赚取，必须逐项新增决策。 |
| D14-6 | 争议中的多受益方处理 | 仲裁逐个 Price Item + stage 裁决；未付款行继续 BLOCKED 或按 release 恢复，已付款不追回、不与其他 MCN 抵扣 | 保留 Phase 7/13 不可变账本与外部付款边界；比例退款、重分配和 clawback 不在范围内。 |

### 推荐确认文本

> 确认 D14-1 至 D14-6 的推荐方案。Phase 14 仅实现一次有界的结构化报价协商，以及最多
> 两个直接 MCN 受益方（最多一个 MCN_COMMISSION 加一个固定 MCN_SERVICE_FEE）。未接受
> 报价不占用托管；最终达人接受时一次冻结全部关系、条款、价格和两阶段分配；退款仅按
> 指定 Price Item/阶段由仲裁追加处理，已付款不追回。

## 7. 获确认后才可启动的实施设计门

1. 明确 Offer/Offer Version 的 append-only 数据模型、轮次状态和参与者签名/接受证据，
   不以泛化工作流表实现。
2. 设计直接 MCN 引用及其 Price Item/Allocation/Payment Stage 生成模型，确保单一
   commission 基数、整数分拆与所有受益方可见性。
3. 将接受、反报价、商家接受/拒绝、MCN 确认以及过期设计为明确 API 动作，均具有
   expectedVersion、Idempotency-Key、serializable transaction 和 Outbox。
4. 覆盖并发 offer、关系失效、托管不足、达人知情可见、MCN 行失败、阶段金额守恒、
   争议/退款上限和历史合作兼容性的测试矩阵。

## 8. 已知风险

- 即使仅支持两个直接 MCN，也会从当前单一 `mcn_relation_id` 迁移到多引用模型；历史合作
  必须继续按其原有单关系快照读取和结算。
- “一次反报价”仍需定义哪些字段可变；推荐只允许价格、期限、MCN 条款与结构化需求摘要，
  不允许用报价替代审核 Issue 或 Change Proposal。
- 若业务坚持两个 commission MCN 或不同比例/earned 条件，则 D14-2/D14-5 的推荐边界不够，
  必须重新确认抽佣顺序、每项退款归属和阶段拆分算法后才能实现。
