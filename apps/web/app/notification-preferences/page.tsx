const controls = [
  ['邮件通知', '默认开启。每一条投递都有独立状态、尝试次数和提供商回执。'],
  ['推送通知', '填写 HTTPS 设备地址后才能启用；地址仅用于投递，不会改变协作业务事实。'],
  ['失败恢复', '失败会追加一条投递 attempt 并按有上限的指数退避重试，历史 attempt 从不覆盖。'],
];

export default function NotificationPreferencesPage() {
  return (
    <main className="mx-auto min-h-screen max-w-4xl p-8 text-slate-900">
      <p className="text-sm font-medium text-slate-500">Notifications / Preferences</p>
      <h1 className="mt-2 text-3xl font-semibold">通知偏好与投递状态</h1>
      <p className="mt-3 max-w-2xl text-slate-600">
        通过 <code>GET /api/v1/notification-preferences</code> 查看偏好与最近投递；使用同一地址的{' '}
        <code>POST</code>（含 <code>expectedVersion</code> 和 <code>Idempotency-Key</code>
        ）更新邮件、推送及设备地址。
      </p>
      <section className="mt-8 grid gap-3 md:grid-cols-3">
        {controls.map(([title, detail]) => (
          <article className="rounded-xl border border-slate-200 bg-white p-5" key={title}>
            <h2 className="font-semibold">{title}</h2>
            <p className="mt-2 text-sm text-slate-600">{detail}</p>
          </article>
        ))}
      </section>
    </main>
  );
}
