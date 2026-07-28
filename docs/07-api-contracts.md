# 07 API 契约

## 基础规则

- Base path：`/api/v1`
- 请求/响应：camelCase
- DB：snake_case
- 金额：整数分 + ISO 4217 currency
- 时间：ISO 8601 UTC
- 关键动作：`expectedVersion`
- 资金和最终状态动作：`Idempotency-Key`

## 错误结构

```json
{
  "status": 409,
  "code": "CRITICAL_REVIEW_ISSUES_OPEN",
  "title": "存在未关闭的关键审核问题",
  "detail": "当前仍有 1 个 Critical 问题未关闭。",
  "traceId": "tr_xxx"
}
```

## 关键 API

```text
POST /campaigns/quick
POST /campaigns/:id/funding-orders
GET  /tasks
POST /tasks/:id/applications
POST /applications/:id/select
GET  /collaborations
GET  /collaborations/:id
POST /collaborations/:id/accept
POST /collaborations/:id/submissions
POST /submissions/:id/reviews
POST /review-issues/:id/verify
POST /review-issues/:id/reject-resolution
POST /review-issues/:id/classify-new-requirement
POST /collaborations/:id/approve-publication
POST /collaborations/:id/change-proposals
POST /change-proposals/:id/accept
POST /collaborations/:id/publications
POST /admin/publications/:id/verify
POST /collaborations/:id/accept-result
POST /collaborations/:id/disputes
POST /admin/settlements/:id/execute
```

## 前端动作

Collaboration Detail DTO 必须返回 `availableActions`，但后端仍需在执行时重新校验。

## MCN 关系与报价 API

```text
POST /mcn/creator-relations
GET  /mcn/creator-relations
POST /mcn/creator-relations/:id/activate
POST /mcn/creator-relations/:id/suspend
POST /mcn/creator-relations/:id/terminate
GET  /collaborations/:id/commercial-preview
GET  /settlements/:id
GET  /settlements/:id/lines
GET  /mcn/income
```

创建/更新关系时使用明确动作，费率用 `rateBasisPoints`。

## 接受合作请求扩展

`POST /collaborations/:id/accept` 必须携带或验证：

```json
{
  "expectedVersion": 1,
  "acceptedRequirementHash": "sha256:...",
  "acceptedCommercialVersionId": "cv_...",
  "acceptedCommercialHash": "sha256:..."
}
```

后端返回：

```json
{
  "merchantPayable": {"amountMinor": 570000, "currency": "CNY"},
  "creatorReceivable": {"amountMinor": 400000, "currency": "CNY"},
  "mcnReceivable": {"amountMinor": 100000, "currency": "CNY"},
  "platformReceivable": {"amountMinor": 70000, "currency": "CNY"},
  "priceItems": []
}
```

## 可见性规则

API 必须按当前角色过滤 Price Items：

- 达人始终可见所有减少其应收的项目。
- MCN 可见自身收益和与达人约定的扣除。
- 商家是否可见 MCN–达人内部抽佣，由 visibilityScope 决定。
- 平台财务和仲裁角色可查看完整明细。

不得依赖前端隐藏敏感价格。
