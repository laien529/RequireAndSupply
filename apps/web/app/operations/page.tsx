const safeguards = [
  ['争议冻结', '争议开启后，未完成结算行保存原重试状态并转为 BLOCKED；已完成放款绝不回滚或重放。'],
  ['仲裁放行', '平台的放行动作会追加仲裁决定与释放记录，再将每行精确恢复为原来的 PENDING 或 FAILED。'],
  ['资金调整', '商家退款只从可用托管余额支付，同时追加 Financial Adjustment、REVERSAL PriceItem 和 REFUND_DEBIT。'],
  ['可审计运营', '争议案卷、全局交易检索和操作日志都读取不可变事实，敏感读取仅限平台组织。'],
  ['异步恢复', 'Outbox 失败保留错误与退避时间；平台可在运营接口查看待处理、锁定和重试关注项。'],
  ['受审计重试', '只有失败或超时租约的未发布事件可用 expectedVersion 与 Idempotency-Key 重新调度；原始 payload 和尝试次数不会回退。'],
  ['终局资金摘要', '平台可读取冻结 allocation、已放款、已退款与阻断行，但该视图不执行混合仲裁、自动释放或重分配。'],
];

export default function OperationsPage() {
  return (
    <main className="mx-auto min-h-screen max-w-4xl p-8 text-slate-900">
      <p className="text-sm font-medium text-slate-500">Platform operations / Disputes</p>
      <h1 className="mt-2 text-3xl font-semibold">争议仲裁与资金运营</h1>
      <p className="mt-3 max-w-2xl text-slate-600">
        运营人员先审阅不可变证据与结算快照，再选择放行或建立商家退款调整。原始价格、资金分配、结算行和付款尝试从不被覆盖。
      </p>
      <section className="mt-8 grid gap-3 md:grid-cols-2">
        {safeguards.map(([title, detail], index) => (
          <article className="rounded-xl border border-slate-200 bg-white p-5" key={title}>
            <p className="text-sm font-medium text-slate-500">0{index + 1}</p>
            <h2 className="mt-2 font-semibold">{title}</h2>
            <p className="mt-2 text-sm text-slate-600">{detail}</p>
          </article>
        ))}
      </section>
    </main>
  );
}
