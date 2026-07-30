# Web

Next.js 商家、达人和服务商 / MCN 工作台。优先读取 `docs/08-product-ia.md`。

## Web 登录演示

当前仓库尚未进入 Phase 1 的真实身份、组织、RBAC 与数据库用户实现。本 Web 提供的是本地验收用的三端 Demo 登录：服务端会校验入口、账号和密码，并以 HTTP-only、签名 Cookie 保护对应首页；它不是生产认证方案，也不连接 API 的用户表。

| 入口 | 最高权限测试账号 | 密码 | 登录后首页 |
| --- | --- | --- | --- |
| 商家端 | `merchant.admin@demo.creator-collab.local`（商家超级管理员） | `MerchantAdmin2026!` | `/merchant` |
| 达人端 | `creator.owner@demo.creator-collab.local`（达人工作室所有者） | `CreatorOwner2026!` | `/creator` |
| 服务商 / MCN 端 | `mcn.admin@demo.creator-collab.local`（MCN 超级管理员） | `McnAdmin2026!` | `/mcn` |

登录页分别为 `/merchant/login`、`/creator/login` 与 `/mcn/login`。会话有效期为 8 小时；本地需要设置强随机 `DEMO_SESSION_SECRET` 后再用于任何共享环境。

## 演示业务数据

三个工作台均自带本地 Mock 数据，可通过左侧导航浏览全部模块、搜索记录，并点击各条记录的操作按钮查看状态变化。覆盖推广/任务、合作、审核、发布验收、资金与结算、达人关系、收益、消息和组织设置。

- 数据仅保存在浏览器当前页面内，刷新或重新登录会恢复初始样例。
- 有状态变化的按钮会明确显示“本地演示”；不调用业务 API，不生成资金托管、结算或真实审计记录。
- 状态展示使用状态呈现层，不会直接展示内部状态码。
