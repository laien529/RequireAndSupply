const safeguards = [
  ['合作义务', '所有合作必须已结算，或已作为零资金谈判关闭。'],
  ['争议与放款', '存在争议、失败重试或未完成付款阶段时，系统拒绝关闭。'],
  ['可退金额', '只退 funded − released − refunded 的未承诺托管余额。'],
  ['退款方向', '退款按原始支付订单和原渠道异步执行，不进入平台钱包。'],
];

const refundInstructions = [
  {
    source: '资金订单 #FO-1028',
    amount: '¥1,200.00',
    state: '等待渠道回调',
    tone: 'bg-amber-50 text-amber-800',
  },
  {
    source: '资金订单 #FO-1041',
    amount: '¥300.00',
    state: '已完成',
    tone: 'bg-emerald-50 text-emerald-800',
  },
];

export default function TaskClosurePage() {
  return (
    <main className="mx-auto min-h-screen max-w-4xl p-8 text-slate-900">
      <p className="text-sm font-medium text-slate-500">Funding / Task closure</p>
      <h1 className="mt-2 text-3xl font-semibold">关闭任务与退回未承诺托管</h1>
      <p className="mt-3 max-w-3xl text-slate-600">
        任务关闭不会取消已接受合作，也不会调整已冻结的价格、分配或已完成放款。系统只在全部义务结束后，按原始支付来源异步退回可用托管余额。
      </p>

      <section className="mt-8 rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-semibold">Demo Quick Task</h2>
            <p className="mt-1 text-sm text-slate-500">任务状态：已关闭 · 商家组织：Demo Brand</p>
          </div>
          <div className="rounded-lg bg-slate-100 px-4 py-3 text-right">
            <p className="text-xs text-slate-500">待回退的未承诺托管</p>
            <p className="mt-1 text-xl font-semibold">¥1,500.00</p>
          </div>
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {safeguards.map(([title, detail]) => (
            <article className="rounded-lg border border-slate-200 p-4" key={title}>
              <h3 className="font-medium">{title}</h3>
              <p className="mt-1 text-sm text-slate-600">{detail}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="font-semibold">退款指令</h2>
        <p className="mt-1 text-sm text-slate-600">
          渠道成功回调是写入退款账本的唯一入口；已完成指令不会再次投递。
        </p>
        <div className="mt-4 divide-y divide-slate-100">
          {refundInstructions.map((refund) => (
            <div className="flex items-center justify-between gap-4 py-4" key={refund.source}>
              <div>
                <p className="font-medium">{refund.source}</p>
                <p className="mt-1 text-sm text-slate-500">原支付渠道 · 独立幂等退款</p>
              </div>
              <div className="text-right">
                <p className="font-medium">{refund.amount}</p>
                <span
                  className={`mt-1 inline-flex rounded-full px-2 py-1 text-xs font-medium ${refund.tone}`}
                >
                  {refund.state}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
