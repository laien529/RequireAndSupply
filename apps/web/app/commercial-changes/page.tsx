const priceItems = [
  { label: '已接受版本 V1', value: '达人 ¥5,000.00', tone: 'border-slate-200 bg-white' },
  { label: '新增需求提案', value: '追加内容费 ¥800.00', tone: 'border-amber-200 bg-amber-50' },
  { label: '资金到账后 V2', value: '新的不可变商业快照', tone: 'border-emerald-200 bg-emerald-50' },
];

export default function CommercialChangesPage() {
  return (
    <main className="mx-auto min-h-screen max-w-4xl p-8 text-slate-900">
      <p className="text-sm font-medium text-slate-500">Collaboration / Commercial history</p>
      <h1 className="mt-2 text-3xl font-semibold">商业变更透明记录</h1>
      <p className="mt-3 max-w-2xl text-slate-600">
        原始需求、内容提交和审核问题保持冻结。新增需求由商家提出、达人明确决策；若增加费用，只有追加托管到账后才会生成新的商业版本。
      </p>
      <section className="mt-8 grid gap-3 md:grid-cols-3">
        {priceItems.map((item) => (
          <article className={`rounded-xl border p-5 ${item.tone}`} key={item.label}>
            <p className="text-sm text-slate-500">{item.label}</p>
            <p className="mt-2 font-semibold">{item.value}</p>
          </article>
        ))}
      </section>
      <section className="mt-8 rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="font-semibold">新增需求 #CR-014</h2>
        <dl className="mt-4 grid gap-4 text-sm md:grid-cols-3">
          <div><dt className="text-slate-500">达人决策</dt><dd className="mt-1 font-medium">等待确认</dd></div>
          <div><dt className="text-slate-500">追加托管</dt><dd className="mt-1 font-medium">¥800.00（到账后生效）</dd></div>
          <div><dt className="text-slate-500">可见性</dt><dd className="mt-1 font-medium">按当前角色过滤价格项</dd></div>
        </dl>
      </section>
    </main>
  );
}
