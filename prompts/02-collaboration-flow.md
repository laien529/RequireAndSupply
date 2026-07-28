阅读主流程、状态机、API 契约和数据库文档。

任务：实现“申请 → 商家选择 → 达人接受合作”完整后端链路。

必须实现：

- POST /tasks/:id/applications
- POST /applications/:id/select
- POST /collaborations/:id/accept
- expectedVersion
- Idempotency-Key
- Task 名额并发保护
- Requirement Snapshot
- BASE Price Item
- Commercial Agreement
- Fund Allocation
- Domain Event + Outbox
- 稳定错误码
- OpenAPI

测试必须覆盖：

- 重复申请
- 重复选择
- 最后一个名额并发争抢
- 资金不足
- 合作确认过期
- 重复幂等请求
- 版本冲突

不要用通用 status update API。

MCN 收益扩展：

- 选择达人后生成 Commercial Preview。
- 达人接受时验证 acceptedCommercialVersionId/hash。
- 冻结 MCN 关系和收费规则，不在结算时读取实时默认配置。
- 创建达人、MCN、平台的 Price Items 与 Fund Allocations。
- 测试商家额外服务费、达人抽佣、关系失效、价格版本冲突、达人应收不得为负。
