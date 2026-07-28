你正在接管一个商家 × 达人商业合作平台。先阅读根目录 `AGENTS.md` 及 `docs/00` 到 `docs/12` 的全部文件。

任务：初始化 pnpm monorepo，包含：

- apps/web：Next.js
- apps/api：NestJS
- apps/worker：NestJS standalone application 或共享 Nest context
- packages/shared：共享类型、错误、金额、日志等
- prisma：schema 与 migrations

约束：

1. 模块化单体，不拆微服务。
2. PostgreSQL + Prisma，Redis + BullMQ。
3. 提供 `.env.example` 和运行说明。
4. 提供 Docker Compose，仅包含本地依赖服务。
5. 先建立工程骨架，不实现完整业务。
6. 为 API 建立 traceId、统一错误响应、配置校验和 health endpoint。
7. 每完成一项，运行 lint、typecheck、test，并报告结果。

先输出执行计划，再逐步实现；不要自行引入文档未批准的基础设施。
