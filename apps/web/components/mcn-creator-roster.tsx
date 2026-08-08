'use client';

import { useState, type FormEvent, type ReactElement, type ReactNode } from 'react';

type AssessmentTag = 'PREFERRED' | 'CAUTION' | 'NOT_RECOMMENDED';
type Assessment = { id: string; tag: AssessmentTag; reason: string; createdAt: string };
type CreatorRecord = { id: string; displayName: string; registered: boolean; contactReference: string; profileNote: string; status: 'ACTIVE' | 'ARCHIVED'; assessments: Assessment[] };

const tagPresentation: Record<AssessmentTag, { label: string; className: string }> = {
  PREFERRED: { label: '优先合作', className: 'bg-emerald-50 text-emerald-700' },
  CAUTION: { label: '谨慎合作', className: 'bg-amber-50 text-amber-700' },
  NOT_RECOMMENDED: { label: '暂不推荐', className: 'bg-rose-50 text-rose-700' },
};

export const initialRecords: CreatorRecord[] = [
  // --- 1. 已合作 / 已注册活跃达人 ---
  { id: 'mcn-creator-1', displayName: '林一内容工作室', registered: true, contactReference: '平台已注册', profileNote: '穿搭 / 生活方式（签约达人，历史合作 12 单）', status: 'ACTIVE', assessments: [{ id: 'assessment-1', tag: 'PREFERRED', reason: '近三次合作均按时交付，审核返工少。', createdAt: '今天 09:30' }] },
  { id: 'mcn-creator-2', displayName: '余小满工作室', registered: true, contactReference: '平台已注册', profileNote: '通勤穿搭短视频（非独家，历史合作 5 单）', status: 'ACTIVE', assessments: [{ id: 'assessment-2', tag: 'CAUTION', reason: '需在报价阶段预留较充足的拍摄档期。', createdAt: '昨天 15:20' }] },

  // --- 2. 未合作 - 平台已注册新达人 (待评估 / 新接入) ---
  { id: 'mcn-creator-uncollab-1', displayName: '夏夏的美食日记', registered: true, contactReference: '平台已注册', profileNote: '美食烘焙与咖啡探店（粉丝 35w，未产生合作，意向高）', status: 'ACTIVE', assessments: [] },
  { id: 'mcn-creator-uncollab-2', displayName: '木木护肤实验室', registered: true, contactReference: '平台已注册', profileNote: '美妆护肤成分党（未合作新达人，试拍质感好）', status: 'ACTIVE', assessments: [{ id: 'assessment-uncollab-1', tag: 'PREFERRED', reason: '成分拆解专业度高，样片表现极佳，建议列入首选邀约名册。', createdAt: '今天 10:40' }] },
  { id: 'mcn-creator-uncollab-3', displayName: '喵小萌宠记', registered: true, contactReference: '平台已注册', profileNote: '猫咪养护与宠物用品评测（未合作达人）', status: 'ACTIVE', assessments: [] },
  { id: 'mcn-creator-uncollab-4', displayName: '潮流玩家阿卡', registered: true, contactReference: '平台已注册', profileNote: '潮玩桌游与3C数码（未合作达人，报价偏高）', status: 'ACTIVE', assessments: [{ id: 'assessment-uncollab-2', tag: 'CAUTION', reason: '受众年轻度极高但报价偏贵，需在大促节点争取活动打包价。', createdAt: '昨天 14:00' }] },
  { id: 'mcn-creator-uncollab-5', displayName: '探店小黑', registered: true, contactReference: '平台已注册', profileNote: '本地吃喝玩乐（未合作达人）', status: 'ACTIVE', assessments: [{ id: 'assessment-uncollab-3', tag: 'NOT_RECOMMENDED', reason: '近期互动数据波动较大，受众地域覆盖与现有商家诉求匹配度低。', createdAt: '7 月 29 日' }] },

  // --- 3. 未合作 - 外部私有档案达人 (尚未注册平台) ---
  { id: 'mcn-creator-external-1', displayName: '阿梨探店', registered: false, contactReference: '微信：ali-life', profileNote: '本地生活内容，服务商自行录入，尚未注册平台，意向对接中。', status: 'ACTIVE', assessments: [] },
  { id: 'mcn-creator-external-2', displayName: '野马摄影工作室', registered: false, contactReference: '微信：yema_photo', profileNote: '露营/户外摄影风，商务沟通中，尚无历史合作。', status: 'ACTIVE', assessments: [{ id: 'assessment-ext-1', tag: 'PREFERRED', reason: '户外视觉质感极其突出，非常契合冲锋衣与露营电源类目需求。', createdAt: '今天 11:15' }] },
  { id: 'mcn-creator-external-3', displayName: '大厨老张', registered: false, contactReference: '电话：138****5678', profileNote: '传统菜系烹饪教学，未合作外部达人。', status: 'ACTIVE', assessments: [{ id: 'assessment-ext-2', tag: 'CAUTION', reason: '拍摄品质尚可但沟通回复较慢，合作时建议明确约定交稿时间。', createdAt: '昨天 16:30' }] },
  { id: 'mcn-creator-external-4', displayName: '美妆小仙女莉莉', registered: false, contactReference: '商务邮箱：lily@beauty.test', profileNote: '美妆红人，外部录入未合作档案。', status: 'ACTIVE', assessments: [{ id: 'assessment-ext-3', tag: 'NOT_RECOMMENDED', reason: '商务沟通意向较低，排期难协调，暂不跟进。', createdAt: '7 月 25 日' }] },

  // --- 4. 已归档达人 ---
  { id: 'mcn-creator-archived-1', displayName: '沐沐创作社', registered: true, contactReference: '平台已注册', profileNote: '历史合作达人，现已解约归档。', status: 'ARCHIVED', assessments: [{ id: 'assessment-arc-1', tag: 'NOT_RECOMMENDED', reason: '签约合同到期未续约，归档处理。', createdAt: '7 月 20 日' }] },
  { id: 'mcn-creator-archived-2', displayName: '老王侃数码', registered: false, contactReference: '微信：laowang_tech', profileNote: '外部录入，账号已停止更新。', status: 'ARCHIVED', assessments: [] },
];

export function getPendingCreatorRecordsCount(records: CreatorRecord[] = initialRecords): number {
  return records.filter((record) => record.status === 'ACTIVE' && (!record.assessments[0] || record.assessments[0].tag !== 'PREFERRED')).length;
}

export function McnCreatorRoster({ initialView = 'all' }: { initialView?: 'all' | 'pending' }): ReactElement {
  const [records, setRecords] = useState<CreatorRecord[]>(initialRecords);
  const [view, setView] = useState<'all' | 'pending'>(initialView);
  const [isAdding, setIsAdding] = useState(false);
  const [assessmentTarget, setAssessmentTarget] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  const [editingTarget, setEditingTarget] = useState<string | null>(null);

  function addRecord(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const form = new FormData(event.currentTarget); const name = String(form.get('displayName') ?? '').trim();
    if (!name) { setNotice('请填写达人名称。'); return; }
    setRecords(current => [{ id: `external-${Date.now()}`, displayName: name, registered: false, contactReference: String(form.get('contactReference') ?? '').trim() || '未填写', profileNote: String(form.get('profileNote') ?? '').trim() || '服务商自行维护的外部达人。', status: 'ACTIVE', assessments: [] }, ...current]);
    setIsAdding(false); setNotice(`已录入「${name}」；该档案不会创建平台账号。`);
  }

  function addAssessment(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault(); if (!assessmentTarget) return;
    const form = new FormData(event.currentTarget); const tag = String(form.get('tag')) as AssessmentTag; const reason = String(form.get('reason') ?? '').trim();
    if (!reason) { setNotice('打标必须填写理由。'); return; }
    setRecords(current => current.map(record => record.id !== assessmentTarget ? record : { ...record, assessments: [{ id: `assessment-${Date.now()}`, tag, reason, createdAt: '刚刚' }, ...record.assessments] }));
    setAssessmentTarget(null); setNotice('已追加服务商内部评估；历史评估不会被改写。');
  }

  function updateRecordContact(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!editingTarget) return;
    const form = new FormData(event.currentTarget);
    const contactReference = String(form.get('contactReference') ?? '').trim();
    const profileNote = String(form.get('profileNote') ?? '').trim();
    const targetRecord = records.find((r) => r.id === editingTarget);
    setRecords((current) =>
      current.map((record) =>
        record.id !== editingTarget
          ? record
          : {
              ...record,
              contactReference: contactReference || record.contactReference,
              profileNote: profileNote || record.profileNote,
            },
      ),
    );
    setEditingTarget(null);
    setNotice(`已更新「${targetRecord?.displayName ?? '达人'}」的联系住址与档案备注。`);
  }

  return <section className="mx-auto max-w-6xl px-6 py-8 text-slate-900">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div><p className="text-sm font-semibold text-cyan-700">服务商 / 达人档案</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">达人维护</h1><p className="mt-3 max-w-3xl leading-7 text-slate-600">维护已合作达人和服务商自行录入的外部达人。标签只供当前服务商筛选；每次打标必须保留理由。</p></div>
      <button className="rounded-xl bg-cyan-600 px-4 py-2.5 text-sm font-semibold text-white" onClick={() => setIsAdding(true)} type="button">录入外部达人</button>
    </div>
    {notice ? <p className="mt-5 rounded-xl bg-cyan-50 px-4 py-3 text-sm text-cyan-900">{notice}</p> : null}
    <div className="mt-6 flex flex-wrap gap-2" aria-label="达人事项筛选"><button className={`rounded-full px-3 py-1.5 text-sm font-semibold ${view === 'all' ? 'bg-cyan-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'}`} onClick={() => setView('all')} type="button">全部达人</button><button className={`rounded-full px-3 py-1.5 text-sm font-semibold ${view === 'pending' ? 'bg-cyan-600 text-white' : 'bg-amber-50 text-amber-700'}`} onClick={() => setView('pending')} type="button">待处理事项</button></div>
    <p className="mt-3 text-sm text-slate-500">{view === 'pending' ? '显示尚未补充评估或最新评估为“谨慎合作 / 暂不推荐”的活跃达人。' : '显示全部服务商私有达人档案。'}</p>
    <div className="mt-4 grid gap-4 lg:grid-cols-2">
      {records.filter((record) => view === 'all' || (record.status === 'ACTIVE' && (!record.assessments[0] || record.assessments[0].tag !== 'PREFERRED'))).map(record => { const latest = record.assessments[0]; return <article className="flex flex-col justify-start items-start w-full rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" key={record.id}>
        <div className="flex items-start justify-between gap-3"><div><h2 className="font-semibold">{record.displayName}</h2><p className="mt-1 text-sm text-slate-500">{record.registered ? '已注册平台达人' : '外部达人 · 服务商私有档案'}</p></div><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${record.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{record.status === 'ACTIVE' ? '可维护' : '已归档'}</span></div>
        <dl className="mt-4 grid gap-2 text-sm"><div><dt className="inline text-slate-500">联系参考：</dt><dd className="inline">{record.contactReference}</dd></div><div><dt className="inline text-slate-500">档案备注：</dt><dd className="inline">{record.profileNote}</dd></div></dl>
        <div className="mt-4 rounded-xl bg-slate-50 p-3"><p className="text-xs font-semibold text-slate-500">最新合作评估</p>{latest ? <><span className={`mt-2 inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${tagPresentation[latest.tag].className}`}>{tagPresentation[latest.tag].label}</span><p className="mt-2 text-sm leading-6 text-slate-700">{latest.reason}</p><p className="mt-1 text-xs text-slate-500">{latest.createdAt}</p></> : <p className="mt-2 text-sm text-slate-500">尚未评估</p>}</div>
        <div className="mt-4 flex gap-2">
          <button className="rounded-lg border border-cyan-200 px-3 py-2 text-sm font-semibold text-cyan-700" disabled={record.status !== 'ACTIVE'} onClick={() => setAssessmentTarget(record.id)} type="button">追加评估</button>
          <button className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50" disabled={record.status !== 'ACTIVE'} onClick={() => setEditingTarget(record.id)} type="button">修改住址/资料</button>
        </div>
      </article>; })}
    </div>
    {isAdding ? <Dialog title="录入外部达人" onClose={() => setIsAdding(false)}><form className="space-y-4" onSubmit={addRecord}><Field label="达人名称"><input autoFocus className={inputClass} name="displayName" required /></Field><Field label="联系住址与联系方式（仅服务商内部）"><input className={inputClass} name="contactReference" placeholder="例如微信号、联系电话或样品寄送住址" required /></Field><Field label="档案备注"><textarea className={inputClass} name="profileNote" rows={3} /></Field><p className="text-xs leading-5 text-slate-500">录入后将自动入库保存。</p><DialogActions onCancel={() => setIsAdding(false)} /></form></Dialog> : null}
    {editingTarget ? <Dialog title="修改联系住址与档案资料" onClose={() => setEditingTarget(null)}>{(() => { const rec = records.find(r => r.id === editingTarget); if (!rec) return null; return <form className="space-y-4" onSubmit={updateRecordContact}><Field label="达人名称"><input className={`${inputClass} bg-slate-100`} defaultValue={rec.displayName} readOnly /></Field><Field label="联系住址与联系方式"><input className={inputClass} defaultValue={rec.contactReference} name="contactReference" placeholder="例如微信号、联系电话或样品寄送住址" required /></Field><Field label="档案备注"><textarea className={inputClass} defaultValue={rec.profileNote} name="profileNote" rows={3} /></Field><DialogActions onCancel={() => setEditingTarget(null)} /></form>; })()}</Dialog> : null}
    {assessmentTarget ? <Dialog title="追加合作评估" onClose={() => setAssessmentTarget(null)}><form className="space-y-4" onSubmit={addAssessment}><Field label="人工标签"><select className={inputClass} defaultValue="PREFERRED" name="tag"><option value="PREFERRED">优先合作</option><option value="CAUTION">谨慎合作</option><option value="NOT_RECOMMENDED">暂不推荐</option></select></Field><Field label="打标理由"><textarea autoFocus className={inputClass} name="reason" required rows={4} placeholder="例如：近三次按时交付，审核返工少。" /></Field><p className="text-xs leading-5 text-slate-500">提交后记录历史评估。</p><DialogActions onCancel={() => setAssessmentTarget(null)} /></form></Dialog> : null}
  </section>;
}

const inputClass = 'mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-cyan-600';
function Field({ label, children }: { label: string; children: ReactNode }): ReactElement { return <label className="block text-sm font-medium text-slate-800">{label}{children}</label>; }
function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }): ReactElement { return <div aria-modal="true" className="fixed inset-0 z-50 grid place-items-center bg-slate-950/35 p-5" role="dialog"><section className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl"><div className="mb-5 flex items-center justify-between"><h2 className="text-xl font-semibold">{title}</h2><button aria-label="关闭" className="text-slate-500" onClick={onClose} type="button">×</button></div>{children}</section></div>; }
function DialogActions({ onCancel }: { onCancel: () => void }): ReactElement { return <div className="flex justify-end gap-3"><button className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600" onClick={onCancel} type="button">取消</button><button className="rounded-lg bg-cyan-600 px-3 py-2 text-sm font-semibold text-white" type="submit">保存</button></div>; }
