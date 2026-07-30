export default function PublicationVerificationPage() {
  return (
    <main className="mx-auto min-h-screen max-w-4xl p-8 text-slate-900">
      <p className="text-sm font-medium text-slate-500">Publication / URL verification</p>
      <h1 className="mt-2 text-3xl font-semibold">公开链接验证证据</h1>
      <p className="mt-3 max-w-2xl text-slate-600">
        系统只校验达人提交的公开 HTTPS URL，并记录可访问性、最终
        URL、检查时间与失败证据。它不会登录第三方平台、读取私有内容或自动批准发布。
      </p>
      <p className="mt-5 text-sm text-slate-600">
        协作参与方可通过 <code>GET /api/v1/publications/:publicationId/url-checks</code>{' '}
        查看不可变检查历史。
      </p>
    </main>
  );
}
