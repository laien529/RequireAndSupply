'use client';

import { useMemo, useState, type Dispatch, type FormEvent, type SetStateAction } from 'react';
import Link from 'next/link';

import { LogoutButton } from './logout-button';
import { McnCommercialProjects, getMcnCommercialProjectsCount } from './mcn-commercial-projects';
import { ThemeToggle } from './theme-toggle';
import { McnCreatorRoster, getPendingCreatorRecordsCount } from './mcn-creator-roster';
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
  const [userAccount, setUserAccount] = useState<DemoAccount>(account);
  const [isEditingUserAccount, setIsEditingUserAccount] = useState(false);
  const [activePage, setActivePage] = useState('首页');
  const [modules, setModules] = useState(() => cloneModules(portalModules[portal]));
  const [searchInput, setSearchInput] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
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
  const [orgMemberSettings, setOrgMemberSettings] = useState<Record<string, OrgMemberSettings>>({
    'mcn-member-1': {
      membershipId: '550e8400-e29b-41d4-a716-446655440001',
      displayName: account.portal === 'mcn' ? account.displayName : 'C运营',
      roleCodes: ['ORG_ADMIN', 'MCN_AGENT'],
      departmentNote: '团队主管 · 达人关系全流程维护',
      version: 1,
    },
    'member-1': {
      membershipId: '550e8400-e29b-41d4-a716-446655440000',
      displayName: account.portal === 'merchant' ? account.displayName : '陈商家',
      roleCodes: ['ORG_ADMIN'],
      departmentNote: '商家团队主管',
      version: 1,
    },
    'mcn-member-2': {
      membershipId: '550e8400-e29b-41d4-a716-446655440002',
      displayName: '吴经纪',
      roleCodes: ['MCN_AGENT'],
      departmentNote: '达人经纪专员 · 商业选拔与报价对接',
      version: 1,
    },
    'mcn-member-3': {
      membershipId: '550e8400-e29b-41d4-a716-446655440003',
      displayName: '赵结算',
      roleCodes: ['MCN_FINANCE'],
      departmentNote: '财务结算专员 · 多受益方收益划转复核',
      version: 1,
    },
  });
  const [studioProfileSettings, setStudioProfileSettings] = useState<Record<string, StudioProfileSettings>>({
    'creator-profile': {
      id: 'creator-profile',
      studioName: '林一内容工作室',
      contactPerson: '林一',
      contactPhone: '13812345678',
      contactEmail: 'linyi@studio.com',
      contactAddress: '上海市静安区南京西路1266号恒隆广场二期2801室',
      bankAccountName: '林一内容创作（上海）工作室',
      bankAccountNumber: '6222 0210 0001 5086',
      bankName: '招商银行上海静安支行',
      profileSummary: '穿搭 / 生活方式（签约达人，资料完整度 92%）',
      version: 1,
    },
    'creator-account': {
      id: 'creator-account',
      studioName: '结算账户',
      contactPerson: '林一（财务负责人）',
      contactPhone: '13812345678',
      contactEmail: 'finance@linyi.com',
      contactAddress: '上海市静安区南京西路1266号恒隆广场二期2801室',
      bankAccountName: '林一内容创作（上海）工作室',
      bankAccountNumber: '6222 0210 0001 5086',
      bankName: '招商银行上海静安支行',
      profileSummary: '已完成企业实名认证，资金托管划转直连结算账户',
      version: 1,
    },
  });
  const activeModule = modules.find((module) => module.name === activePage);
  const selectedModule = modules.find((module) => module.name === selectedRecord?.moduleName);
  const selectedRow = selectedModule?.rows.find((row) => row.id === selectedRecord?.rowId);
  const currentMemberRowId = portal === 'mcn' ? 'mcn-member-1' : portal === 'merchant' ? 'member-1' : null;
  const currentUserRoleCodes = currentMemberRowId ? (orgMemberSettings[currentMemberRowId]?.roleCodes ?? ['ORG_ADMIN']) : [];
  const isSuperAdmin = currentUserRoleCodes.includes('ORG_ADMIN');
  const filteredRows = useMemo(() => {
    if (!activeModule) {
      return [];
    }

    const normalizedQuery = submittedQuery.trim().toLocaleLowerCase();
    return activeModule.rows.filter((row) => {
      const matchesQuery = !normalizedQuery || `${row.title} ${row.metadata.join(' ')}`.toLocaleLowerCase().includes(normalizedQuery);
      const displayedStatus = activeModule.name === '推广' ? pendingPromotionListStatus(row.status) : row.status;
      return matchesQuery && (!statusFilters || statusFilters.includes(displayedStatus));
    });
  }, [activeModule, statusFilters, submittedQuery]);

  function selectPage(page: string): void {
    setActivePage(page);
    setSearchInput('');
    setSubmittedQuery('');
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
    setSearchInput('');
    setSubmittedQuery('');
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
    setNotice('编辑已保存。');
  }

  function saveOrgMemberEdit(rowId: string, displayName: string, roleCodes: string[], departmentNote: string): void {
    const current = orgMemberSettings[rowId] ?? {
      membershipId: `mem-${rowId}`,
      displayName,
      roleCodes,
      departmentNote,
      version: 1,
    };
    const nextVersion = current.version + 1;
    const idempotencyKey = `idem-member-${Date.now()}`;
    const nextSettings: OrgMemberSettings = {
      ...current,
      displayName,
      roleCodes,
      departmentNote,
      version: nextVersion,
    };

    setOrgMemberSettings((prev) => ({ ...prev, [rowId]: nextSettings }));

    const roleLabels = roleCodes.map((code) => {
      if (code === 'ORG_ADMIN') return 'MCN 超级管理员';
      if (code === 'MCN_AGENT') return '达人经纪专员';
      if (code === 'MCN_FINANCE') return '财务结算专员';
      return '普通成员';
    }).join('、');

    const nextMetadata = [
      `身份：${roleLabels}`,
      `职务分工：${departmentNote || '服务商团队成员'}`,
      `版本状态：已保存 (v${nextVersion})`,
    ];

    setModules((currentModules) =>
      currentModules.map((module) =>
        module.name !== '组织设置'
          ? module
          : {
              ...module,
              rows: module.rows.map((row) =>
                row.id === rowId
                  ? { ...row, title: displayName, metadata: nextMetadata, updatedAt: '刚刚' }
                  : row,
              ),
            },
      ),
    );

    setIsEditing(false);
    // Only update the header user account display if editing the current user's own member row
    if (rowId === currentMemberRowId) {
      setUserAccount((prev) => ({
        ...prev,
        displayName,
        role: roleLabels,
      }));
    }
    setNotice('');
  }

  function saveStudioProfileEdit(rowId: string, updatedSettings: StudioProfileSettings): void {
    const nextVersion = updatedSettings.version + 1;
    const finalSettings: StudioProfileSettings = {
      ...updatedSettings,
      version: nextVersion,
    };

    setStudioProfileSettings((prev) => ({ ...prev, [rowId]: finalSettings }));

    const nextMetadata = [
      `联系人：${finalSettings.contactPerson} (${finalSettings.contactPhone})`,
      `联系住址：${finalSettings.contactAddress}`,
      `电子邮箱：${finalSettings.contactEmail}`,
      `结算账户：${finalSettings.bankName} (${finalSettings.bankAccountNumber})`,
      `简介定位：${finalSettings.profileSummary}`,
      `资料状态：已保存更新 (v${nextVersion})`,
    ];

    setModules((currentModules) =>
      currentModules.map((module) =>
        module.name !== '工作室设置'
          ? module
          : {
              ...module,
              rows: module.rows.map((row) =>
                row.id === rowId
                  ? { ...row, title: finalSettings.studioName, metadata: nextMetadata, updatedAt: '刚刚' }
                  : row,
              ),
            },
      ),
    );

    setIsEditing(false);
    setUserAccount((prev) => ({
      ...prev,
      displayName: finalSettings.contactPerson || finalSettings.studioName,
      organizationName: finalSettings.studioName,
    }));
    setNotice('');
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
    setNotice('推广配置已保存。达人选择上限已同步为预设达人数量。');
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

  function executeWorkflowAction(moduleName: string, rowId: string): void {
    const targetModule = modules.find((module) => module.name === moduleName);
    const targetRow = targetModule?.rows.find((row) => row.id === rowId);
    if (!targetRow) {
      return;
    }

    if (
      moduleName === '组织设置'
      || moduleName === '工作室设置'
      || targetRow.actionLabel === '查看权限'
      || targetRow.actionLabel === '查看与配置权限'
      || targetRow.actionLabel === '编辑成员'
    ) {
      if (moduleName === '组织设置') {
        const isEditingSelf = rowId === currentMemberRowId;
        if (isEditingSelf) {
          // Super admin cannot edit self - just open detail view
          setSelectedRecord({ moduleName, rowId });
          setIsEditing(false);
          return;
        }
        if (!isSuperAdmin) {
          // Non-super-admin cannot edit any member
          setSelectedRecord({ moduleName, rowId });
          setIsEditing(false);
          return;
        }
      }
      setSelectedRecord({ moduleName, rowId });
      setIsEditing(true);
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
        ? `已完成「${targetRow.actionLabel}」，流程状态已同步为「${statusPresentation[targetRow.nextStatus].title}」。`
        : `已打开「${targetRow.title}」的记录详情。`,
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
            <Link
              className="rounded-xl px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
              href="/"
            >
              网站首页
            </Link>
            <button
              className="hidden rounded-xl px-2.5 py-1.5 text-right transition hover:bg-slate-100 sm:block"
              onClick={() => setIsEditingUserAccount(true)}
              title="点击编辑当前账号个人资料"
              type="button"
            >
              <p className="text-sm font-semibold text-slate-900">{userAccount.displayName} <span className="text-xs font-normal text-slate-400">✎</span></p>
              <p className="text-xs text-slate-500">{userAccount.role}</p>
            </button>
            <ThemeToggle />
            <LogoutButton portal={portal} />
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
            <DashboardHome account={userAccount} modules={modules} onOpenDestination={openDestination} onPrimaryAction={() => selectPage(content.primaryActionTargetPage ?? content.navigation[1] ?? '首页')} portal={portal} />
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
                setSearchInput('');
                setSubmittedQuery('');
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
          ) : isEditing && selectedModule?.name === '组织设置' && selectedRow ? (
            <OrgMemberEditor
              content={content}
              isSelfRow={selectedRow.id === currentMemberRowId}
              isSuperAdmin={isSuperAdmin}
              onCancel={() => setIsEditing(false)}
              onSave={saveOrgMemberEdit}
              row={{
                ...selectedRow,
                title: orgMemberSettings[selectedRow.id]?.displayName || ((selectedRow.id === 'mcn-member-1' || selectedRow.id === 'member-1') ? userAccount.displayName : selectedRow.title),
              }}
              settings={
                orgMemberSettings[selectedRow.id] ?? {
                  membershipId: selectedRow.id,
                  displayName: (selectedRow.id === 'mcn-member-1' || selectedRow.id === 'member-1') ? userAccount.displayName : selectedRow.title,
                  roleCodes: ['ORG_ADMIN', 'MCN_AGENT'],
                  departmentNote: '团队主管 · 达人关系全流程维护',
                  version: 1,
                }
              }
            />
          ) : isEditing && selectedModule?.name === '工作室设置' && selectedRow ? (
            <StudioProfileEditor
              content={content}
              onCancel={() => setIsEditing(false)}
              onSave={saveStudioProfileEdit}
              row={selectedRow}
              settings={
                studioProfileSettings[selectedRow.id] ?? {
                  id: selectedRow.id,
                  studioName: selectedRow.title,
                  contactPerson: '林一',
                  contactPhone: '13812345678',
                  contactEmail: 'linyi@studio.com',
                  contactAddress: '上海市静安区南京西路1266号恒隆广场二期2801室',
                  bankAccountName: selectedRow.title,
                  bankAccountNumber: '6222 0210 0001 5086',
                  bankName: '招商银行上海静安支行',
                  profileSummary: '穿搭 / 生活方式（签约达人，资料完整度 92%）',
                  version: 1,
                }
              }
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
              currentMemberRowId={currentMemberRowId}
              currentUserName={userAccount.displayName}
              isSuperAdmin={isSuperAdmin}
              module={selectedModule}
              onBack={() => setSelectedRecord(null)}
              onEdit={() => setIsEditing(true)}
              onRunAction={executeWorkflowAction}
              onSubmitPromotion={submitPromotion}
              portal={portal}
              row={selectedRow}
            />
          ) : activeModule ? (
            <ModuleList
              content={content}
              currentMemberRowId={currentMemberRowId}
              isSuperAdmin={isSuperAdmin}
              module={activeModule}
              notice={notice}
              onAction={executeWorkflowAction}
              onOpenDetail={openDetail}
              rows={filteredRows}
              searchInput={searchInput}
              statusFilters={statusFilters}
              clearStatusFilters={() => setStatusFilters(null)}
              selectStatusFilter={(status) => setStatusFilters(status ? [status] : null)}
              onSearch={setSubmittedQuery}
              setSearchInput={setSearchInput}
            />
          ) : null}
        </section>
      </div>

      {isEditingUserAccount ? (
        <div aria-modal="true" className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-5" role="dialog">
          <section className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">修改当前个人账号资料</h2>
              <button className="text-slate-400 hover:text-slate-600" onClick={() => setIsEditingUserAccount(false)} type="button">✕</button>
            </div>
            <form
              className="mt-5 space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                const name = String(form.get('displayName') ?? '').trim();
                const role = String(form.get('role') ?? '').trim();
                const email = String(form.get('email') ?? '').trim();
                if (!name) return;
                const nextAcc = { ...userAccount, displayName: name, role: role || userAccount.role, email: email || userAccount.email };
                setUserAccount(nextAcc);
                setIsEditingUserAccount(false);
                setNotice('');
              }}
            >
              <label className="block text-sm font-medium text-slate-800">
                用户姓名
                <input className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-950" defaultValue={userAccount.displayName} name="displayName" required />
              </label>
              <label className="block text-sm font-medium text-slate-800">
                身份职务
                <input className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-950" defaultValue={userAccount.role} name="role" />
              </label>
              <label className="block text-sm font-medium text-slate-800">
                联系邮箱
                <input className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-950" defaultValue={userAccount.email} name="email" type="email" />
              </label>
              <div className="flex justify-end gap-2 pt-3">
                <button className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50" onClick={() => setIsEditingUserAccount(false)} type="button">取消</button>
                <button className={`rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-sm ${content.accent}`} type="submit">保存修改</button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
    </main>
  );
}

function extractCurrencySum(rows: DemoWorkspaceRow[]): number {
  let total = 0;
  for (const row of rows) {
    for (const item of row.metadata) {
      const match = item.match(/¥\s*([\d,]+)/);
      if (match && match[1]) {
        const num = parseInt(match[1].replace(/,/g, ''), 10);
        if (!isNaN(num)) {
          total += num;
          break;
        }
      }
    }
  }
  return total;
}

function computeMetricValue(
  metric: PortalContent['metrics'][number],
  modules: DemoWorkspaceModule[],
): string {
  if (metric.mcnCreatorRosterView === 'pending') {
    return String(getPendingCreatorRecordsCount());
  }

  if (metric.targetPage === '商业项目') {
    return String(getMcnCommercialProjectsCount(metric.statusFilters));
  }

  if (!metric.statusFilters || metric.statusFilters.length === 0) {
    return metric.value;
  }

  const targetModule = modules.find((mod) => mod.name === metric.targetPage);
  if (!targetModule) {
    return metric.value;
  }

  const matchingRows = targetModule.rows.filter((row) => {
    const displayedStatus = pendingPromotionListStatus(row.status);
    return (
      metric.statusFilters!.includes(displayedStatus) ||
      metric.statusFilters!.includes(row.status)
    );
  });

  if (metric.value.startsWith('¥')) {
    const sum = extractCurrencySum(matchingRows);
    return `¥${sum.toLocaleString('zh-CN')}`;
  }

  return String(matchingRows.length);
}

function DashboardHome({
  account,
  modules,
  onOpenDestination,
  onPrimaryAction,
  portal,
}: {
  account: DemoAccount;
  modules: DemoWorkspaceModule[];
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
        {content.primaryAction ? (
          <button
            className={`rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-sm ${content.accent}`}
            onClick={onPrimaryAction}
            type="button"
          >
            {content.primaryAction}
          </button>
        ) : null}
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {content.metrics.map((metric) => {
          const displayValue = computeMetricValue(metric, modules);
          return (
            <button className="flex h-full flex-col items-start justify-start rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md" key={metric.label} onClick={() => onOpenDestination(metric.targetPage, undefined, metric.statusFilters, metric.mcnCreatorRosterView)} type="button">
              <p className="text-sm font-medium text-slate-500">{metric.label}</p>
              <p className="mt-3 text-3xl font-semibold tracking-tight">{displayValue}</p>
              <p className="mt-2 text-xs leading-5 text-slate-500">{metric.hint} · 点击查看</p>
            </button>
          );
        })}
      </div>

      <section className="mt-8 rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200/60 px-5 py-4">
          <div>
            <h2 className="font-semibold">待办事项</h2>
            <p className="mt-1 text-sm text-slate-500">相关数据事项可直接点击进入查看和处理。</p>
          </div>
          <span className={`hidden rounded-full px-3 py-1 text-xs font-semibold text-white sm:inline ${content.accent}`}>{content.todos.length} 项待处理</span>
        </div>
        <ul className="divide-y divide-slate-200/60">
          {content.todos.map((todo) => (
            <li key={todo.title}>
              <button className="flex w-full flex-col gap-3 px-5 py-4 text-left transition hover:bg-slate-50 sm:flex-row sm:items-start sm:justify-between" onClick={() => onOpenDestination(todo.targetPage, todo.targetRecordId)} type="button">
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
          <p className="mt-3 max-w-2xl leading-7 text-slate-600">这里统一呈现待选择达人：包括达人自主申请和商家邀约。选择后会进入达人确认合作环节。</p>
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
                    <li className="flex flex-col gap-4 px-5 py-5 lg:flex-row lg:items-start lg:justify-between" key={application.id}>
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
  const [searchInput, setSearchInput] = useState(filters.query);
  const updateFilter = <Key extends keyof CreatorListFilters>(key: Key, value: CreatorListFilters[Key]) => onChangeFilters({ ...filters, [key]: value });
  const selectClass = 'rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 shadow-sm outline-none focus:border-slate-950 focus:ring-2 focus:ring-slate-200';

  return (
    <>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="flex items-center gap-2">
            <p className="text-sm font-semibold text-slate-500">商家工作台</p>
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
          <form
            className="contents"
            onSubmit={(event) => {
              event.preventDefault();
              updateFilter('query', searchInput);
            }}
          >
            <input aria-label="搜索达人" className={`${selectClass} xl:col-span-2`} onChange={(event) => setSearchInput(event.target.value)} placeholder="搜索达人名称、内容定位" value={searchInput} />
            <button className="rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-300" type="submit">搜索</button>
          </form>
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
        <div className="border-b border-slate-200/60 px-5 py-4 text-sm text-slate-500">共 {creators.length} 位平台已注册且生效的达人</div>
        {creators.length === 0 ? <div className="px-5 py-16 text-center text-sm text-slate-500">没有符合当前筛选条件的有效达人。</div> : (
          <ul className="divide-y divide-slate-200/60">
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
  currentMemberRowId,
  isSuperAdmin,
  module,
  notice,
  onAction,
  onOpenDetail,
  statusFilters,
  clearStatusFilters,
  selectStatusFilter,
  searchInput,
  rows,
  onSearch,
  setSearchInput,
}: {
  content: PortalContent;
  currentMemberRowId: string | null;
  isSuperAdmin: boolean;
  module: DemoWorkspaceModule;
  notice: string;
  onAction: (moduleName: string, rowId: string) => void;
  onOpenDetail: (moduleName: string, rowId: string) => void;
  statusFilters: DemoStatus[] | null;
  clearStatusFilters: () => void;
  selectStatusFilter: (status: DemoStatus | null) => void;
  searchInput: string;
  rows: DemoWorkspaceModule['rows'];
  onSearch: (query: string) => void;
  setSearchInput: (query: string) => void;
}) {
  const availableStatuses = Array.from(new Set(module.rows.map((row) => module.name === '推广' ? pendingPromotionListStatus(row.status) : row.status)));

  return (
    <>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="flex items-center gap-2">
            <p className="text-sm font-semibold text-slate-500">{content.eyebrow}</p>
          </div>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">{module.name}</h1>
          <p className="mt-3 max-w-2xl leading-7 text-slate-600">{module.description}</p>
        </div>
        <form
          className="flex w-full gap-2 sm:w-auto"
          onSubmit={(event) => {
            event.preventDefault();
            onSearch(searchInput);
          }}
        >
          <input aria-label={`搜索${module.name}`} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm shadow-sm outline-none transition focus:border-slate-950 focus:ring-2 focus:ring-slate-200 sm:w-60" onChange={(event) => setSearchInput(event.target.value)} placeholder="搜索名称或信息" value={searchInput} />
          <button className="shrink-0 rounded-xl bg-slate-950 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-300" type="submit">搜索</button>
          {statusFilters ? <button className="shrink-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700" onClick={clearStatusFilters} type="button">清除筛选</button> : null}
        </form>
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

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-4 text-sm text-slate-500">{statusFilters ? `筛选：${statusFilters.map((status) => statusPresentation[status].title).join('、')} · ` : ''}共 {rows.length} 条记录</div>
        {rows.length === 0 ? (
          <div className="px-5 py-16 text-center">
            <p className="font-medium">没有匹配的记录</p>
            <p className="mt-2 text-sm text-slate-500">更换关键词即可继续检索记录。</p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.map((row) => {
              const displayedStatus = module.name === '推广' ? pendingPromotionListStatus(row.status) : row.status;
              const status = statusPresentation[displayedStatus];
              return (
                <li className="flex flex-col gap-4 px-5 py-5 lg:flex-row lg:items-start lg:justify-between" key={row.id}>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <button className="font-semibold text-left hover:underline" onClick={() => onOpenDetail(module.name, row.id)} type="button">
                        {row.title}
                      </button>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${status.className}`} title={status.description}>
                        {status.title}
                      </span>
                      {module.name === '组织设置' && row.id === currentMemberRowId ? (
                        <span className="rounded-full border border-cyan-300 bg-cyan-100 px-2.5 py-0.5 text-xs font-bold text-cyan-800">
                          当前用户
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-600">
                      {module.name === '组织设置' ? (
                        <>
                          {(() => {
                            const roleItem = row.metadata.find((m) => m.startsWith('身份：'));
                            const roleString = roleItem ? roleItem.replace('身份：', '') : row.metadata[0] ?? '普通成员';
                            const roles = roleString.split('、');
                            return (
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-slate-500 font-medium">系统角色：</span>
                                {roles.map((r) => (
                                  <RoleTagWithTooltip key={r} label={r.trim()} />
                                ))}
                              </div>
                            );
                          })()}
                        </>
                      ) : (
                        row.metadata.map((item) => <span key={item}>{item}</span>)
                      )}
                    </div>
                    {module.name !== '组织设置' ? (
                      <p className="mt-2 text-xs text-slate-400">更新于 {row.updatedAt} · {status.description}</p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700" onClick={() => onOpenDetail(module.name, row.id)} type="button">
                      详情
                    </button>
                    {module.name === '组织设置' ? (
                      row.id === currentMemberRowId ? (
                        <span className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-400 cursor-not-allowed" title="超级管理员权限固定，无需编辑">
                          权限已锁定
                        </span>
                      ) : isSuperAdmin ? (
                        <button
                          className={`rounded-lg px-3 py-2 text-sm font-semibold text-white ${content.accent}`}
                          onClick={() => onAction(module.name, row.id)}
                          type="button"
                        >
                          编辑权限
                        </button>
                      ) : (
                        <span className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-400 cursor-not-allowed" title="仅超级管理员可编辑成员权限">
                          无编辑权限
                        </span>
                      )
                    ) : (
                      <button
                        className={`rounded-lg px-3 py-2 text-sm font-semibold text-white ${content.accent}`}
                        onClick={() => onAction(module.name, row.id)}
                        type="button"
                      >
                        {row.actionLabel}
                      </button>
                    )}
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
  currentMemberRowId,
  isSuperAdmin,
  module,
  onBack,
  onEdit,
  onRunAction,
  onSubmitPromotion,
  portal,
  row,
}: {
  content: PortalContent;
  currentMemberRowId: string | null;
  currentUserName?: string;
  isSuperAdmin: boolean;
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
  const isOrgSettingSelf = module.name === '组织设置' && row.id === currentMemberRowId;
  const canEditOrgMember = module.name === '组织设置' ? (isSuperAdmin && !isOrgSettingSelf) : true;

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
          </div>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">{row.title}</h1>
          <p className="mt-3 max-w-2xl leading-7 text-slate-600">{status.description} 展示当前需求、商业信息与待处理节点进度。</p>
        </div>
        <div className="flex gap-2">
          {!isMcnCommercialProject && canEditOrgMember ? <button className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800" onClick={onEdit} type="button">编辑</button> : null}
          {isOrgSettingSelf ? <span className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-400 cursor-not-allowed">权限已锁定（超级管理员）</span> : null}
          {module.name === '组织设置' && !isSuperAdmin && !isOrgSettingSelf ? <span className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-400 cursor-not-allowed">无编辑权限</span> : null}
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
              {module.name === '组织设置' && section.title === '成员概览与身份' ? (
                <div className="mt-4 rounded-xl border border-cyan-100 bg-cyan-50/50 p-3.5">
                  <p className="text-xs font-semibold text-slate-700">成员身份与点击权限详情：</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(() => {
                      const roleItem = row.metadata.find((m) => m.startsWith('身份：'));
                      const roles = roleItem ? roleItem.replace('身份：', '').split('、') : ['普通成员'];
                      return roles.map((r) => <RoleTagWithTooltip key={r} label={r.trim()} />);
                    })()}
                  </div>
                </div>
              ) : null}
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
          <div className="mt-5 rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-600">
            所有涉及金额托管、合同快照与收益划转的操作均受安全账本与版本保护。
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
          <p className="mt-3 max-w-2xl leading-7 text-slate-600">{config.description} 修改后将实时保存并生效。</p>
        </div>
        <div className="flex gap-2">
          <button className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800" onClick={onCancel} type="button">取消</button>
          <button className={`rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-sm ${content.accent}`} type="submit">保存修改</button>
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
          <span className="mt-2 block text-xs font-normal leading-5 text-slate-500">每行一项。关键资金规则与履约交付修改将同步记录。</span>
        </label>
        <div className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
          当前状态：<span className="font-semibold text-slate-900">{statusPresentation[row.status].title}</span>。状态不能在编辑页直接修改。
        </div>
      </div>
    </form>
  );
}

export interface OrgMemberSettings {
  membershipId: string;
  displayName: string;
  roleCodes: string[];
  departmentNote: string;
  version: number;
}

function OrgMemberEditor({
  content,
  isSelfRow,
  isSuperAdmin,
  onCancel,
  onSave,
  row,
  settings,
}: {
  content: PortalContent;
  isSelfRow: boolean;
  isSuperAdmin: boolean;
  onCancel: () => void;
  onSave: (rowId: string, displayName: string, roleCodes: string[], departmentNote: string) => void;
  row: DemoWorkspaceRow;
  settings: OrgMemberSettings;
}) {
  const [displayName, setDisplayName] = useState(settings.displayName);
  const [roleCodes, setRoleCodes] = useState<string[]>(settings.roleCodes);
  const [departmentNote, setDepartmentNote] = useState(settings.departmentNote);

  // Super admin editing self: role section is read-only (permissions are immutable)
  const isRoleReadonly = isSelfRow;
  // Only super admin can save changes to other members
  const canSave = isSuperAdmin && !isSelfRow;

  const availableRoles = [
    { code: 'ORG_ADMIN', label: 'MCN 超级管理员', desc: '拥有全量管理权限、成员邀请与团队规则配置' },
    { code: 'MCN_AGENT', label: '达人经纪', desc: '具备达人绑定、合作评估、报价与商业预览确认权限' },
    { code: 'MCN_FINANCE', label: '结算专员', desc: '具备多受益方收益划转、退款冲销与失败重试权限' },
    { code: 'ORG_MEMBER', label: '普通成员', desc: '基础协作、项目跟进与只读浏览权限' },
  ];

  const toggleRole = (code: string) => {
    if (isRoleReadonly) return;
    setRoleCodes((prev) =>
      prev.includes(code) ? prev.filter((r) => r !== code) : [...prev, code],
    );
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!canSave) return;
        onSave(row.id, displayName.trim() || settings.displayName, roleCodes.length > 0 ? roleCodes : settings.roleCodes, departmentNote.trim());
      }}
    >
      <div className="flex flex-wrap items-center gap-3 text-sm text-slate-500">
        <button className="font-semibold text-slate-800 hover:underline" onClick={onCancel} type="button">← 取消编辑</button>
        <span>/</span>
        <span>编辑服务商成员与团队权限</span>
      </div>

      <div className="mt-6 flex flex-col justify-between gap-4 border-b border-slate-200 pb-7 sm:flex-row sm:items-start">
        <div>
          <div className="flex items-center gap-2">
            <p className="text-sm font-semibold text-cyan-700">{content.eyebrow}</p>
            <span className="rounded-full bg-cyan-100 px-2.5 py-0.5 text-xs font-bold text-cyan-800">
              🛡️ 已验证安全保护
            </span>
            {isSelfRow ? (
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                🔒 当前用户 · 权限不可编辑
              </span>
            ) : null}
          </div>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">编辑服务商成员：{settings.displayName}</h1>
          <p className="mt-3 max-w-2xl leading-7 text-slate-600">
            {isSelfRow
              ? '超级管理员固定具备最高权限，角色与权限不可修改。'
              : '修改成员姓名、权限分配与职务信息，保存后立即生效并同步至团队协同体系。'}
          </p>
        </div>
        <div className="flex gap-2">
          <button className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800" onClick={onCancel} type="button">取消</button>
          {canSave ? (
            <button className={`rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-sm ${content.accent}`} type="submit">保存修改</button>
          ) : (
            <span className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-400 cursor-not-allowed">
              {isSelfRow ? '权限已锁定' : '无编辑权限'}
            </span>
          )}
        </div>
      </div>

      <div className="mt-7 max-w-3xl space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div>
          <label className="block text-sm font-medium text-slate-900">
            成员真实姓名 / 显示名称
            <input
              className="mt-2 block w-full rounded-xl border border-slate-300 px-3.5 py-3 text-slate-950 outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-100 disabled:bg-slate-50 disabled:text-slate-400"
              disabled={!canSave}
              onChange={(e) => setDisplayName(e.target.value)}
              required
              value={displayName}
            />
          </label>
          <p className="mt-1 text-xs text-slate-500">用于在协作项目与团队日志中展示该成员。</p>
        </div>

        <div>
          <div className="flex items-center gap-2">
            <label className="block text-sm font-medium text-slate-900">
              配置成员团队角色与操作权限
            </label>
            {isRoleReadonly ? (
              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">
                🔒 超级管理员权限固定
              </span>
            ) : null}
          </div>
          <div className="mt-3 space-y-3">
            {availableRoles.map((role) => {
              const checked = roleCodes.includes(role.code);
              return (
                <label key={role.code} className={`flex items-start gap-3 rounded-xl border p-3.5 transition ${isRoleReadonly ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'} ${checked ? 'border-cyan-400 bg-cyan-50/60' : 'border-slate-200 bg-white hover:bg-slate-50'}`}>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={isRoleReadonly}
                    onChange={() => toggleRole(role.code)}
                    className="mt-1 size-4 rounded text-cyan-600 focus:ring-cyan-500 disabled:opacity-50"
                  />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{role.label}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{role.desc}</p>
                  </div>
                </label>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {isRoleReadonly ? '超级管理员角色与权限已锁定，无法修改。' : '保存后将即时更新该成员在团队中的操作权限。'}
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-900">
            成员职务与履约分工说明
            <input
              className="mt-2 block w-full rounded-xl border border-slate-300 px-3.5 py-3 text-slate-950 outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-100 disabled:bg-slate-50 disabled:text-slate-400"
              disabled={!canSave}
              onChange={(e) => setDepartmentNote(e.target.value)}
              placeholder="如：团队主管、达人洽谈、商业报价审查"
              value={departmentNote}
            />
          </label>
          <p className="mt-1 text-xs text-slate-500">职务与履约分工由超级管理员在权限编辑中统一配置。</p>
        </div>

        <div className="rounded-xl border border-cyan-100 bg-cyan-50/50 p-4 text-xs leading-6 text-cyan-900">
          <div className="font-semibold">权限与团队规则说明：</div>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-600">
            <li><strong>超级管理员权限固定</strong>：超级管理员固定具备最高权限，无需也无法对自身进行权限编辑。</li>
            <li><strong>权限编辑范围</strong>：仅超级管理员可编辑其他成员的角色、权限、职务与履约分工。</li>
            <li><strong>版本防冲突保护</strong>：当前版本 v{settings.version}，具备多端协同防冲突机制。</li>
            <li><strong>重复提交保护</strong>：具备防多次重复点击或网络重传保护。</li>
            <li><strong>安全审计日志</strong>：团队所有权限与身份变更均留存完整安全审计记录。</li>
          </ul>
        </div>
      </div>
    </form>
  );
}

function editorConfig(moduleName: string): { description: string; metadataLabel: string; titleLabel: string } {
  if (moduleName === '推广' || moduleName === '任务广场' || moduleName === '商业项目') {
    return { description: '调整展示名称和需求摘要，用于跟进推广配置与状态变化。', titleLabel: '推广 / 任务名称', metadataLabel: '预算、名额和需求摘要' };
  }
  if (moduleName === '达人' || moduleName === '工作室设置' || moduleName === '组织设置') {
    return { description: '维护组织、达人关系或工作室资料的展示信息。', titleLabel: '名称', metadataLabel: '身份、权限与资料摘要' };
  }
  if (moduleName === '合作' || moduleName === '我的合作' || moduleName === '达人合作' || moduleName === '内容与审核') {
    return { description: '维护合作或内容记录的展示摘要；审核状态必须通过明确业务动作推进。', titleLabel: '合作 / 内容标题', metadataLabel: '报价、截止时间和审核说明' };
  }
  return { description: '维护当前记录的展示信息。', titleLabel: '记录标题', metadataLabel: '关键展示信息' };
}

export const ROLE_PERMISSIONS_MAP: Record<string, { title: string; desc: string; permissions: string[] }> = {
  'MCN 超级管理员': {
    title: 'MCN 超级管理员',
    desc: '拥有服务商全方位的管理权限，包含成员账号管理与资金审批。',
    permissions: [
      '组织成员与团队角色分配',
      '达人关系管理与合约签署',
      '商业项目全流程推进',
      '收益划转与资金结算查看',
    ],
  },
  '达人经纪专员': {
    title: '达人经纪专员',
    desc: '负责私有达人名册维护、招募邀约与履约跟进。',
    permissions: [
      '达人名册与合作打标评估',
      '商业项目达人邀约与匹配',
      '合作内容提交与版本跟进',
    ],
  },
  '财务结算专员': {
    title: '财务结算专员',
    desc: '负责收益分佣核对、资金托管确认与发票结算。',
    permissions: [
      '服务商收益与账单核对',
      '结算划转与到账确认',
      '退款与争议款项跟踪',
    ],
  },
  '普通成员': {
    title: '普通成员',
    desc: '具备只读查看权限，可跟进项目进度与基本通知。',
    permissions: [
      '组织工作台项目只读浏览',
      '基础消息通知查阅',
    ],
  },
};

function RoleTagWithTooltip({ label }: { label: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const info = ROLE_PERMISSIONS_MAP[label] ?? {
    title: label,
    desc: '具备对应的业务管理与履约权限。',
    permissions: ['标准业务操作权限'],
  };

  return (
    <div className="relative inline-block">
      <button
        className="inline-flex items-center gap-1 rounded-full bg-cyan-50 px-2.5 py-0.5 text-xs font-semibold text-cyan-800 ring-1 ring-cyan-200 transition hover:bg-cyan-100 hover:shadow-sm"
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen((prev) => !prev);
        }}
        title="点击查看权限详情"
        type="button"
      >
        <span>{label}</span>
        <span className="grid size-3.5 place-items-center rounded-full bg-cyan-200 text-[10px] font-bold text-cyan-900">?</span>
      </button>

      {isOpen ? (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
          <div className="absolute left-0 bottom-full z-50 mb-2 w-72 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl text-left text-xs leading-5 text-slate-800">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span className="font-bold text-slate-950">{info.title}</span>
              <span className="rounded-full bg-cyan-50 px-2 py-0.5 text-[10px] font-medium text-cyan-700">权限明细</span>
            </div>
            <p className="mt-2 text-slate-600">{info.desc}</p>
            <div className="mt-2.5 border-t border-slate-100 pt-2">
              <p className="font-semibold text-slate-900">核心业务权限：</p>
              <ul className="mt-1 space-y-1 text-slate-700">
                {info.permissions.map((perm) => (
                  <li className="flex items-start gap-1.5" key={perm}>
                    <span className="font-bold text-cyan-600">•</span>
                    <span>{perm}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}

function detailSections(portal: Portal, moduleName: string, row: DemoWorkspaceRow): Array<{ title: string; items: Array<{ label: string; value: string }> }> {
  const participant = portal === 'merchant' ? '商家：星河品牌' : portal === 'creator' ? '达人：林一内容工作室' : '服务商：星芒文化传媒（MCN）';
  const commercialItems = row.metadata.filter((item) => item.includes('¥') || item.includes('佣金') || item.includes('服务费'));
  const deadline = row.metadata.find((item) => item.includes('截止') || item.includes('明天')) ?? '按当前合作节点推进';

  if (moduleName === '组织设置') {
    return [
      {
        title: '成员概览与权限',
        items: [
          { label: '成员姓名', value: row.title },
          { label: '所属服务商', value: '星芒文化传媒（MCN）' },
          { label: '账号状态', value: statusPresentation[row.status].title },
        ],
      },
      {
        title: '成员角色与履约分工',
        items: row.metadata.map((item) => {
          const [lbl, ...valParts] = item.split('：');
          return {
            label: valParts.length > 0 ? lbl : '详细信息',
            value: valParts.length > 0 ? valParts.join('：') : item,
          };
        }),
      },
      {
        title: '处理说明',
        items: [
          { label: '下一步', value: row.actionLabel },
          { label: '规则与保障', value: '包含团队角色权限、安全防护与审计记录。' },
        ],
      },
    ];
  }

  if (moduleName === '工作室设置') {
    return [
      {
        title: '工作室/机构全况',
        items: [
          { label: '机构全称', value: row.title },
          { label: '认证状态', value: statusPresentation[row.status].title },
        ],
      },
      {
        title: '联系住址与结算资料',
        items: row.metadata.map((item) => {
          const [lbl, ...valParts] = item.split('：');
          return {
            label: valParts.length > 0 ? lbl : '详细资料',
            value: valParts.length > 0 ? valParts.join('：') : item,
          };
        }),
      },
      {
        title: '处理说明',
        items: [
          { label: '下一步', value: row.actionLabel },
          { label: '规则与保障', value: '包含联系住址加密存储与到账划转防护。' },
        ],
      },
    ];
  }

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
        { label: '规则与保障', value: '包含合作条款、履约进展与结算记录防护。' },
      ],
    },
  ];
}

export interface StudioProfileSettings {
  id: string;
  studioName: string;
  contactPerson: string;
  contactPhone: string;
  contactEmail: string;
  contactAddress: string;
  bankAccountName: string;
  bankAccountNumber: string;
  bankName: string;
  profileSummary: string;
  version: number;
}

function StudioProfileEditor({
  content,
  onCancel,
  onSave,
  row,
  settings,
}: {
  content: PortalContent;
  onCancel: () => void;
  onSave: (rowId: string, updatedSettings: StudioProfileSettings) => void;
  row: DemoWorkspaceRow;
  settings: StudioProfileSettings;
}) {
  const [studioName, setStudioName] = useState(settings.studioName);
  const [contactPerson, setContactPerson] = useState(settings.contactPerson);
  const [contactPhone, setContactPhone] = useState(settings.contactPhone);
  const [contactEmail, setContactEmail] = useState(settings.contactEmail);
  const [contactAddress, setContactAddress] = useState(settings.contactAddress);
  const [bankName, setBankName] = useState(settings.bankName);
  const [bankAccountNumber, setBankAccountNumber] = useState(settings.bankAccountNumber);
  const [profileSummary, setProfileSummary] = useState(settings.profileSummary);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSave(row.id, {
          ...settings,
          studioName: studioName.trim() || settings.studioName,
          contactPerson: contactPerson.trim() || settings.contactPerson,
          contactPhone: contactPhone.trim() || settings.contactPhone,
          contactEmail: contactEmail.trim() || settings.contactEmail,
          contactAddress: contactAddress.trim() || settings.contactAddress,
          bankName: bankName.trim() || settings.bankName,
          bankAccountNumber: bankAccountNumber.trim() || settings.bankAccountNumber,
          profileSummary: profileSummary.trim() || settings.profileSummary,
        });
      }}
    >
      <div className="flex flex-wrap items-center gap-3 text-sm text-slate-500">
        <button className="font-semibold text-slate-800 hover:underline" onClick={onCancel} type="button">← 取消编辑</button>
        <span>/</span>
        <span>编辑资料与联系住址</span>
      </div>

      <div className="mt-6 flex flex-col justify-between gap-4 border-b border-slate-200 pb-7 sm:flex-row sm:items-start">
        <div>
          <div className="flex items-center gap-2">
            <p className="text-sm font-semibold text-rose-600">{content.eyebrow}</p>
            <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-800">
              🛡️ 已验证安全保护
            </span>
          </div>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">编辑资料与住址信息</h1>
          <p className="mt-3 max-w-2xl leading-7 text-slate-600">
            修改联系住址、收货地址与结算账户，保存后将即时生效并用于后续合作样品寄送与到账划转。
          </p>
        </div>
        <div className="flex gap-2">
          <button className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800" onClick={onCancel} type="button">取消</button>
          <button className={`rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-sm ${content.accent}`} type="submit">保存修改</button>
        </div>
      </div>

      <div className="mt-7 max-w-3xl space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div>
          <label className="block text-sm font-medium text-slate-900">
            工作室 / 机构全称
            <input
              className="mt-2 block w-full rounded-xl border border-slate-300 px-3.5 py-3 text-slate-950 outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-100"
              onChange={(e) => setStudioName(e.target.value)}
              required
              value={studioName}
            />
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium text-slate-900">
            主要联系人姓名
            <input
              className="mt-2 block w-full rounded-xl border border-slate-300 px-3.5 py-3 text-slate-950 outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-100"
              onChange={(e) => setContactPerson(e.target.value)}
              required
              value={contactPerson}
            />
          </label>

          <label className="block text-sm font-medium text-slate-900">
            联系电话
            <input
              className="mt-2 block w-full rounded-xl border border-slate-300 px-3.5 py-3 text-slate-950 outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-100"
              onChange={(e) => setContactPhone(e.target.value)}
              required
              value={contactPhone}
            />
          </label>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-900">
            电子邮箱
            <input
              className="mt-2 block w-full rounded-xl border border-slate-300 px-3.5 py-3 text-slate-950 outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-100"
              onChange={(e) => setContactEmail(e.target.value)}
              type="email"
              required
              value={contactEmail}
            />
          </label>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-900">
            详细联系住址 / 样品寄送与履约办公地址
            <textarea
              className="mt-2 block min-h-24 w-full rounded-xl border border-slate-300 px-3.5 py-3 text-slate-950 outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-100"
              onChange={(e) => setContactAddress(e.target.value)}
              placeholder="请输入省、市、区、街道及门牌号详细住址"
              required
              rows={3}
              value={contactAddress}
            />
          </label>
          <p className="mt-1.5 text-xs text-slate-500">用于商家寄送试用样品及法律与商业书面文件投递。</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium text-slate-900">
            结算开户银行
            <input
              className="mt-2 block w-full rounded-xl border border-slate-300 px-3.5 py-3 text-slate-950 outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-100"
              onChange={(e) => setBankName(e.target.value)}
              value={bankName}
            />
          </label>

          <label className="block text-sm font-medium text-slate-900">
            结算银行账号
            <input
              className="mt-2 block w-full rounded-xl border border-slate-300 px-3.5 py-3 text-slate-950 outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-100"
              onChange={(e) => setBankAccountNumber(e.target.value)}
              value={bankAccountNumber}
            />
          </label>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-900">
            工作室定位与简介
            <textarea
              className="mt-2 block min-h-20 w-full rounded-xl border border-slate-300 px-3.5 py-3 text-slate-950 outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-100"
              onChange={(e) => setProfileSummary(e.target.value)}
              rows={2}
              value={profileSummary}
            />
          </label>
        </div>

        <div className="rounded-xl border border-rose-100 bg-rose-50/50 p-4 text-xs leading-6 text-rose-900">
          <div className="font-semibold">住址与资料安全说明：</div>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-600">
            <li><strong>脱敏加密存储</strong>：敏感联系住址与结算账号均加密存储防护。</li>
            <li><strong>版本状态跟踪</strong>：当前资料版本 v{settings.version}，任何更新均自动版本记录。</li>
          </ul>
        </div>
      </div>
    </form>
  );
}
