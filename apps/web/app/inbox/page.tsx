const guarantees = [
  ['幂等投影', '同一 outbox event 对每个消费者只会被处理一次；重放不会制造重复收件箱消息。'],
  ['可见动态', '发布验证、验收、结算、争议和商业变更会进入相关组织成员的收件箱。'],
  ['明确已读', '用户以版本化动作确认已读；通知事实本身保持不可变。'],
];

export default function InboxPage() {
  return <main className="mx-auto min-h-screen max-w-4xl p-8 text-slate-900"><p className="text-sm font-medium text-slate-500">Inbox / Async projections</p><h1 className="mt-2 text-3xl font-semibold">协作动态收件箱</h1><p className="mt-3 max-w-2xl text-slate-600">收件箱是由事务 outbox 生成的用户投影。真实消息可通过 <code>GET /api/v1/inbox</code> 获取，并用显式版本化动作标记为已读。</p><section className="mt-8 grid gap-3 md:grid-cols-3">{guarantees.map(([title, detail]) => <article className="rounded-xl border border-slate-200 bg-white p-5" key={title}><h2 className="font-semibold">{title}</h2><p className="mt-2 text-sm text-slate-600">{detail}</p></article>)}</section></main>;
}
