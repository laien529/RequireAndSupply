const criteria = [
  ['招募状态', '仅显示仍在招募的任务。'],
  ['托管状态', '仅显示尚有可用托管余额的任务。'],
  ['名额', '仅显示仍有可选名额的任务。'],
  ['显式条件', '标题、币种、报酬区间和需求类型必须逐项满足。'],
];

export default function MarketplacePage() {
  return (
    <main className="mx-auto min-h-screen max-w-4xl p-8 text-slate-900">
      <p className="text-sm font-medium text-slate-500">Marketplace / Search and basic matching</p>
      <h1 className="mt-2 text-3xl font-semibold">可解释的任务匹配</h1>
      <p className="mt-3 max-w-2xl text-slate-600">
        达人可以按标题、币种、报酬区间和需求类型筛选可申请任务。每个结果都会返回命中的条件及投影更新时间；系统不会使用信用分、推断偏好或自动选择合作方。
      </p>
      <section className="mt-8 grid gap-3 md:grid-cols-2">
        {criteria.map(([title, detail]) => (
          <article className="rounded-xl border border-slate-200 bg-white p-5" key={title}>
            <h2 className="font-semibold">{title}</h2>
            <p className="mt-2 text-sm text-slate-600">{detail}</p>
          </article>
        ))}
      </section>
      <p className="mt-6 text-sm text-slate-600">
        已认证达人组织可调用{' '}
        <code>GET /api/v1/marketplace/task-matches?currency=CNY&amp;requirementTypes=URL</code>。
        搜索读的是异步可重建投影，因此刚发生的业务动作会在 outbox 消费完成后出现；申请和选择仍必须走原有的显式业务动作。
      </p>
    </main>
  );
}
