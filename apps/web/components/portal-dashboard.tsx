'use client';

import { useMemo, useState } from 'react';

import { LogoutButton } from './logout-button';
import type { DemoAccount, Portal } from '../lib/demo-accounts';
import { portalModules, statusPresentation, type DemoWorkspaceModule } from '../lib/demo-workspace';
import { portalContent, type PortalContent } from '../lib/portal';

const urgencyStyle = {
  今天处理: 'bg-rose-50 text-rose-700',
  本周处理: 'bg-amber-50 text-amber-700',
  待关注: 'bg-sky-50 text-sky-700',
};

function cloneModules(modules: DemoWorkspaceModule[]): DemoWorkspaceModule[] {
  return modules.map((module) => ({ ...module, rows: module.rows.map((row) => ({ ...row, metadata: [...row.metadata] })) }));
}

export function PortalDashboard({ account, portal }: { account: DemoAccount; portal: Portal }) {
  const content = portalContent[portal];
  const [activePage, setActivePage] = useState('首页');
  const [modules, setModules] = useState(() => cloneModules(portalModules[portal]));
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const activeModule = modules.find((module) => module.name === activePage);
  const filteredRows = useMemo(() => {
    if (!activeModule) {
      return [];
    }

    const normalizedQuery = query.trim().toLocaleLowerCase();
    if (!normalizedQuery) {
      return activeModule.rows;
    }

    return activeModule.rows.filter((row) => `${row.title} ${row.metadata.join(' ')}`.toLocaleLowerCase().includes(normalizedQuery));
  }, [activeModule, query]);

  function selectPage(page: string): void {
    setActivePage(page);
    setQuery('');
    setNotice('');
  }

  function runDemoAction(moduleName: string, rowId: string): void {
    const targetModule = modules.find((module) => module.name === moduleName);
    const targetRow = targetModule?.rows.find((row) => row.id === rowId);
    if (!targetRow) {
      return;
    }

    setModules((currentModules) =>
      currentModules.map((module) =>
        module.name !== moduleName
          ? module
          : {
              ...module,
              rows: module.rows.map((row) =>
                row.id === rowId && row.nextStatus ? { ...row, status: row.nextStatus, nextStatus: undefined } : row,
              ),
            },
      ),
    );
    setNotice(
      targetRow.nextStatus
        ? `已完成「${targetRow.actionLabel}」的本地演示，状态已更新为「${statusPresentation[targetRow.nextStatus].title}」。`
        : `已打开「${targetRow.title}」的演示详情。真实业务动作将在 Phase 1 的服务端权限与事务实现后接入。`,
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-950">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <span className={`grid size-9 place-items-center rounded-xl text-sm font-black text-white ${content.accent}`}>C</span>
            <div>
              <p className="text-sm font-bold tracking-wide">COLLAB / ONE</p>
              <p className="text-xs text-slate-500">{content.eyebrow}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold">{account.displayName}</p>
              <p className="text-xs text-slate-500">{account.role}</p>
            </div>
            <LogoutButton />
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-8 px-5 py-8 lg:grid-cols-[220px_1fr] lg:px-8">
        <nav aria-label="工作台导航" className="overflow-x-auto lg:overflow-visible">
          <ul className="flex min-w-max gap-2 lg:flex-col">
            {content.navigation.map((item) => (
              <li key={item}>
                <button
                  className={`w-full rounded-lg px-3 py-2 text-left text-sm font-medium transition ${activePage === item ? `${content.accent} text-white` : 'text-slate-600 hover:bg-slate-200'}`}
                  onClick={() => selectPage(item)}
                  type="button"
                >
                  {item}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <section>
          {activePage === '首页' ? (
            <DashboardHome account={account} onPrimaryAction={() => selectPage(content.navigation[1] ?? '首页')} portal={portal} />
          ) : activeModule ? (
            <ModuleList
              content={content}
              module={activeModule}
              notice={notice}
              onAction={runDemoAction}
              query={query}
              rows={filteredRows}
              setQuery={setQuery}
            />
          ) : null}
        </section>
      </div>
    </main>
  );
}

function DashboardHome({
  account,
  onPrimaryAction,
  portal,
}: {
  account: DemoAccount;
  onPrimaryAction: () => void;
  portal: Portal;
}) {
  const content = portalContent[portal];

  return (
    <>
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-semibold text-slate-500">{account.organizationName}</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">{content.pageTitle}</h1>
          <p className="mt-3 max-w-2xl leading-7 text-slate-600">{content.summary}</p>
        </div>
        <button className={`rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-sm ${content.accent}`} onClick={onPrimaryAction} type="button">
          {content.primaryAction}
        </button>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {content.metrics.map((metric) => (
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" key={metric.label}>
            <p className="text-sm font-medium text-slate-500">{metric.label}</p>
            <p className="mt-3 text-3xl font-semibold tracking-tight">{metric.value}</p>
            <p className="mt-2 text-xs leading-5 text-slate-500">{metric.hint}</p>
          </article>
        ))}
      </div>

      <section className="mt-8 rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="font-semibold">待办事项</h2>
            <p className="mt-1 text-sm text-slate-500">Demo 数据可直接从左侧模块进入浏览和操作。</p>
          </div>
          <span className={`hidden rounded-full px-3 py-1 text-xs font-semibold text-white sm:inline ${content.accent}`}>{content.todos.length} 项待处理</span>
        </div>
        <ul className="divide-y divide-slate-100">
          {content.todos.map((todo) => (
            <li className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between" key={todo.title}>
              <div>
                <h3 className="font-medium">{todo.title}</h3>
                <p className="mt-1 text-sm leading-6 text-slate-600">{todo.description}</p>
              </div>
              <span className={`w-fit shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${urgencyStyle[todo.urgency]}`}>{todo.urgency}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function ModuleList({
  content,
  module,
  notice,
  onAction,
  query,
  rows,
  setQuery,
}: {
  content: PortalContent;
  module: DemoWorkspaceModule;
  notice: string;
  onAction: (moduleName: string, rowId: string) => void;
  query: string;
  rows: DemoWorkspaceModule['rows'];
  setQuery: (query: string) => void;
}) {
  return (
    <>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="flex items-center gap-2">
            <p className="text-sm font-semibold text-slate-500">{content.eyebrow}</p>
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">本地 Demo 数据</span>
          </div>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">{module.name}</h1>
          <p className="mt-3 max-w-2xl leading-7 text-slate-600">{module.description}</p>
        </div>
        <input
          aria-label={`搜索${module.name}`}
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm shadow-sm outline-none transition focus:border-slate-950 focus:ring-2 focus:ring-slate-200 sm:w-60"
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜索名称或信息"
          value={query}
        />
      </div>

      {notice ? <p aria-live="polite" className="mt-5 rounded-xl bg-sky-50 px-4 py-3 text-sm leading-6 text-sky-900">{notice}</p> : null}

      <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-4 text-sm text-slate-500">共 {rows.length} 条演示记录</div>
        {rows.length === 0 ? (
          <div className="px-5 py-16 text-center">
            <p className="font-medium">没有匹配的记录</p>
            <p className="mt-2 text-sm text-slate-500">更换关键词即可继续浏览演示数据。</p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.map((row) => {
              const status = statusPresentation[row.status];
              return (
                <li className="flex flex-col gap-4 px-5 py-5 lg:flex-row lg:items-center lg:justify-between" key={row.id}>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-semibold">{row.title}</h2>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${status.className}`} title={status.description}>
                        {status.title}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-slate-600">
                      {row.metadata.map((item) => <span key={item}>{item}</span>)}
                    </div>
                    <p className="mt-2 text-xs text-slate-400">更新于 {row.updatedAt} · {status.description}</p>
                  </div>
                  <button
                    className={`shrink-0 rounded-lg px-3 py-2 text-sm font-semibold text-white ${content.accent}`}
                    onClick={() => onAction(module.name, row.id)}
                    type="button"
                  >
                    {row.actionLabel}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
