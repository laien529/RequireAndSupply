# AGENTS.md

## 1. 项目目标

构建一个商家与达人之间的商业合作平台。首版必须完整跑通：

商家创建推广 → 资金托管 → 达人申请/受邀 → 商家选择 → 达人确认 → 提交内容 → 商家审核并创建结构化问题 → 达人修改 → 商家批准发布 → 达人提交发布结果 → 平台验证 → 商家验收或超时自动验收 → 结算。

## 2. 开发方式

- 采用模块化单体。
- 保持单仓库、单 PostgreSQL、单 Redis。
- API、Worker 可使用同一代码仓库和同一镜像，不拆微服务。
- 小团队或个人 + AI 必须能维护。

## 3. 禁止事项

未经明确批准，不得：

- 引入 Kafka、RabbitMQ、Kubernetes、Service Mesh。
- 拆分微服务。
- 使用完整 Event Sourcing。
- 建立万能 Entity/Workflow/Status/Relation 表。
- 使用通用 `updateStatus()` 或允许客户端直接写状态字段。
- 将 Prisma Model 直接作为 API DTO。
- 使用浮点数存储金额。
- 修改或删除 append-only 记录。
- 省略幂等、乐观锁或资金一致性校验。

## 4. 代码风格

- 一个业务动作一个明确方法，例如 `acceptCollaboration()`。
- 禁止无语义的 `processAction(type, payload)`。
- 状态迁移必须集中在业务服务或领域对象。
- 错误必须使用稳定错误码。
- 对复杂流程补充 Markdown 文档和测试。
- 优先清晰、显式、类型安全，不做过度抽象。

## 5. 金额与时间

- 金额使用 `BIGINT`，字段后缀为 `AmountMinor` / `amount_minor`。
- 人民币 ¥599.00 保存为 `59900` + `CNY`。
- 时间统一存储 UTC，使用 `TIMESTAMPTZ`。

## 6. 并发与幂等

关键动作必须支持：

- `expectedVersion` 乐观锁。
- `Idempotency-Key`。
- PostgreSQL 事务。
- Domain Event + Transactional Outbox。

资金、名额、接受合作、商业变更、发布提交、结果验收、结算等均为关键动作。

## 7. 业务规则优先级

1. 资金安全。
2. 需求快照不可被后续编辑覆盖。
3. 审核必须 Issue 化，不能自由主观驳回。
4. 新增需求必须经达人同意，必要时加价和延期。
5. 价格是账本，不是单个字段。
6. 争议中禁止自动验收和结算。
7. 平台验证只判断客观事实，不判断审美。

## 8. 完成定义

每项任务至少包含：

- 实现代码。
- 单元测试或集成测试。
- 数据库迁移（如涉及）。
- OpenAPI 更新（如涉及 API）。
- 对应文档更新。
- 明确列出未完成项和风险。

## 9. MCN 收益与多受益方资金规则

MCN 收益是 V1 正式能力，不是后续占位。实现时必须遵守：

- 支持 `MCN_SERVICE_FEE`：由商家额外支付的固定管理服务费。
- 支持 `MCN_COMMISSION`：从达人合作收入中按固定比例或固定金额扣除。
- 达人接受合作前，任何会减少达人应收的费用都必须明确可见并被接受。
- 接受合作时冻结 MCN 关系、收费模式、计算基数、比例/固定金额以及各方预计应收；结算不得重新读取当前默认合同配置。
- `FundAllocation` 必须支持按受益组织和分配类型拆分。
- 结算必须支持多个受益方以及单个收款方失败、其他收款方成功的部分结算状态。
- MCN 收益、达人收益、平台收益及退款冲销均使用不可变 `PriceItem` 和结算快照表达。
- 禁止只使用正负金额推断付款方和收款方；必须显式保存 payer、beneficiary、calculation base、rate 和 visibility。
- 退款不得简单按合作总额处理，必须依据 Price Item 的 refundable、earned condition 和 refund policy 计算。
- V1 不支持多级 MCN、多个 MCN 分佣、阶梯佣金和隐藏式复杂买断。
