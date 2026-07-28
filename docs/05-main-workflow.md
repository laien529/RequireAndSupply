# 05 V1 主业务闭环

1. 商家快速创建 Campaign + Task。
2. 商家创建资金订单并完成托管。
3. Task 进入招募。
4. 达人申请，或商家邀请。
5. 商家选择达人，创建 SELECTED Collaboration。
6. 达人确认，冻结 Requirement Snapshot、Commercial Agreement 和 Fund Allocation。
7. 达人提交 Submission V1。
8. 商家审核：批准，或一次性提交结构化 Review Issues。
9. 达人创建 Submission V2/V3，并逐项说明解决方式。
10. 商家验证 Issue；所有阻断问题关闭后批准发布。
11. 达人提交发布链接与凭证。
12. 平台执行客观验证。
13. 商家 72 小时内验收，或系统在无争议、无风险阻断时自动验收。
14. 创建 Settlement 快照并异步执行结算。

## 不可省略的事务

### 达人接受合作

同一事务：

- 锁定 Task/Collaboration
- 校验名额
- 创建 Requirement Snapshot
- 创建 Commercial Agreement
- 创建 BASE Price Item
- 创建 Fund Allocation
- 更新人数与状态
- 写 Domain Event
- 写 Outbox Event

### 商业变更生效

同一事务：

- 接受 Proposal
- 创建 Price Item
- 更新 Commercial Agreement 汇总
- 生成新版本
- 判断追加资金
- 写 Event + Outbox

### 结算创建

同一事务：

- 检查发布、验收、争议、资金
- 创建 Settlement 快照
- 更新 Fund Allocation
- Collaboration 进入 SETTLING
- 写 Event + Outbox

## 含 MCN 的接受合作事务

达人接受合作时，在原有步骤基础上必须：

- 校验有效的 MCN–达人关系（如本单引用该关系）。
- 根据本单报价，而非实时默认配置，计算达人、MCN、平台的应收。
- 验证商家总托管金额覆盖全部商家承担费用。
- 创建不可变 Commercial Version。
- 创建 BASE、MCN_SERVICE_FEE 或 MCN_COMMISSION、PLATFORM_FEE Price Items。
- 按受益组织创建 Fund Allocations。
- 将达人可见的扣除和预计实收写入接受快照。

## 多受益方结算创建

同一事务：

- 检查验收、发布、争议和每个资金分配。
- 根据冻结的 Commercial Version 创建 Settlement。
- 为达人、MCN、平台分别创建 Settlement Lines。
- 每个 Line 保存金额、受益组织、来源 Price Items 与不可变快照。
- Collaboration 进入 SETTLING。
- 写 Event + Outbox。

外部付款由 Worker 按 Settlement Line 独立执行。
