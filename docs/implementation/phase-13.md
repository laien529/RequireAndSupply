# Phase 13 — 两阶段付款

## 已确认边界

Phase 13 实现已确认的 V1.1：`CONTENT_APPROVED` 与 `RESULT_ACCEPTED` 两个严格线性的
阶段；商家在合作接受前全额托管；预览中的 `stageOneRateBasisPoints` 决定两阶段比例。
每个 Price Item（包含 MCN 收益）采用第一阶段向下取整、第二阶段取得余数的规则，因而
每个项目以及所有受益方的阶段金额都精确守恒。

没有通用工作流、分期补款、阶段间挪用、已付款 clawback、收款人更换或多阶段仲裁。

## 事实与动作

- 达人接受包含付款计划的 Commercial Version 时，事务同时创建两个不可重写的
  `payment_stages` 和每个 Fund Allocation 的 `payment_stage_allocations`。
- 商家批准内容发布时只触发阶段 1；平台客观验证发布通过时只触发阶段 2。二者各自有
  商家验收和 72 小时 UTC 自动验收，不以审美作判断。
- 阶段验收创建不可变 `payment_stage_settlement` 及按受益组织/币种分组的独立行；付款尝试、
  `RELEASE_DEBIT` 与失败重试均按单行操作。旧 `settlements` 仍服务于不含阶段计划的历史合作。
- 开启争议会追加 stage/block 记录并阻断所有未完成阶段及其未完成行；release 只恢复记录的
  原状态。阶段退款必须指定阶段和来源 Price Item，只能从该阶段尚未释放的 allocation 追加
  REVERSAL/FinancialAdjustment/REFUND_DEBIT。为避免将已付款外部资金隐式挪用，任一该阶段
  收款行已完成时，V1.1 保守地拒绝该阶段退款。
- Change Proposal 在有阶段计划的合作中只能追加到尚未验收的第二阶段；已冻结比例和已到期
  阶段从不重写。

## 迁移与 API

- Migration: `202607290017_phase13_staged_payments`
- Contract: [`phase-13.yaml`](../openapi/phase-13.yaml)
- 决策记录: [`phase-13-decision-proposal.md`](./phase-13-decision-proposal.md)

## 核心验证矩阵

- 余额、各 Price Item 与两阶段金额守恒；整数余数只归第二阶段。
- 任一阶段的 MCN/达人/平台行独立成功或失败，已成功行不重放。
- 阶段 2 不可在阶段 1 前触发或释放；OPEN dispute 阻断手工和 Worker 自动动作。
- 退款上限受指定阶段的 Price Item allocation 与未释放 escrow 双重限制。
