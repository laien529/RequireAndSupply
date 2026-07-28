# 10 实施路线图

## Phase 0：仓库与基础设施

- pnpm workspace
- apps/web, apps/api, apps/worker
- PostgreSQL, Redis, object storage
- Prisma
- NestJS shared modules
- CI
- 环境变量校验
- structured logging + traceId

## Phase 1：身份、组织、权限、MCN 关系

- users
- organizations
- memberships
- organization context
- 基础 RBAC
- CreatorManagementRelation
- MCN 默认收费规则
- Campaign/Collaboration participant roles

## Phase 2：Campaign、Task、资金订单

- Quick Campaign
- Task Requirements
- Funding Order
- 支付回调模拟器
- Task 发布

## Phase 3：申请、选择、商业预览、接受合作

- Marketplace query
- Application
- Selection
- Collaboration
- Requirement Snapshot
- Commercial Preview
- MCN_SERVICE_FEE / MCN_COMMISSION
- Commercial Agreement + immutable Commercial Version
- Multi-beneficiary Fund Allocation

## Phase 4：Submission 与 Review

- 文件直传
- Submission 版本
- Review Round
- Review Issue
- Issue lifecycle
- 批准发布

## Phase 5：商业变更

- Change Proposal
- Price Ledger
- Additional Funding
- 新快照版本

## Phase 6：Publication、验收、多受益方结算

- Publication submit
- 人工验证
- Merchant acceptance
- Auto acceptance
- Settlement + Settlement Lines
- Per-line Settlement Attempts
- Partial settlement recovery
- MCN income query

## Phase 7：争议、证据、运营后台

- Dispute
- Evidence
- Arbitration decision
- Operation log
- 全局交易查询

## Phase 8：通知、统计、信用

- Outbox consumers
- Notifications
- Campaign projections
- Basic credit metrics

## 每阶段交付

- 数据模型和 migration
- API/OpenAPI
- 核心 UI
- 测试
- 文档
- seed/demo
