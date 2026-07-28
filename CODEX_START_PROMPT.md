# Codex 首次接管提示词

你现在接管本仓库中的“商家 × 达人商业合作平台”。

请先完整阅读：

1. `AGENTS.md`
2. `docs/00-project-overview.md` 至 `docs/12-mcn-commercial-model.md`
3. `README.md`

不要立即大规模生成代码。先完成以下工作：

## 第一步：理解与复述

用结构化方式复述：

- 产品目标与 V1 主闭环
- Campaign、Task、Collaboration 的职责边界
- Requirement Snapshot、Review Issue、Price Item、Fund Allocation、Settlement 的不可替代性
- 核心状态机
- 强一致事务和异步副作用边界
- 小团队/个人 + AI 可维护性的工程约束

如文档间存在冲突，列出冲突，不要自行选择。

## 第二步：仓库审查

检查当前仓库是否已经存在代码。如存在：

- 对照文档评估符合度
- 列出缺失能力
- 列出高风险偏差
- 不要直接重写已有代码

如仅有骨架：

- 给出初始化计划
- 按 `docs/10-implementation-roadmap.md` 拆分可执行任务

## 第三步：创建实施计划

计划需满足：

- 每个阶段可独立验证
- 先完成基础设施与数据模型，再完成主链
- 每个阶段包含 schema/migration、API、测试、OpenAPI、文档
- 明确资金、并发、幂等和 append-only 风险
- 不提前实现 deferred scope

## 第四步：开始 Phase 0

经计划后直接开始执行 `prompts/00-bootstrap.md`。

执行规则：

- 每完成一个小阶段，运行 lint、typecheck、test。
- 报告实际执行结果，不得声称未运行的检查已通过。
- 遇到不明确处，优先依据文档做最保守、最容易维护的实现。
- 不引入微服务、Kafka、Kubernetes、完整 Event Sourcing 或通用规则 DSL。
- 所有重要架构变化必须同步更新文档。

## MCN 商业模型检查

在 Phase 0 计划中显式说明：

- CreatorManagementRelation 如何建模。
- MCN_SERVICE_FEE 与 MCN_COMMISSION 如何冻结到 Commercial Version。
- Fund Allocation 如何按受益组织拆分。
- Settlement Lines 与部分结算如何实现。
- 达人价格可见性和退款不变量。

不得把 MCN 收益视为 deferred scope。
