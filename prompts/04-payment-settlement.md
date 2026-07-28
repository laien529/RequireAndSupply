任务：实现支付托管、资金分配与结算最小安全闭环。

要求：

- 先实现模拟支付 Provider，接口需能替换真实 Provider。
- Payment callback 验签接口可使用模拟签名，但流程必须幂等。
- Fund Allocation 保证 released + refunded <= allocated。
- Settlement 从 Commercial/Price Items 生成不可变快照。
- 外部结算异步执行，API 不等待外部调用。
- 争议中、发布未验证、未验收时禁止结算。
- 重试不得重复放款。
- 所有资金操作写 Operation Log、Domain Event、Outbox。

输出账务不变量、测试矩阵和失败恢复策略。

多受益方结算要求：

- Settlement 必须包含 Settlement Lines；每个受益方独立状态和 Settlement Attempts。
- 支持 Creator、MCN、Platform 三类受益方。
- 模拟达人付款成功、MCN 付款失败，整体进入 PARTIALLY_SETTLED。
- 仅重试失败 Line，严禁重复支付成功 Line。
- 根据 Price Item 的 earnedCondition/refundPolicy 生成退款或冲销记录。
- 实现 MCN income query 和按角色过滤后的结算详情。
