const guidance = [
  ['已接受合作不能直接取消', '任何履约例外先进入争议；不会把冻结 allocation 转回未承诺托管。'],
  ['未完成结算受争议保护', '开放争议会阻断未完成行。平台只能依据已有 block/release 事实放行，或按来源价格项仲裁退款。'],
  ['已完成放款不可追回', '已完成的达人、MCN 或平台收款不作 clawback，也不与其他受益方净额抵扣。'],
  ['Task 关闭范围有限', '任务关闭只按原支付来源退回没有被合作承诺的托管，不是已接受合作的取消入口。'],
];

export default function FundsFinalityPage() {
  return (
    <main className="mx-auto min-h-screen max-w-4xl p-8 text-slate-900">
      <p className="text-sm font-medium text-slate-500">Collaboration / Funds finality</p>
      <h1 className="mt-2 text-3xl font-semibold">争议与资金终局性</h1>
      <p className="mt-3 max-w-3xl text-slate-600">
        此页面只解释冻结资金与争议的处理边界，不执行取消、退款、结算或仲裁。具体金额和可见范围由
        <code className="mx-1 rounded bg-slate-100 px-1 py-0.5 text-xs">GET /collaborations/:id/funds-finality</code>
        按参与方权限返回。
      </p>
      <section className="mt-8 grid gap-3 md:grid-cols-2">
        {guidance.map(([title, detail], index) => (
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
