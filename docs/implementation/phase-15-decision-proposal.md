# Phase 15 — 报价到期与选择释放：产品与资金决策提案（待确认）

> 状态：**已于 2026-07-29 由产品/资金负责人确认 D15-1 至 D15-7；是 Phase 15
> V1.3 的实施授权。**
>
> 基线：当前工作树包含尚未提交的 Phase 14 变更。该变更是本提案的只读基线，必须原样
> 保留。在本节决策全部确认前，不得修改报价、选择、资金、争议、结算、阶段付款、Worker
> 或 Outbox 实现。

## 1. 决策目的与范围

Phase 14 使未接受报价不占用托管，但报价到期目前只能由平台手动标记；更关键的是，报价
到期、商家拒绝反报价或直接 MCN 拒绝条款后，原 Collaboration 仍为 `SELECTED`，会持续占用
Task 名额，而同一 Collaboration 又不能创建第二套初始报价。这个状态既不能安全地重开旧
报价，也不应通过修改其历史快照来恢复。

推荐将 Phase 15 限定为**未接受选择的时间性关闭与名额释放**：以明确、可审计的动作关闭
已经不能接受的报价/选择，恢复申请的可选择状态，让商家在仍有效的 Task 上通过一次新的
选择创建新的 Collaboration 和新的有界报价。

它不是报价续期、自由多轮谈判、自动替换达人、自动重选、商业重新计算、退款、结算、
阶段重分配或通用工作流。

## 2. 已核实的基线事实

| 当前事实 | 依据 | 对 Phase 15 的约束 |
| --- | --- | --- |
| `commercial_offers` 每 Collaboration 只允许 `sequence` 1、2；初始报价创建会拒绝已有任何 offer 的 Collaboration。 | Phase 14 migration、`CommercialOffersService.createMerchantOffer()` | 到期后不能在原 Collaboration 内静默重开或覆盖报价；恢复必须创建一个新的选择上下文。 |
| 报价接受前没有 Commercial Version、Price Item、Fund Allocation、Payment Stage Allocation 或结算资格。 | `phase-14.md` | 关闭未接受选择不得释放、退款、重算或移动任何资金。Task 托管余额继续由原 funding ledger 保持。 |
| Task 名额统计把 `SELECTED` 与 `IN_PROGRESS` Collaboration 都计入；Application 只有 `APPLIED` 才能再次被选择。 | `ApplicationsService.selectApplication()`、`applications.policy.ts` | 仅将 offer 标记为 `EXPIRED` 不足以恢复名额；必须原子地关闭选择并恢复 Application。 |
| 当前 Collaboration 的 `selection_expires_at` 只在接受/报价动作下校验，没有自动扫尾。 | `CommercialOffersService.assertSelected()` | Selection 过期和 offer 过期都需要明确、并发安全的关闭路径。 |
| Worker 已采用定时、serializable PostgreSQL transaction、`FOR UPDATE SKIP LOCKED`、Domain Event + Transactional Outbox 的受限扫描模式。 | `PaymentStageWorkerService`、`SettlementWorkerService` | 到期扫描可复用该运行方式，但不能把 Worker 当作资金事实或绕开锁。 |
| 已接受 Collaboration 的 Price Item、Allocation、阶段、争议与结算均为不可变资金事实。 | Phase 6/7/13/14 文档与实现 | Phase 15 只能处理 `SELECTED`、零分配的选择；绝不用于 `IN_PROGRESS` 或更后状态。 |

## 3. 推荐的 V1.3 边界

```text
SELECTED + 未接受报价
  ├─ offer 到期 / MCN 拒绝 / 达人明确拒绝 / 商家拒绝反报价
  │     └─ 原子关闭该选择 → 释放名额 → 申请回到 APPLIED
  └─ selectionExpiresAt 到期（即使尚无报价）
        └─ 原子关闭该选择 → 释放名额 → 申请回到 APPLIED

商家如仍希望合作：显式重新选择一份 APPLIED 申请
  └─ 创建新的 SELECTED Collaboration → 创建一套新的 Phase 14 有界报价
```

关闭原因应是一个特定的 append-only `CollaborationSelectionRelease` 事实，而非删除
Collaboration 或复写 Offer/Price Item。建议 Collaboration 增加一个明确终态
`NEGOTIATION_CLOSED`；释放事实的 `reason` 仅允许：
`OFFER_EXPIRED`、`SELECTION_EXPIRED`、`CREATOR_DECLINED`、
`MERCHANT_REJECTED_COUNTEROFFER`、`MCN_TERM_REJECTED`。

每个关闭操作只影响原来的 `SELECTED` Collaboration 及其唯一 Application：
Application 从 `SELECTED` 明确转回 `APPLIED`，Task 状态按现有容量规则重新计算为
`RECRUITING` 或 `FULL`。系统不会自动重新选择、自动创建报价、自动续期、自动接受任何
一方条件，商家也不会获得隐藏的再次议价轮次。

## 4. 必须维持的资金与审计不变量

1. **零资金语义。** Phase 15 的每条关闭路径必须断言该 Collaboration 没有
   Fund Allocation、Payment Stage、Settlement 或已释放金额；否则返回稳定错误并拒绝关闭。
   它绝不创建 `REFUND_DEBIT`、`RELEASE_DEBIT`、REVERSAL、Financial Adjustment 或新 Price Item。
2. **历史不重写。** Offer、MCN term、其 hash、决定和到期时间依然保留。选择关闭通过追加
   release fact、Domain Event、Outbox Event 和 Operation Log 表达，而不是删除历史记录。
3. **不产生自动商业同意。** 新 Selection 是新 Collaboration；其报价须重新验证需求 hash、
   关系有效期、MCN 条款、可见性、托管头寸和所有 expectedVersion，不能从旧 offer 复制为
   已同意合同。
4. **单一并发胜者。** 接受报价、手工关闭与 Worker 到期扫描都锁定同一 Collaboration。
   在到期临界点，先提交的 serializable transaction 决定结果；接受路径必须在锁内仍检查
   `expires_at > CURRENT_TIMESTAMP`，关闭路径不得关闭已进入 `IN_PROGRESS` 的合作。
5. **名额守恒。** 选择时占一个名额，释放时只释放一次；release fact 对 Collaboration
   唯一。Application 的回退、Task 容量状态和 Collaboration 终态必须同一事务提交。
6. **争议/结算边界不变。** `NEGOTIATION_CLOSED` 不能开启或代替争议；已接受合作继续只由
   Phase 7/13 的争议和结算路径处理。不得用本阶段逃避已付款不可追回原则。

## 5. 推荐的不可跨越项

- 不在原 Collaboration 创建第三个报价、续写旧报价、复制旧 MCN 条款为已确认条款，或允许
  被关闭的 Collaboration 重新回到 `SELECTED`。
- 不自动选择同一或不同达人，不根据搜索/信用投影作决策，也不自动接受/拒绝 MCN 条款。
- 不修改 Task 总托管、Funding Order、EscrowBalance、EscrowLedgerEntry、Commercial Version、
  Price Item、Fund Allocation、Payment Stage、Settlement、Dispute 或任何已完成付款。
- 不把 `NEGOTIATION_CLOSED` 泛化为取消已接受合作的入口；未接受且零分配是硬前置条件。
- 不把过期扫描实现成无限循环、通用状态机或开放式重试队列；Worker 只做有限批次、可重入
  的到期关闭。

## 6. 需要确认的最小决策项

| ID | 待确认问题 | 推荐选项 | 对资金、状态机与审计的影响 |
| --- | --- | --- |
| D15-1 | 哪些未接受事件终止选择 | offer 到期、selection 到期、达人明确拒绝、商家拒绝 counteroffer、直接 MCN 拒绝自身条款均关闭选择 | 避免不可接受 offer 长期占名额；不对任何方条件作自动接受或再议价。 |
| D15-2 | 关闭后的恢复方式 | 原 Collaboration 进入 `NEGOTIATION_CLOSED`，Application 恢复 `APPLIED`，商家如继续合作需显式重新选择，产生新 Collaboration | 保留 Phase 14 每 Collaboration 一次有界报价，避免篡改旧 offer 或无限轮次。 |
| D15-3 | 到期执行者与时序 | Worker 每 30 秒有限扫描（每轮最多 20 个）自动处理；平台保留手工 close/expire 兜底；两者用相同服务动作与锁 | 可恢复 Worker 故障，且同一 release fact 防止双重释放。 |
| D15-4 | 到期临界竞争 | 用数据库 `CURRENT_TIMESTAMP`；接受与关闭同锁竞争，先提交者获胜；只要报价或选择已到期，接受一律失败 | 防止在到期后接受报价或在已接受后释放名额。 |
| D15-5 | 资金处理 | 未接受选择始终零资金：不预留、不退款、不释放、不调整，Task escrow 保持不变 | 与 D14“未接受报价不占托管”和 Phase 7/13 不可变账本一致。 |
| D15-6 | 审计事实 | 添加专用 append-only `CollaborationSelectionRelease`，记录 reason、触发 offer（如有）、原 Collaboration/Application/Task 版本、触发 actor 或 worker、发生时间 | 不是万能 workflow/relation 表；可以审计每次名额恢复而不丢失报价史。 |
| D15-7 | 历史与异常兼容 | 仅支持 `SELECTED`、无 Allocation/Stage/Settlement 的新旧 Collaboration；不满足时拒绝并转平台运营处理 | 不把选择释放误用于已进入交付、争议或结算的合作。 |

### 推荐确认文本

> 确认 D15-1 至 D15-7 的推荐方案。Phase 15 仅实现未接受报价/选择的自动或明确关闭与
> 名额恢复：报价到期、选择到期、达人拒绝、商家拒绝反报价或直接 MCN 拒绝均终止该次选择；
> 原 Collaboration 保持历史并进入 `NEGOTIATION_CLOSED`，其 Application 恢复 `APPLIED`，
> 商家必须显式重新选择才可形成新的有界报价。未接受选择不占托管，关闭不发生退款、释放、
> 重分配或 clawback；已接受合作与争议/结算流程不变。

## 7. 获确认后才可启动的实施设计门

1. 设计具体迁移：明确 `NEGOTIATION_CLOSED`、专用 release reason/fact 的唯一性和 append-only
   trigger；验证它不会修改当前 Phase 14 未提交变更或 Phase 6–13 的资金表。
2. 提供一个显式 `closeNegotiation()` 领域服务，由达人拒绝、MCN 拒绝、商家拒绝、平台手工
   操作和 Worker 到期扫描复用；不得暴露通用状态更新接口。
3. 定义权限和 OpenAPI：达人拒绝初始报价、平台手工关闭与只读 release history；商家/MCN
   现有拒绝动作在同一事务调用关闭。每个客户端动作包含 expected versions 和
   `Idempotency-Key`；Worker 使用锁定/唯一约束确保可重入。
4. 覆盖测试矩阵：offer/selection 到期、每种拒绝原因、无报价的 selection 到期、容量从 FULL
   回到 RECRUITING、同一达人重新被选择、新报价不继承旧 hash/条款、accept-vs-expire 竞争、
   两个 Worker 不重复释放、非 SELECTED/有分配合作拒绝关闭、资金账本零变化和 Outbox 幂等。
5. 实现完成后才更新 OpenAPI、迁移、Phase 15 文档、handoff 与 current state；本提案本身
   不构成实现授权。

## 8. 已知风险

- 将 Application 从 `SELECTED` 恢复到 `APPLIED` 是有意的业务状态迁移，必须依赖 release
  fact 和 Domain Event 保留原因，不能假装从未被选择。
- 若产品希望在原 Collaboration 内无限续期或多轮重新报价，D15-2 的推荐边界不适用；那会
  改变 Phase 14 已确认的“有界一次协商”定义，需要新的商业、可见性与 MCN 决策。
- Worker 的时钟不是商业事实来源；所有过期判断必须使用数据库时钟并在最终事务锁内复核。
- 如果未来要允许已接受合作取消，必须另立资金与争议决策：该问题涉及已冻结 Allocation、
  阶段额度、退款及可能已完成外部付款，严禁复用本阶段的零资金关闭动作。
