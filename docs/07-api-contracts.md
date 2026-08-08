# 07 API 契约

## 基础规则

- Base path：`/api/v1`
- 请求/响应：camelCase
- DB：snake_case
- 金额：整数分 + ISO 4217 currency
- 时间：ISO 8601 UTC
- 关键动作：`expectedVersion`
- 资金和最终状态动作：`Idempotency-Key`

## Phase 1：身份、组织与权限

- `Authorization: Bearer <HS256 JWT>` 必须携带已注册、状态为 `ACTIVE` 的 UUID `sub`。
- 所有组织范围接口必须携带 `X-Organization-Id`；后端从活动 Membership 重新解析组织、角色和权限，绝不信任 JWT 中的组织或权限声明。
- Phase 1 的关键写操作必须携带 `Idempotency-Key`；生命周期和参与方变更还必须携带 `expectedVersion`。
- 角色是显式权限集合（`roles` → `role_permissions`），而不是组织类型的别名。
- 详细 OpenAPI 位于 `docs/openapi/phase-1.yaml`。

```text
POST /organizations
GET  /organizations/current
GET  /organizations/:organizationId/memberships
POST /organizations/:organizationId/memberships
PATCH /memberships/:membershipId
POST /memberships/:membershipId/update
POST /memberships/:membershipId/deactivate
POST /campaigns/:campaignId/participants
POST /collaborations/:collaborationId/participants
```

`CampaignParticipant` 和 `CollaborationParticipant` 都只接受：
`BRAND_OWNER`、`PR_OPERATOR`、`MCN_OPERATOR`、`MCN_SUPPLIER`、`CREATOR_PERFORMER`。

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
POST /change-proposals/:id/reject
POST /change-proposals/:id/activate
GET  /collaborations/:id/commercial-history
POST /collaborations/:id/publications
POST /admin/publications/:id/verify
POST /collaborations/:id/accept-result
POST /collaborations/:id/disputes
POST /admin/settlements/:id/execute
POST /tasks/:id/close-and-refund
GET  /collaborations/:id/funds-finality
GET  /collaborations/:id/payment-stages
POST /collaborations/:id/payment-stages/:stageId/accept
POST /admin/collaborations/:id/payment-stages/:stageId/auto-accept
POST /admin/payment-stage-settlement-lines/:lineId/execute
GET  /inbox
POST /inbox/:id/read
GET  /campaigns/:id/progress
GET  /credit-metrics/me
GET  /admin/operations/outbox
POST /admin/operations/outbox/:eventId/retry
GET  /notification-preferences
POST /notification-preferences
GET  /publications/:publicationId/url-checks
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
GET  /mcn/creator-records
POST /mcn/creator-records
POST /mcn/creator-records/:id/assessments
POST /mcn/creator-records/:id/archive
GET  /collaborations/:id/commercial-preview
POST /collaborations/:id/commercial-preview
GET  /settlements/:id
GET  /settlements/:id/lines
GET  /mcn/income
```

创建/更新关系时使用明确动作，费率用 `rateBasisPoints`。

Phase 1 额外提供 `POST /mcn/creator-relations/:id/revise-default-fee-rule`，并且只允许在 `DRAFT` 中执行。该配置的响应始终标记为 `quoteInputOnly: true`；它绝不是结算或历史合作的读取源。

`/mcn/creator-records` 是服务商私有达人档案。档案可选择关联已注册的达人组织，也可只保存服务商维护的外部达人资料；外部达人不会因此成为平台用户，也不能直接创建平台内 Collaboration。每个评估通过 `POST /mcn/creator-records/:id/assessments` 追加，必须携带人工 `tag` 和 `reason`，并记录操作者、时间与可选的关联合作；评估记录不可修改或删除。标签仅供所属 MCN 筛选使用，不是平台公共信誉或自动准入规则。

## Phase 3：市场与合作确认

`GET /marketplace/tasks` 仅对拥有 `marketplace:apply` 权限的达人组织返回已托管且仍有名额的 `RECRUITING` 任务。所有写操作都要求 `expectedVersion` 和 `Idempotency-Key`。

```text
POST /tasks/:taskId/applications
POST /applications/:applicationId/withdraw
POST /tasks/:taskId/invitations
POST /invitations/:invitationId/accept
POST /invitations/:invitationId/decline
POST /tasks/:taskId/applications/:applicationId/select
POST /tasks/:taskId/applications/:applicationId/reject
POST /tasks/:taskId/applications/:applicationId/reopen
POST /campaigns/:campaignId/mcn-project-applications
POST /campaigns/:campaignId/mcn-project-applications/:applicationId/approve
POST /campaigns/:campaignId/mcn-project-applications/:applicationId/reject
POST /campaigns/:campaignId/mcn-project-applications/:applicationId/reopen
GET  /mcn/project-applications
POST /collaborations/:collaborationId/commercial-preview
GET  /collaborations/:collaborationId/commercial-preview
POST /collaborations/:collaborationId/accept
```

完整请求/响应模式见 `docs/openapi/phase-3.yaml`。预览中的 `PriceItem` 依照保存的 `visibilityScope` 过滤；达人始终可见会降低其应收的项目。接受合作时客户端必须提交预览中的 `commercialVersionId`、commercial hash 与 requirement hash；后端在同一事务中重新验证 MCN 关系有效期和托管余额。

### 申请审核与重开

- 达人提交任务申请后状态为 `APPLIED`（已申请待审核）。商家通过既有的 `select` 动作选择达人，并创建 `SELECTED` 的合作，下一节点由达人确认合作。
- 商家可用 `POST /tasks/:taskId/applications/:applicationId/reject` 驳回达人申请；请求必须有 `expectedTaskVersion`、`expectedApplicationVersion` 和不超过 1000 字的 `reason`。驳回后状态为 `REJECTED`，达人不能再次提交。
- 只有项目所属商家可通过 `.../reopen` 将被驳回的达人申请恢复为 `APPLIED`；驳回理由及每次审核动作保留在操作日志与领域事件中。
- 服务商对招募中的公开项目通过 `POST /campaigns/:campaignId/mcn-project-applications` 申请 `MCN_OPERATOR` 或 `MCN_SUPPLIER`。服务商申请绝不自动创建达人合作、托管或结算关系。
- 服务商申请的状态为 `PENDING_REVIEW`、`APPROVED` 或 `REJECTED`。商家审核通过时才在同一事务中创建 `CampaignParticipant`；一旦已有服务商关联，其他服务商申请或审核通过都会返回 `CAMPAIGN_ALREADY_ASSOCIATED_WITH_MCN`。
- 服务商端不展示商家资金托管状态，只展示项目预算和协作进度；但服务端会在提交服务商申请及审核通过时锁定任务与托管余额，只有至少一个招募中任务存在可用托管余额才允许公开或关联，否则返回 `CAMPAIGN_ESCROW_REQUIRED`。
- 服务商申请被驳回必须携带理由，返回 `MCN_PROJECT_APPLICATION_REJECTED_REOPEN_REQUIRED`，不能由服务商重新提交；商家显式 `reopen` 后才恢复为待审核。线下电话或线上联系仅用于沟通，不绕过平台内的重开动作。
- `GET /mcn/project-applications` 只返回当前服务商自己的申请及其项目标题、项目状态、审核状态和最近驳回理由，可作为“已申请待审核 / 审核不通过”列表的持久化数据源。

## Phase 4：提交与结构化审核

```text
POST /collaborations/:collaborationId/submission-uploads
POST /collaborations/:collaborationId/submissions
POST /submissions/:submissionId/reviews
POST /review-issues/:reviewIssueId/verify
POST /review-issues/:reviewIssueId/reject-resolution
POST /review-issues/:reviewIssueId/classify-new-requirement
POST /collaborations/:collaborationId/approve-publication
```

上传授权绑定对象键、内容类型、预期 SHA-256、大小上限和短时有效期。创建 Submission 前必须以已签名 HEAD 核验对象的存在、大小和 `x-amz-meta-sha256`，不能只相信客户端声明。Revision 必须创建至少一个结构化 Issue；Critical Issue 未被验证时，批准发布返回 `CRITICAL_REVIEW_ISSUES_OPEN`。完整请求/响应模式见 `docs/openapi/phase-4.yaml`。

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
  "merchantPayable": { "amountMinor": 570000, "currency": "CNY" },
  "creatorReceivable": { "amountMinor": 400000, "currency": "CNY" },
  "mcnReceivable": { "amountMinor": 100000, "currency": "CNY" },
  "platformReceivable": { "amountMinor": 70000, "currency": "CNY" },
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

## Task 关闭与原支付来源退款 API

`POST /tasks/:id/close-and-refund` 是商家显式动作，必须携带 `expectedVersion` 和
`Idempotency-Key`。后端仅在所有 Collaboration 为 `SETTLED` 或
`NEGOTIATION_CLOSED`、无未完成 settlement/stage/争议时关闭 Task，并创建按成功
Funding Order 拆分的退款指令。成功支付回调使用
`POST /payments/simulated/refund-callback`；只有该签名回调可追加 `REFUND_DEBIT`。

## Phase 5 商业变更

`POST /collaborations/:id/change-proposals` 只能引用一个状态为
`CLASSIFIED_AS_NEW_REQUIREMENT` 的 `sourceReviewIssueId`。请求包含新增需求文本、
`additionalCreatorFeeAmountMinor`、可选 `additionalMcnServiceFeeAmountMinor`、延期小时数、
`expiresAt` 和 Collaboration `expectedVersion`。

达人使用明确的 accept/reject 动作，并同时提交 Proposal 与 Collaboration 的 expected version。
资金不足时 accept 返回 `ACCEPTED_PENDING_FUNDING` 和 `additionalFundingRequired`；商家完成现有
资金订单支付回调后，使用 `activate` 原子复核可用托管、创建 Commercial Version/Price Item/Fund
Allocation，并使提案生效。所有动作需要 `Idempotency-Key`。完整契约见 `docs/openapi/phase-5.yaml`。

## Phase 7 争议与运营

```text
POST /collaborations/:collaborationId/disputes
POST /disputes/:disputeId/evidences
POST /admin/disputes/:disputeId/release-settlement
POST /admin/disputes/:disputeId/award-merchant-refund
GET  /disputes/:disputeId
GET  /admin/operations/disputes
GET  /admin/operations/transactions?query=...
GET  /admin/operations/logs?targetId=...
GET  /admin/disputes/:id/finality
```

发起人、达人、商家或已显式加入 Collaboration 的 MCN 才能开启争议并附加证据；仲裁与全局运营读取仅限 `PLATFORM` 组织。所有写动作要求 `Idempotency-Key`，并以 dispute 或 collaboration 的 `expectedVersion` 防止并发覆盖。开启争议会在同一 serializable transaction 中阻断未完成结算行、写 Domain Event、Outbox Event 和 Operation Log；Worker 和手动结算在执行时重新检查 `OPEN` 争议。

仲裁 API 不接受隐式金额符号：`award-merchant-refund` 需要 `sourcePriceItemId` 与正数 `amountMinor`。服务在事务中验证来源归属、历史调整上限、可用 escrow 与币种，追加 reversal PriceItem/financial adjustment/refund ledger entry，而不编辑冻结的 Commercial Version、Price Item、Fund Allocation、Settlement Line 或 Settlement Attempt。完整模式见 `docs/openapi/phase-7.yaml`。

`GET /admin/disputes/:id/finality` 仅向 PLATFORM 组织返回争议终局资金摘要与人工运营指引。它不会将显示的托管余额解释为退款资格，也不会产生混合仲裁、自动放行、allocation 退款、重分配、收款人替换或 clawback。完整模式见 `docs/openapi/phase-18.yaml`。

## Phase 17：资金终局性只读视图

`GET /collaborations/:id/funds-finality` 只读取合作状态、OPEN 争议、结算行计数和冻结资金摘要，并返回固定的操作边界说明。平台与任务商家可读取 Task escrow 总额；达人和已冻结受益方只能读取自身 allocation 总额。此接口不写 Event、Outbox、审计记录、退款、结算或任何状态；完整模式见 `docs/openapi/phase-17.yaml`。
