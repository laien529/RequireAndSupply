export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl items-center p-8">
      <section>
        <p className="text-sm font-medium text-slate-500">Creator Collaboration Platform</p>
        <h1 className="mt-2 text-3xl font-semibold">推广、托管与透明合作确认</h1>
        <p className="mt-4 max-w-xl text-slate-600">
          商家可创建 Quick
          Campaign、定义任务要求并发起资金托管。资金到账后开放招募；选中达人后，以可核验的需求与商业版本确认合作、提交内容，并以结构化审核问题推进发布、平台验证、验收与多方结算。
        </p>
        <div className="mt-6 grid gap-3 text-sm text-slate-700 sm:grid-cols-7">
          <div className="rounded-lg border border-slate-200 p-4">1. 创建推广与任务</div>
          <div className="rounded-lg border border-slate-200 p-4">2. 完成模拟托管</div>
          <div className="rounded-lg border border-slate-200 p-4">3. 开放达人招募</div>
          <div className="rounded-lg border border-slate-200 p-4">4. 透明报价并确认合作</div>
          <div className="rounded-lg border border-slate-200 p-4">5. 结构化审核与商业变更</div>
          <div className="rounded-lg border border-slate-200 p-4">6. 发布验证、验收与分账结算</div>
          <div className="rounded-lg border border-slate-200 p-4">7. 争议证据、仲裁与运营审计</div>
          <div className="rounded-lg border border-slate-200 p-4">
            8. 异步通知、进度投影与信用指标
          </div>
          <div className="rounded-lg border border-slate-200 p-4">9. 投影搜索与显式条件匹配</div>
          <div className="rounded-lg border border-slate-200 p-4">10. 任务关闭与原支付来源退款</div>
        </div>
      </section>
    </main>
  );
}
