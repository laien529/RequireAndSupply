'use client';

import { useMemo, useState, type ReactElement, type ReactNode } from 'react';

import { platformCreators, statusPresentation, type DemoStatus } from '../lib/demo-workspace';

type ProjectSource = 'ASSOCIATED' | 'MERCHANT_OPEN';
type ProjectApplicationStatus = 'AVAILABLE' | 'PENDING_REVIEW' | 'REJECTED';
type AssociatedProjectProgressFilter =
  | 'ALL'
  | 'PENDING_ACTIONS'
  | 'EXECUTING'
  | 'READY_FOR_MERCHANT_ACCEPTANCE'
  | 'ACCEPTANCE_PENDING'
  | 'SETTLEMENT';
type ProjectAttachment = {
  id: string;
  name: string;
  size: string;
  type: 'PDF' | 'DOCX' | 'ZIP' | 'IMAGE' | 'EXCEL';
  uploadedAt: string;
  description?: string;
};
export type CreatorTaskStage =
  | 'INVITATION_DRAFT'
  | 'PENDING_CONFIRMATION'
  | 'IN_PROGRESS'
  | 'CONTENT_REVIEW'
  | 'REVISION_REQUIRED'
  | 'QUALITY_APPROVED';
type CreatorSocialAccount = {
  platform: string;
  handle: string;
  homepageUrl: string;
  followerSummary: string;
};
type CreatorWorkAttachment = {
  id: string;
  name: string;
  type: 'PDF' | 'DOCX' | 'VIDEO' | 'IMAGE';
  size: string;
};
type CreatorWork = {
  submittedAt: string;
  summary: string;
  urls: Array<{ label: string; url: string }>;
  attachments: CreatorWorkAttachment[];
};
type CreatorCandidate = {
  id: string;
  displayName: string;
  avatarUrl?: string;
  profile: string;
  platforms: string[];
  followerSummary: string;
  source: 'REGISTERED' | 'SELF_MANAGED';
  collaborationAssessment: 'PRIORITY' | 'CAUTIOUS' | 'NOT_RECOMMENDED';
  assessmentReason: string;
};
export type CreatorTask = {
  id: string;
  displayName: string;
  avatarUrl?: string;
  profileNote?: string;
  socialAccounts?: CreatorSocialAccount[];
  work?: CreatorWork;
  platform: string;
  cooperationSource?: 'REGISTERED' | 'SELF_MANAGED';
  deliverable: string;
  dueAt: string;
  stage: CreatorTaskStage;
  issueCount?: number;
};
export type ProjectExecution = {
  targetCreatorCount: number;
  projectGoal: string;
  creatorTasks: CreatorTask[];
};

type Project = {
  id: string;
  title: string;
  source: ProjectSource;
  status: DemoStatus;
  merchant: string;
  merchantAvailability?: 'RECRUITING' | 'IN_PROGRESS';
  applicationStatus?: ProjectApplicationStatus;
  rejectionReason?: string;
  merchantContact?: string;
  attachments?: ProjectAttachment[];
  execution?: ProjectExecution;
  metadata: string[];
  updatedAt: string;
};

const sourcePresentation: Record<
  ProjectSource,
  { label: string; className: string }
> = {
  ASSOCIATED: {
    label: '已关联',
    className: 'bg-cyan-50 text-cyan-700',
  },
  MERCHANT_OPEN: {
    label: '商家公开',
    className: 'bg-violet-50 text-violet-700',
  },
};
const applicationPresentation: Record<
  ProjectApplicationStatus,
  { label: string; className: string }
> = {
  AVAILABLE: { label: '可提交合作申请', className: 'bg-emerald-50 text-emerald-700' },
  PENDING_REVIEW: { label: '已申请待审核', className: 'bg-amber-50 text-amber-800' },
  REJECTED: { label: '审核不通过', className: 'bg-rose-50 text-rose-700' },
};
const associatedProjectProgressPresentation: Record<
  Exclude<AssociatedProjectProgressFilter, 'ALL'>,
  { label: string; className: string }
> = {
  PENDING_ACTIONS: { label: '待处理事项', className: 'bg-amber-50 text-amber-800' },
  EXECUTING: { label: '项目执行中', className: 'bg-cyan-50 text-cyan-700' },
  READY_FOR_MERCHANT_ACCEPTANCE: {
    label: '待提交商家验收',
    className: 'bg-violet-50 text-violet-700',
  },
  ACCEPTANCE_PENDING: { label: '商家验收中', className: 'bg-orange-50 text-orange-700' },
  SETTLEMENT: { label: '收益结算', className: 'bg-indigo-50 text-indigo-700' },
};
const pendingActionProjectStatuses: DemoStatus[] = [
  'PENDING_CONFIRMATION',
  'READY_FOR_MERCHANT_ACCEPTANCE',
  'ACCEPTANCE_PENDING',
];
const creatorCandidateSourcePresentation: Record<CreatorCandidate['source'], string> = {
  REGISTERED: '达人广场已注册',
  SELF_MANAGED: '服务商自建',
};
const creatorAssessmentPresentation: Record<
  CreatorCandidate['collaborationAssessment'],
  { label: string; className: string }
> = {
  PRIORITY: { label: '优先合作', className: 'bg-emerald-50 text-emerald-700' },
  CAUTIOUS: { label: '谨慎合作', className: 'bg-amber-50 text-amber-800' },
  NOT_RECOMMENDED: { label: '暂不推荐', className: 'bg-rose-50 text-rose-700' },
};
const creatorCandidates: CreatorCandidate[] = [
  ...platformCreators
    .filter((creator) => creator.lifecycle === 'ACTIVE')
    .map((creator, index) => ({
      id: creator.id,
      displayName: creator.displayName,
      avatarUrl: `https://i.pravatar.cc/96?img=${index + 10}`,
      profile: creator.profile,
      platforms: creator.platforms,
      followerSummary: creator.followerCountLabel,
      source: 'REGISTERED' as const,
      collaborationAssessment:
        index % 3 === 0
          ? ('PRIORITY' as const)
          : index % 3 === 1
            ? ('CAUTIOUS' as const)
            : ('NOT_RECOMMENDED' as const),
      assessmentReason:
        index % 3 === 0
          ? '近期合作交付稳定，内容质量与沟通响应均符合预期。'
          : index % 3 === 1
            ? '内容方向匹配，但需在排期和修改响应上加强跟进。'
            : '近次合作延期且修改响应不稳定，暂不建议安排新项目。',
    })),
  {
    id: 'self-creator-yema',
    displayName: '野马摄影工作室',
    avatarUrl: 'https://i.pravatar.cc/96?img=11',
    profile: '服务商自建档案，露营 / 户外摄影内容。',
    platforms: ['小红书', '抖音'],
    followerSummary: '服务商维护',
    source: 'SELF_MANAGED',
    collaborationAssessment: 'PRIORITY',
    assessmentReason: '多次户外项目按期交付，拍摄风格与客户需求匹配。',
  },
  {
    id: 'self-creator-qinghe',
    displayName: '青禾生活志',
    avatarUrl: 'https://i.pravatar.cc/96?img=12',
    profile: '服务商自建档案，家居生活和通勤穿搭方向。',
    platforms: ['小红书'],
    followerSummary: '服务商维护',
    source: 'SELF_MANAGED',
    collaborationAssessment: 'CAUTIOUS',
    assessmentReason: '内容品质稳定，但近期档期紧张，需先确认交付时间。',
  },
  {
    id: 'self-creator-anan',
    displayName: '安安的数码角',
    avatarUrl: 'https://i.pravatar.cc/96?img=13',
    profile: '服务商自建档案，数码体验与效率工具内容。',
    platforms: ['抖音', 'B站'],
    followerSummary: '服务商维护',
    source: 'SELF_MANAGED',
    collaborationAssessment: 'NOT_RECOMMENDED',
    assessmentReason: '近一次合作沟通和改稿配合度不足，暂不安排新合作。',
  },
];

const initialProjects: Project[] = [
  // ==================== 1. 已关联商业项目 (ASSOCIATED) ====================
  // --- 1.1 PENDING_PUBLICATION 待发布（内容已审核，等待达人发布） ---
  {
    id: 'mcn-proj-pending-publication-1',
    title: '秋季保湿特润霜新品首发',
    source: 'ASSOCIATED',
    status: 'PENDING_PUBLICATION',
    merchant: '极光美妆',
    metadata: ['角色：达人供应方', '内容审核已通过', '等待达人按发布排期上线'],
    updatedAt: '今天 08:30',
  },
  {
    id: 'mcn-proj-pending-publication-2',
    title: '新式烘焙体验专场招募',
    source: 'ASSOCIATED',
    status: 'PENDING_PUBLICATION',
    merchant: '麦香工坊',
    metadata: ['角色：项目运营方', '内容审核已通过', '等待达人提交发布链接'],
    updatedAt: '昨天 17:15',
  },

  // --- 1.3 招募中（托管是商家侧准入条件，不在服务商端展示） ---
  {
    id: 'mcn-project-1',
    title: '秋日焕新穿搭推广',
    source: 'ASSOCIATED',
    status: 'FUNDED',
    merchant: '星河品牌',
    metadata: ['角色：达人供应方', '供给达人 4 位', '服务费 ¥2,000'],
    updatedAt: '今天 10:20',
    attachments: [
      {
        id: 'att-assoc-1',
        name: '星河品牌秋季新品 Lookbook.pdf',
        size: '12.5 MB',
        type: 'PDF',
        uploadedAt: '今天 08:30',
        description: '主推款大衣与针织衫搭配样式参考图册。',
      },
      {
        id: 'att-assoc-2',
        name: '小红书种草笔记审核与Issue规范.docx',
        size: '890 KB',
        type: 'DOCX',
        uploadedAt: '今天 08:45',
        description: '关于标签、标点及文字审查的规范。',
      },
    ],
    execution: {
      targetCreatorCount: 6,
      projectGoal: '完成 6 位穿搭达人的内容发布并达到商家约定的交付标准。',
      creatorTasks: [
        {
          id: 'creator-lin',
          displayName: '林一',
          avatarUrl: 'https://i.pravatar.cc/96?img=47',
          profileNote: '穿搭 / 生活方式，擅长通勤场景内容。',
          platform: '小红书',
          deliverable: '穿搭图文笔记',
          dueAt: '8 月 8 日',
          stage: 'CONTENT_REVIEW',
          socialAccounts: [
            {
              platform: '小红书',
              handle: '@林一的衣橱',
              homepageUrl: 'https://www.xiaohongshu.com',
              followerSummary: '18.6 万粉丝',
            },
            {
              platform: '抖音',
              handle: '@林一穿搭日记',
              homepageUrl: 'https://www.douyin.com',
              followerSummary: '9.2 万粉丝',
            },
          ],
          work: {
            submittedAt: '今天 09:12',
            summary: '已提交通勤大衣 6 图文笔记与发布预览链接。',
            urls: [
              { label: '小红书作业预览', url: 'https://www.xiaohongshu.com' },
              { label: '视频补充素材', url: 'https://www.douyin.com' },
            ],
            attachments: [
              {
                id: 'lin-work-1',
                name: '林一_秋季通勤大衣图文笔记.pdf',
                type: 'PDF',
                size: '2.4 MB',
              },
              { id: 'lin-work-2', name: '林一_成片图片.zip', type: 'IMAGE', size: '18.2 MB' },
            ],
          },
        },
        {
          id: 'creator-yu',
          displayName: '余小满',
          avatarUrl: 'https://i.pravatar.cc/96?img=32',
          profileNote: '数码 / 开箱视频创作者，短视频节奏感强。',
          platform: '抖音',
          deliverable: '开箱短视频',
          dueAt: '8 月 9 日',
          stage: 'REVISION_REQUIRED',
          issueCount: 2,
          socialAccounts: [
            {
              platform: '抖音',
              handle: '@余小满开箱',
              homepageUrl: 'https://www.douyin.com',
              followerSummary: '25.1 万粉丝',
            },
            {
              platform: 'B站',
              handle: '@余小满实验室',
              homepageUrl: 'https://www.bilibili.com',
              followerSummary: '6.8 万粉丝',
            },
          ],
          work: {
            submittedAt: '昨天 16:30',
            summary: '已提交开箱短视频初稿，商家已创建 2 条结构化修改 Issue。',
            urls: [{ label: '抖音视频初稿', url: 'https://www.douyin.com' }],
            attachments: [
              { id: 'yu-work-1', name: '余小满_开箱视频初稿.mp4', type: 'VIDEO', size: '86.7 MB' },
              { id: 'yu-work-2', name: '余小满_脚本与分镜.docx', type: 'DOCX', size: '720 KB' },
            ],
          },
        },
        {
          id: 'creator-mumu',
          displayName: '沐沐',
          avatarUrl: 'https://i.pravatar.cc/96?img=44',
          profileNote: '美妆 / 质感图文，擅长静物与场景结合。',
          platform: '小红书',
          deliverable: '场景图文笔记',
          dueAt: '8 月 10 日',
          stage: 'IN_PROGRESS',
          socialAccounts: [
            {
              platform: '小红书',
              handle: '@沐沐研究所',
              homepageUrl: 'https://www.xiaohongshu.com',
              followerSummary: '12.4 万粉丝',
            },
          ],
        },
        {
          id: 'creator-xiaxia',
          displayName: '夏夏',
          avatarUrl: 'https://i.pravatar.cc/96?img=5',
          profileNote: '美食 / 穿搭跨类内容创作者，待确认本次合作。',
          platform: '小红书',
          deliverable: '穿搭图文笔记',
          dueAt: '8 月 11 日',
          stage: 'PENDING_CONFIRMATION',
          socialAccounts: [
            {
              platform: '小红书',
              handle: '@夏夏的日常',
              homepageUrl: 'https://www.xiaohongshu.com',
              followerSummary: '8.9 万粉丝',
            },
            {
              platform: '微博',
              handle: '@夏夏的日常',
              homepageUrl: 'https://weibo.com',
              followerSummary: '5.1 万粉丝',
            },
          ],
        },
      ],
    },
  },
  {
    id: 'mcn-proj-funded-2',
    title: '露营便携储能电源体验',
    source: 'ASSOCIATED',
    status: 'FUNDED',
    merchant: '野趣户外',
    metadata: ['角色：项目运营方', '项目预算 ¥35,000', '待确认候选达人'],
    updatedAt: '今天 11:45',
  },
  {
    id: 'mcn-proj-funded-3',
    title: '国潮养生汉方茶饮专场',
    source: 'ASSOCIATED',
    status: 'FUNDED',
    merchant: '本草茶香',
    metadata: ['角色：达人供应方', '项目执行中', '选人名额剩余 3 位'],
    updatedAt: '昨天 18:00',
  },

  // --- 1.4 PENDING_CONFIRMATION 待确认合作 (3组) ---
  {
    id: 'mcn-project-2',
    title: '周末居家好物推广',
    source: 'ASSOCIATED',
    status: 'PENDING_CONFIRMATION',
    merchant: '星河品牌',
    metadata: ['角色：达人供应方', '林一待确认', '佣金规则已冻结'],
    updatedAt: '今天 09:30',
    attachments: [
      {
        id: 'att-assoc-3',
        name: '居家好物需求快照与产品说明书.pdf',
        size: '3.5 MB',
        type: 'PDF',
        uploadedAt: '今天 09:00',
        description: '产品参数及使用场景规范。',
      },
      {
        id: 'att-assoc-4',
        name: '品牌授权书与样品寄送签收单.pdf',
        size: '640 KB',
        type: 'PDF',
        uploadedAt: '今天 09:15',
        description: '版权授权与样品配送轨迹凭证。',
      },
    ],
  },
  {
    id: 'mcn-proj-confirm-2',
    title: '无线降噪耳机体验计划',
    source: 'ASSOCIATED',
    status: 'PENDING_CONFIRMATION',
    merchant: '声浪音频',
    metadata: ['角色：项目运营方', '余小满待确认', '商定服务费 ¥1,500'],
    updatedAt: '今天 10:05',
  },
  {
    id: 'mcn-proj-confirm-3',
    title: '精油修护洗发水评测',
    source: 'ASSOCIATED',
    status: 'PENDING_CONFIRMATION',
    merchant: '植萃尚品',
    metadata: ['角色：达人供应方', '沐沐待确认', '需求快照确认中'],
    updatedAt: '昨天 11:30',
  },

  // --- 1.5 CONTENT_REVIEW 内容待审核 (3组) ---
  {
    id: 'mcn-proj-review-1',
    title: '轻奢真丝睡衣秋季新品',
    source: 'ASSOCIATED',
    status: 'CONTENT_REVIEW',
    merchant: '云帛家居',
    metadata: ['角色：达人供应方', '达人已提交初稿', '待商家 Issue 审核'],
    updatedAt: '今天 09:50',
  },
  {
    id: 'mcn-proj-review-2',
    title: '精酿啤酒清凉夏夜联动',
    source: 'ASSOCIATED',
    status: 'CONTENT_REVIEW',
    merchant: '醉美精酿',
    metadata: ['角色：项目运营方', '视频稿件审核中', '预计 24h 内完成'],
    updatedAt: '今天 11:20',
  },
  {
    id: 'mcn-proj-review-3',
    title: '智能人体工学椅实测',
    source: 'ASSOCIATED',
    status: 'CONTENT_REVIEW',
    merchant: '座舒适',
    metadata: ['角色：达人供应方', '图文初稿提交', '商家审核中'],
    updatedAt: '昨天 15:40',
  },

  // --- 1.6 REVISION_REQUIRED 待修改 (3组) ---
  {
    id: 'mcn-proj-revision-1',
    title: '抗老精华成分深度拆解',
    source: 'ASSOCIATED',
    status: 'REVISION_REQUIRED',
    merchant: '素妍研制',
    metadata: ['角色：达人供应方', '存在 2 条待解决 Issue', '需补充成分对比图'],
    updatedAt: '今天 08:45',
  },
  {
    id: 'mcn-proj-revision-2',
    title: '折叠屏手机长测体验',
    source: 'ASSOCIATED',
    status: 'REVISION_REQUIRED',
    merchant: '未来通讯',
    metadata: ['角色：项目运营方', '视频文字脚本待修正', '商家已下发修订意见'],
    updatedAt: '昨天 16:30',
  },
  {
    id: 'mcn-proj-revision-3',
    title: '轻便婴儿推车出行实测',
    source: 'ASSOCIATED',
    status: 'REVISION_REQUIRED',
    merchant: '宝乐母婴',
    metadata: ['角色：达人供应方', '要求重新拍细节画面', '达人修改中'],
    updatedAt: '7 月 31 日',
  },

  // --- 1.7 PUBLISHED_VERIFIED 发布已验证 (3组) ---
  {
    id: 'mcn-proj-published-1',
    title: '法式复古大衣穿搭笔记',
    source: 'ASSOCIATED',
    status: 'PUBLISHED_VERIFIED',
    merchant: '雅致风尚',
    metadata: ['角色：达人供应方', '小红书链接已验证', '客观事实确认'],
    updatedAt: '7 月 29 日',
  },
  {
    id: 'mcn-proj-published-2',
    title: '网红火锅店双人套餐探店',
    source: 'ASSOCIATED',
    status: 'PUBLISHED_VERIFIED',
    merchant: '蜀香坊',
    metadata: ['角色：项目运营方', '大众点评/抖音已验证', '保留数据凭据'],
    updatedAt: '7 月 28 日',
  },
  {
    id: 'mcn-proj-published-3',
    title: '高速吹风机沙龙级体验',
    source: 'ASSOCIATED',
    status: 'PUBLISHED_VERIFIED',
    merchant: '飓风科技',
    metadata: ['角色：达人供应方', 'B站视频已发布验证', '互动量表现优异'],
    updatedAt: '7 月 27 日',
  },

  // --- 1.8 ACCEPTANCE_PENDING 待验收 (3组) ---
  {
    id: 'mcn-project-3',
    title: '冰感清洁计划',
    source: 'ASSOCIATED',
    status: 'ACCEPTANCE_PENDING',
    merchant: '星河品牌',
    metadata: ['角色：项目运营方', '供给达人 2 位', '发布已验证'],
    updatedAt: '7 月 28 日',
  },
  {
    id: 'mcn-proj-acceptance-2',
    title: '儿童益智积木套装种草',
    source: 'ASSOCIATED',
    status: 'ACCEPTANCE_PENDING',
    merchant: '童趣玩具',
    metadata: ['角色：达人供应方', '等待商家结算验收', '倒计时 1 天'],
    updatedAt: '7 月 30 日',
  },
  {
    id: 'mcn-proj-acceptance-3',
    title: '控油矿物泥膜试用招募',
    source: 'ASSOCIATED',
    status: 'ACCEPTANCE_PENDING',
    merchant: '净透美肤',
    metadata: ['角色：达人供应方', '发布已验证', '商家自动验收倒计时中'],
    updatedAt: '7 月 29 日',
  },

  // --- 1.9 SETTLEMENT_PENDING 待结算 (3组) ---
  {
    id: 'mcn-proj-settlement-1',
    title: '轻便雨雪户外冲锋衣',
    source: 'ASSOCIATED',
    status: 'SETTLEMENT_PENDING',
    merchant: '极峰装备',
    metadata: ['角色：项目运营方', '商家已验收', '等待结算划转'],
    updatedAt: '7 月 26 日',
  },
  {
    id: 'mcn-proj-settlement-2',
    title: '全纯棉防螨凉感被体验',
    source: 'ASSOCIATED',
    status: 'SETTLEMENT_PENDING',
    merchant: '舒眠纺织',
    metadata: ['角色：达人供应方', '验收通过', '结算单生成中'],
    updatedAt: '7 月 25 日',
  },
  {
    id: 'mcn-proj-settlement-3',
    title: '功能性挂耳咖啡系列',
    source: 'ASSOCIATED',
    status: 'SETTLEMENT_PENDING',
    merchant: '慢品烘焙',
    metadata: ['角色：达人供应方', '已满足结账条件', '等待本期统一结算'],
    updatedAt: '7 月 24 日',
  },

  // --- 1.10 SETTLEMENT_PARTIAL 部分结算 (2组) ---
  {
    id: 'mcn-proj-partial-1',
    title: '电动牙刷智能清洁测评',
    source: 'ASSOCIATED',
    status: 'SETTLEMENT_PARTIAL',
    merchant: '净齿科技',
    metadata: ['角色：达人供应方', 'MCN服务费已划转', '达人收益等待重试'],
    updatedAt: '7 月 22 日',
  },
  {
    id: 'mcn-proj-partial-2',
    title: '防晒袖套与遮阳帽组合',
    source: 'ASSOCIATED',
    status: 'SETTLEMENT_PARTIAL',
    merchant: '夏日清凉',
    metadata: ['角色：项目运营方', '部分受益方结算失败', '支持独立发起重试'],
    updatedAt: '7 月 21 日',
  },

  // ==================== 2. 商家公开项目 (MERCHANT_OPEN) ====================
  // --- 2.1 AVAILABLE 可提交合作申请 (6组) ---
  {
    id: 'merchant-open-1',
    title: '新品咖啡豆种草计划',
    source: 'MERCHANT_OPEN',
    status: 'FUNDED',
    merchant: '山野咖啡',
    merchantAvailability: 'RECRUITING',
    applicationStatus: 'AVAILABLE',
    metadata: ['项目预算 ¥9,600', '招募 8 位美食达人', '截止 8 月 12 日'],
    updatedAt: '今天 11:05',
    attachments: [
      {
        id: 'att-1-1',
        name: '山野咖啡品牌推广需求规范书 v2.1.pdf',
        size: '2.4 MB',
        type: 'PDF',
        uploadedAt: '今天 09:00',
        description: '包含风味拆解说明、包装特写要求与脚本禁忌词表。',
      },
      {
        id: 'att-1-2',
        name: '产品高清KV与场景图片素材包.zip',
        size: '18.6 MB',
        type: 'ZIP',
        uploadedAt: '今天 09:05',
        description: '包含 4K 包装图、咖啡豆烘焙过程特写及主视觉。',
      },
      {
        id: 'att-1-3',
        name: '达人合作供给与结算规则清单.docx',
        size: '420 KB',
        type: 'DOCX',
        uploadedAt: '今天 09:10',
        description: '服务商达人提报格式与分佣结算标准。',
      },
    ],
  },
  {
    id: 'merchant-open-avail-2',
    title: '夏日水水保湿面膜招募',
    source: 'MERCHANT_OPEN',
    status: 'FUNDED',
    merchant: '水漾美肌',
    merchantAvailability: 'RECRUITING',
    applicationStatus: 'AVAILABLE',
    metadata: ['项目预算 ¥25,000', '需 5 位美妆博主', '截止 8 月 20 日'],
    updatedAt: '今天 10:15',
  },
  {
    id: 'merchant-open-avail-3',
    title: '便携式筋膜枪办公室体验',
    source: 'MERCHANT_OPEN',
    status: 'FUNDED',
    merchant: '康复科技',
    merchantAvailability: 'RECRUITING',
    applicationStatus: 'AVAILABLE',
    metadata: ['公开招募服务商', '需健康运动达人', '预算 ¥30,000'],
    updatedAt: '昨天 15:30',
  },
  {
    id: 'merchant-open-avail-4',
    title: '真无线降噪蓝牙音箱户外联动',
    source: 'MERCHANT_OPEN',
    status: 'FUNDED',
    merchant: '极声音频',
    merchantAvailability: 'RECRUITING',
    applicationStatus: 'AVAILABLE',
    metadata: ['项目预算 ¥40,000', '招募 6 位数码测评达人', '数码垂类优先'],
    updatedAt: '今天 11:30',
    attachments: [
      {
        id: 'att-4-1',
        name: '极声音频降噪技术白皮书与卖点.pdf',
        size: '5.1 MB',
        type: 'PDF',
        uploadedAt: '今天 10:00',
        description: '包含 ANC 降噪分贝测试数据与户外防水等级说明。',
      },
      {
        id: 'att-4-2',
        name: '样片分镜与B-roll拍摄调性参考.pdf',
        size: '3.8 MB',
        type: 'PDF',
        uploadedAt: '今天 10:15',
        description: '官方推荐的户外露营/骑行画面风格指导。',
      },
      {
        id: 'att-4-3',
        name: '服务商供给方案与达人报价模版.xlsx',
        size: '680 KB',
        type: 'EXCEL',
        uploadedAt: '今天 10:30',
        description: '包含达人账号参数、报价与排期计划表。',
      },
    ],
  },
  {
    id: 'merchant-open-avail-5',
    title: '天然植物精油香薰蜡烛体验',
    source: 'MERCHANT_OPEN',
    status: 'FUNDED',
    merchant: '香颂生活',
    merchantAvailability: 'RECRUITING',
    applicationStatus: 'AVAILABLE',
    metadata: ['公开招募服务商', '需家居生活/美妆达人', '截止 8 月 18 日'],
    updatedAt: '今天 10:45',
  },
  {
    id: 'merchant-open-avail-6',
    title: '智能儿童手表双向通话体验',
    source: 'MERCHANT_OPEN',
    status: 'FUNDED',
    merchant: '智乐童创',
    merchantAvailability: 'RECRUITING',
    applicationStatus: 'AVAILABLE',
    metadata: ['项目预算 ¥60,000', '需母婴育儿/科技达人 8 位', '亲子科技垂类优先'],
    updatedAt: '昨天 19:10',
  },

  // --- 2.2 PENDING_REVIEW 已申请待审核 (6组) ---
  {
    id: 'merchant-open-2',
    title: '城市夜游短视频推广',
    source: 'MERCHANT_OPEN',
    status: 'FUNDED',
    merchant: '城市文旅集团',
    merchantAvailability: 'RECRUITING',
    applicationStatus: 'PENDING_REVIEW',
    metadata: ['公开招募服务商', '需本地生活达人供给', '商家审核中'],
    updatedAt: '昨天 16:40',
    attachments: [
      {
        id: 'att-2-1',
        name: '城市夜游景点路线与拍摄许可说明.pdf',
        size: '3.2 MB',
        type: 'PDF',
        uploadedAt: '昨天 15:30',
        description: '景区免票入园凭证与免预约报备流程。',
      },
      {
        id: 'att-2-2',
        name: '服务商已提交达人资源及档期表.docx',
        size: '1.2 MB',
        type: 'DOCX',
        uploadedAt: '昨天 16:20',
        description: '包含已预选的 5 位本地生活达人信息。',
      },
    ],
  },
  {
    id: 'merchant-open-pending-2',
    title: '宠物无谷冻干猫粮体验',
    source: 'MERCHANT_OPEN',
    status: 'FUNDED',
    merchant: '萌宠乐园',
    merchantAvailability: 'RECRUITING',
    applicationStatus: 'PENDING_REVIEW',
    metadata: ['已提交服务商方案', '招募 10 位宠物达人', '等待商家决策'],
    updatedAt: '今天 09:40',
  },
  {
    id: 'merchant-open-pending-3',
    title: '智能人体成分秤科普',
    source: 'MERCHANT_OPEN',
    status: 'FUNDED',
    merchant: '健康生活',
    merchantAvailability: 'RECRUITING',
    applicationStatus: 'PENDING_REVIEW',
    metadata: ['已提交资质证明', '申请角色：达人供应方', '商家审核中'],
    updatedAt: '昨天 18:20',
  },
  {
    id: 'merchant-open-pending-4',
    title: '轻薄无感防晒衣穿搭测评',
    source: 'MERCHANT_OPEN',
    status: 'FUNDED',
    merchant: '清风服饰',
    merchantAvailability: 'RECRUITING',
    applicationStatus: 'PENDING_REVIEW',
    metadata: ['已提交达人供给清单', '申请角色：达人供应方', '商家审核中'],
    updatedAt: '今天 10:00',
  },
  {
    id: 'merchant-open-pending-5',
    title: '酸奶风味无糖高纤饼干推荐',
    source: 'MERCHANT_OPEN',
    status: 'FUNDED',
    merchant: '谷物良品',
    merchantAvailability: 'RECRUITING',
    applicationStatus: 'PENDING_REVIEW',
    metadata: ['已提交合作方案与报价', '招募 12 位美食吃播达人', '等待品牌确认'],
    updatedAt: '昨天 14:15',
  },
  {
    id: 'merchant-open-pending-6',
    title: '便携冲牙器口腔护理计划',
    source: 'MERCHANT_OPEN',
    status: 'FUNDED',
    merchant: '洁齿专家',
    merchantAvailability: 'RECRUITING',
    applicationStatus: 'PENDING_REVIEW',
    metadata: ['已提交服务商资质证明', '需健康护肤博主 5 位', '商家决策中'],
    updatedAt: '昨天 11:30',
  },

  // --- 2.3 REJECTED 审核不通过 (6组，对比提供联系方式与未提供联系方式) ---
  {
    id: 'merchant-open-rejected-1',
    title: '轻户外装备体验计划',
    source: 'MERCHANT_OPEN',
    status: 'FUNDED',
    merchant: '行野装备',
    merchantAvailability: 'RECRUITING',
    applicationStatus: 'REJECTED',
    rejectionReason: '本轮优先选择已有户外垂类供给案例的服务商。',
    merchantContact: '电话：139-8821-9901（张经理）',
    metadata: ['公开招募服务商', '申请已被驳回', '商家保留联系方式'],
    updatedAt: '7 月 30 日',
    attachments: [
      {
        id: 'att-rej-1',
        name: '户外装备招募细则与资质门槛说明.pdf',
        size: '1.5 MB',
        type: 'PDF',
        uploadedAt: '7 月 28 日',
        description: '招募规则及服务商硬性门槛规定。',
      },
    ],
  },
  {
    id: 'merchant-open-rejected-2',
    title: '低卡高蛋白蛋白棒推广',
    source: 'MERCHANT_OPEN',
    status: 'FUNDED',
    merchant: '健美营养',
    merchantAvailability: 'RECRUITING',
    applicationStatus: 'REJECTED',
    rejectionReason: '该期活动达人合作额度已满，欢迎关注下期招募。',
    metadata: ['申请已被驳回', '商家名额满额', '未留联系方式'],
    updatedAt: '7 月 29 日',
  },
  {
    id: 'merchant-open-rejected-3',
    title: '头戴式无线蓝牙耳机爆款',
    source: 'MERCHANT_OPEN',
    status: 'FUNDED',
    merchant: '酷音电子',
    merchantAvailability: 'RECRUITING',
    applicationStatus: 'REJECTED',
    rejectionReason: '服务商所报达人资源与本次数码专场定位不够契合。',
    merchantContact: '微信：kuyin_bd',
    metadata: ['已驳回申请', '定位不匹配', '商家保留联系方式'],
    updatedAt: '7 月 28 日',
  },
  {
    id: 'merchant-open-rejected-4',
    title: '冷萃冻干咖啡即饮专场',
    source: 'MERCHANT_OPEN',
    status: 'FUNDED',
    merchant: '蓝山致味',
    merchantAvailability: 'RECRUITING',
    applicationStatus: 'REJECTED',
    rejectionReason: '品牌本次偏向招募单个独立大 V 博主，暂不通过机构统一供给方案。',
    metadata: ['申请已被驳回', '偏向个人博主', '未留联系方式'],
    updatedAt: '7 月 28 日',
  },
  {
    id: 'merchant-open-rejected-5',
    title: '人体工学护腰靠垫实测',
    source: 'MERCHANT_OPEN',
    status: 'FUNDED',
    merchant: '舒脊科技',
    merchantAvailability: 'RECRUITING',
    applicationStatus: 'REJECTED',
    rejectionReason: '同类型服务商合作额度已满，未中选本次供给角色。',
    merchantContact: '电话：021-68912345',
    metadata: ['已驳回申请', '服务商名额已满', '商家保留联系方式'],
    updatedAt: '7 月 27 日',
  },
  {
    id: 'merchant-open-rejected-6',
    title: '纯棉无粉一次性洗脸巾',
    source: 'MERCHANT_OPEN',
    status: 'FUNDED',
    merchant: '柔棉纪',
    merchantAvailability: 'RECRUITING',
    applicationStatus: 'REJECTED',
    rejectionReason: '服务商提交的达人受众画像与品牌目标客户偏离度较大。',
    metadata: ['商家驳回申请', '受众画像不匹配', '未留联系方式'],
    updatedAt: '7 月 26 日',
  },

  // 已进入合作的公开项目
  {
    id: 'merchant-claimed-1',
    title: '夏日防晒内容合作',
    source: 'MERCHANT_OPEN',
    status: 'CONTENT_REVIEW',
    merchant: '日光品牌',
    merchantAvailability: 'IN_PROGRESS',
    metadata: ['商家：日光品牌', '合作标价 ¥8,000', '审核中'],
    updatedAt: '今天',
  },
];

export function getMcnCommercialProjectsCount(statusFilters?: DemoStatus[] | null): number {
  if (!statusFilters || statusFilters.length === 0) {
    return initialProjects.length;
  }
  return initialProjects.filter((project) => statusFilters.includes(project.status)).length;
}

export function normalizeCommercialProjectSearchTerm(value: string): string {
  return value.trim().toLocaleLowerCase();
}

export function isMcnPendingActionStatusFilter(statusFilters?: DemoStatus[] | null): boolean {
  return (
    statusFilters?.length === pendingActionProjectStatuses.length &&
    statusFilters.every((status) => pendingActionProjectStatuses.includes(status))
  );
}

export function McnCommercialProjects({
  initialStatusFilters,
}: {
  initialStatusFilters: DemoStatus[] | null;
}): ReactElement {
  const [projects, setProjects] = useState<Project[]>(initialProjects);
  const initialDashboardStatusFilters = initialStatusFilters?.filter(
    (status) => status !== 'PENDING_FUNDING',
  ) ?? [];
  const usesPendingActionFilter = isMcnPendingActionStatusFilter(initialDashboardStatusFilters);
  const [sourceFilter, setSourceFilter] = useState<ProjectSource | 'ALL'>(
    usesPendingActionFilter ? 'ASSOCIATED' : 'ALL',
  );
  const [dashboardStatusFilters, setDashboardStatusFilters] = useState<DemoStatus[] | null>(
    initialDashboardStatusFilters.length > 0 ? initialDashboardStatusFilters : null,
  );
  const [associatedProgressFilter, setAssociatedProgressFilter] =
    useState<AssociatedProjectProgressFilter>(usesPendingActionFilter ? 'PENDING_ACTIONS' : 'ALL');
  const [applicationFilter, setApplicationFilter] = useState<ProjectApplicationStatus | 'ALL'>(
    'ALL',
  );
  const [searchInput, setSearchInput] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [notice, setNotice] = useState('');
  const [selectedPublicProject, setSelectedPublicProject] = useState<Project | null>(null);
  const [confirmingApplicationProject, setConfirmingApplicationProject] =
    useState<Project | null>(null);
  const visibleProjects = useMemo(() => projects, [projects]);
  const filteredProjects = useMemo(
    () =>
      visibleProjects.filter((project) => {
        const sourceMatches = sourceFilter === 'ALL' || project.source === sourceFilter;
        const dashboardStatusMatches =
          !dashboardStatusFilters || dashboardStatusFilters.includes(project.status);
        const executionMatches =
          project.source !== 'ASSOCIATED' ||
          associatedProgressFilter === 'ALL' ||
          associatedProjectProgressMatches(project.status, associatedProgressFilter);
        const applicationMatches =
          project.source !== 'MERCHANT_OPEN' ||
          applicationFilter === 'ALL' ||
          project.applicationStatus === applicationFilter;
        const normalized = normalizeCommercialProjectSearchTerm(submittedQuery);
        return (
          sourceMatches &&
          dashboardStatusMatches &&
          executionMatches &&
          applicationMatches &&
          (!normalized ||
            `${project.title} ${project.merchant} ${(project.metadata ?? []).join(' ')}`
              .toLocaleLowerCase()
              .includes(normalized))
        );
      }),
    [
      applicationFilter,
      associatedProgressFilter,
      dashboardStatusFilters,
      submittedQuery,
      sourceFilter,
      visibleProjects,
    ],
  );

  function submitSearch(): void {
    setSubmittedQuery(searchInput);
  }

  function handleSelectSource(source: ProjectSource | 'ALL'): void {
    setSourceFilter(source);
    setAssociatedProgressFilter('ALL');
    setApplicationFilter('ALL');
    setDashboardStatusFilters(null);
  }

  function selectAssociatedProgressFilter(filter: AssociatedProjectProgressFilter): void {
    setAssociatedProgressFilter(filter);
    setDashboardStatusFilters(null);
  }

  function clearDashboardStatusFilters(): void {
    setDashboardStatusFilters(null);
    setSourceFilter('ALL');
    setAssociatedProgressFilter('ALL');
  }

  function submitApplication(project: Project): void {
    setProjects((current) =>
      current.map((item) =>
        item.id === project.id
          ? {
              ...item,
              applicationStatus: 'PENDING_REVIEW',
              metadata: [...item.metadata.filter((value) => value !== '商家审核中'), '商家审核中'],
              updatedAt: '刚刚',
            }
          : item,
      ),
    );
    setSelectedPublicProject((current) =>
      current && current.id === project.id
        ? {
            ...current,
            applicationStatus: 'PENDING_REVIEW',
            metadata: [...current.metadata.filter((value) => value !== '商家审核中'), '商家审核中'],
            updatedAt: '刚刚',
          }
        : current,
    );
    setNotice(
      `已提交「${project.title}」的服务商合作申请，项目现为“已申请待审核”。商家审核通过后才会建立项目关联。`,
    );
  }

  function openProjectDetails(project: Project): void {
    setSelectedPublicProject(project);
  }

  function updateAssociatedProject(
    projectId: string,
    updater: (project: Project) => Project,
  ): void {
    setProjects((current) => current.map((item) => (item.id === projectId ? updater(item) : item)));
    setSelectedPublicProject((current) => (current?.id === projectId ? updater(current) : current));
  }

  function addCreatorsToProject(project: Project, candidates: CreatorCandidate[]): void {
    const execution = projectExecutionFor(project);
    const selectedCandidates = candidates.slice(
      0,
      Math.max(execution.targetCreatorCount - execution.creatorTasks.length, 0),
    );
    if (selectedCandidates.length === 0) return;
    updateAssociatedProject(project.id, (current) => {
      const currentExecution = projectExecutionFor(current);
      const availableCount = Math.max(
        currentExecution.targetCreatorCount - currentExecution.creatorTasks.length,
        0,
      );
      return {
        ...current,
        execution: {
          ...currentExecution,
          creatorTasks: [
            ...currentExecution.creatorTasks,
            ...selectedCandidates
              .slice(0, availableCount)
              .map((candidate) => creatorTaskFromCandidate(candidate)),
          ],
        },
        updatedAt: '刚刚',
      };
    });
    setNotice(
      `已为「${project.title}」补充 ${selectedCandidates.length} 位达人；待逐一确认合作后进入履约。`,
    );
  }

  function recordCreatorQualityApproved(project: Project, creatorTaskId: string): void {
    updateAssociatedProject(project.id, (current) => {
      const execution = projectExecutionFor(current);
      const creatorTasks = execution.creatorTasks.map((task) =>
        task.id === creatorTaskId
          ? { ...task, stage: 'QUALITY_APPROVED' as const, issueCount: undefined }
          : task,
      );
      const isProjectGoalComplete = projectGoalIsComplete({ ...execution, creatorTasks });
      return {
        ...current,
        execution: { ...execution, creatorTasks },
        status: isProjectGoalComplete ? 'READY_FOR_MERCHANT_ACCEPTANCE' : current.status,
        updatedAt: '刚刚',
      };
    });
    setNotice(
      `已同步该达人“商家审核通过”结果。全部达人任务达标后，项目会进入“待提交商家验收”，由服务商手动提交。`,
    );
  }

  function handleCreatorTask(project: Project, task: CreatorTask): void {
    if (task.stage === 'INVITATION_DRAFT') {
      updateAssociatedProject(project.id, (current) => {
        const execution = projectExecutionFor(current);
        return {
          ...current,
          execution: {
            ...execution,
            creatorTasks: execution.creatorTasks.map((item) =>
              item.id === task.id ? { ...item, stage: 'PENDING_CONFIRMATION' as const } : item,
            ),
          },
          updatedAt: '刚刚',
        };
      });
      setNotice(`已向「${task.displayName}」发送达人合作邀请，等待达人在达人端同意。`);
      return;
    }
    if (task.stage === 'PENDING_CONFIRMATION' && task.cooperationSource === 'SELF_MANAGED') {
      updateAssociatedProject(project.id, (current) => {
        const execution = projectExecutionFor(current);
        return {
          ...current,
          execution: {
            ...execution,
            creatorTasks: execution.creatorTasks.map((item) =>
              item.id === task.id ? { ...item, stage: 'IN_PROGRESS' as const } : item,
            ),
          },
          updatedAt: '刚刚',
        };
      });
      setNotice(`已确认与自建达人「${task.displayName}」合作，现进入内容制作与交付阶段。`);
      return;
    }
    setNotice(creatorTaskActionMessage(project.title, task));
  }

  function submitMerchantAcceptance(project: Project): void {
    updateAssociatedProject(project.id, (current) => ({
      ...current,
      status: 'ACCEPTANCE_PENDING',
      updatedAt: '刚刚',
    }));
    setNotice(`已将「${project.title}」提交商家进行项目级验收；当前等待商家验收结果。`);
  }

  if (selectedPublicProject) {
    return (
      <>
        <PublicProjectDetail
        onBack={() => setSelectedPublicProject(null)}
        onContactMerchant={(msg) => setNotice(msg)}
        onHandleNode={() => {
          setNotice(`已进入「${selectedPublicProject.title}」当前节点事项。`);
          setSelectedPublicProject(null);
        }}
        onAddCreators={(candidates) => addCreatorsToProject(selectedPublicProject, candidates)}
        onHandleCreatorTask={(task) => handleCreatorTask(selectedPublicProject, task)}
        onRecordCreatorQualityApproved={(task) =>
          recordCreatorQualityApproved(selectedPublicProject, task.id)
        }
        onSubmitMerchantAcceptance={() => submitMerchantAcceptance(selectedPublicProject)}
        onSubmitApplication={() => setConfirmingApplicationProject(selectedPublicProject)}
        project={selectedPublicProject}
      />
      {confirmingApplicationProject ? (
        <SubmitApplicationConfirmModal
          onClose={() => setConfirmingApplicationProject(null)}
          onConfirm={() => {
            const targetProject = confirmingApplicationProject;
            setConfirmingApplicationProject(null);
            submitApplication(targetProject);
          }}
          project={confirmingApplicationProject}
        />
      ) : null}
    </>
    );
  }

  return (
    <section className="mx-auto max-w-6xl px-6 py-8 text-slate-900">
      <div>
        <p className="text-sm font-semibold text-cyan-700">服务商 / 商业项目</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">商业项目</h1>
        <p className="mt-3 max-w-3xl leading-7 text-slate-600">
          查看已关联项目和商家公开可接入项目。
        </p>
      </div>
      {notice ? (
        <p className="mt-5 rounded-xl bg-cyan-50 px-4 py-3 text-sm text-cyan-900">{notice}</p>
      ) : null}
      <div className="mt-6 flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <FilterGroup label="来源">
          <SourceFilter
            current={sourceFilter}
            label="全部项目"
            value="ALL"
            onSelect={handleSelectSource}
          />
          {(Object.keys(sourcePresentation) as ProjectSource[]).map((source) => (
            <SourceFilter
              current={sourceFilter}
              key={source}
              label={sourcePresentation[source].label}
              value={source}
              onSelect={handleSelectSource}
            />
          ))}
        </FilterGroup>
        {sourceFilter === 'ASSOCIATED' ? (
          <FilterGroup label="执行进度">
            <button
              className={`rounded-full px-3 py-1.5 text-sm font-semibold ${associatedProgressFilter === 'ALL' ? 'bg-cyan-600 text-white' : 'bg-slate-100 text-slate-600'}`}
              onClick={() => selectAssociatedProgressFilter('ALL')}
              type="button"
            >
              全部进度
            </button>
            {(
              Object.keys(associatedProjectProgressPresentation) as Exclude<
                AssociatedProjectProgressFilter,
                'ALL'
              >[]
            ).map((progress) => (
              <button
                className={`rounded-full px-3 py-1.5 text-sm font-semibold ${associatedProgressFilter === progress ? 'bg-cyan-600 text-white' : associatedProjectProgressPresentation[progress].className}`}
                key={progress}
                onClick={() => selectAssociatedProgressFilter(progress)}
                type="button"
              >
                {associatedProjectProgressPresentation[progress].label}
              </button>
            ))}
          </FilterGroup>
        ) : null}
        {sourceFilter === 'MERCHANT_OPEN' ? (
          <FilterGroup label="合作申请">
            <button
              className={`rounded-full px-3 py-1.5 text-sm font-semibold ${applicationFilter === 'ALL' ? 'bg-cyan-600 text-white' : 'bg-slate-100 text-slate-600'}`}
              onClick={() => setApplicationFilter('ALL')}
              type="button"
            >
              全部申请
            </button>
            {(Object.keys(applicationPresentation) as ProjectApplicationStatus[]).map((status) => (
              <button
                className={`rounded-full px-3 py-1.5 text-sm font-semibold ${applicationFilter === status ? 'bg-cyan-600 text-white' : applicationPresentation[status].className}`}
                key={status}
                onClick={() => setApplicationFilter(status)}
                type="button"
              >
                {applicationPresentation[status].label}
              </button>
            ))}
          </FilterGroup>
        ) : null}
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            submitSearch();
          }}
        >
          <input
            aria-label="搜索商业项目"
            className="min-w-56 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-cyan-600"
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="搜索项目、商家或项目标签"
            value={searchInput}
          />
          <button
            className="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-cyan-700 focus:outline-none focus:ring-2 focus:ring-cyan-300"
            type="submit"
          >
            搜索
          </button>
          {dashboardStatusFilters ? (
            <button
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700"
              onClick={clearDashboardStatusFilters}
              type="button"
            >
              清除待处理筛选
            </button>
          ) : null}
        </form>
      </div>
      {dashboardStatusFilters ? (
        <p className="mt-4 text-sm text-slate-600">
          首页待处理筛选：
          {dashboardStatusFilters.map((status) => projectStatusTitle(status)).join('、')}
        </p>
      ) : null}
      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        {filteredProjects.map((project) => (
          <ProjectListCard
            key={project.id}
            onNotice={setNotice}
            onOpen={() => openProjectDetails(project)}
            onSubmitApplication={() => setConfirmingApplicationProject(project)}
            project={project}
          />
        ))}
      </div>
      {filteredProjects.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-slate-300 px-5 py-14 text-center text-sm text-slate-500">
          没有符合当前筛选条件的商业项目。
        </div>
      ) : null}
      {confirmingApplicationProject ? (
        <SubmitApplicationConfirmModal
          onClose={() => setConfirmingApplicationProject(null)}
          onConfirm={() => {
            const targetProject = confirmingApplicationProject;
            setConfirmingApplicationProject(null);
            submitApplication(targetProject);
          }}
          project={confirmingApplicationProject}
        />
      ) : null}
    </section>
  );
}

function ProjectListCard({
  onNotice,
  onOpen,
  onSubmitApplication,
  project,
}: {
  onNotice: (message: string) => void;
  onOpen: () => void;
  onSubmitApplication: () => void;
  project: Project;
}): ReactElement {
  const isAssociated = project.source === 'ASSOCIATED';
  const isClaimedByOther =
    project.source === 'MERCHANT_OPEN' && project.merchantAvailability === 'IN_PROGRESS';
  const application = project.applicationStatus
    ? applicationPresentation[project.applicationStatus]
    : null;
  const attachmentCount = project.attachments?.length ?? 0;
  const source = sourcePresentation[project.source];

  return (
    <article
      className={`relative overflow-hidden rounded-2xl border p-5 shadow-sm ${isClaimedByOther ? 'border-slate-300 bg-slate-50' : 'border-slate-200 bg-white'}`}
    >
      {isClaimedByOther ? (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 grid place-items-center overflow-hidden"
        >
          <span className="rotate-[-22deg] text-3xl font-bold tracking-[0.25em] text-slate-300/70">
            已有进行中的合作
          </span>
        </div>
      ) : null}
      <div className="relative">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap gap-2">
              <span
                className={`rounded-full px-2.5 py-1 text-xs font-semibold ${source.className}`}
              >
                {source.label}
              </span>
              {isAssociated ? (
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusPresentation[project.status].className}`}
                >
                  {projectStatusTitle(project.status)}
                </span>
              ) : null}
              {isClaimedByOther ? (
                <span className="rounded-full bg-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700">
                  已有进行中的合作 · 不可申请
                </span>
              ) : application ? (
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold ${application.className}`}
                >
                  {application.label}
                </span>
              ) : null}
              {attachmentCount > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                  📎 {attachmentCount} 份附件
                </span>
              ) : null}
            </div>
            <h2 className="mt-3 font-semibold">
              <button
                className="text-left hover:text-cyan-700 hover:underline"
                onClick={onOpen}
                type="button"
              >
                {project.title}
              </button>
            </h2>
            <p className="mt-1 text-sm text-slate-500">商家：{project.merchant}</p>
          </div>
        </div>
        {isClaimedByOther ? (
          <p className="mt-4 text-sm leading-6 text-slate-600">
            该项目已由其他服务商关联并进入执行，当前仅可查看公开信息。
          </p>
        ) : null}
        {project.applicationStatus === 'REJECTED' && project.rejectionReason ? (
          <div className="mt-3 rounded-xl bg-rose-50 p-3.5 text-sm text-rose-900">
            <p className="leading-6">商家不通过原因：{project.rejectionReason}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2.5">
              {project.merchantContact ? (
                <button
                  className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-900 shadow-sm hover:bg-rose-100"
                  onClick={() =>
                    onNotice(
                      `已为您获取【${project.merchant}】联系方式：${project.merchantContact}`,
                    )
                  }
                  type="button"
                >
                  📞 联系商家（{project.merchantContact}）
                </button>
              ) : (
                <button
                  disabled
                  className="cursor-not-allowed rounded-lg border border-slate-200 bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-400"
                  type="button"
                >
                  未提供联系方式
                </button>
              )}
              <span className="text-xs text-rose-700">只有商家重开后才会恢复待审核</span>
            </div>
          </div>
        ) : null}
        <div className="mt-4 flex flex-wrap gap-x-3 gap-y-1 text-sm text-slate-600">
          {(project.metadata ?? []).map((item) => (
            <span key={item}>{item}</span>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <span className="text-xs text-slate-400">更新于 {project.updatedAt}</span>
          <div className="flex items-center gap-2">
            <button
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700"
              onClick={onOpen}
              type="button"
            >
              查看项目详情
            </button>
            {isAssociated || isClaimedByOther ? null : project.applicationStatus === 'AVAILABLE' ? (
              <button
                className="rounded-lg border border-violet-200 px-3 py-2 text-sm font-semibold text-violet-700"
                onClick={onSubmitApplication}
                type="button"
              >
                提交合作申请
              </button>
            ) : project.applicationStatus === 'PENDING_REVIEW' ? (
              <span className="text-sm font-semibold text-amber-700">等待商家审核</span>
            ) : (
              <span className="text-sm font-semibold text-rose-700">等待商家重开</span>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

function PublicProjectDetail({
  onAddCreators,
  onBack,
  onContactMerchant,
  onHandleCreatorTask,
  onHandleNode,
  onRecordCreatorQualityApproved,
  onSubmitApplication,
  onSubmitMerchantAcceptance,
  project,
}: {
  onAddCreators: (candidates: CreatorCandidate[]) => void;
  onBack: () => void;
  onContactMerchant?: (msg: string) => void;
  onHandleCreatorTask: (task: CreatorTask) => void;
  onHandleNode: () => void;
  onRecordCreatorQualityApproved: (task: CreatorTask) => void;
  onSubmitApplication: () => void;
  onSubmitMerchantAcceptance: () => void;
  project: Project;
}): ReactElement {
  const status = statusPresentation[project.status];
  const application = project.applicationStatus
    ? applicationPresentation[project.applicationStatus]
    : null;
  const isPublic = project.source === 'MERCHANT_OPEN';
  const hasAttachments = Boolean(project.attachments && project.attachments.length > 0);
  const execution = isPublic ? null : projectExecutionFor(project);
  const isClaimedByOther = isPublic && project.merchantAvailability === 'IN_PROGRESS';
  if (isPublic)
    return (
      <MerchantOpenProjectDetail
        onBack={onBack}
        onContactMerchant={onContactMerchant}
        onSubmitApplication={onSubmitApplication}
        project={project}
      />
    );
  if (project.source === 'ASSOCIATED')
    return (
      <AssociatedProjectDetail
        onAddCreators={onAddCreators}
        onBack={onBack}
        onContactMerchant={onContactMerchant}
        onHandleCreatorTask={onHandleCreatorTask}
        onRecordCreatorQualityApproved={onRecordCreatorQualityApproved}
        onSubmitMerchantAcceptance={onSubmitMerchantAcceptance}
        project={project}
      />
    );
  return (
    <>
      <section className="mx-auto max-w-5xl px-6 py-8 text-slate-900">
        <div className="flex flex-wrap items-center gap-3 text-sm text-slate-500">
          <button
            className="font-semibold text-slate-800 hover:underline"
            onClick={onBack}
            type="button"
          >
            ← 返回商业项目
          </button>
          <span>/</span>
          <span>{project.title}</span>
        </div>
        <div className="mt-6 border-b border-slate-200 pb-7">
          <div className="flex flex-wrap gap-2">
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${sourcePresentation[project.source].className}`}
            >
              {sourcePresentation[project.source].label}
            </span>
            {!isPublic ? (
              <span
                className={`rounded-full px-2.5 py-1 text-xs font-semibold ${status.className}`}
              >
                {projectStatusTitle(project.status)}
              </span>
            ) : null}
            {isClaimedByOther ? (
              <span className="rounded-full bg-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700">
                已有进行中的合作 · 不可申请
              </span>
            ) : application ? (
              <span
                className={`rounded-full px-2.5 py-1 text-xs font-semibold ${application.className}`}
              >
                {application.label}
              </span>
            ) : null}
            {hasAttachments ? (
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                📎 {project.attachments?.length} 份附件
              </span>
            ) : null}
          </div>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">{project.title}</h1>
          <p className="mt-3 max-w-2xl leading-7 text-slate-600">
            商家：{project.merchant}
          </p>
        </div>
        <div className="mt-7 grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
          <div className="space-y-5">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="font-semibold">项目信息</h2>
              <dl className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-medium text-slate-500">项目状态</dt>
                  <dd className="mt-1 text-sm text-slate-900">
                    {projectStatusTitle(project.status)}
                  </dd>
                </div>
                {isPublic ? (
                  <div>
                    <dt className="text-xs font-medium text-slate-500">服务商申请</dt>
                    <dd className="mt-1 text-sm text-slate-900">
                      {application?.label ?? '不适用'}
                    </dd>
                  </div>
                ) : (
                  <div>
                    <dt className="text-xs font-medium text-slate-500">服务商角色</dt>
                    <dd className="mt-1 text-sm text-slate-900">
                      {(project.metadata ?? []).find((item) => item.startsWith('角色：')) ??
                        '按商家授权协作'}
                    </dd>
                  </div>
                )}
                {(project.metadata ?? []).map((item, index) => (
                  <div key={item}>
                    <dt className="text-xs font-medium text-slate-500">
                      {index === 0 ? '项目说明' : `说明 ${index + 1}`}
                    </dt>
                    <dd className="mt-1 text-sm leading-6 text-slate-900">{item}</dd>
                  </div>
                ))}
              </dl>
            </section>
            {hasAttachments ? (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold text-slate-900">
                    项目附件与参考资料 ({project.attachments?.length})
                  </h2>
                  <span className="text-xs text-slate-500">商家上传 · 服务商只读</span>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {project.attachments?.map((file) => (
                    <div
                      className="flex items-start justify-between rounded-xl border border-slate-200 bg-slate-50 p-3.5 transition hover:border-violet-300 hover:bg-violet-50/50"
                      key={file.id}
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-xs font-bold text-violet-700 shadow-xs">
                          {file.type}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900">{file.name}</p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {file.size} · 上传于 {file.uploadedAt}
                          </p>
                          {file.description ? (
                            <p className="mt-1 text-xs text-slate-600 line-clamp-1">
                              {file.description}
                            </p>
                          ) : null}
                        </div>
                      </div>
                      <button
                        className="ml-2 shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-violet-700"
                        onClick={() =>
                          onContactMerchant?.(
                            `已模拟调起附件下载：「${file.name}」（${file.size}）`,
                          )
                        }
                        type="button"
                      >
                        下载
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}
            {isPublic && project.applicationStatus === 'REJECTED' && project.rejectionReason ? (
              <section className="rounded-2xl border border-rose-100 bg-rose-50 p-5">
                <h2 className="font-semibold text-rose-900">审核不通过</h2>
                <p className="mt-2 text-sm leading-6 text-rose-800">
                  商家原因：{project.rejectionReason}
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  {project.merchantContact ? (
                    <button
                      className="rounded-xl border border-rose-300 bg-white px-4 py-2 text-sm font-semibold text-rose-900 hover:bg-rose-100"
                      onClick={() =>
                        onContactMerchant?.(
                          `【${project.merchant}】联系方式：${project.merchantContact}`,
                        )
                      }
                      type="button"
                    >
                      📞 联系商家（{project.merchantContact}）
                    </button>
                  ) : (
                    <button
                      disabled
                      className="cursor-not-allowed rounded-xl border border-slate-200 bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-400"
                      type="button"
                    >
                      未提供联系方式
                    </button>
                  )}
                </div>
                <p className="mt-3 text-xs leading-5 text-rose-700">
                  只有商家重开后，申请才会恢复待审核。
                </p>
              </section>
            ) : null}
          </div>
          <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-semibold">可处理事项</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              服务商不能编辑项目名称、预算、需求、招募规则或项目状态。
            </p>
            {!isPublic ? (
              <button
                className="mt-5 w-full rounded-xl bg-cyan-600 px-4 py-3 text-sm font-semibold text-white"
                onClick={onHandleNode}
                type="button"
              >
                处理当前节点事项
              </button>
            ) : project.applicationStatus === 'AVAILABLE' ? (
              <button
                className="mt-5 w-full rounded-xl bg-violet-600 px-4 py-3 text-sm font-semibold text-white"
                onClick={onSubmitApplication}
                type="button"
              >
                提交合作申请
              </button>
            ) : project.applicationStatus === 'PENDING_REVIEW' ? (
              <p className="mt-5 rounded-xl bg-amber-50 px-3 py-3 text-sm font-semibold text-amber-800">
                已提交申请，等待商家审核。
              </p>
            ) : (
              <div className="mt-5 space-y-2">
                <p className="rounded-xl bg-rose-50 px-3 py-3 text-sm font-semibold text-rose-700">
                  申请已驳回，等待商家重开。
                </p>
                {project.merchantContact ? (
                  <button
                    className="w-full rounded-xl border border-rose-200 bg-rose-100 px-4 py-2.5 text-sm font-semibold text-rose-900 hover:bg-rose-200"
                    onClick={() =>
                      onContactMerchant?.(
                        `【${project.merchant}】联系方式：${project.merchantContact}`,
                      )
                    }
                    type="button"
                  >
                    📞 联系商家（{project.merchantContact}）
                  </button>
                ) : (
                  <button
                    disabled
                    className="w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-400"
                    type="button"
                  >
                    未提供联系方式
                  </button>
                )}
              </div>
            )}
            <div className="mt-5 border-t border-slate-100 pt-4">
              <p className="text-xs font-medium text-slate-500">最后更新</p>
              <p className="mt-1 text-sm font-medium">{project.updatedAt}</p>
            </div>
          </aside>
        </div>
      </section>
      <ProjectRoadmap
        applicationStatus={project.applicationStatus}
        execution={execution}
        source={project.source}
        status={project.status}
      />
      {execution ? (
        <ProjectExecutionBoard
          execution={execution}
          onAddCreators={onAddCreators}
          onHandleCreatorTask={onHandleCreatorTask}
          onRecordCreatorQualityApproved={onRecordCreatorQualityApproved}
          onSubmitMerchantAcceptance={onSubmitMerchantAcceptance}
          projectStatus={project.status}
        />
      ) : null}
    </>
  );
}

function AssociatedProjectDetail({
  onAddCreators,
  onBack,
  onContactMerchant,
  onHandleCreatorTask,
  onRecordCreatorQualityApproved,
  onSubmitMerchantAcceptance,
  project,
}: {
  onAddCreators: (candidates: CreatorCandidate[]) => void;
  onBack: () => void;
  onContactMerchant?: (message: string) => void;
  onHandleCreatorTask: (task: CreatorTask) => void;
  onRecordCreatorQualityApproved: (task: CreatorTask) => void;
  onSubmitMerchantAcceptance: () => void;
  project: Project;
}): ReactElement {
  const execution = projectExecutionFor(project);
  const budget = (project.metadata ?? []).find((item) => item.includes('预算')) ?? '预算以商家项目设置为准';
  const role =
    (project.metadata ?? []).find((item) => item.startsWith('角色：'))?.replace('角色：', '') ??
    '按商家授权协作';
  const hasAttachments = Boolean(project.attachments?.length);
  const [previewAttachment, setPreviewAttachment] = useState<ProjectAttachment | null>(null);

  return (
    <>
      <section className="mx-auto max-w-5xl px-6 py-8 text-slate-900">
        <div className="flex flex-wrap items-center gap-3 text-sm text-slate-500">
          <button
            className="font-semibold text-slate-800 hover:underline"
            onClick={onBack}
            type="button"
          >
            ← 返回商业项目
          </button>
          <span>/</span>
          <span>{project.title}</span>
        </div>
        <header className="mt-6 border-b border-slate-200 pb-5">
          <div className="flex flex-wrap gap-2">
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${sourcePresentation.ASSOCIATED.className}`}
            >
              已关联
            </span>
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusPresentation[project.status].className}`}
            >
              {projectStatusTitle(project.status)}
            </span>
          </div>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">{project.title}</h1>
          <p className="mt-2 max-w-3xl leading-7 text-slate-600">
            商家：{project.merchant}
          </p>
        </header>
        <ProjectRoadmap
          applicationStatus={project.applicationStatus}
          execution={execution}
          source={project.source}
          status={project.status}
        />
        <div className="mt-5">
          <div className="space-y-5">
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-semibold">项目信息</h2>
                <span className="text-xs text-slate-500">商家维护 · 服务商只读</span>
              </div>
              <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                <ProjectSummaryItem label="项目状态" value={projectStatusTitle(project.status)} />
                <ProjectSummaryItem label="服务商角色" value={role} />
                <ProjectSummaryItem label="项目预算" value={budget} />
                <ProjectSummaryItem label="最后更新" value={project.updatedAt} />
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {project.metadata.map((item) => (
                  <div
                    className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700"
                    key={item}
                  >
                    {item}
                  </div>
                ))}
              </div>
            </section>
            {hasAttachments ? (
              <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-semibold">项目附件与参考资料</h2>
                  <span className="text-xs text-slate-500">{project.attachments?.length} 份</span>
                </div>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {project.attachments?.map((file) => (
                    <div
                      className="flex min-w-0 items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5"
                      key={file.id}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{file.name}</p>
                        <p className="mt-1 text-xs text-slate-500">
                          {file.type} · {file.size} · {file.uploadedAt}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-1.5">
                        <button
                          className="rounded-lg border border-violet-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-violet-700"
                          onClick={() => setPreviewAttachment(file)}
                          type="button"
                        >
                          预览
                        </button>
                        <button
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                          onClick={() =>
                            onContactMerchant?.(
                              `已模拟调起附件下载：「${file.name}」（${file.size}）`,
                            )
                          }
                          type="button"
                        >
                          下载
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}
          </div>
        </div>
      </section>
      <ProjectExecutionBoard
        execution={execution}
        onAddCreators={onAddCreators}
        onHandleCreatorTask={onHandleCreatorTask}
        onRecordCreatorQualityApproved={onRecordCreatorQualityApproved}
        onSubmitMerchantAcceptance={onSubmitMerchantAcceptance}
        projectStatus={project.status}
      />
      {previewAttachment ? (
        <ProjectAttachmentPreviewModal
          attachment={previewAttachment}
          onClose={() => setPreviewAttachment(null)}
          onDownload={() =>
            onContactMerchant?.(
              `已模拟调起附件下载：「${previewAttachment.name}」（${previewAttachment.size}）`,
            )
          }
        />
      ) : null}
    </>
  );
}

function ProjectSummaryItem({ label, value }: { label: string; value: string }): ReactElement {
  return (
    <div className="rounded-lg border border-slate-200 px-3 py-2.5">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 truncate text-sm font-semibold text-slate-900" title={value}>
        {value}
      </p>
    </div>
  );
}

function MerchantOpenProjectDetail({
  onBack,
  onContactMerchant,
  onSubmitApplication,
  project,
}: {
  onBack: () => void;
  onContactMerchant?: (message: string) => void;
  onSubmitApplication: () => void;
  project: Project;
}): ReactElement {
  const isClaimedByOther = project.merchantAvailability === 'IN_PROGRESS';
  const application = project.applicationStatus
    ? applicationPresentation[project.applicationStatus]
    : null;
  const hasAttachments = Boolean(project.attachments?.length);
  const [previewAttachment, setPreviewAttachment] = useState<ProjectAttachment | null>(null);

  return (
    <section className="mx-auto max-w-5xl px-6 py-8 text-slate-900">
      <div className="flex flex-wrap items-center gap-3 text-sm text-slate-500">
        <button
          className="font-semibold text-slate-800 hover:underline"
          onClick={onBack}
          type="button"
        >
          ← 返回商业项目
        </button>
        <span>/</span>
        <span>{project.title}</span>
      </div>
      <div
        className={`relative mt-6 overflow-hidden rounded-2xl border p-6 ${isClaimedByOther ? 'border-slate-300 bg-slate-50' : 'border-slate-200 bg-white'}`}
      >
        {isClaimedByOther ? (
          <div aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center">
            <span className="rotate-[-20deg] text-4xl font-bold tracking-[0.3em] text-slate-300/70">
              已有进行中的合作
            </span>
          </div>
        ) : null}
        <div className="relative">
          <div className="flex flex-wrap gap-2">
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${sourcePresentation.MERCHANT_OPEN.className}`}
            >
              商家公开
            </span>
            {isClaimedByOther ? (
              <span className="rounded-full bg-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700">
                已有进行中的合作 · 不可申请
              </span>
            ) : application ? (
              <span
                className={`rounded-full px-2.5 py-1 text-xs font-semibold ${application.className}`}
              >
                {application.label}
              </span>
            ) : null}
          </div>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">{project.title}</h1>
          <p className="mt-3 max-w-2xl leading-7 text-slate-600">
            商家：{project.merchant}
          </p>
        </div>
      </div>
      <div className="mt-7 grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-semibold">公开项目信息</h2>
            <dl className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium text-slate-500">本服务商申请</dt>
                <dd className="mt-1 text-sm text-slate-900">
                  {isClaimedByOther
                    ? '已有进行中的合作，不可申请'
                    : (application?.label ?? '不适用')}
                </dd>
              </div>
              {(project.metadata ?? []).map((item, index) => (
                <div key={item}>
                  <dt className="text-xs font-medium text-slate-500">
                    {index === 0 ? '项目说明' : `说明 ${index + 1}`}
                  </dt>
                  <dd className="mt-1 text-sm leading-6 text-slate-900">{item}</dd>
                </div>
              ))}
            </dl>
          </section>
          {hasAttachments ? (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="font-semibold text-slate-900">
                项目附件与参考资料 ({project.attachments?.length})
              </h2>
              <p className="mt-1 text-xs text-slate-500">商家上传 · 服务商只读</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {project.attachments?.map((file) => (
                  <div
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3.5"
                    key={file.id}
                  >
                    <p className="text-sm font-medium text-slate-900">{file.name}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {file.type} · {file.size} · {file.uploadedAt}
                    </p>
                    {file.description ? (
                      <p className="mt-2 text-xs leading-5 text-slate-600">{file.description}</p>
                    ) : null}
                    <div className="mt-3 flex gap-2">
                      <button
                        className="rounded-lg border border-violet-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-violet-700"
                        onClick={() => setPreviewAttachment(file)}
                        type="button"
                      >
                        在线预览
                      </button>
                      <button
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                        onClick={() =>
                          onContactMerchant?.(
                            `已模拟调起附件下载：「${file.name}」（${file.size}）`,
                          )
                        }
                        type="button"
                      >
                        下载
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
          {project.applicationStatus === 'REJECTED' && project.rejectionReason ? (
            <section className="rounded-2xl border border-rose-100 bg-rose-50 p-5">
              <h2 className="font-semibold text-rose-900">审核不通过</h2>
              <p className="mt-2 text-sm leading-6 text-rose-800">
                商家原因：{project.rejectionReason}
              </p>
              {project.merchantContact ? (
                <button
                  className="mt-4 rounded-xl border border-rose-300 bg-white px-4 py-2 text-sm font-semibold text-rose-900"
                  onClick={() =>
                    onContactMerchant?.(
                      `【${project.merchant}】联系方式：${project.merchantContact}`,
                    )
                  }
                  type="button"
                >
                  📞 联系商家（{project.merchantContact}）
                </button>
              ) : null}
              <p className="mt-3 text-xs leading-5 text-rose-700">
                只有商家重开后，申请才会恢复待审核。
              </p>
            </section>
          ) : null}
        </div>
        <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="font-semibold">合作申请</h2>
          {isClaimedByOther ? (
            <p className="mt-5 rounded-xl bg-slate-100 px-3 py-3 text-sm font-semibold text-slate-700">
              项目已由其他服务商关联并进入执行，当前不可申请。
            </p>
          ) : project.applicationStatus === 'AVAILABLE' ? (
            <button
              className="mt-5 w-full rounded-xl bg-violet-600 px-4 py-3 text-sm font-semibold text-white"
              onClick={onSubmitApplication}
              type="button"
            >
              提交合作申请
            </button>
          ) : project.applicationStatus === 'PENDING_REVIEW' ? (
            <p className="mt-5 rounded-xl bg-amber-50 px-3 py-3 text-sm font-semibold text-amber-800">
              已提交申请，等待商家审核。
            </p>
          ) : (
            <p className="mt-5 rounded-xl bg-rose-50 px-3 py-3 text-sm font-semibold text-rose-700">
              申请已驳回，等待商家重开。
            </p>
          )}
        </aside>
      </div>
      {previewAttachment ? (
        <ProjectAttachmentPreviewModal
          attachment={previewAttachment}
          onClose={() => setPreviewAttachment(null)}
          onDownload={() =>
            onContactMerchant?.(
              `已模拟调起附件下载：「${previewAttachment.name}」（${previewAttachment.size}）`,
            )
          }
        />
      ) : null}
    </section>
  );
}

function ProjectExecutionBoard({
  execution,
  onAddCreators,
  onHandleCreatorTask,
  onRecordCreatorQualityApproved,
  onSubmitMerchantAcceptance,
  projectStatus,
}: {
  execution: ProjectExecution;
  onAddCreators: (candidates: CreatorCandidate[]) => void;
  onHandleCreatorTask: (task: CreatorTask) => void;
  onRecordCreatorQualityApproved: (task: CreatorTask) => void;
  onSubmitMerchantAcceptance: () => void;
  projectStatus: DemoStatus;
}): ReactElement {
  const [selectedPanel, setSelectedPanel] = useState<{
    kind: 'PROFILE' | 'WORK';
    task: CreatorTask;
  } | null>(null);
  const [isCreatorPickerOpen, setIsCreatorPickerOpen] = useState(false);
  const recruitedCount = execution.creatorTasks.length;
  const remainingRecruitmentCount = Math.max(execution.targetCreatorCount - recruitedCount, 0);
  const confirmedCount = execution.creatorTasks.filter(
    (task) => task.stage !== 'INVITATION_DRAFT' && task.stage !== 'PENDING_CONFIRMATION',
  ).length;
  const qualityApprovedCount = execution.creatorTasks.filter(
    (task) => task.stage === 'QUALITY_APPROVED',
  ).length;
  const submittedForReviewCount = execution.creatorTasks.filter(
    (task) =>
      task.stage === 'CONTENT_REVIEW' ||
      task.stage === 'REVISION_REQUIRED' ||
      task.stage === 'QUALITY_APPROVED',
  ).length;
  const projectGoalComplete = projectGoalIsComplete(execution);

  const availableCandidates = creatorCandidates.filter(
    (candidate) => !execution.creatorTasks.some((task) => task.id === candidate.id),
  );
  return (
    <section className="mx-auto max-w-5xl px-6 pt-6 text-slate-900">
      <div className="rounded-2xl border border-cyan-200 bg-cyan-50/40 p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-cyan-700">项目执行看板</p>
            <h2 className="mt-1 text-xl font-semibold">按达人逐人推进，而不是一次性完成“大任务”</h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
              项目目标：{execution.projectGoal}
            </p>
          </div>
          {projectStatus === 'ACCEPTANCE_PENDING' ? (
            <span className="rounded-full bg-orange-100 px-3 py-1.5 text-sm font-semibold text-orange-800">
              已提交 · 商家验收中
            </span>
          ) : projectGoalComplete ? (
            <span className="rounded-full bg-violet-100 px-3 py-1.5 text-sm font-semibold text-violet-800">
              项目执行完成 · 待提交商家验收
            </span>
          ) : (
            <span className="rounded-full bg-cyan-100 px-3 py-1.5 text-sm font-semibold text-cyan-800">
              项目执行中 · 逐人推进
            </span>
          )}
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <ProgressMetric
            label="目标达人"
            value={`${execution.targetCreatorCount} 位`}
            hint="项目约定交付数量"
          />
          <ProgressMetric
            label="已招募"
            value={`${recruitedCount} / ${execution.targetCreatorCount}`}
            hint={
              remainingRecruitmentCount > 0
                ? `还差 ${remainingRecruitmentCount} 位`
                : '招募名额已满'
            }
          />
          <ProgressMetric
            label="已确认合作"
            value={`${confirmedCount} / ${execution.targetCreatorCount}`}
            hint="达人逐一确认需求与报价"
          />
          <ProgressMetric
            label="审核达标"
            value={`${qualityApprovedCount} / ${execution.targetCreatorCount}`}
            hint={`已提交审核 ${submittedForReviewCount} 位`}
          />
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-100 bg-white p-4">
          <p className="text-sm leading-6 text-slate-700">
            名额招满且每位达人均经商家内容审核达标后，项目进入“待提交商家验收”；由服务商确认后手动提交商家。
          </p>
          {projectStatus === 'READY_FOR_MERCHANT_ACCEPTANCE' ? (
            <button
              className="shrink-0 rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white"
              onClick={onSubmitMerchantAcceptance}
              type="button"
            >
              提交商家验收
            </button>
          ) : remainingRecruitmentCount > 0 ? (
            <button
              className="shrink-0 rounded-lg bg-cyan-600 px-3 py-2 text-sm font-semibold text-white"
              onClick={() => setIsCreatorPickerOpen(true)}
              type="button"
            >
              从达人库选择
            </button>
          ) : null}
        </div>
        <div className="mt-5 grid gap-3">
          {execution.creatorTasks.map((task) => (
            <CreatorTaskCard
              key={task.id}
              onApprove={() => {
                onRecordCreatorQualityApproved(task);
                setSelectedPanel(null);
              }}
              onHandle={() => onHandleCreatorTask(task)}
              onOpenProfile={() => setSelectedPanel({ kind: 'PROFILE', task })}
              onOpenWork={() => setSelectedPanel({ kind: 'WORK', task })}
              task={task}
            />
          ))}
        </div>
        {selectedPanel ? (
          <CreatorExecutionPanel
            onApprove={() => {
              onRecordCreatorQualityApproved(selectedPanel.task);
              setSelectedPanel(null);
            }}
            onClose={() => setSelectedPanel(null)}
            panel={selectedPanel}
          />
        ) : null}
        {isCreatorPickerOpen ? (
          <CreatorPickerModal
            candidates={availableCandidates}
            maxSelection={remainingRecruitmentCount}
            onClose={() => setIsCreatorPickerOpen(false)}
            onConfirm={(candidates) => {
              onAddCreators(candidates);
              setIsCreatorPickerOpen(false);
            }}
          />
        ) : null}
      </div>
    </section>
  );
}

function CreatorTaskCard({
  onApprove,
  onHandle,
  onOpenProfile,
  onOpenWork,
  task,
}: {
  onApprove: () => void;
  onHandle: () => void;
  onOpenProfile: () => void;
  onOpenWork: () => void;
  task: CreatorTask;
}): ReactElement {
  const presentation = creatorTaskPresentation[task.stage];
  const isConfirmed = task.stage !== 'INVITATION_DRAFT' && task.stage !== 'PENDING_CONFIRMATION';
  const isSelfManaged = task.cooperationSource === 'SELF_MANAGED';
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <CreatorAvatar task={task} />
          <div>
            <p className="font-semibold">{task.displayName}</p>
            <p className="mt-1 text-xs text-slate-500">
              {task.platform} · {task.deliverable} · 截止 {task.dueAt}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${isConfirmed ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}
          >
            {isConfirmed ? '已确认合作' : '未确认合作'}
          </span>
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${presentation.className}`}
          >
            {presentation.label}
          </span>
        </div>
      </div>
      {task.issueCount ? (
        <p className="mt-3 text-xs text-rose-700">{task.issueCount} 条待解决 Issue</p>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700"
          onClick={onOpenProfile}
          type="button"
        >
          查看达人信息
        </button>
        <button
          className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 disabled:cursor-not-allowed disabled:text-slate-400"
          disabled={!task.work}
          onClick={onOpenWork}
          type="button"
        >
          查看达人作业
        </button>
        {task.stage === 'CONTENT_REVIEW' ? (
          <button
            className="rounded-lg bg-cyan-600 px-3 py-2 text-xs font-semibold text-white"
            onClick={onApprove}
            type="button"
          >
            确认审批作业
          </button>
        ) : task.stage === 'QUALITY_APPROVED' ? (
          <span className="px-3 py-2 text-xs font-semibold text-emerald-700">作业已审批达标</span>
        ) : task.stage === 'INVITATION_DRAFT' ? (
          <button
            className="rounded-lg bg-cyan-600 px-3 py-2 text-xs font-semibold text-white"
            onClick={onHandle}
            type="button"
          >
            发送合作邀请
          </button>
        ) : task.stage === 'PENDING_CONFIRMATION' && isSelfManaged ? (
          <button
            className="rounded-lg bg-cyan-600 px-3 py-2 text-xs font-semibold text-white"
            onClick={onHandle}
            type="button"
          >
            确认合作
          </button>
        ) : task.stage === 'PENDING_CONFIRMATION' ? (
          <span className="px-3 py-2 text-xs font-semibold text-amber-800">等待达人同意邀请</span>
        ) : task.stage === 'IN_PROGRESS' ? (
          <button
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700"
            onClick={onHandle}
            type="button"
          >
            跟进交付
          </button>
        ) : task.stage === 'REVISION_REQUIRED' ? (
          <button
            className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700"
            onClick={onHandle}
            type="button"
          >
            查看修改 Issue
          </button>
        ) : (
          <span className="px-3 py-2 text-xs font-semibold text-violet-700">等待商家审核作业</span>
        )}
      </div>
    </article>
  );
}

function CreatorPickerModal({
  candidates,
  maxSelection,
  onClose,
  onConfirm,
}: {
  candidates: CreatorCandidate[];
  maxSelection: number;
  onClose: () => void;
  onConfirm: (candidates: CreatorCandidate[]) => void;
}): ReactElement {
  const [query, setQuery] = useState('');
  const [source, setSource] = useState<CreatorCandidate['source'] | 'ALL'>('ALL');
  const [assessment, setAssessment] = useState<CreatorCandidate['collaborationAssessment'] | 'ALL'>(
    'ALL',
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [detailCandidate, setDetailCandidate] = useState<CreatorCandidate | null>(null);
  const remainingSelectionCount = Math.max(maxSelection - selectedIds.length, 0);
  const filtered = candidates.filter(
    (candidate) =>
      (source === 'ALL' || candidate.source === source) &&
      (assessment === 'ALL' || candidate.collaborationAssessment === assessment) &&
      (!query.trim() ||
        `${candidate.displayName} ${candidate.profile} ${candidate.platforms.join(' ')} ${candidate.assessmentReason}`
          .toLocaleLowerCase()
          .includes(query.trim().toLocaleLowerCase())),
  );
  function toggle(id: string): void {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : current.length < maxSelection
          ? [...current, id]
          : current,
    );
  }
  return (
    <CreatorModal
      onClose={onClose}
      title={`从达人库选择（还可添加 ${remainingSelectionCount} 位）`}
    >
      <div className="flex flex-wrap gap-2">
        <input
          aria-label="搜索可添加达人"
          className="min-w-48 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜索达人、标签或平台"
          value={query}
        />
        <select
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          onChange={(event) => setSource(event.target.value as CreatorCandidate['source'] | 'ALL')}
          value={source}
        >
          <option value="ALL">全部来源</option>
          <option value="REGISTERED">达人广场已注册</option>
          <option value="SELF_MANAGED">服务商自建</option>
        </select>
        <select
          aria-label="按合作评估筛选"
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          onChange={(event) =>
            setAssessment(event.target.value as CreatorCandidate['collaborationAssessment'] | 'ALL')
          }
          value={assessment}
        >
          <option value="ALL">全部合作评估</option>
          {Object.entries(creatorAssessmentPresentation).map(([value, presentation]) => (
            <option key={value} value={value}>
              {presentation.label}
            </option>
          ))}
        </select>
      </div>
      <p className="mt-3 text-xs text-slate-500">
        已自动排除当前项目已参与的达人；可从达人广场和服务商自建档案中勾选。
      </p>
      <div className="mt-4 max-h-80 space-y-2 overflow-y-auto">
        {filtered.map((candidate) => {
          const selected = selectedIds.includes(candidate.id);
          const assessmentPresentation =
            creatorAssessmentPresentation[candidate.collaborationAssessment];
          return (
            <div
              className={`flex items-center gap-3 rounded-xl border p-3 ${selected ? 'border-cyan-400 bg-cyan-50' : 'border-slate-200 bg-white'}`}
              key={candidate.id}
            >
              <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                <input
                  checked={selected}
                  disabled={!selected && selectedIds.length >= maxSelection}
                  onChange={() => toggle(candidate.id)}
                  type="checkbox"
                />
                <div
                  className="grid size-10 shrink-0 place-items-center rounded-full bg-cyan-100 bg-cover bg-center text-xs font-bold text-cyan-800"
                  style={
                    candidate.avatarUrl
                      ? { backgroundImage: `url(${candidate.avatarUrl})` }
                      : undefined
                  }
                >
                  {candidate.avatarUrl ? null : candidate.displayName.slice(0, 1)}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{candidate.displayName}</p>
                  <p className="mt-1 text-xs text-slate-600">
                    {candidate.platforms.join(' / ')} · {candidate.followerSummary} ·{' '}
                    {creatorCandidateSourcePresentation[candidate.source]}
                  </p>
                  <span
                    className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${assessmentPresentation.className}`}
                  >
                    {assessmentPresentation.label}
                  </span>
                </div>
              </label>
              <button
                className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                onClick={() => setDetailCandidate(candidate)}
                type="button"
              >
                查看详情
              </button>
            </div>
          );
        })}
        {filtered.length === 0 ? (
          <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
            没有符合条件的可添加达人。
          </p>
        ) : null}
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button
          className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700"
          onClick={onClose}
          type="button"
        >
          取消
        </button>
        <button
          className="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-slate-300"
          disabled={selectedIds.length === 0}
          onClick={() =>
            onConfirm(candidates.filter((candidate) => selectedIds.includes(candidate.id)))
          }
          type="button"
        >
          添加已选 {selectedIds.length} 位
        </button>
      </div>
      {detailCandidate ? (
        <CreatorCandidateDetailModal
          candidate={detailCandidate}
          onClose={() => setDetailCandidate(null)}
        />
      ) : null}
    </CreatorModal>
  );
}

function CreatorCandidateDetailModal({
  candidate,
  onClose,
}: {
  candidate: CreatorCandidate;
  onClose: () => void;
}): ReactElement {
  const assessment = creatorAssessmentPresentation[candidate.collaborationAssessment];
  return (
    <CreatorModal onClose={onClose} title={`${candidate.displayName} · 达人详情`}>
      <div className="flex items-center gap-3">
        <div
          className="grid size-14 shrink-0 place-items-center rounded-full bg-cyan-100 bg-cover bg-center text-lg font-bold text-cyan-800"
          style={
            candidate.avatarUrl ? { backgroundImage: `url(${candidate.avatarUrl})` } : undefined
          }
        >
          {candidate.avatarUrl ? null : candidate.displayName.slice(0, 1)}
        </div>
        <div>
          <p className="font-semibold text-slate-900">{candidate.displayName}</p>
          <p className="mt-1 text-sm text-slate-600">{candidate.profile}</p>
        </div>
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 p-3">
          <p className="text-xs font-medium text-slate-500">覆盖平台</p>
          <p className="mt-1 text-sm font-semibold text-slate-900">
            {candidate.platforms.join(' / ')}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 p-3">
          <p className="text-xs font-medium text-slate-500">粉丝概览</p>
          <p className="mt-1 text-sm font-semibold text-slate-900">{candidate.followerSummary}</p>
        </div>
        <div className="rounded-xl border border-slate-200 p-3">
          <p className="text-xs font-medium text-slate-500">档案来源</p>
          <p className="mt-1 text-sm font-semibold text-slate-900">
            {creatorCandidateSourcePresentation[candidate.source]}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 p-3">
          <p className="text-xs font-medium text-slate-500">合作评估</p>
          <span
            className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${assessment.className}`}
          >
            {assessment.label}
          </span>
        </div>
      </div>
      <div className="mt-4 rounded-xl bg-slate-50 p-3">
        <p className="text-xs font-medium text-slate-500">服务商评估理由</p>
        <p className="mt-1 text-sm leading-6 text-slate-700">{candidate.assessmentReason}</p>
      </div>
      <div className="mt-4 rounded-xl border border-slate-200 p-3">
        <p className="text-xs font-medium text-slate-500">社交平台主页</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {candidate.platforms.map((platform) => {
            const homepageUrl = creatorPlatformHomepageUrl(platform);
            return (
              <a
                className="rounded-lg bg-cyan-50 px-3 py-2 text-sm font-semibold text-cyan-800 hover:bg-cyan-100"
                href={homepageUrl}
                key={platform}
                rel="noreferrer"
                target="_blank"
                title={homepageUrl}
              >
                {platform} 主页 ↗
              </a>
            );
          })}
        </div>
      </div>
    </CreatorModal>
  );
}

function creatorPlatformHomepageUrl(platform: string): string {
  if (platform === '小红书') return 'https://www.xiaohongshu.com';
  if (platform === '抖音') return 'https://www.douyin.com';
  if (platform === 'B站') return 'https://www.bilibili.com';
  if (platform === '视频号') return 'https://channels.weixin.qq.com';
  return 'https://www.example.com';
}

function ProjectAttachmentPreviewModal({
  attachment,
  onClose,
  onDownload,
}: {
  attachment: ProjectAttachment;
  onClose: () => void;
  onDownload: () => void;
}): ReactElement {
  const previewMessage =
    attachment.type === 'IMAGE'
      ? '图片将在此在线展示，便于核对视觉参考。'
      : attachment.type === 'PDF'
        ? 'PDF 已在浏览器预览器中打开，可在线核对内容。'
        : '该附件支持在线查看文件信息；如需编辑或完整打开，请下载后使用本地应用。';
  return (
    <CreatorModal onClose={onClose} title={`在线预览 · ${attachment.name}`}>
      <div className="grid min-h-56 place-items-center rounded-xl border border-dashed border-violet-200 bg-violet-50/60 p-6 text-center">
        <div>
          <span className="inline-flex rounded-xl bg-violet-100 px-3 py-2 text-sm font-bold text-violet-800">
            {attachment.type}
          </span>
          <p className="mt-4 text-sm font-semibold text-slate-900">{attachment.name}</p>
          <p className="mt-1 text-xs text-slate-500">
            {attachment.size} · 上传于 {attachment.uploadedAt}
          </p>
          <p className="mx-auto mt-4 max-w-md text-sm leading-6 text-slate-600">{previewMessage}</p>
        </div>
      </div>
      {attachment.description ? (
        <div className="mt-4 rounded-xl bg-slate-50 p-3 text-sm leading-6 text-slate-700">
          {attachment.description}
        </div>
      ) : null}
      <div className="mt-5 flex justify-end gap-2">
        <button
          className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700"
          onClick={onClose}
          type="button"
        >
          关闭
        </button>
        <button
          className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white"
          onClick={onDownload}
          type="button"
        >
          下载附件
        </button>
      </div>
    </CreatorModal>
  );
}

function CreatorAvatar({ task }: { task: CreatorTask }): ReactElement {
  return (
    <div
      aria-label={`${task.displayName}头像`}
      className="grid size-11 shrink-0 place-items-center rounded-full bg-cyan-100 bg-cover bg-center text-sm font-bold text-cyan-800"
      style={task.avatarUrl ? { backgroundImage: `url(${task.avatarUrl})` } : undefined}
    >
      {task.avatarUrl ? null : task.displayName.slice(0, 1)}
    </div>
  );
}

function CreatorExecutionPanel({
  onApprove,
  onClose,
  panel,
}: {
  onApprove: () => void;
  onClose: () => void;
  panel: { kind: 'PROFILE' | 'WORK'; task: CreatorTask };
}): ReactElement {
  const { task } = panel;
  if (panel.kind === 'PROFILE')
    return (
      <CreatorModal onClose={onClose} title={`${task.displayName} · 达人信息`}>
        <div className="flex items-center gap-3">
          <CreatorAvatar task={task} />
          <p className="text-sm leading-6 text-slate-600">
            {task.profileNote ?? '达人档案待补充。'}
          </p>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {(
            task.socialAccounts ?? [
              {
                platform: task.platform,
                handle: '账号待补充',
                homepageUrl: '#',
                followerSummary: '数据待补充',
              },
            ]
          ).map((account) => (
            <div
              className="rounded-lg border border-slate-200 p-3"
              key={`${account.platform}-${account.handle}`}
            >
              <p className="text-xs font-medium text-slate-500">{account.platform}</p>
              <p className="mt-1 text-sm font-semibold">{account.handle}</p>
              <p className="mt-1 text-xs text-slate-500">{account.followerSummary}</p>
              {account.homepageUrl === '#' ? (
                <span className="mt-2 inline-block text-xs text-slate-400">主页待补充</span>
              ) : (
                <a
                  className="mt-2 inline-block text-xs font-semibold text-cyan-700 hover:underline"
                  href={account.homepageUrl}
                  rel="noreferrer"
                  target="_blank"
                >
                  查看主页 ↗
                </a>
              )}
            </div>
          ))}
        </div>
      </CreatorModal>
    );
  const work = task.work;
  return (
    <CreatorModal onClose={onClose} title={`${task.displayName} · 达人作业`}>
      <p className="text-sm leading-6 text-slate-600">
        提交于 {work?.submittedAt ?? '未提交'} · {work?.summary ?? '暂无可查看作业。'}
      </p>
      {work ? (
        <>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {work.urls.map((item) => (
              <a
                className="rounded-lg border border-violet-100 bg-violet-50 px-3 py-3 text-sm font-semibold text-violet-800 hover:bg-violet-100"
                href={item.url}
                key={item.url}
                rel="noreferrer"
                target="_blank"
              >
                🔗 {item.label} ↗
              </a>
            ))}
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {work.attachments.map((file) => (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3" key={file.id}>
                <p className="text-sm font-medium">{file.name}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {file.type} · {file.size}
                </p>
              </div>
            ))}
          </div>
          {task.stage === 'CONTENT_REVIEW' ? (
            <button
              className="mt-5 rounded-lg bg-cyan-600 px-4 py-2.5 text-sm font-semibold text-white"
              onClick={onApprove}
              type="button"
            >
              确认审批该达人作业
            </button>
          ) : null}
        </>
      ) : null}
    </CreatorModal>
  );
}

function SubmitApplicationConfirmModal({
  onClose,
  onConfirm,
  project,
}: {
  onClose: () => void;
  onConfirm: () => void;
  project: Project;
}): ReactElement {
  return (
    <CreatorModal onClose={onClose} title="确认提交合作申请">
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <h4 className="font-semibold text-slate-900">{project.title}</h4>
          <p className="mt-1 text-xs text-slate-500">商家：{project.merchant}</p>
        </div>
        <p className="text-sm leading-6 text-slate-600">
          确定要向商家「<span className="font-medium text-slate-900">{project.merchant}</span>
          」提交该项目的合作申请吗？
        </p>
        <div className="rounded-xl border border-amber-200/70 bg-amber-50 p-3.5 text-xs leading-5 text-amber-800">
          <p className="font-semibold">提示说明：</p>
          <ul className="mt-1 list-disc pl-4 space-y-1">
            <li>提交申请后，项目状态将变更为“已申请待审核”。</li>
            <li>商家审核通过后方可建立合作关联，并开展后续达人招募与履约。</li>
          </ul>
        </div>
        <div className="mt-6 flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
          <button
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            onClick={onClose}
            type="button"
          >
            取消
          </button>
          <button
            className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-violet-700"
            onClick={onConfirm}
            type="button"
          >
            确认提交
          </button>
        </div>
      </div>
    </CreatorModal>
  );
}

function CreatorModal({
  children,
  onClose,
  title,
}: {
  children: ReactNode;
  onClose: () => void;
  title: string;
}): ReactElement {
  return (
    <div
      aria-modal="true"
      className="fixed inset-0 z-50 grid place-items-center bg-slate-950/45 p-4"
      onClick={onClose}
      role="dialog"
    >
      <div
        className="max-h-[min(720px,calc(100vh-2rem))] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-semibold text-slate-950">{title}</h3>
          <button
            className="rounded-lg px-2 py-1 text-sm font-semibold text-slate-600 hover:bg-slate-100"
            onClick={onClose}
            type="button"
          >
            关闭
          </button>
        </div>
        <div className="mt-5">{children}</div>
      </div>
    </div>
  );
}

function ProgressMetric({
  hint,
  label,
  value,
}: {
  hint: string;
  label: string;
  value: string;
}): ReactElement {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3.5">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-semibold text-slate-950">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{hint}</p>
    </div>
  );
}

function ProjectRoadmap({
  applicationStatus,
  execution,
  source,
  status,
}: {
  applicationStatus?: ProjectApplicationStatus;
  execution?: ProjectExecution | null;
  source: ProjectSource;
  status: DemoStatus;
}): ReactElement {
  const projectGoalComplete = Boolean(execution && projectGoalIsComplete(execution));
  const currentIndex =
    source === 'MERCHANT_OPEN' && applicationStatus !== undefined
      ? 0
      : status === 'SETTLEMENT_PENDING' ||
          status === 'SETTLEMENT_PARTIAL' ||
          status === 'INCOME_AVAILABLE'
        ? 4
        : status === 'ACCEPTANCE_PENDING'
          ? 3
          : projectGoalComplete || status === 'READY_FOR_MERCHANT_ACCEPTANCE'
            ? 2
            : status === 'FUNDED' ||
                status === 'PENDING_SELECTION' ||
                status === 'PENDING_CONFIRMATION' ||
                status === 'CONTENT_REVIEW' ||
                status === 'REVISION_REQUIRED' ||
                status === 'PENDING_PUBLICATION' ||
                status === 'PUBLISHED_VERIFIED'
              ? 1
              : 0;
  const steps = ['项目接入', '项目执行中', '待提交商家验收', '商家验收', '收益结算'];
  const pendingTask = currentProjectPendingTask(
    status,
    source,
    applicationStatus,
    projectGoalComplete,
  );
  return (
    <section className="mt-4">
      <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">商业项目路线图</h2>
          <p className="rounded-md bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-900">
            当前待办：{pendingTask}
          </p>
        </div>
        <ol aria-label="商业项目路线图节点" className="mt-3 grid grid-cols-5 gap-2">
          {steps.map((title, index) => {
            const state =
              index < currentIndex ? 'completed' : index === currentIndex ? 'current' : 'pending';
            const style =
              state === 'completed'
                ? 'bg-emerald-600 text-white'
                : state === 'current'
                  ? 'bg-violet-600 text-white'
                  : 'bg-slate-100 text-slate-400';
            return (
              <li className="min-w-0" key={title}>
                <div className="flex items-center gap-1.5">
                  <div
                    className={`grid size-5 shrink-0 place-items-center rounded-full text-[10px] font-bold ${style}`}
                  >
                    {state === 'completed' ? '✓' : index + 1}
                  </div>
                  <p
                    className={`truncate text-xs font-medium ${state === 'pending' ? 'text-slate-500' : 'text-slate-900'}`}
                  >
                    {title}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

function FilterGroup({ children, label }: { children: ReactNode; label: string }): ReactElement {
  return (
    <div>
      <p className="text-xs font-semibold text-slate-500">{label}</p>
      <div className="mt-2 flex flex-wrap gap-2">{children}</div>
    </div>
  );
}
function SourceFilter({
  current,
  label,
  onSelect,
  value,
}: {
  current: ProjectSource | 'ALL';
  label: string;
  onSelect: (value: ProjectSource | 'ALL') => void;
  value: ProjectSource | 'ALL';
}): ReactElement {
  return (
    <button
      className={`rounded-full px-3 py-1.5 text-sm font-semibold ${current === value ? 'bg-cyan-600 text-white' : 'bg-slate-100 text-slate-600'}`}
      onClick={() => onSelect(value)}
      type="button"
    >
      {label}
    </button>
  );
}
const creatorTaskPresentation: Record<CreatorTaskStage, { label: string; className: string }> = {
  INVITATION_DRAFT: { label: '待发送合作邀请', className: 'bg-slate-100 text-slate-700' },
  PENDING_CONFIRMATION: { label: '待达人确认', className: 'bg-amber-50 text-amber-800' },
  IN_PROGRESS: { label: '内容制作中', className: 'bg-sky-50 text-sky-700' },
  CONTENT_REVIEW: { label: '待商家 Issue 审核', className: 'bg-violet-50 text-violet-700' },
  REVISION_REQUIRED: { label: '待修改', className: 'bg-rose-50 text-rose-700' },
  QUALITY_APPROVED: { label: '审核达标', className: 'bg-emerald-50 text-emerald-700' },
};

function projectStatusTitle(status: DemoStatus): string {
  if (
    [
      'FUNDED',
      'PENDING_SELECTION',
      'PENDING_CONFIRMATION',
      'CONTENT_REVIEW',
      'REVISION_REQUIRED',
      'PENDING_PUBLICATION',
      'PUBLISHED_VERIFIED',
    ].includes(status)
  )
    return '项目执行中';
  if (status === 'READY_FOR_MERCHANT_ACCEPTANCE') return '待提交商家验收';
  if (status === 'ACCEPTANCE_PENDING') return '商家验收中';
  if (['SETTLEMENT_PENDING', 'SETTLEMENT_PARTIAL', 'INCOME_AVAILABLE'].includes(status))
    return '收益结算';
  return statusPresentation[status].title;
}

function associatedProjectProgressMatches(
  status: DemoStatus,
  filter: Exclude<AssociatedProjectProgressFilter, 'ALL'>,
): boolean {
  if (filter === 'PENDING_ACTIONS') return pendingActionProjectStatuses.includes(status);
  if (filter === 'EXECUTING')
    return [
      'FUNDED',
      'PENDING_SELECTION',
      'PENDING_CONFIRMATION',
      'CONTENT_REVIEW',
      'REVISION_REQUIRED',
      'PENDING_PUBLICATION',
      'PUBLISHED_VERIFIED',
    ].includes(status);
  if (filter === 'READY_FOR_MERCHANT_ACCEPTANCE') return status === 'READY_FOR_MERCHANT_ACCEPTANCE';
  if (filter === 'ACCEPTANCE_PENDING') return status === 'ACCEPTANCE_PENDING';
  return ['SETTLEMENT_PENDING', 'SETTLEMENT_PARTIAL', 'INCOME_AVAILABLE'].includes(status);
}

function projectExecutionFor(project: Project): ProjectExecution {
  if (project.execution) return project.execution;
  const targetCreatorCount = project.status === 'FUNDED' ? 5 : 3;
  const allApproved =
    project.status === 'READY_FOR_MERCHANT_ACCEPTANCE' ||
    project.status === 'ACCEPTANCE_PENDING' ||
    project.status === 'SETTLEMENT_PENDING' ||
    project.status === 'SETTLEMENT_PARTIAL' ||
    project.status === 'INCOME_AVAILABLE';
  const reviewStage: CreatorTaskStage =
    project.status === 'REVISION_REQUIRED'
      ? 'REVISION_REQUIRED'
      : project.status === 'CONTENT_REVIEW'
        ? 'CONTENT_REVIEW'
        : project.status === 'PENDING_CONFIRMATION'
          ? 'PENDING_CONFIRMATION'
          : project.status === 'FUNDED'
            ? 'IN_PROGRESS'
            : allApproved
              ? 'QUALITY_APPROVED'
              : 'CONTENT_REVIEW';
  const creatorTasks = Array.from(
    { length: allApproved ? targetCreatorCount : Math.max(targetCreatorCount - 1, 1) },
    (_, index): CreatorTask => ({
      id: `${project.id}-creator-${index + 1}`,
      displayName: `合作达人 ${index + 1}`,
      platform: '合作平台待确认',
      deliverable: '按项目需求交付内容',
      dueAt: '按项目排期',
      stage: index === 0 && reviewStage === 'REVISION_REQUIRED' ? 'REVISION_REQUIRED' : reviewStage,
      issueCount: index === 0 && reviewStage === 'REVISION_REQUIRED' ? 1 : undefined,
    }),
  );
  return {
    targetCreatorCount,
    projectGoal: '完成项目约定的达人内容交付并达到商家验收标准。',
    creatorTasks,
  };
}

function creatorTaskFromCandidate(candidate: CreatorCandidate): CreatorTask {
  return {
    id: candidate.id,
    displayName: candidate.displayName,
    avatarUrl: candidate.avatarUrl,
    profileNote: candidate.profile,
    platform: candidate.platforms[0] ?? '待确认平台',
    cooperationSource: candidate.source,
    deliverable: '按项目需求确认',
    dueAt: '待确认排期',
    stage: candidate.source === 'SELF_MANAGED' ? 'PENDING_CONFIRMATION' : 'INVITATION_DRAFT',
    socialAccounts: candidate.platforms.map((platform) => ({
      platform,
      handle: `@${candidate.displayName}`,
      homepageUrl:
        platform === '小红书'
          ? 'https://www.xiaohongshu.com'
          : platform === '抖音'
            ? 'https://www.douyin.com'
            : 'https://www.bilibili.com',
      followerSummary: candidate.followerSummary,
    })),
  };
}

export function projectGoalIsComplete(execution: ProjectExecution): boolean {
  return (
    execution.creatorTasks.length >= execution.targetCreatorCount &&
    execution.creatorTasks.every((task) => task.stage === 'QUALITY_APPROVED')
  );
}

function creatorTaskActionMessage(projectTitle: string, task: CreatorTask): string {
  if (task.stage === 'PENDING_CONFIRMATION')
    return `「${task.displayName}」的合作邀请已发送，当前等待达人在达人端同意。`;
  if (task.stage === 'IN_PROGRESS')
    return `正在跟进「${projectTitle}」中「${task.displayName}」的内容制作与交付排期。`;
  if (task.stage === 'REVISION_REQUIRED')
    return `已打开「${task.displayName}」的 ${task.issueCount ?? 0} 条结构化审核 Issue，需解决后重新提交。`;
  return `「${task.displayName}」已提交内容，当前等待商家按结构化 Issue 完成审核。`;
}

function currentProjectPendingTask(
  status: DemoStatus,
  source: ProjectSource,
  applicationStatus?: ProjectApplicationStatus,
  projectGoalComplete = false,
): string {
  if (source === 'MERCHANT_OPEN') {
    return applicationStatus === 'AVAILABLE'
      ? '提交服务商合作申请'
      : applicationStatus === 'PENDING_REVIEW'
        ? '等待商家审核服务商申请'
        : '等待商家重开申请';
  }
  if (status === 'READY_FOR_MERCHANT_ACCEPTANCE') return '核对项目执行明细后，手动提交商家验收';
  if (status === 'ACCEPTANCE_PENDING') return '等待商家完成项目级验收';
  if (projectGoalComplete) return '核对项目执行明细后，手动提交商家验收';
  if (status === 'PENDING_PUBLICATION') return '达人按要求发布内容并提交发布链接';
  if (status === 'PENDING_CONFIRMATION') return '达人确认需求快照与商业版本';
  if (status === 'CONTENT_REVIEW') return '商家按结构化 Issue 审核内容';
  if (status === 'REVISION_REQUIRED') return '达人完成待解决的审核 Issue';
  if (status === 'PUBLISHED_VERIFIED') return '等待商家验收发布结果';
  if (
    status === 'SETTLEMENT_PENDING' ||
    status === 'SETTLEMENT_PARTIAL' ||
    status === 'INCOME_AVAILABLE'
  )
    return '确认各受益方结算结果与失败重试';
  if (status === 'FUNDED' || status === 'PENDING_SELECTION') return '匹配并推荐适合本项目的达人';
  return '完成服务商项目接入与协作边界确认';
}
