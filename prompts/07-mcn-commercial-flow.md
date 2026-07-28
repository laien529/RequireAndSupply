先完整阅读 `docs/12-mcn-commercial-model.md`，以及领域、数据库、API、测试文档。

任务：实现 MCN 收益与多受益方结算完整 V1 能力。

必须实现：

1. CreatorManagementRelation 及 ACTIVE/SUSPENDED/TERMINATED 动作 API。
2. MCN_SERVICE_FEE 与 MCN_COMMISSION 两种收费方式。
3. Commercial Preview、版本与 hash。
4. 达人接受合作时明确确认商业版本。
5. Price Items 显式 payer/beneficiary、计算基数、basis points、visibility、earned condition、refund policy。
6. 按受益组织拆分 Fund Allocations。
7. Settlement、SettlementLine、SettlementAttempt。
8. Creator/MCN/Platform 多受益方独立执行和重试。
9. PARTIALLY_SETTLED 状态与恢复流程。
10. MCN 收入查询和按角色过滤的商业明细。
11. 退款使用 REVERSAL/REFUND 项，不修改原账。
12. OpenAPI、migration、seed、测试和文档更新。

端到端验收场景：

- 固定 MCN 服务费：达人应收不受影响。
- 20% MCN 抽佣：达人在接受前看到预计实收。
- 默认抽佣修改不影响历史合作。
- 达人付款成功、MCN 付款失败；只重试 MCN，达人不重复收款。
- 有争议时未完成结算行被阻断。

先检查现有 schema 和资金模型；如与本文件冲突，先列出迁移影响，再实施，不得用单一 settlement amount 临时绕过。