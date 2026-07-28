# 00 项目总览

## 产品定位

这是一个商家、品牌、代理机构、MCN、达人工作室和达人之间的商业合作基础设施。

核心价值：

- 匹配
- 工作流
- 托管与结算
- 合同与需求快照
- 审核与争议
- 信用
- 数据分析
- 自动化

MCN 是平台参与方之一，不是需要消灭的角色。

## 核心产品模型

```text
Campaign
└── Task
    └── Collaboration
        ├── Requirement Snapshot
        ├── Submission
        ├── Review Issue
        ├── Commercial Agreement
        ├── Price Item
        ├── Fund Allocation
        ├── Publication
        ├── Settlement
        ├── Evidence
        └── Dispute
```

## 核心分工

- Campaign：项目管理中心，负责预算、进度、任务、成员和数据。
- Task：招募与执行模板。
- Collaboration：真实交易中心，是最重要的聚合根。

## V1 成功标准

一笔真实合作可以从创建推广开始，经过审核、发布、验收，最终安全结算；异常情况有清晰入口，平台运营可以介入并追溯全部事实。

## V1 中的 MCN 商业闭环

MCN 不只是组织身份，也可以作为项目运营方、达人供应方和资金受益方参与交易。

V1 支持两种收益方式：

1. 商家额外支付固定 `MCN_SERVICE_FEE`。
2. 从达人收入中按固定比例或固定金额收取 `MCN_COMMISSION`。

一笔合作的托管资金可以拆分为：

```text
Merchant escrow
├── Creator earning
├── MCN service fee / commission
└── Platform fee
```

达人接受合作时必须冻结并确认最终可见的收入拆分。
