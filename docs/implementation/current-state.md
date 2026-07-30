# Current implementation state

## Completed

- Project materials and V1 business constraints have been reviewed.
- Phase 0 engineering baseline is implemented: pnpm workspace, web, API, worker, shared contracts, Prisma toolchain, CI, local dependency compose file, and handoff documents.
- API liveness, trace propagation, root `.env` loading, and readiness against the local PostgreSQL/Redis services were runtime-verified.

## Current phase

Phase 0 — complete；另包含一个不依赖领域 API 的 Web 登录演示层。

## Next verified work

1. Start the separate Phase 1 task using `docs/implementation/handoff.md`.

## Non-negotiable commercial rule

At collaboration acceptance, an MCN relation referenced by the commercial preview must still be `ACTIVE` and inside its effective period. A suspended, terminated, or expired relation invalidates the preview; a new preview is required.

## Validation completed

- `pnpm lint`
- `pnpm typecheck`
- `pnpm test`
- `pnpm build`
- `DATABASE_URL=postgresql://postgres:postgres@localhost:5432/creator_collab pnpm prisma:validate`

## Web 登录演示（本地验收）

- 已提供商家、达人、服务商 / MCN 三个独立登录入口及对应工作台首页。
- 测试身份和密码见 `apps/web/README.md`；三者均为各自端的 Demo 最高权限身份。
- 登录使用服务端签名、HTTP-only Cookie，且路由会核对登录端身份；会话为 8 小时。
- 三端均已补充覆盖各导航模块的本地 Mock 数据，支持搜索和明确标记的页面内演示操作；刷新后恢复初始数据。
- 这不是 Phase 1 的真实认证、组织上下文和 RBAC 实现：账号未写入 PostgreSQL，也不提供真实业务 API 授权。后续 Phase 1 必须替换 Demo 账号表和会话逻辑，并保留业务动作的服务端权限校验。

## Known limitations and risks

- There is no domain schema or business implementation yet; this is intentional until Phase 1 onward.
- Web 登录仅为本地 Demo，固定账号和开发回退签名密钥不可部署到生产或共享环境。
- Local Docker dependencies are running. `GET /health/ready` returned 200 against PostgreSQL and Redis.
