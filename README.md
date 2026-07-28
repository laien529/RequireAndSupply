# Creator Collaboration Platform — Codex Handoff

本目录是商家 × 达人商业合作平台的 Codex 接管包。

## 使用顺序

1. 先阅读 `AGENTS.md`。
2. 再阅读 `docs/00-project-overview.md`，并重点阅读 `docs/12-mcn-commercial-model.md`。
3. 按 `docs/10-implementation-roadmap.md` 的顺序开发。
4. 每开始一个阶段，使用 `prompts/` 中对应提示词。
5. 业务约束以 `docs/` 为准；如代码与文档冲突，先停止并报告差异，不得自行弱化业务规则。

## 核心定位

平台不是“去中介”，而是通过匹配、流程、托管、合同、信用、分析和自动化，降低商家与达人之间的合作摩擦。

## 推荐技术栈

- Web：Next.js + React + Tailwind CSS + shadcn/ui
- API：NestJS
- DB：PostgreSQL + Prisma
- Queue/Cache：Redis + BullMQ
- Repo：pnpm workspace，模块化单体

## 架构原则

- Campaign 管项目，Collaboration 管交易。
- Requirement Snapshot、Review Issue、Price Item、Fund Allocation、Settlement 是不可省略的核心模型。
- 业务设计先进，工程实现保守。
- 不使用微服务、Kafka、Kubernetes、完整 Event Sourcing、通用规则 DSL。
- 核心事务同步完成；通知、统计、AI、搜索等异步处理。

## MCN 商业能力

MCN 管理费和抽佣已纳入 V1 正式设计。开始 Prisma Schema 前必须阅读：

- `docs/12-mcn-commercial-model.md`
- `prompts/07-mcn-commercial-flow.md`

该能力要求多受益方 Fund Allocation 和 Settlement Lines，不能以单收款方字段简化。

## 本地启动（Phase 0）

前置条件：Node.js 20.19+、pnpm 10.13+、Docker。

```bash
cp .env.example .env
pnpm install
docker compose up -d
pnpm dev
```

API 存活检查：`GET http://localhost:3001/health/live`；就绪检查会验证 PostgreSQL 与 Redis：`GET http://localhost:3001/health/ready`。

在提交前运行：

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm prisma:validate
```

阶段交接与拆分任务见 `docs/implementation/`。一个 Phase 对应一个独立 Codex 任务；在上一 Phase 的质量门槛通过并写入 handoff 前，不开始其依赖 Phase 的实现。
