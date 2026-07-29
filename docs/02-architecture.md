# 02 技术与架构

## 技术栈

```text
Frontend: Next.js + React + Tailwind + shadcn/ui
Backend: NestJS
Database: PostgreSQL + Prisma
Queue/Cache: Redis + BullMQ
Storage: S3-compatible object storage
Workspace: pnpm
```

## 部署形态

```text
apps/web
apps/api
apps/worker
PostgreSQL
Redis
Object Storage
```

模块化单体，不拆微服务。

## NestJS 模块

```text
auth
organizations
campaigns
tasks
applications
invitations
collaborations
submissions
reviews
commercial
payments
funding
publications
settlements
disputes
uploads
notifications
admin
audit
```

## 同步与异步

同步：

- 权限
- 业务状态校验
- 名额
- 资金
- 核心状态迁移
- Domain Event 持久化
- Outbox 持久化

异步：

- 通知
- 统计
- 搜索
- 推荐
- AI 检查
- 外部发布验证
- 超时扫描

## 事件策略

V1 不使用 Event Sourcing。

使用：

- 当前状态表
- Domain Events
- Transactional Outbox
- Operation Logs

消费者必须基于 `eventId` 幂等。

Phase 8 的消费者以 `(consumer_name, event_id)` 去重。Outbox 仅在全部投影成功后写入
`published_at`；失败保留错误和退避重试时间，不能重写 Domain Event、资金账本或争议事实。

## MCN 商业能力的模块边界

- `organizations`：管理 MCN 与达人之间的有效关系和默认收费规则。
- `commercial`：冻结单笔合作的 MCN 收益规则并生成 Price Items。
- `funding`：按受益组织拆分 Fund Allocations。
- `settlements`：创建结算单、结算行和独立结算尝试。
- `disputes`：根据仲裁结果生成冲销、退款和重新分配记录。

结算时不得跨模块读取当前 MCN 默认配置；只能读取合作接受时冻结的 Commercial Version。
