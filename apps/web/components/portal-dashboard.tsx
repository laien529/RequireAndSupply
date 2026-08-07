'use client';

import { useMemo, useState, type Dispatch, type FormEvent, type SetStateAction } from 'react';

import { LogoutButton } from './logout-button';
import { McnCommercialProjects } from './mcn-commercial-projects';
import { McnCreatorRoster } from './mcn-creator-roster';
import type { DemoAccount, Portal } from '../lib/demo-accounts';
import {
  campaignApplications,
  amountMinorFromYuanInput,
  clonePromotionSettings,
  filterActiveCreators,
  initialCreatorListFilters,
  isPositiveWholeNumber,
  pendingPromotionListStatus,
  platformCreators,
  portalModules,
  publicationPlatforms,
  promotionMetadata,
  promotionSelectionSummary,
  promotionSettings,
  statusPresentation,
  type CreatorListFilters,
  type DemoCreator,
  type DemoPromotionAttachment,
  type DemoPromotionSettings,
  type PlatformTaskRequirement,
  type PromotionTaskRequirements,
  type PublicationPlatform,
  yuanInputFromAmountMinor,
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
  const [statusFilters, setStatusFilters] = useState<DemoStatus[] | null>(null);
  const [mcnCreatorRosterView, setMcnCreatorRosterView] = useState<'all' | 'pending'>('all');
  const [applicationCampaignId, setApplicationCampaignId] = useState<string | null>(null);
  const [selectedApplicationIdsByCampaign, setSelectedApplicationIdsByCampaign] = useState<Record<string, string[]>>({});
  const [creatorSelectionCampaignId, setCreatorSelectionCampaignId] = useState<string | null>(null);
  const [creatorListFilters, setCreatorListFilters] = useState<CreatorListFilters>(initialCreatorListFilters);
  const [favoriteCreatorIds, setFavoriteCreatorIds] = useState<string[]>([]);
  const [selectedCreatorIdsByCampaign, setSelectedCreatorIdsByCampaign] = useState<Record<string, string[]>>({});
  const [selectedCreatorProfile, setSelectedCreatorProfile] = useState<DemoCreator | null>(null);
  const [campaignSettings, setCampaignSettings] = useState<Record<string, DemoPromotionSettings>>(() => Object.fromEntries(
    Object.entries(promotionSettings).map(([id, settings]) => [id, clonePromotionSettings(settings)]),
  ));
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
      const displayedStatus = activeModule.name === '推广' ? pendingPromotionListStatus(row.status) : row.status;
      return matchesQuery && (!statusFilters || statusFilters.includes(displayedStatus));
    });
  }, [activeModule, query, statusFilters]);

  function selectPage(page: string): void {
    setActivePage(page);
    setQuery('');
    setNotice('');
    setSelectedRecord(null);
    setIsEditing(false);
    setStatusFilters(null);
    setMcnCreatorRosterView('all');
    setApplicationCampaignId(null);
    setCreatorSelectionCampaignId(null);
    setSelectedCreatorProfile(null);
  }

  function openDetail(moduleName: string, rowId: string): void {
    setSelectedRecord({ moduleName, rowId });
    setNotice('');
    setIsEditing(false);
    setApplicationCampaignId(null);
    setCreatorSelectionCampaignId(null);
    setSelectedCreatorProfile(null);
  }

  function openDestination(page: string, rowId?: string, nextStatusFilters?: DemoStatus[], nextMcnCreatorRosterView?: 'pending'): void {
    setActivePage(page);
    setQuery('');
    setNotice('');
    setSelectedRecord(rowId ? { moduleName: page, rowId } : null);
    setIsEditing(false);
    setStatusFilters(nextStatusFilters ?? null);
    setMcnCreatorRosterView(nextMcnCreatorRosterView ?? 'all');
    setApplicationCampaignId(null);
    setCreatorSelectionCampaignId(null);
    setSelectedCreatorProfile(null);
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

  function savePromotionEdit(rowId: string, title: string, settings: DemoPromotionSettings): void {
    const selectedCreatorCount = settings.existingSelectedCreatorCount
      + (selectedApplicationIdsByCampaign[rowId] ?? []).length
      + (selectedCreatorIdsByCampaign[rowId] ?? []).length;
    setCampaignSettings((current) => ({ ...current, [rowId]: settings }));
    setModules((currentModules) => currentModules.map((module) => module.name !== '推广'
      ? module
      : {
          ...module,
          rows: module.rows.map((row) => row.id === rowId
            ? { ...row, title, metadata: promotionMetadata(settings, selectedCreatorCount), updatedAt: '刚刚' }
            : row),
        }));
    setIsEditing(false);
    setNotice('推广配置已保存到当前演示会话。达人选择上限已同步为预设达人数量。');
  }

  function updateCampaignSelection(
    setter: Dispatch<SetStateAction<Record<string, string[]>>>,
    campaignId: string,
    itemId: string,
    selected: boolean,
  ): void {
    setter((current) => {
      const ids = current[campaignId] ?? [];
      const nextIds = selected ? (ids.includes(itemId) ? ids : [...ids, itemId]) : ids.filter((id) => id !== itemId);
      return { ...current, [campaignId]: nextIds };
    });
  }

  function submitCreatorSelection(campaignId: string, selectedCreatorCount: number): void {
    const settings = campaignSettings[campaignId];
    if (!settings) {
      return;
    }
    setModules((currentModules) => currentModules.map((module) => module.name !== '推广'
      ? module
      : {
          ...module,
          rows: module.rows.map((row) => row.id === campaignId
            ? { ...row, metadata: promotionMetadata(settings, selectedCreatorCount), updatedAt: '刚刚' }
            : row),
        }));
  }

  function submitPromotion(rowId: string): void {
    setModules((currentModules) => currentModules.map((module) => module.name !== '推广'
      ? module
      : {
          ...module,
          rows: module.rows.map((row) => row.id === rowId
            ? { ...row, status: 'PENDING_FUNDING', actionLabel: '查看资金托管', nextStatus: undefined, updatedAt: '刚刚' }
            : row),
        }));
    setNotice('推广已提交发布，下一步请完成资金托管；托管完成前不能招募达人。');
  }

  function runDemoAction(moduleName: string, rowId: string): void {
    const targetModule = modules.find((module) => module.name === moduleName);
    const targetRow = targetModule?.rows.find((row) => row.id === rowId);
    if (!targetRow) {
      return;
    }

    if (portal === 'merchant' && moduleName === '推广' && (targetRow.actionLabel === '查看申请' || targetRow.actionLabel === '选择达人')) {
      setApplicationCampaignId(rowId);
      setSelectedRecord(null);
      return;
    }

    if (portal === 'merchant' && moduleName === '推广' && targetRow.actionLabel === '继续编辑') {
      setSelectedRecord({ moduleName, rowId });
      setIsEditing(true);
      setNotice('');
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
          ) : applicationCampaignId && activeModule ? (
            <CampaignApplicationList
              key={applicationCampaignId}
              campaign={activeModule.rows.find((row) => row.id === applicationCampaignId)}
              onBack={() => setApplicationCampaignId(null)}
              onBrowseCreators={() => {
                setActivePage('达人');
                setApplicationCampaignId(null);
                setCreatorSelectionCampaignId(applicationCampaignId);
                setSelectedRecord(null);
                setQuery('');
                setNotice('当前处于“选择达人”节点：可从平台全部已注册且生效的达人中选择。');
              }}
              onSelect={(applicationId) => updateCampaignSelection(setSelectedApplicationIdsByCampaign, applicationCampaignId, applicationId, true)}
              onDeselect={(applicationId) => updateCampaignSelection(setSelectedApplicationIdsByCampaign, applicationCampaignId, applicationId, false)}
              onDeselectPlatformCreator={(creatorId) => updateCampaignSelection(setSelectedCreatorIdsByCampaign, applicationCampaignId, creatorId, false)}
              onSubmit={(selectedCreatorCount) => submitCreatorSelection(applicationCampaignId, selectedCreatorCount)}
              selectedApplicationIds={selectedApplicationIdsByCampaign[applicationCampaignId] ?? []}
              selectedCreatorIds={selectedCreatorIdsByCampaign[applicationCampaignId] ?? []}
              settings={campaignSettings[applicationCampaignId]}
            />
          ) : portal === 'merchant' && activeModule?.name === '达人' && selectedCreatorProfile ? (
            <MerchantCreatorDetail creator={selectedCreatorProfile} onBack={() => setSelectedCreatorProfile(null)} />
          ) : portal === 'mcn' && activeModule?.name === '商业项目' && !selectedRow ? (
            <McnCommercialProjects
              initialStatusFilters={statusFilters}
              key={statusFilters?.join('-') ?? 'all'}
            />
          ) : portal === 'mcn' && activeModule?.name === '达人' ? (
            <McnCreatorRoster initialView={mcnCreatorRosterView} key={mcnCreatorRosterView} />
          ) : portal === 'merchant' && activeModule?.name === '达人' && !selectedRow ? (
            <MerchantCreatorList
              filters={creatorListFilters}
              favoriteCreatorIds={favoriteCreatorIds}
              notice={notice}
              onChangeFilters={setCreatorListFilters}
              onBackToCandidates={creatorSelectionCampaignId ? () => {
                setActivePage('推广');
                setApplicationCampaignId(creatorSelectionCampaignId);
                setCreatorSelectionCampaignId(null);
                setNotice('已返回待选择达人名单。');
              } : undefined}
              onOpenDetail={setSelectedCreatorProfile}
              onSelectCreator={(creator) => {
                if (creatorSelectionCampaignId) {
                  updateCampaignSelection(setSelectedCreatorIdsByCampaign, creatorSelectionCampaignId, creator.id, true);
                }
                setNotice(`已将「${creator.displayName}」加入本次推广的待选择名单。提交前仍可调整人选。`);
              }}
              onToggleFavorite={(creator) => {
                setFavoriteCreatorIds((current) => current.includes(creator.id) ? current.filter((id) => id !== creator.id) : [...current, creator.id]);
                setNotice(favoriteCreatorIds.includes(creator.id) ? `已取消收藏「${creator.displayName}」。` : `已收藏「${creator.displayName}」。`);
              }}
              selectedCreatorIds={creatorSelectionCampaignId ? selectedCreatorIdsByCampaign[creatorSelectionCampaignId] ?? [] : []}
              selectionCampaign={creatorSelectionCampaignId ? modules.find((module) => module.name === '推广')?.rows.find((row) => row.id === creatorSelectionCampaignId) : undefined}
            />
          ) : isEditing && selectedModule?.name === '推广' && selectedRow && campaignSettings[selectedRow.id] ? (
            <PromotionEditor
              onCancel={() => setIsEditing(false)}
              onSave={savePromotionEdit}
              row={selectedRow}
              settings={campaignSettings[selectedRow.id]!}
            />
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
              onSubmitPromotion={submitPromotion}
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
              statusFilters={statusFilters}
              clearStatusFilters={() => setStatusFilters(null)}
              selectStatusFilter={(status) => setStatusFilters(status ? [status] : null)}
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
  onOpenDestination: (page: string, rowId?: string, statusFilters?: DemoStatus[], mcnCreatorRosterView?: 'pending') => void;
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
          <button className="rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md" key={metric.label} onClick={() => onOpenDestination(metric.targetPage, undefined, metric.statusFilters, metric.mcnCreatorRosterView)} type="button">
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

function CampaignApplicationList({
  campaign,
  onBack,
  onBrowseCreators,
  onDeselect,
  onDeselectPlatformCreator,
  onSelect,
  onSubmit,
  selectedApplicationIds,
  selectedCreatorIds,
  settings,
}: {
  campaign: DemoWorkspaceRow | undefined;
  onBack: () => void;
  onBrowseCreators: () => void;
  onDeselect: (applicationId: string) => void;
  onDeselectPlatformCreator: (creatorId: string) => void;
  onSelect: (applicationId: string) => void;
  onSubmit: (selectedCreatorCount: number) => void;
  selectedApplicationIds: string[];
  selectedCreatorIds: string[];
  settings: DemoPromotionSettings | undefined;
}) {
  const applications = campaign ? campaignApplications[campaign.id] ?? [] : [];
  const [profileId, setProfileId] = useState<string | null>(null);
  const [hasSubmittedSelection, setHasSubmittedSelection] = useState(false);
  const [isExpansionConfirmationOpen, setIsExpansionConfirmationOpen] = useState(false);
  const selectedApplications = applications.filter((application) => selectedApplicationIds.includes(application.id));
  const selectedPlatformCreators = platformCreators.filter((creator) => selectedCreatorIds.includes(creator.id));
  const profile = applications.find((application) => application.id === profileId);
  const newlySelectedCreatorCount = selectedApplications.length + selectedPlatformCreators.length;
  const selectedCreatorCount = (settings?.existingSelectedCreatorCount ?? 0) + newlySelectedCreatorCount;
  const targetCreatorCount = settings?.targetCreatorCount ?? 0;
  const selectionSummary = promotionSelectionSummary(selectedCreatorCount, targetCreatorCount);

  function completeSubmit(): void {
    onSubmit(selectedCreatorCount);
    setIsExpansionConfirmationOpen(false);
    setHasSubmittedSelection(true);
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 text-sm text-slate-500">
        <button className="font-semibold text-slate-800 hover:underline" onClick={onBack} type="button">← 返回推广列表</button>
        <span>/</span>
        <span>待选择达人</span>
      </div>
      <div className="mt-6 flex flex-col justify-between gap-4 border-b border-slate-200 pb-7 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-semibold text-slate-500">推广候选达人</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">{campaign?.title ?? '推广'}的待选择达人</h1>
          <p className="mt-3 max-w-2xl leading-7 text-slate-600">这里统一呈现待选择达人：包括达人自主申请和商家邀约。选择后会进入达人确认合作环节；当前为本地演示，不会创建真实合作或资金记录。</p>
        </div>
        <div className="flex gap-2">
          <button className="rounded-xl border border-violet-200 bg-white px-3 py-2 text-sm font-semibold text-violet-700" onClick={onBrowseCreators} type="button">达人广场邀约</button>
          <span className="rounded-full bg-violet-50 px-3 py-1.5 text-sm font-semibold text-violet-700">{applications.length} 位候选</span>
        </div>
      </div>
      <div className="mt-7 grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-5">
          {profile ? (
            <section className="rounded-2xl border border-violet-200 bg-violet-50 p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-violet-700">达人资料</p>
                  <h2 className="mt-1 text-xl font-semibold">{profile.creatorName}</h2>
                  <p className="mt-2 text-sm leading-6 text-slate-700">{profile.profile}</p>
                </div>
                <button className="rounded-lg px-2 py-1 text-sm font-semibold text-slate-600 hover:bg-white" onClick={() => setProfileId(null)} type="button">关闭</button>
              </div>
              <div className="mt-4 grid gap-2 sm:grid-cols-3">
                {profile.metrics.map((metric) => <span className="rounded-lg bg-white px-3 py-2 text-sm font-medium text-slate-700" key={metric}>{metric}</span>)}
              </div>
              <p className="mt-4 text-xs text-slate-500">申请时间：{profile.appliedAt}</p>
            </section>
          ) : null}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            {applications.length === 0 ? (
              <div className="px-5 py-16 text-center text-sm text-slate-500">该推广暂时没有可展示的申请。</div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {applications.map((application) => {
                  const isSelected = selectedApplicationIds.includes(application.id);
                  return (
                    <li className="flex flex-col gap-4 px-5 py-5 lg:flex-row lg:items-center lg:justify-between" key={application.id}>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-semibold">{application.creatorName}</h2>
                          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">{application.source}</span>
                          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${isSelected ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                            {isSelected ? '已选择' : application.status}
                          </span>
                        </div>
                        <p className="mt-2 text-sm text-slate-600">{application.profile}</p>
                        <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-sm text-slate-600">
                          {application.metrics.map((metric) => <span key={metric}>{metric}</span>)}
                        </div>
                        <p className="mt-2 text-xs text-slate-400">申请时间：{application.appliedAt}</p>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <button className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700" onClick={() => setProfileId(application.id)} type="button">查看资料</button>
                        <button className="rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60" disabled={isSelected || hasSubmittedSelection} onClick={() => onSelect(application.id)} type="button">
                          {isSelected ? '已选择' : '选择达人'}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
        <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:sticky lg:top-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold">已选择达人</h2>
              <p className="mt-1 text-sm text-slate-500">提交前可继续调整人选。</p>
            </div>
            <span className="grid size-9 place-items-center rounded-full bg-violet-600 text-sm font-bold text-white">{selectedCreatorCount}</span>
          </div>
          <p className="mt-4 text-sm font-semibold text-violet-700">当前已选择 {selectedCreatorCount} / 预设 {targetCreatorCount} 位达人</p>
          <p className="mt-1 text-xs leading-5 text-slate-500">推广预设达人数量同时是达人选择上限；为满足实际招募可继续选择，超出后提交时必须确认扩充。</p>
          {selectionSummary.isExpanded ? <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm leading-6 text-amber-950"><p className="font-semibold">已超出预设人数 {selectionSummary.additionalCreatorCount} 位</p><p className="mt-1">预设 {targetCreatorCount} 位，当前选择 {selectedCreatorCount} 位。提交时需要确认是否扩充本次推广达人数量。</p></div> : null}
          {newlySelectedCreatorCount === 0 ? (
            <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-500">从左侧申请列表选择达人后，会显示在这里。</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {selectedApplications.map((application) => (
                <li className="group relative rounded-xl border border-slate-200 p-3" key={application.id}>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold">{application.creatorName}</p>
                      <p className="mt-1 text-xs text-slate-500">{application.source} · 悬停查看主要资料</p>
                    </div>
                    {!hasSubmittedSelection ? <button className="text-xs font-semibold text-rose-600 hover:underline" onClick={() => onDeselect(application.id)} type="button">移除</button> : null}
                  </div>
                  <div className="pointer-events-none absolute right-full top-0 z-10 mr-3 w-64 translate-x-1 rounded-xl bg-slate-950 p-4 text-white opacity-0 shadow-xl transition duration-200 group-hover:translate-x-0 group-hover:opacity-100">
                    <p className="font-semibold">{application.creatorName}</p>
                    <p className="mt-1 text-xs leading-5 text-slate-300">{application.profile}</p>
                    <div className="mt-3 space-y-1 text-xs text-slate-200">{application.metrics.map((metric) => <p key={metric}>{metric}</p>)}</div>
                  </div>
                </li>
              ))}
              {selectedPlatformCreators.map((creator) => (
                <li className="rounded-xl border border-slate-200 p-3" key={creator.id}>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold">{creator.displayName}</p>
                      <p className="mt-1 text-xs text-slate-500">来自达人广场 · {creator.contentCategories.join(' / ')}</p>
                    </div>
                    {!hasSubmittedSelection ? <button className="text-xs font-semibold text-rose-600 hover:underline" onClick={() => onDeselectPlatformCreator(creator.id)} type="button">移除</button> : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <button className="mt-5 w-full rounded-xl bg-violet-600 px-4 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-slate-300" disabled={newlySelectedCreatorCount === 0 || hasSubmittedSelection} onClick={() => selectionSummary.isExpanded ? setIsExpansionConfirmationOpen(true) : completeSubmit()} type="button">
            {hasSubmittedSelection ? `已提交 ${selectedCreatorCount} 位达人` : '提交达人选择'}
          </button>
          {hasSubmittedSelection ? <p className="mt-3 rounded-lg bg-emerald-50 p-3 text-xs leading-5 text-emerald-800">已提交 {selectedCreatorCount} 位达人{selectionSummary.isExpanded ? `，较预设扩充 ${selectionSummary.additionalCreatorCount} 位` : ''}。真实提交将创建选择记录，并由达人确认需求快照与商业版本。</p> : null}
        </aside>
      </div>
      {isExpansionConfirmationOpen ? (
        <div aria-modal="true" className="fixed inset-0 z-20 grid place-items-center bg-slate-950/40 p-5" role="dialog">
          <section aria-labelledby="expansion-confirmation-title" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <p className="text-sm font-semibold text-amber-700">需要确认扩充</p>
            <h2 className="mt-2 text-xl font-semibold" id="expansion-confirmation-title">超出推广发布时预设的达人数量</h2>
            <p className="mt-3 leading-7 text-slate-600">本次推广预设 {targetCreatorCount} 位达人，当前将提交 {selectedCreatorCount} 位，需扩充 {selectionSummary.additionalCreatorCount} 位。是否确认扩充并提交达人选择？</p>
            <div className="mt-6 flex justify-end gap-3">
              <button className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700" onClick={() => setIsExpansionConfirmationOpen(false)} type="button">返回调整</button>
              <button className="rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white" onClick={completeSubmit} type="button">确认扩充并提交</button>
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}

function MerchantCreatorList({
  favoriteCreatorIds,
  filters,
  notice,
  onBackToCandidates,
  onChangeFilters,
  onOpenDetail,
  onSelectCreator,
  onToggleFavorite,
  selectedCreatorIds,
  selectionCampaign,
}: {
  favoriteCreatorIds: string[];
  filters: CreatorListFilters;
  notice: string;
  onChangeFilters: (filters: CreatorListFilters) => void;
  onBackToCandidates?: () => void;
  onOpenDetail: (creator: DemoCreator) => void;
  onSelectCreator: (creator: DemoCreator) => void;
  onToggleFavorite: (creator: DemoCreator) => void;
  selectedCreatorIds: string[];
  selectionCampaign: DemoWorkspaceRow | undefined;
}) {
  const creators = useMemo(() => filterActiveCreators(filters, favoriteCreatorIds), [favoriteCreatorIds, filters]);
  const updateFilter = <Key extends keyof CreatorListFilters>(key: Key, value: CreatorListFilters[Key]) => onChangeFilters({ ...filters, [key]: value });
  const selectClass = 'rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 shadow-sm outline-none focus:border-slate-950 focus:ring-2 focus:ring-slate-200';

  return (
    <>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="flex items-center gap-2">
            <p className="text-sm font-semibold text-slate-500">商家工作台</p>
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">本地 Demo 数据</span>
          </div>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">达人</h1>
          <p className="mt-3 max-w-3xl leading-7 text-slate-600">展示平台全部已注册且生效的达人。已注销和已禁用达人始终不会出现在此列表中。</p>
          {selectionCampaign ? <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-violet-50 px-4 py-3 text-sm leading-6 text-violet-900"><span>正在为「{selectionCampaign.title}」选择达人；选择后将进入达人确认合作流程。</span><button className="font-semibold underline" onClick={onBackToCandidates} type="button">返回候选名单</button></div> : null}
        </div>
        <span className="w-fit rounded-full bg-emerald-50 px-3 py-1.5 text-sm font-semibold text-emerald-700">{creators.length} 位可合作达人</span>
      </div>

      {notice ? <p aria-live="polite" className="mt-5 rounded-xl bg-sky-50 px-4 py-3 text-sm leading-6 text-sky-900">{notice}</p> : null}

      <section aria-label="达人筛选条件" className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <input aria-label="搜索达人" className={`${selectClass} xl:col-span-2`} onChange={(event) => updateFilter('query', event.target.value)} placeholder="搜索达人名称、内容定位" value={filters.query} />
          <select aria-label="内容领域筛选" className={selectClass} onChange={(event) => updateFilter('category', event.target.value as CreatorListFilters['category'])} value={filters.category}>
            <option>全部</option><option>生活方式</option><option>穿搭</option><option>美妆</option><option>家居</option>
          </select>
          <select aria-label="平台筛选" className={selectClass} onChange={(event) => updateFilter('platform', event.target.value as CreatorListFilters['platform'])} value={filters.platform}>
            <option>全部</option><option>抖音</option><option>小红书</option><option>视频号</option>
          </select>
          <select aria-label="粉丝量级筛选" className={selectClass} onChange={(event) => updateFilter('followerRange', event.target.value as CreatorListFilters['followerRange'])} value={filters.followerRange}>
            <option>全部</option><option>10-30万</option><option>30-50万</option><option>50万以上</option>
          </select>
          <select aria-label="签约状态筛选" className={selectClass} onChange={(event) => updateFilter('managedByMcn', event.target.value as CreatorListFilters['managedByMcn'])} value={filters.managedByMcn}>
            <option>全部</option><option>MCN 签约</option><option>独立达人</option>
          </select>
          <select aria-label="档期筛选" className={selectClass} onChange={(event) => updateFilter('availability', event.target.value as CreatorListFilters['availability'])} value={filters.availability}>
            <option>全部</option><option>本月可合作</option>
          </select>
          <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700">
            <input checked={filters.favoritesOnly} onChange={(event) => updateFilter('favoritesOnly', event.target.checked)} type="checkbox" />
            仅看已收藏
          </label>
        </div>
      </section>

      <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-4 text-sm text-slate-500">共 {creators.length} 位平台已注册且生效的达人</div>
        {creators.length === 0 ? <div className="px-5 py-16 text-center text-sm text-slate-500">没有符合当前筛选条件的有效达人。</div> : (
          <ul className="divide-y divide-slate-100">
            {creators.map((creator) => {
              const isFavorite = favoriteCreatorIds.includes(creator.id);
              const isSelected = selectedCreatorIds.includes(creator.id);
              return (
                <li className="flex flex-col gap-4 px-5 py-5 lg:flex-row lg:items-center lg:justify-between" key={creator.id}>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-semibold">{creator.displayName}</h2>
                      <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">已生效</span>
                      {creator.managedByMcn ? <span className="rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700">MCN 签约</span> : <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">独立达人</span>}
                    </div>
                    <p className="mt-2 text-sm leading-6 text-slate-600">{creator.profile}</p>
                    <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-sm text-slate-600">
                      <span>{creator.contentCategories.join(' / ')}</span><span>{creator.platforms.join(' / ')}</span><span>{creator.followerCountLabel}</span><span>完成率 {creator.completionRate}%</span><span>{creator.quotedPriceLabel}</span><span>{creator.availability}</span>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <button className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700" onClick={() => onOpenDetail(creator)} type="button">详情</button>
                    {selectionCampaign ? <button className="rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60" disabled={isSelected} onClick={() => onSelectCreator(creator)} type="button">{isSelected ? '已选择' : '选择达人'}</button> : null}
                    <button aria-pressed={isFavorite} className={`rounded-lg border px-3 py-2 text-sm font-semibold ${isFavorite ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-slate-200 text-slate-700'}`} onClick={() => onToggleFavorite(creator)} type="button">{isFavorite ? '已收藏' : '收藏达人'}</button>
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

function MerchantCreatorDetail({ creator, onBack }: { creator: DemoCreator; onBack: () => void }) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-3 text-sm text-slate-500">
        <button className="font-semibold text-slate-800 hover:underline" onClick={onBack} type="button">← 返回达人列表</button>
        <span>/</span><span>{creator.displayName}</span>
      </div>
      <div className="mt-6 border-b border-slate-200 pb-7">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">已注册且生效</span>
          {creator.managedByMcn ? <span className="rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700">MCN 签约</span> : null}
        </div>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">{creator.displayName}</h1>
        <p className="mt-3 max-w-2xl leading-7 text-slate-600">{creator.profile}</p>
      </div>
      <section className="mt-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold">达人资料</h2>
        <dl className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <div><dt className="text-xs font-medium text-slate-500">内容领域</dt><dd className="mt-1 text-sm">{creator.contentCategories.join(' / ')}</dd></div>
          <div><dt className="text-xs font-medium text-slate-500">内容平台</dt><dd className="mt-1 text-sm">{creator.platforms.join(' / ')}</dd></div>
          <div><dt className="text-xs font-medium text-slate-500">粉丝规模</dt><dd className="mt-1 text-sm">{creator.followerCountLabel}</dd></div>
          <div><dt className="text-xs font-medium text-slate-500">合作完成率</dt><dd className="mt-1 text-sm">{creator.completionRate}%</dd></div>
          <div><dt className="text-xs font-medium text-slate-500">参考报价</dt><dd className="mt-1 text-sm">{creator.quotedPriceLabel}</dd></div>
          <div><dt className="text-xs font-medium text-slate-500">可用档期</dt><dd className="mt-1 text-sm">{creator.availability}</dd></div>
        </dl>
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
  statusFilters,
  clearStatusFilters,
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
  statusFilters: DemoStatus[] | null;
  clearStatusFilters: () => void;
  selectStatusFilter: (status: DemoStatus | null) => void;
  query: string;
  rows: DemoWorkspaceModule['rows'];
  setQuery: (query: string) => void;
}) {
  const availableStatuses = Array.from(new Set(module.rows.map((row) => module.name === '推广' ? pendingPromotionListStatus(row.status) : row.status)));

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
          {statusFilters ? <button className="shrink-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700" onClick={clearStatusFilters} type="button">清除筛选</button> : null}
        </div>
      </div>

      {notice ? <p aria-live="polite" className="mt-5 rounded-xl bg-sky-50 px-4 py-3 text-sm leading-6 text-sky-900">{notice}</p> : null}

      <div aria-label={`${module.name}状态筛选`} className="mt-6 flex flex-wrap gap-2">
        <button
          className={`rounded-full px-3 py-1.5 text-sm font-semibold transition ${statusFilters === null ? `${content.accent} text-white` : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'}`}
          onClick={() => selectStatusFilter(null)}
          type="button"
        >
          全部
        </button>
        {availableStatuses.map((status) => (
          <button
            className={`rounded-full px-3 py-1.5 text-sm font-semibold transition ${statusFilters?.length === 1 && statusFilters[0] === status ? `${content.accent} text-white` : `${statusPresentation[status].className} hover:opacity-80`}`}
            key={status}
            onClick={() => selectStatusFilter(status)}
            type="button"
          >
            {statusPresentation[status].title}
          </button>
        ))}
      </div>

      <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-4 text-sm text-slate-500">{statusFilters ? `筛选：${statusFilters.map((status) => statusPresentation[status].title).join('、')} · ` : ''}共 {rows.length} 条演示记录</div>
        {rows.length === 0 ? (
          <div className="px-5 py-16 text-center">
            <p className="font-medium">没有匹配的记录</p>
            <p className="mt-2 text-sm text-slate-500">更换关键词即可继续浏览演示数据。</p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.map((row) => {
              const displayedStatus = module.name === '推广' ? pendingPromotionListStatus(row.status) : row.status;
              const status = statusPresentation[displayedStatus];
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
  onSubmitPromotion,
  portal,
  row,
}: {
  content: PortalContent;
  module: DemoWorkspaceModule;
  onBack: () => void;
  onEdit: () => void;
  onRunAction: (moduleName: string, rowId: string) => void;
  onSubmitPromotion: (rowId: string) => void;
  portal: Portal;
  row: DemoWorkspaceRow;
}) {
  const status = statusPresentation[row.status];
  const sections = detailSections(portal, module.name, row);
  const roadmap = portal === 'merchant' && module.name === '推广'
    ? { steps: promotionRoadmap(row.status), title: '推广流程', description: '已完成、当前节点与后续待办会随推广状态变化。' }
    : portal === 'mcn' && module.name === '商业项目'
      ? { steps: commercialProjectRoadmap(row.status), title: '商业项目路线图', description: '从项目接入到收益结算，展示服务商当前需要推进的项目节点。' }
      : null;
  const canSubmitPromotion = portal === 'merchant' && module.name === '推广' && row.status === 'DRAFT';
  const isMcnCommercialProject = portal === 'mcn' && module.name === '商业项目';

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
          {!isMcnCommercialProject ? <button className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800" onClick={onEdit} type="button">编辑</button> : null}
          {canSubmitPromotion ? <button className={`rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-sm ${content.accent}`} onClick={() => onSubmitPromotion(row.id)} type="button">提交发布推广</button> : <button className={`rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-sm ${content.accent}`} onClick={() => onRunAction(module.name, row.id)} type="button">{row.actionLabel}</button>}
        </div>
      </div>

      <div className="mt-7 grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="space-y-5">
          {roadmap ? <PromotionRoadmap {...roadmap} /> : null}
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

type RoadmapStep = {
  description: string;
  state: 'completed' | 'current' | 'pending';
  title: string;
};

function PromotionRoadmap({ description, steps, title }: { description: string; steps: RoadmapStep[]; title: string }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-semibold">{title}</h2>
          <p className="mt-1 text-sm text-slate-500">{description}</p>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">共 {steps.length} 步</span>
      </div>
      <ol aria-label={`${title}节点`} className="mt-6 grid gap-5 md:grid-cols-6 md:gap-0">
        {steps.map((step, index) => {
          const stateClass = step.state === 'completed'
            ? 'bg-emerald-600 text-white ring-emerald-200'
            : step.state === 'current'
              ? 'bg-violet-600 text-white ring-violet-200'
              : 'bg-white text-slate-400 ring-slate-200';
          const lineClass = step.state === 'completed' ? 'bg-emerald-500' : 'bg-slate-200';

          return (
            <li className="relative min-w-0 md:pr-3" key={step.title}>
              {index < steps.length - 1 ? <span aria-hidden="true" className={`absolute left-5 top-5 hidden h-0.5 w-[calc(100%-1.25rem)] md:block ${lineClass}`} /> : null}
              <div className={`relative grid size-10 place-items-center rounded-full text-sm font-bold ring-4 ${stateClass}`}>
                {step.state === 'completed' ? '✓' : index + 1}
              </div>
              <p className={`mt-3 text-sm font-semibold ${step.state === 'pending' ? 'text-slate-500' : 'text-slate-950'}`}>
                {step.title}
              </p>
              <p className="mt-1 text-xs leading-5 text-slate-500">{step.description}</p>
              {step.state === 'current' ? <span className="mt-2 inline-block rounded-full bg-violet-50 px-2 py-0.5 text-xs font-semibold text-violet-700">当前节点</span> : null}
              {step.state === 'completed' ? <span className="mt-2 inline-block rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">已完成</span> : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function promotionRoadmap(status: DemoStatus): RoadmapStep[] {
  const currentIndex = status === 'DRAFT' ? 0 : status === 'PENDING_FUNDING' ? 1 : status === 'FUNDED' ? 2 : status === 'PENDING_SELECTION' ? 2 : 3;
  const steps = [
    { title: '创建推广', description: '完善推广目标与任务需求。' },
    { title: '资金托管', description: '预算完成托管后才能招募。' },
    { title: '待选择达人', description: '统一查看自主申请与商家邀约。' },
    { title: '达人确认', description: '确认需求快照和商业版本。' },
    { title: '内容交付验收', description: '审核、发布验证、验收与结算。' },
  ];

  return steps.map((step, index) => ({
    ...step,
    state: index < currentIndex ? 'completed' : index === currentIndex ? 'current' : 'pending',
  }));
}

function commercialProjectRoadmap(status: DemoStatus): RoadmapStep[] {
  const currentIndex = status === 'PENDING_CONFIRMATION'
    ? 2
    : status === 'CONTENT_REVIEW' || status === 'REVISION_REQUIRED'
      ? 3
      : status === 'PENDING_PUBLICATION' || status === 'PUBLISHED_VERIFIED' || status === 'ACCEPTANCE_PENDING'
        ? 4
        : status === 'SETTLEMENT_PENDING' || status === 'SETTLEMENT_PARTIAL' || status === 'INCOME_AVAILABLE'
          ? 5
          : status === 'FUNDED' || status === 'PENDING_SELECTION'
            ? 1
            : 0;
  const steps = [
    { title: '项目接入', description: '确认服务商项目角色、供给范围与协作边界。' },
    { title: '达人供给', description: '匹配并推荐适合本项目的达人。' },
    { title: '达人合作确认', description: '推进需求、商业预览和达人确认。' },
    { title: '内容审核协作', description: '协助达人处理结构化审核 Issue。' },
    { title: '发布与验收', description: '跟进发布验证和商家验收时限。' },
    { title: '收益结算', description: '确认各受益方结算结果和失败重试。' },
  ];
  return steps.map((step, index) => ({
    ...step,
    state: index < currentIndex ? 'completed' : index === currentIndex ? 'current' : 'pending',
  }));
}

function PromotionEditor({
  onCancel,
  onSave,
  row,
  settings,
}: {
  onCancel: () => void;
  onSave: (rowId: string, title: string, settings: DemoPromotionSettings) => void;
  row: DemoWorkspaceRow;
  settings: DemoPromotionSettings;
}) {
  const [title, setTitle] = useState(row.title);
  const [budgetYuan, setBudgetYuan] = useState(yuanInputFromAmountMinor(settings.budgetAmountMinor));
  const [targetCreatorCount, setTargetCreatorCount] = useState(settings.targetCreatorCount.toString());
  const [taskRequirements, setTaskRequirements] = useState<PromotionTaskRequirements>(() => clonePromotionSettings(settings).taskRequirements);
  const [taskDescription, setTaskDescription] = useState(settings.taskDescription);
  const [attachments, setAttachments] = useState<DemoPromotionAttachment[]>(settings.attachments);
  const [attachmentError, setAttachmentError] = useState('');
  const [previewAttachment, setPreviewAttachment] = useState<DemoPromotionAttachment | null>(null);
  const [validationError, setValidationError] = useState('');

  function updatePlatform(platform: PublicationPlatform, selected: boolean): void {
    setTaskRequirements((current) => ({
      platforms: selected
        ? [...current.platforms, { platform, collaborationTypes: [], noteFormat: null, minimumImageCount: '', minimumTextLength: '' }]
        : current.platforms.filter((requirement) => requirement.platform !== platform),
    }));
  }

  function updateRequirement(platform: PublicationPlatform, update: (requirement: PlatformTaskRequirement) => PlatformTaskRequirement): void {
    setTaskRequirements((current) => ({
      platforms: current.platforms.map((requirement) => requirement.platform === platform ? update(requirement) : requirement),
    }));
  }

  function toggleCollaborationType(platform: PublicationPlatform, type: '评价' | '笔记', selected: boolean): void {
    updateRequirement(platform, (requirement) => ({
      ...requirement,
      collaborationTypes: selected
        ? [...requirement.collaborationTypes, type]
        : requirement.collaborationTypes.filter((currentType) => currentType !== type),
      noteFormat: !selected && type === '笔记' ? null : requirement.noteFormat,
      minimumImageCount: !selected && type === '评价' ? '' : requirement.minimumImageCount,
      minimumTextLength: !selected && type === '评价' ? '' : requirement.minimumTextLength,
    }));
  }

  function addAttachments(files: FileList | null): void {
    const newFiles = Array.from(files ?? []);
    if (newFiles.length === 0) {
      return;
    }
    const invalidFile = newFiles.find((file) => classifyPromotionAttachment(file) === null);
    if (invalidFile) {
      setAttachmentError(`「${invalidFile.name}」不是支持的图片、PDF 或 Office 文档格式。`);
      return;
    }
    const totalSizeBytes = attachments.reduce((total, attachment) => total + attachment.sizeBytes, 0) + newFiles.reduce((total, file) => total + file.size, 0);
    if (totalSizeBytes > MAX_PROMOTION_ATTACHMENT_SIZE_BYTES) {
      setAttachmentError('附件总大小不能超过 5MB，请移除部分文件后再上传。');
      return;
    }
    setAttachmentError('');
    setAttachments((current) => [...current, ...newFiles.map((file) => {
      const kind = classifyPromotionAttachment(file)!;
      return { id: crypto.randomUUID(), kind, name: file.name, sizeBytes: file.size, previewUrl: kind === 'office' ? null : URL.createObjectURL(file) };
    })]);
  }

  function removeAttachment(attachment: DemoPromotionAttachment): void {
    if (attachment.previewUrl) {
      URL.revokeObjectURL(attachment.previewUrl);
    }
    setAttachments((current) => current.filter((currentAttachment) => currentAttachment.id !== attachment.id));
    setPreviewAttachment((current) => current?.id === attachment.id ? null : current);
  }

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const budgetAmountMinor = amountMinorFromYuanInput(budgetYuan);
    if (!budgetAmountMinor) {
      setValidationError('预算金额必须是大于 0 的数字，最多保留两位小数。');
      return;
    }
    if (!isPositiveWholeNumber(targetCreatorCount)) {
      setValidationError('预设达人数量必须是大于 0 的整数。');
      return;
    }
    for (const requirement of taskRequirements.platforms) {
      if (requirement.collaborationTypes.includes('评价') && requirement.minimumImageCount && !isPositiveWholeNumber(requirement.minimumImageCount)) {
        setValidationError(`${requirement.platform}的评价图片数量下限必须是正整数或不限。`);
        return;
      }
      if (requirement.collaborationTypes.includes('评价') && requirement.minimumTextLength && !isPositiveWholeNumber(requirement.minimumTextLength)) {
        setValidationError(`${requirement.platform}的评价文字数下限必须是正整数或不限。`);
        return;
      }
    }
    onSave(row.id, title.trim() || row.title, {
      ...settings,
      attachments,
      budgetAmountMinor,
      targetCreatorCount: Number(targetCreatorCount),
      taskRequirements,
      taskDescription: taskDescription.trim(),
    });
  }

  return (
    <form onSubmit={submit}>
      <div className="flex flex-wrap items-center gap-3 text-sm text-slate-500">
        <button className="font-semibold text-slate-800 hover:underline" onClick={onCancel} type="button">← 返回推广详情</button>
        <span>/</span><span>编辑推广</span>
      </div>
      <div className="mt-6 flex flex-col justify-between gap-4 border-b border-slate-200 pb-7 sm:flex-row sm:items-start">
        <div>
          <p className="text-sm font-semibold text-slate-500">商家工作台</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">编辑推广</h1>
          <p className="mt-3 max-w-2xl leading-7 text-slate-600">预算金额和预设达人数量只能从标准选项中选择。预设达人数量会同步作为达人选择上限；超额选择需在提交时明确确认扩充。</p>
        </div>
        <div className="flex gap-2">
          <button className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800" onClick={onCancel} type="button">取消</button>
          <button className="rounded-xl bg-violet-600 px-4 py-3 text-sm font-semibold text-white shadow-sm" type="submit">保存推广配置</button>
        </div>
      </div>
      <div className="mt-7 max-w-3xl space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <label className="block text-sm font-medium text-slate-800">
          推广名称
          <input className="mt-2 block w-full rounded-xl border border-slate-300 px-3 py-3 text-slate-950 outline-none focus:border-slate-950 focus:ring-2 focus:ring-slate-200" onChange={(event) => setTitle(event.target.value)} required value={title} />
        </label>
        <label className="block text-sm font-medium text-slate-800">
          任务描述
          <textarea className="mt-2 block min-h-28 w-full rounded-xl border border-slate-300 px-3 py-3 text-slate-950 outline-none focus:border-slate-950 focus:ring-2 focus:ring-slate-200" onChange={(event) => setTaskDescription(event.target.value)} placeholder="描述推广目标、交付要求和注意事项" value={taskDescription} />
        </label>
        <label className="block text-sm font-medium text-slate-800">
          推广预算
          <div className="mt-2 flex rounded-xl border border-slate-300 bg-white focus-within:border-slate-950 focus-within:ring-2 focus-within:ring-slate-200">
            <input aria-label="推广预算" className="min-w-0 flex-1 rounded-l-xl px-3 py-3 text-slate-950 outline-none" inputMode="decimal" onChange={(event) => setBudgetYuan(event.target.value)} placeholder="例如 48000" step="0.01" type="number" value={budgetYuan} />
            <span className="grid place-items-center border-l border-slate-200 px-4 text-sm text-slate-500">元</span>
          </div>
          <span className="mt-2 block text-xs font-normal leading-5 text-slate-500">只填写数字；支持最多两位小数，保存时会转换为分。</span>
        </label>
        <label className="block text-sm font-medium text-slate-800">
          预设达人数量 / 选择上限
          <div className="mt-2 flex rounded-xl border border-slate-300 bg-white focus-within:border-slate-950 focus-within:ring-2 focus-within:ring-slate-200">
            <input aria-label="预设达人数量" className="min-w-0 flex-1 rounded-l-xl px-3 py-3 text-slate-950 outline-none" inputMode="numeric" min="1" onChange={(event) => setTargetCreatorCount(event.target.value)} placeholder="例如 12" step="1" type="number" value={targetCreatorCount} />
            <span className="grid place-items-center border-l border-slate-200 px-4 text-sm text-slate-500">人</span>
          </div>
          <span className="mt-2 block text-xs font-normal leading-5 text-slate-500">只填写正整数；选择达人时允许超过此数，但会强提示，并在提交时要求确认扩充。</span>
        </label>
        <PromotionTaskRequirementEditor requirements={taskRequirements} onUpdatePlatform={updatePlatform} onUpdateRequirement={updateRequirement} onToggleCollaborationType={toggleCollaborationType} />
        <PromotionAttachmentEditor attachments={attachments} error={attachmentError} onAddAttachments={addAttachments} onPreview={setPreviewAttachment} onRemove={removeAttachment} />
        <div className="rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-700">当前推广已有 {settings.existingSelectedCreatorCount} 位达人占用名额。更改预设人数不会自动移除已选达人。</div>
        {validationError ? <p aria-live="polite" className="rounded-xl bg-rose-50 p-4 text-sm leading-6 text-rose-900">{validationError}</p> : null}
      </div>
      {previewAttachment ? <PromotionAttachmentPreview attachment={previewAttachment} onClose={() => setPreviewAttachment(null)} /> : null}
    </form>
  );
}

function PromotionTaskRequirementEditor({
  onToggleCollaborationType,
  onUpdatePlatform,
  onUpdateRequirement,
  requirements,
}: {
  onToggleCollaborationType: (platform: PublicationPlatform, type: '评价' | '笔记', selected: boolean) => void;
  onUpdatePlatform: (platform: PublicationPlatform, selected: boolean) => void;
  onUpdateRequirement: (platform: PublicationPlatform, update: (requirement: PlatformTaskRequirement) => PlatformTaskRequirement) => void;
  requirements: PromotionTaskRequirements;
}) {
  return (
    <section aria-labelledby="promotion-task-requirements" className="rounded-xl border border-slate-200 p-4">
      <div>
        <h2 className="font-semibold" id="promotion-task-requirements">任务内容</h2>
        <p className="mt-1 text-sm leading-6 text-slate-500">先选择发布平台；每个平台可分别设置合作类型和交付要求。所有限制默认不限。</p>
      </div>
      <fieldset className="mt-4">
        <legend className="text-sm font-medium text-slate-800">发布平台（可多选）</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          <label className={`cursor-pointer rounded-lg border px-3 py-2 text-sm font-medium ${requirements.platforms.length === 0 ? 'border-violet-300 bg-violet-50 text-violet-800' : 'border-slate-200 text-slate-700'}`}>
            <input checked={requirements.platforms.length === 0} className="sr-only" onChange={() => { if (requirements.platforms.length > 0) { publicationPlatforms.forEach((platform) => onUpdatePlatform(platform, false)); } }} type="checkbox" />
            不限
          </label>
          {publicationPlatforms.map((platform) => {
            const isSelected = requirements.platforms.some((requirement) => requirement.platform === platform);
            return <label className={`cursor-pointer rounded-lg border px-3 py-2 text-sm font-medium ${isSelected ? 'border-violet-300 bg-violet-50 text-violet-800' : 'border-slate-200 text-slate-700'}`} key={platform}>
              <input checked={isSelected} className="sr-only" onChange={(event) => onUpdatePlatform(platform, event.target.checked)} type="checkbox" />
              {platform}
            </label>;
          })}
        </div>
      </fieldset>
      {requirements.platforms.map((requirement) => {
        const isUnlimited = requirement.collaborationTypes.length === 0;
        const includesNote = requirement.collaborationTypes.includes('笔记');
        const includesReview = requirement.collaborationTypes.includes('评价');
        return (
          <section className="mt-4 rounded-xl bg-slate-50 p-4" key={requirement.platform}>
            <h3 className="font-semibold">{requirement.platform}</h3>
            <fieldset className="mt-3">
              <legend className="text-sm font-medium text-slate-700">合作类型</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                <label className={`cursor-pointer rounded-lg border px-3 py-2 text-sm font-medium ${isUnlimited ? 'border-violet-300 bg-violet-50 text-violet-800' : 'border-slate-200 text-slate-700'}`}>
                  <input checked={isUnlimited} className="sr-only" onChange={() => onUpdateRequirement(requirement.platform, (current) => ({ ...current, collaborationTypes: [], noteFormat: null, minimumImageCount: '', minimumTextLength: '' }))} type="checkbox" />
                  不限
                </label>
                {(['评价', '笔记'] as const).map((type) => {
                  const selected = requirement.collaborationTypes.includes(type);
                  return <label className={`cursor-pointer rounded-lg border px-3 py-2 text-sm font-medium ${selected ? 'border-violet-300 bg-violet-50 text-violet-800' : 'border-slate-200 text-slate-700'}`} key={type}>
                    <input checked={selected} className="sr-only" onChange={(event) => onToggleCollaborationType(requirement.platform, type, event.target.checked)} type="checkbox" />
                    {type}
                  </label>;
                })}
              </div>
            </fieldset>
            {includesNote ? <fieldset className="mt-4"><legend className="text-sm font-medium text-slate-700">笔记形式（单选）</legend><div className="mt-2 flex flex-wrap gap-2">{([null, '图文', '视频'] as const).map((format) => <label className={`cursor-pointer rounded-lg border px-3 py-2 text-sm font-medium ${requirement.noteFormat === format ? 'border-violet-300 bg-violet-50 text-violet-800' : 'border-slate-200 text-slate-700'}`} key={format ?? '不限'}><input checked={requirement.noteFormat === format} className="sr-only" name={`${requirement.platform}-note-format`} onChange={() => onUpdateRequirement(requirement.platform, (current) => ({ ...current, noteFormat: format }))} type="radio" />{format ?? '不限'}</label>)}</div></fieldset> : null}
            {includesReview ? <div className="mt-4 grid gap-3 sm:grid-cols-2"><NumberRequirementInput label="图片数量下限" unit="张" value={requirement.minimumImageCount} onChange={(value) => onUpdateRequirement(requirement.platform, (current) => ({ ...current, minimumImageCount: value }))} /><NumberRequirementInput label="文字数下限" unit="字" value={requirement.minimumTextLength} onChange={(value) => onUpdateRequirement(requirement.platform, (current) => ({ ...current, minimumTextLength: value }))} /></div> : null}
          </section>
        );
      })}
    </section>
  );
}

const MAX_PROMOTION_ATTACHMENT_SIZE_BYTES = 5 * 1024 * 1024;
const officeAttachmentExtensions = new Set(['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx']);

function classifyPromotionAttachment(file: File): DemoPromotionAttachment['kind'] | null {
  const extension = file.name.split('.').pop()?.toLocaleLowerCase() ?? '';
  if (file.type.startsWith('image/')) {
    return 'image';
  }
  if (file.type === 'application/pdf' || extension === 'pdf') {
    return 'pdf';
  }
  return officeAttachmentExtensions.has(extension) ? 'office' : null;
}

function formatAttachmentSize(sizeBytes: number): string {
  return `${(sizeBytes / 1024 / 1024).toFixed(sizeBytes >= 1024 * 1024 ? 1 : 2)} MB`;
}

function PromotionAttachmentEditor({
  attachments,
  error,
  onAddAttachments,
  onPreview,
  onRemove,
}: {
  attachments: DemoPromotionAttachment[];
  error: string;
  onAddAttachments: (files: FileList | null) => void;
  onPreview: (attachment: DemoPromotionAttachment) => void;
  onRemove: (attachment: DemoPromotionAttachment) => void;
}) {
  const totalSizeBytes = attachments.reduce((total, attachment) => total + attachment.sizeBytes, 0);
  return (
    <section aria-labelledby="promotion-attachments" className="rounded-xl border border-slate-200 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold" id="promotion-attachments">任务附件</h2>
          <p className="mt-1 text-sm leading-6 text-slate-500">支持图片、PDF、Word、Excel、PowerPoint；全部附件合计不超过 5MB。</p>
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">{formatAttachmentSize(totalSizeBytes)} / 5 MB</span>
      </div>
      <label className="mt-4 flex cursor-pointer items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-sm font-semibold text-violet-700 hover:bg-violet-50">
        上传附件
        <input accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx" className="sr-only" multiple onChange={(event) => { onAddAttachments(event.target.files); event.target.value = ''; }} type="file" />
      </label>
      {error ? <p aria-live="polite" className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-900">{error}</p> : null}
      {attachments.length > 0 ? <ul className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200">{attachments.map((attachment) => <li className="flex flex-wrap items-center justify-between gap-3 px-3 py-3" key={attachment.id}><div className="min-w-0"><p className="truncate text-sm font-medium">{attachment.name}</p><p className="mt-1 text-xs text-slate-500">{attachment.kind === 'image' ? '图片' : attachment.kind === 'pdf' ? 'PDF' : 'Office 文档'} · {formatAttachmentSize(attachment.sizeBytes)}</p></div><div className="flex gap-3 text-sm font-semibold"><button className="text-violet-700 hover:underline" onClick={() => onPreview(attachment)} type="button">预览</button><button className="text-rose-600 hover:underline" onClick={() => onRemove(attachment)} type="button">移除</button></div></li>)}</ul> : <p className="mt-4 text-sm text-slate-500">暂无附件。</p>}
    </section>
  );
}

function PromotionAttachmentPreview({ attachment, onClose }: { attachment: DemoPromotionAttachment; onClose: () => void }) {
  return (
    <div aria-modal="true" className="fixed inset-0 z-20 grid place-items-center bg-slate-950/40 p-5" role="dialog">
      <section aria-labelledby="attachment-preview-title" className="max-h-[90vh] w-full max-w-3xl overflow-auto rounded-2xl bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-4"><div><p className="text-sm font-semibold text-violet-700">附件预览</p><h2 className="mt-1 break-all text-lg font-semibold" id="attachment-preview-title">{attachment.name}</h2></div><button className="rounded-lg px-2 py-1 text-sm font-semibold text-slate-600 hover:bg-slate-100" onClick={onClose} type="button">关闭</button></div>
        {attachment.kind === 'image' && attachment.previewUrl ? <img alt={attachment.name} className="mt-5 max-h-[65vh] w-full rounded-xl object-contain" src={attachment.previewUrl} /> : null}
        {attachment.kind === 'pdf' && attachment.previewUrl ? <iframe className="mt-5 h-[65vh] w-full rounded-xl border border-slate-200" src={attachment.previewUrl} title={attachment.name} /> : null}
        {attachment.kind === 'office' ? <div className="mt-5 rounded-xl bg-slate-50 p-5 text-sm leading-6 text-slate-600">已附加 Office 文档：{attachment.name}。本地 Demo 会保留文件信息；真实服务会将 Office 文档转换为可预览格式。</div> : null}
      </section>
    </div>
  );
}

function NumberRequirementInput({ label, onChange, unit, value }: { label: string; onChange: (value: string) => void; unit: string; value: string }) {
  return <label className="block text-sm font-medium text-slate-700">{label}<div className="mt-2 flex rounded-xl border border-slate-300 bg-white focus-within:border-slate-950 focus-within:ring-2 focus-within:ring-slate-200"><input aria-label={label} className="min-w-0 flex-1 rounded-l-xl px-3 py-2.5 text-slate-950 outline-none" inputMode="numeric" min="1" onChange={(event) => onChange(event.target.value)} placeholder="不限" step="1" type="number" value={value} /><span className="grid place-items-center border-l border-slate-200 px-3 text-sm text-slate-500">{unit}</span></div><span className="mt-1 block text-xs font-normal text-slate-500">留空即不限</span></label>;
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
  if (moduleName === '推广' || moduleName === '任务广场' || moduleName === '商业项目') {
    return { description: '调整展示名称和需求摘要，便于演示创建与编辑推广的页面流程。', titleLabel: '推广 / 任务名称', metadataLabel: '预算、名额和需求摘要' };
  }
  if (moduleName === '达人' || moduleName === '工作室设置' || moduleName === '组织设置') {
    return { description: '维护组织、达人关系或工作室资料的展示信息。', titleLabel: '名称', metadataLabel: '身份、权限与资料摘要' };
  }
  if (moduleName === '合作' || moduleName === '我的合作' || moduleName === '达人合作' || moduleName === '内容与审核') {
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
      title: moduleName === '合作' || moduleName === '我的合作' || moduleName === '达人合作' ? '合作与商业版本' : '关键数据',
      items: (moduleName === '推广' ? row.metadata : commercialItems.length > 0 ? commercialItems : row.metadata).map((value, index) => ({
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
