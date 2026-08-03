'use client';

import { useMemo, useState } from 'react';

import { LogoutButton } from './logout-button';
import type { DemoAccount, Portal } from '../lib/demo-accounts';
import {
  portalModules,
  statusPresentation,
  type DemoStatus,
  type DemoWorkspaceModule,
  type DemoWorkspaceRow,
} from '../lib/demo-workspace';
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
  const [selectedRecord, setSelectedRecord] = useState<{ moduleName: string; rowId: string } | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [statusFilter, setStatusFilter] = useState<DemoStatus | null>(null);
  const activeModule = modules.find((module) => module.name === activePage);
  const selectedModule = modules.find((module) => module.name === selectedRecord?.moduleName);
  const selectedRow = selectedModule?.rows.find((row) => row.id === selectedRecord?.rowId);
  const filteredRows = useMemo(() => {
    if (!activeModule) {
      return [];
    }

    const normalizedQuery = query.trim().toLocaleLowerCase();
    return activeModule.rows.filter((row) => {
      const matchesQuery = !normalizedQuery || `${row.title} ${row.metadata.join(' ')}`.toLocaleLowerCase().includes(normalizedQuery);
      return matchesQuery && (!statusFilter || row.status === statusFilter);
    });
  }, [activeModule, query, statusFilter]);

  function selectPage(page: string): void {
    setActivePage(page);
    setQuery('');
    setNotice('');
    setSelectedRecord(null);
    setIsEditing(false);
    setStatusFilter(null);
  }

  function openDetail(moduleName: string, rowId: string): void {
    setSelectedRecord({ moduleName, rowId });
    setNotice('');
    setIsEditing(false);
  }

  function openDestination(page: string, rowId?: string, nextStatusFilter?: DemoStatus): void {
    setActivePage(page);
    setQuery('');
    setNotice('');
    setSelectedRecord(rowId ? { moduleName: page, rowId } : null);
    setIsEditing(false);
    setStatusFilter(nextStatusFilter ?? null);
  }

  function saveEdit(moduleName: string, rowId: string, title: string, metadata: string[]): void {
    setModules((currentModules) =>
      currentModules.map((module) =>
        module.name !== moduleName
          ? module
          : { ...module, rows: module.rows.map((row) => (row.id === rowId ? { ...row, title, metadata, updatedAt: '刚刚' } : row)) },
      ),
    );
    setIsEditing(false);
    setNotice('编辑已保存到当前演示会话。');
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
            <DashboardHome account={account} onOpenDestination={openDestination} onPrimaryAction={() => selectPage(content.navigation[1] ?? '首页')} portal={portal} />
          ) : isEditing && selectedModule && selectedRow ? (
            <RecordEditor
              content={content}
              module={selectedModule}
              onCancel={() => setIsEditing(false)}
              onSave={saveEdit}
              row={selectedRow}
            />
          ) : selectedModule && selectedRow ? (
            <RecordDetail
              content={content}
              module={selectedModule}
              onBack={() => setSelectedRecord(null)}
              onEdit={() => setIsEditing(true)}
              onRunAction={runDemoAction}
              portal={portal}
              row={selectedRow}
            />
          ) : activeModule ? (
            <ModuleList
              content={content}
              module={activeModule}
              notice={notice}
              onAction={runDemoAction}
              onOpenDetail={openDetail}
              query={query}
              rows={filteredRows}
              statusFilter={statusFilter}
              clearStatusFilter={() => setStatusFilter(null)}
              selectStatusFilter={setStatusFilter}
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
  onOpenDestination,
  onPrimaryAction,
  portal,
}: {
  account: DemoAccount;
  onOpenDestination: (page: string, rowId?: string, statusFilter?: DemoStatus) => void;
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
          <button className="rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md" key={metric.label} onClick={() => onOpenDestination(metric.targetPage, undefined, metric.statusFilter)} type="button">
            <p className="text-sm font-medium text-slate-500">{metric.label}</p>
            <p className="mt-3 text-3xl font-semibold tracking-tight">{metric.value}</p>
            <p className="mt-2 text-xs leading-5 text-slate-500">{metric.hint} · 点击查看</p>
          </button>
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
            <li key={todo.title}>
              <button className="flex w-full flex-col gap-3 px-5 py-4 text-left transition hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between" onClick={() => onOpenDestination(todo.targetPage, todo.targetRecordId)} type="button">
              <div>
                <h3 className="font-medium">{todo.title}</h3>
                <p className="mt-1 text-sm leading-6 text-slate-600">{todo.description}</p>
              </div>
              <span className={`w-fit shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${urgencyStyle[todo.urgency]}`}>{todo.urgency}</span>
              </button>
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
  onOpenDetail,
  statusFilter,
  clearStatusFilter,
  selectStatusFilter,
  query,
  rows,
  setQuery,
}: {
  content: PortalContent;
  module: DemoWorkspaceModule;
  notice: string;
  onAction: (moduleName: string, rowId: string) => void;
  onOpenDetail: (moduleName: string, rowId: string) => void;
  statusFilter: DemoStatus | null;
  clearStatusFilter: () => void;
  selectStatusFilter: (status: DemoStatus | null) => void;
  query: string;
  rows: DemoWorkspaceModule['rows'];
  setQuery: (query: string) => void;
}) {
  const availableStatuses = Array.from(new Set(module.rows.map((row) => row.status)));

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
        <div className="flex w-full gap-2 sm:w-auto">
          <input aria-label={`搜索${module.name}`} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm shadow-sm outline-none transition focus:border-slate-950 focus:ring-2 focus:ring-slate-200 sm:w-60" onChange={(event) => setQuery(event.target.value)} placeholder="搜索名称或信息" value={query} />
          {statusFilter ? <button className="shrink-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700" onClick={clearStatusFilter} type="button">清除筛选</button> : null}
        </div>
      </div>

      {notice ? <p aria-live="polite" className="mt-5 rounded-xl bg-sky-50 px-4 py-3 text-sm leading-6 text-sky-900">{notice}</p> : null}

      <div aria-label={`${module.name}状态筛选`} className="mt-6 flex flex-wrap gap-2">
        <button
          className={`rounded-full px-3 py-1.5 text-sm font-semibold transition ${statusFilter === null ? `${content.accent} text-white` : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'}`}
          onClick={() => selectStatusFilter(null)}
          type="button"
        >
          全部
        </button>
        {availableStatuses.map((status) => (
          <button
            className={`rounded-full px-3 py-1.5 text-sm font-semibold transition ${statusFilter === status ? `${content.accent} text-white` : `${statusPresentation[status].className} hover:opacity-80`}`}
            key={status}
            onClick={() => selectStatusFilter(status)}
            type="button"
          >
            {statusPresentation[status].title}
          </button>
        ))}
      </div>

      <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-4 text-sm text-slate-500">{statusFilter ? `筛选：${statusPresentation[statusFilter].title} · ` : ''}共 {rows.length} 条演示记录</div>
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
                      <button className="font-semibold text-left hover:underline" onClick={() => onOpenDetail(module.name, row.id)} type="button">
                        {row.title}
                      </button>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${status.className}`} title={status.description}>
                        {status.title}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-slate-600">
                      {row.metadata.map((item) => <span key={item}>{item}</span>)}
                    </div>
                    <p className="mt-2 text-xs text-slate-400">更新于 {row.updatedAt} · {status.description}</p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700" onClick={() => onOpenDetail(module.name, row.id)} type="button">
                      详情
                    </button>
                    <button
                      className={`rounded-lg px-3 py-2 text-sm font-semibold text-white ${content.accent}`}
                      onClick={() => onAction(module.name, row.id)}
                      type="button"
                    >
                      {row.actionLabel}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}

function RecordDetail({
  content,
  module,
  onBack,
  onEdit,
  onRunAction,
  portal,
  row,
}: {
  content: PortalContent;
  module: DemoWorkspaceModule;
  onBack: () => void;
  onEdit: () => void;
  onRunAction: (moduleName: string, rowId: string) => void;
  portal: Portal;
  row: DemoWorkspaceRow;
}) {
  const status = statusPresentation[row.status];
  const sections = detailSections(portal, module.name, row);

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 text-sm text-slate-500">
        <button className="font-semibold text-slate-800 hover:underline" onClick={onBack} type="button">← 返回{module.name}</button>
        <span>/</span>
        <span>{row.title}</span>
      </div>
      <div className="mt-6 flex flex-col justify-between gap-5 border-b border-slate-200 pb-7 sm:flex-row sm:items-start">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${status.className}`}>{status.title}</span>
            <span className="text-xs text-slate-400">演示编号 {row.id}</span>
          </div>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">{row.title}</h1>
          <p className="mt-3 max-w-2xl leading-7 text-slate-600">{status.description} 此详情页展示当前需求、商业信息和待处理节点；数据为本地 Demo 样例。</p>
        </div>
        <div className="flex gap-2">
          <button className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800" onClick={onEdit} type="button">编辑</button>
          <button className={`rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-sm ${content.accent}`} onClick={() => onRunAction(module.name, row.id)} type="button">
            {row.actionLabel}
          </button>
        </div>
      </div>

      <div className="mt-7 grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="space-y-5">
          {sections.map((section) => (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" key={section.title}>
              <h2 className="font-semibold">{section.title}</h2>
              <dl className="mt-4 grid gap-4 sm:grid-cols-2">
                {section.items.map((item) => (
                  <div key={item.label}>
                    <dt className="text-xs font-medium text-slate-500">{item.label}</dt>
                    <dd className="mt-1 text-sm leading-6 text-slate-900">{item.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
        <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="font-semibold">流程状态</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">{status.description}</p>
          <div className="mt-5 border-t border-slate-100 pt-4">
            <p className="text-xs font-medium text-slate-500">最后更新</p>
            <p className="mt-1 text-sm font-medium">{row.updatedAt}</p>
          </div>
          <div className="mt-5 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-900">
            金额、收益和结算信息只用于演示浏览；真实关键动作仍需通过服务端的权限、幂等与版本校验。
          </div>
        </aside>
      </div>
    </>
  );
}

function RecordEditor({
  content,
  module,
  onCancel,
  onSave,
  row,
}: {
  content: PortalContent;
  module: DemoWorkspaceModule;
  onCancel: () => void;
  onSave: (moduleName: string, rowId: string, title: string, metadata: string[]) => void;
  row: DemoWorkspaceRow;
}) {
  const [title, setTitle] = useState(row.title);
  const [metadata, setMetadata] = useState(row.metadata.join('\n'));
  const config = editorConfig(module.name);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const nextMetadata = metadata.split('\n').map((item) => item.trim()).filter(Boolean);
        onSave(module.name, row.id, title.trim() || row.title, nextMetadata.length > 0 ? nextMetadata : row.metadata);
      }}
    >
      <div className="flex flex-wrap items-center gap-3 text-sm text-slate-500">
        <button className="font-semibold text-slate-800 hover:underline" onClick={onCancel} type="button">← 取消编辑</button>
        <span>/</span>
        <span>编辑{module.name}</span>
      </div>
      <div className="mt-6 flex flex-col justify-between gap-4 border-b border-slate-200 pb-7 sm:flex-row sm:items-start">
        <div>
          <p className="text-sm font-semibold text-slate-500">{content.eyebrow}</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">编辑{module.name}</h1>
          <p className="mt-3 max-w-2xl leading-7 text-slate-600">{config.description} 保存仅更新本地演示会话，不会提交真实业务变更。</p>
        </div>
        <div className="flex gap-2">
          <button className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800" onClick={onCancel} type="button">取消</button>
          <button className={`rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-sm ${content.accent}`} type="submit">保存演示修改</button>
        </div>
      </div>
      <div className="mt-7 max-w-3xl space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <label className="block text-sm font-medium text-slate-800">
          {config.titleLabel}
          <input className="mt-2 block w-full rounded-xl border border-slate-300 px-3 py-3 text-slate-950 outline-none focus:border-slate-950 focus:ring-2 focus:ring-slate-200" onChange={(event) => setTitle(event.target.value)} required value={title} />
        </label>
        <label className="block text-sm font-medium text-slate-800">
          {config.metadataLabel}
          <textarea className="mt-2 block min-h-36 w-full rounded-xl border border-slate-300 px-3 py-3 text-slate-950 outline-none focus:border-slate-950 focus:ring-2 focus:ring-slate-200" onChange={(event) => setMetadata(event.target.value)} value={metadata} />
          <span className="mt-2 block text-xs font-normal leading-5 text-slate-500">每行一项。金额、关键需求和结算条件的真实修改仍必须走对应服务端业务动作。</span>
        </label>
        <div className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
          当前状态：<span className="font-semibold text-slate-900">{statusPresentation[row.status].title}</span>。状态不能在编辑页直接修改。
        </div>
      </div>
    </form>
  );
}

function editorConfig(moduleName: string): { description: string; metadataLabel: string; titleLabel: string } {
  if (moduleName === '推广' || moduleName === '任务广场' || moduleName === '项目') {
    return { description: '调整展示名称和需求摘要，便于演示创建与编辑推广的页面流程。', titleLabel: '推广 / 任务名称', metadataLabel: '预算、名额和需求摘要' };
  }
  if (moduleName === '达人' || moduleName === '工作室设置' || moduleName === '组织设置') {
    return { description: '维护组织、达人关系或工作室资料的展示信息。', titleLabel: '名称', metadataLabel: '身份、权限与资料摘要' };
  }
  if (moduleName === '合作' || moduleName === '我的合作' || moduleName === '内容与审核') {
    return { description: '维护合作或内容记录的展示摘要；审核状态必须通过明确业务动作推进。', titleLabel: '合作 / 内容标题', metadataLabel: '报价、截止时间和审核说明' };
  }
  return { description: '维护当前记录的展示信息。', titleLabel: '记录标题', metadataLabel: '关键展示信息' };
}

function detailSections(portal: Portal, moduleName: string, row: DemoWorkspaceRow): Array<{ title: string; items: Array<{ label: string; value: string }> }> {
  const participant = portal === 'merchant' ? '商家：Demo Brand' : portal === 'creator' ? '达人：Creator A Studio' : '服务商：Demo MCN';
  const commercialItems = row.metadata.filter((item) => item.includes('¥') || item.includes('佣金') || item.includes('服务费'));
  const deadline = row.metadata.find((item) => item.includes('截止') || item.includes('明天')) ?? '按当前合作节点推进';

  return [
    {
      title: moduleName === '消息' ? '通知内容' : '基本信息',
      items: [
        { label: '所属模块', value: moduleName },
        { label: '当前参与方', value: participant },
        { label: '处理时限', value: deadline },
        { label: '记录状态', value: statusPresentation[row.status].title },
      ],
    },
    {
      title: moduleName === '合作' || moduleName === '我的合作' ? '合作与商业版本' : '关键数据',
      items: (commercialItems.length > 0 ? commercialItems : row.metadata).map((value, index) => ({
        label: index === 0 ? '主要信息' : `信息 ${index + 1}`,
        value,
      })),
    },
    {
      title: '处理说明',
      items: [
        { label: '下一步', value: row.actionLabel },
        { label: '演示范围', value: '可查看详情并演示状态变化；不会产生真实资金、结算或审计记录。' },
      ],
    },
  ];
}
