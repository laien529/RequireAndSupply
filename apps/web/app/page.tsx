import Link from 'next/link';

const portals = [
  {
    href: '/merchant/login',
    label: '商家端',
    description: '创建推广、管理合作、审核内容、验收并结算。',
    color: 'bg-violet-600',
  },
  {
    href: '/creator/login',
    label: '达人端',
    description: '发现任务、确认合作、提交内容并查看收入。',
    color: 'bg-rose-500',
  },
  {
    href: '/mcn/login',
    label: '服务商 / MCN 端',
    description: '管理达人关系、商业预览和多受益方结算。',
    color: 'bg-cyan-600',
  },
];

export default function HomePage() {
  return (
     <main className="min-h-screen bg-slate-950 px-5 py-10 text-white sm:px-8 sm:py-16">
      <section className="mx-auto max-w-6xl">
        <p className="text-sm font-semibold tracking-[0.2em] text-slate-400">COLLAB / ONE</p>
        <h1 className="mt-5 max-w-3xl text-4xl font-semibold leading-tight tracking-tight sm:text-6xl">
          在同一个协作空间，
          <br />
          让好合作发生。
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-8 text-slate-300">
          面向商家、达人和服务商的商业合作平台。请选择你的工作台入口。
        </p>

        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {portals.map((portal) => (
            <Link
              className="group rounded-2xl border border-slate-700 bg-slate-900 p-6 transition hover:-translate-y-1 hover:border-slate-500 hover:bg-slate-800"
              href={portal.href}
              key={portal.href}
            >
              <span className={`block size-10 rounded-xl ${portal.color}`} />
              <h2 className="mt-8 text-xl font-semibold">{portal.label}</h2>
              <p className="mt-3 min-h-14 text-sm leading-6 text-slate-400">{portal.description}</p>
              <span className="mt-6 inline-block text-sm font-semibold text-white group-hover:underline">进入登录页 →</span>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
