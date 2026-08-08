'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';

import { DEMO_ACCOUNTS, type Portal } from '../lib/demo-accounts';

const portalCopy: Record<Portal, { label: string; description: string; accent: string }> = {
  merchant: {
    label: '商家端',
    description: '管理推广、合作、审核、验收和资金。',
    accent: 'bg-violet-600 hover:bg-violet-700 focus-visible:outline-violet-600',
  },
  creator: {
    label: '达人端',
    description: '发现任务、推进合作并管理收入。',
    accent: 'bg-rose-500 hover:bg-rose-600 focus-visible:outline-rose-500',
  },
  mcn: {
    label: '服务商 / MCN 端',
    description: '管理达人关系、商业预览与结算。',
    accent: 'bg-cyan-600 hover:bg-cyan-700 focus-visible:outline-cyan-600',
  },
};

export function LoginForm({ portal }: { portal: Portal }) {
  const router = useRouter();
  const account = DEMO_ACCOUNTS[portal];
  const copy = portalCopy[portal];
  const [email, setEmail] = useState(account.email);
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/auth/login', {
        body: JSON.stringify({ email, password, portal, remember }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      });
      const result = (await response.json()) as { message?: string; redirectTo?: string };

      if (!response.ok || !result.redirectTo) {
        setError(result.message ?? '登录失败，请稍后重试。');
        return;
      }

      router.push(result.redirectTo);
      router.refresh();
    } catch {
      setError('网络连接失败，请检查本地服务后重试。');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="grid min-h-screen bg-slate-50 lg:grid-cols-[1fr_1.05fr]">
      <section className="relative hidden overflow-hidden bg-slate-950 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_15%_15%,rgba(139,92,246,0.34),transparent_35%),radial-gradient(circle_at_85%_80%,rgba(6,182,212,0.25),transparent_34%)]" />
        <Link className="relative text-sm font-semibold tracking-wide" href="/">
          COLLAB / ONE
        </Link>
        <div className="relative max-w-md">
          <p className="mb-4 text-sm font-medium text-slate-300">{copy.label}</p>
          <h1 className="text-4xl font-semibold leading-tight">让每次合作，都有清晰的下一步。</h1>
          <p className="mt-5 text-lg leading-8 text-slate-300">{copy.description}</p>
        </div>
        <p className="relative text-sm text-slate-400">需求快照 · 结构化审核 · 资金与收益可追溯</p>
      </section>

      <section className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <Link className="text-sm font-semibold text-slate-900 lg:hidden" href="/">
            COLLAB / ONE
          </Link>
          <div className="mt-10 lg:mt-0">
            <p className="text-sm font-semibold text-slate-500">{copy.label}</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">登录工作台</h2>
            <p className="mt-3 text-sm leading-6 text-slate-600">使用对应组织的账号进入专属工作台。</p>
          </div>

          <form action="/api/auth/login" method="POST" className="mt-8 space-y-5" onSubmit={submit}>
            <input type="hidden" name="portal" value={portal} />
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-slate-800">
                邮箱
              </label>
              <input
                id="email"
                name="email"
                autoComplete="username email"
                className="mt-2 block w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-slate-950 shadow-sm outline-none transition focus:border-slate-950 focus:ring-2 focus:ring-slate-200"
                onChange={(event) => setEmail(event.target.value)}
                required
                type="email"
                value={email}
              />
            </div>
            <div>
              <label htmlFor="password" className="block text-sm font-medium text-slate-800">
                密码
              </label>
              <input
                id="password"
                name="password"
                autoComplete="current-password"
                className="mt-2 block w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-slate-950 shadow-sm outline-none transition focus:border-slate-950 focus:ring-2 focus:ring-slate-200"
                onChange={(event) => setPassword(event.target.value)}
                required
                type="password"
                value={password}
              />
            </div>
            <div className="flex items-center justify-between">
              <label htmlFor="remember" className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer select-none">
                <input
                  id="remember"
                  name="remember"
                  type="checkbox"
                  checked={remember}
                  onChange={(event) => setRemember(event.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-violet-600 focus:ring-violet-500"
                />
                <span>记住登录状态</span>
              </label>
            </div>
            {error ? (
              <p aria-live="polite" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {error}
              </p>
            ) : null}
            <button
              className={`w-full rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-sm transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${copy.accent}`}
              disabled={isSubmitting}
              type="submit"
            >
              {isSubmitting ? '正在登录…' : '登录并进入工作台'}
            </button>
          </form>

          <aside className="mt-7 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-900">
            <p className="font-semibold">初始化工作台账号</p>
            <p className="mt-2 break-all font-mono text-xs">{account.email}</p>
            <p className="mt-2 text-xs text-slate-600">角色：{account.role}；提供完整的平台交易与管理权限。</p>
          </aside>

          <p className="mt-6 text-center text-sm text-slate-600">
            需要切换登录入口？{' '}
            <Link className="font-semibold text-slate-950 underline underline-offset-4" href="/">
              返回入口选择
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
