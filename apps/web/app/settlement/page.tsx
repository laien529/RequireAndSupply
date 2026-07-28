const steps = [
  ['发布凭证', '达人提交链接与客观证明；提交内容保持不可覆盖。'],
  ['平台验证', '平台只记录客观检查，不评价内容审美。'],
  ['验收守卫', '商家验收，或验证成功满 72 小时后自动验收。'],
  ['独立放款', '达人、MCN、平台按独立结算行执行；失败行单独重试。'],
];

export default function SettlementPage() {
  return (
    <main className="mx-auto min-h-screen max-w-4xl p-8 text-slate-900">
      <p className="text-sm font-medium text-slate-500">Collaboration / Publication and settlement</p>
      <h1 className="mt-2 text-3xl font-semibold">发布验收与透明分账</h1>
      <p className="mt-3 max-w-2xl text-slate-600">
        结算只读取达人接受时及后续生效的不可变商业版本与资金分配。任何收款失败只影响对应结算行，已完成的受益方不会被重复付款。
      </p>
      <section className="mt-8 grid gap-3 md:grid-cols-2">
        {steps.map(([title, detail], index) => (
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
