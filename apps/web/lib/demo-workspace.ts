import type { Portal } from './demo-accounts';

export const DEMO_STATUSES = [
  'DRAFT',
  'FUNDED',
  'PENDING_SELECTION',
  'PENDING_CONFIRMATION',
  'CONTENT_REVIEW',
  'REVISION_REQUIRED',
  'PUBLISHED_VERIFIED',
  'ACCEPTANCE_PENDING',
  'SETTLEMENT_PENDING',
  'SETTLEMENT_PARTIAL',
  'ACTIVE',
  'SUSPENDED',
  'INCOME_AVAILABLE',
  'READ',
] as const;

export type DemoStatus = (typeof DEMO_STATUSES)[number];

export const statusPresentation: Record<DemoStatus, { title: string; description: string; className: string }> = {
  DRAFT: { title: '待发布', description: '信息尚未对外发布。', className: 'bg-slate-100 text-slate-700' },
  FUNDED: { title: '资金已托管', description: '预算已锁定，可继续选择达人。', className: 'bg-emerald-50 text-emerald-700' },
  PENDING_SELECTION: { title: '待选择达人', description: '请确认合作人选。', className: 'bg-amber-50 text-amber-700' },
  PENDING_CONFIRMATION: { title: '待确认合作', description: '需确认需求快照与商业版本。', className: 'bg-violet-50 text-violet-700' },
  CONTENT_REVIEW: { title: '内容待审核', description: '需要通过结构化 Issue 审核。', className: 'bg-sky-50 text-sky-700' },
  REVISION_REQUIRED: { title: '待修改', description: '存在待解决的审核 Issue。', className: 'bg-rose-50 text-rose-700' },
  PUBLISHED_VERIFIED: { title: '发布已验证', description: '平台已验证客观发布事实。', className: 'bg-cyan-50 text-cyan-700' },
  ACCEPTANCE_PENDING: { title: '待验收', description: '等待商家验收；争议时不自动验收。', className: 'bg-orange-50 text-orange-700' },
  SETTLEMENT_PENDING: { title: '待结算', description: '验收完成后等待结算。', className: 'bg-indigo-50 text-indigo-700' },
  SETTLEMENT_PARTIAL: { title: '部分结算', description: '仅失败收款方可单独重试。', className: 'bg-rose-50 text-rose-700' },
  ACTIVE: { title: '生效中', description: '当前关系或规则正在生效。', className: 'bg-emerald-50 text-emerald-700' },
  SUSPENDED: { title: '已暂停', description: '暂停期间不能用于新增合作。', className: 'bg-slate-100 text-slate-700' },
  INCOME_AVAILABLE: { title: '可结算', description: '收益已进入本期可结算范围。', className: 'bg-emerald-50 text-emerald-700' },
  READ: { title: '已读', description: '消息已处理。', className: 'bg-slate-100 text-slate-600' },
};

export type DemoWorkspaceRow = {
  actionLabel: string;
  id: string;
  metadata: string[];
  nextStatus?: DemoStatus;
  status: DemoStatus;
  title: string;
  updatedAt: string;
};

export type DemoWorkspaceModule = {
  description: string;
  name: string;
  rows: DemoWorkspaceRow[];
};

const row = (
  id: string,
  title: string,
  status: DemoStatus,
  metadata: string[],
  updatedAt: string,
  actionLabel: string,
  nextStatus?: DemoStatus,
): DemoWorkspaceRow => ({ actionLabel, id, metadata, nextStatus, status, title, updatedAt });

export const portalModules: Record<Portal, DemoWorkspaceModule[]> = {
  merchant: [
    {
      name: '推广',
      description: '创建、发布并跟进每个推广的名额、预算和申请情况。',
      rows: [
        row('campaign-autumn', '秋日焕新穿搭推广', 'FUNDED', ['预算 ¥48,000', '8 / 12 个名额', '28 份申请'], '今天 10:20', '查看申请'),
        row('campaign-summer', '夏日通勤防晒推广', 'DRAFT', ['预算 ¥30,000', '0 / 8 个名额', '需求待完善'], '昨天 16:40', '继续编辑'),
        row('campaign-home', '周末居家好物推广', 'PENDING_SELECTION', ['预算 ¥18,000', '5 / 6 个名额', '预算已托管'], '7 月 28 日', '选择达人', 'PENDING_CONFIRMATION'),
      ],
    },
    {
      name: '合作',
      description: '按合作阶段查看内容审核、发布验证与验收情况。',
      rows: [
        row('collab-yu', '余小满 × 秋日焕新', 'CONTENT_REVIEW', ['合作标价 ¥6,000', '截止 7 月 31 日', '待您审核初稿'], '今天 09:12', '开始审核', 'REVISION_REQUIRED'),
        row('collab-lin', '林一 × 周末居家好物', 'PENDING_CONFIRMATION', ['合作标价 ¥4,500', '达人预计实收 ¥3,600', 'MCN 佣金已披露'], '昨天 14:28', '查看商业版本'),
        row('collab-tang', '唐果 × 夏日通勤防晒', 'ACCEPTANCE_PENDING', ['发布已验证', '验收截止 8 月 1 日', '无争议'], '7 月 28 日', '验收结果', 'SETTLEMENT_PENDING'),
      ],
    },
    {
      name: '达人',
      description: '浏览候选达人、历史合作和当前可用档期。',
      rows: [
        row('creator-yu', '余小满', 'ACTIVE', ['生活方式 · 52.8 万粉丝', '合作完成率 98%', '可档期 8 月上旬'], '今天 09:00', '邀请合作'),
        row('creator-lin', '林一', 'ACTIVE', ['穿搭 · 18.6 万粉丝', '由 明澈 MCN 管理', '可档期 8 月中旬'], '昨天 17:10', '查看资料'),
        row('creator-tang', '唐果', 'ACTIVE', ['美妆 · 31.2 万粉丝', '合作完成率 96%', '可档期 8 月下旬'], '7 月 28 日', '查看资料'),
      ],
    },
    {
      name: '资金',
      description: '查看托管、可用余额和待结算金额；所有数额均为演示数据。',
      rows: [
        row('fund-1', '秋日焕新穿搭推广托管', 'FUNDED', ['托管 ¥48,000', '已分配 ¥30,000', '可用 ¥18,000'], '今天 10:20', '查看资金构成'),
        row('fund-2', '唐果合作结算', 'SETTLEMENT_PENDING', ['应付 ¥5,200', '已发布并验证', '等待验收'], '7 月 28 日', '查看结算快照'),
        row('fund-3', '六月好物推广退款', 'SETTLEMENT_PARTIAL', ['退款处理中 ¥1,800', '需按 Price Item 计算', '无可重复扣款'], '7 月 26 日', '查看退款规则'),
      ],
    },
    {
      name: '消息',
      description: '集中处理申请、审核和验收提醒。',
      rows: [
        row('message-1', '余小满提交了内容初稿', 'CONTENT_REVIEW', ['秋日焕新穿搭推广', '请在截止前审核', '待办提醒'], '12 分钟前', '查看审核'),
        row('message-2', '周末居家好物有新申请', 'PENDING_SELECTION', ['新增 3 位候选达人', '预算已托管', '系统通知'], '2 小时前', '标为已读', 'READ'),
        row('message-3', '唐果发布结果等待验收', 'ACCEPTANCE_PENDING', ['72 小时保护期已开始', '无争议', '系统通知'], '昨天', '标为已读', 'READ'),
      ],
    },
    {
      name: '组织设置',
      description: '查看组织成员和模拟权限配置。',
      rows: [
        row('member-1', '陈商家', 'ACTIVE', ['商家超级管理员', '可管理资金与组织', '当前登录账号'], '今天', '查看权限'),
        row('member-2', '张运营', 'ACTIVE', ['推广运营', '可创建推广与审核内容', '不含资金权限'], '7 月 27 日', '查看权限'),
        row('member-3', '李财务', 'ACTIVE', ['财务专员', '可查看资金与结算', '不含审核权限'], '7 月 25 日', '查看权限'),
      ],
    },
  ],
  creator: [
    {
      name: '任务广场',
      description: '浏览与账号定位匹配的推广机会；申请仅为本地演示。',
      rows: [
        row('task-1', '夏日通勤防晒推广', 'FUNDED', ['合作报价 ¥5,000', '图文 + 短视频', '截止 8 月 6 日'], '今天 10:12', '查看任务'),
        row('task-2', '秋日焕新穿搭推广', 'FUNDED', ['合作报价 ¥6,000', '短视频', '8 月 3 日截止申请'], '今天 09:50', '申请合作', 'PENDING_SELECTION'),
        row('task-3', '周末居家好物推广', 'PENDING_SELECTION', ['合作报价 ¥4,500', '图文', '可选 MCN 服务'], '昨天 18:20', '查看任务'),
      ],
    },
    {
      name: '我的合作',
      description: '按当前阶段推进合作；接受前须确认不可变需求和商业快照。',
      rows: [
        row('creator-collab-1', '林一 × 周末居家好物', 'PENDING_CONFIRMATION', ['合作标价 ¥4,500', 'MCN 佣金 ¥900', '预计实收 ¥3,600'], '今天 09:30', '确认商业版本', 'CONTENT_REVIEW'),
        row('creator-collab-2', '林一 × 夏日通勤防晒', 'REVISION_REQUIRED', ['合作标价 ¥5,000', '1 个结构化 Issue', '修改截止明天 18:00'], '昨天 15:10', '处理 Issue', 'CONTENT_REVIEW'),
        row('creator-collab-3', '林一 × 冰感清洁计划', 'PUBLISHED_VERIFIED', ['合作标价 ¥3,800', '发布链接已验证', '等待商家验收'], '7 月 28 日', '提交结果'),
      ],
    },
    {
      name: '内容与审核',
      description: '提交版本并针对清晰、可验证的 Issue 逐项处理。',
      rows: [
        row('content-1', '夏日通勤防晒 · 内容版本 2', 'REVISION_REQUIRED', ['Issue：补充防水实验镜头', '截止明天 18:00', '商家已标注时间点'], '今天 08:40', '提交修改', 'CONTENT_REVIEW'),
        row('content-2', '周末居家好物 · 内容版本 1', 'CONTENT_REVIEW', ['已提交 2 小时', '等待商家审核', '需求快照 v1'], '今天 10:10', '查看提交'),
        row('content-3', '冰感清洁计划 · 发布结果', 'PUBLISHED_VERIFIED', ['链接已验证', '已提交数据截图', '等待验收'], '7 月 28 日', '查看结果'),
      ],
    },
    {
      name: '收入',
      description: '查看预计实收与结算进度，所有收益均已按 Demo 商业快照拆分。',
      rows: [
        row('income-1', '周末居家好物合作', 'PENDING_CONFIRMATION', ['合作标价 ¥4,500', 'MCN 佣金 ¥900', '预计实收 ¥3,600'], '今天 09:30', '查看商业明细'),
        row('income-2', '冰感清洁计划', 'SETTLEMENT_PENDING', ['达人应收 ¥3,800', '商家验收后结算', '无 MCN 扣除'], '7 月 28 日', '查看结算快照'),
        row('income-3', '六月出行好物', 'INCOME_AVAILABLE', ['已结算 ¥6,200', '到账账户：尾号 5086', '结算单已生成'], '7 月 20 日', '查看结算单'),
      ],
    },
    {
      name: '消息',
      description: '查看任务邀请、审核 Issue 和结算通知。',
      rows: [
        row('creator-message-1', '商家邀请你参与秋日焕新推广', 'PENDING_CONFIRMATION', ['报价与合作周期已附', '可查看后再决定', '商家消息'], '30 分钟前', '查看邀请'),
        row('creator-message-2', '内容版本 2 有 1 个待处理 Issue', 'REVISION_REQUIRED', ['需补充防水实验镜头', '截止明天 18:00', '审核通知'], '今天 08:42', '标为已读', 'READ'),
        row('creator-message-3', '六月出行好物已结算', 'INCOME_AVAILABLE', ['¥6,200 已生成结算单', '可查看明细', '结算通知'], '7 月 20 日', '标为已读', 'READ'),
      ],
    },
    {
      name: '工作室设置',
      description: '查看账号、内容定位和收款资料。',
      rows: [
        row('creator-profile', '林一内容工作室', 'ACTIVE', ['达人工作室所有者', '穿搭 / 生活方式', '资料完整度 92%'], '今天', '编辑资料'),
        row('creator-account', '结算账户', 'ACTIVE', ['尾号 5086', '实名认证已完成', '仅显示脱敏信息'], '7 月 15 日', '查看资料'),
      ],
    },
  ],
  mcn: [
    {
      name: '项目',
      description: '跟进 MCN 参与的项目和达人供给进度。',
      rows: [
        row('mcn-project-1', '秋日焕新穿搭推广', 'FUNDED', ['商家：星河品牌', '供给达人 4 位', '服务费 ¥2,000'], '今天 10:20', '查看项目'),
        row('mcn-project-2', '周末居家好物推广', 'PENDING_CONFIRMATION', ['商家：星河品牌', '林一待确认', '佣金规则已冻结'], '今天 09:30', '跟进达人'),
        row('mcn-project-3', '冰感清洁计划', 'ACCEPTANCE_PENDING', ['供给达人 2 位', '发布已验证', '等待商家验收'], '7 月 28 日', '查看项目'),
      ],
    },
    {
      name: '达人',
      description: '管理 MCN 与达人之间的有效关系和默认收费规则。',
      rows: [
        row('mcn-creator-1', '林一内容工作室', 'ACTIVE', ['佣金：合作收入的 20%', '计算基数：达人合作收入', '有效期至 2027-06-30'], '今天 09:30', '查看关系'),
        row('mcn-creator-2', '余小满工作室', 'ACTIVE', ['服务费：每单 ¥500', '商家额外支付', '有效期至 2026-12-31'], '昨天 15:20', '查看关系'),
        row('mcn-creator-3', '沐沐创作社', 'SUSPENDED', ['暂停日期 2026-07-20', '暂停期间不可新增合作', '历史合作不受影响'], '7 月 20 日', '查看关系'),
      ],
    },
    {
      name: '合作',
      description: '查看商业预览、收益拆分和达人推进状态。',
      rows: [
        row('mcn-collab-1', '林一 × 周末居家好物', 'PENDING_CONFIRMATION', ['合作标价 ¥4,500', 'MCN 佣金 ¥900', '达人预计实收 ¥3,600'], '今天 09:30', '查看商业预览'),
        row('mcn-collab-2', '余小满 × 秋日焕新', 'CONTENT_REVIEW', ['合作标价 ¥6,000', 'MCN 服务费 ¥500', '达人收入不受影响'], '今天 09:12', '协作审核'),
        row('mcn-collab-3', '林一 × 冰感清洁计划', 'PUBLISHED_VERIFIED', ['达人应收 ¥3,800', 'MCN 佣金 ¥0', '等待商家验收'], '7 月 28 日', '查看结果'),
      ],
    },
    {
      name: '审核协作',
      description: '协助达人按 Issue 推进内容；平台只验证客观发布事实。',
      rows: [
        row('mcn-review-1', '林一 · 夏日通勤防晒', 'REVISION_REQUIRED', ['1 个开放 Issue', '补充防水实验镜头', '截止明天 18:00'], '今天 08:42', '提醒达人'),
        row('mcn-review-2', '余小满 · 秋日焕新', 'CONTENT_REVIEW', ['初稿已提交', '等待商家审核', '无新增需求'], '今天 09:12', '查看内容'),
        row('mcn-review-3', '林一 · 冰感清洁计划', 'PUBLISHED_VERIFIED', ['发布链接验证通过', '审美不由平台判定', '等待验收'], '7 月 28 日', '查看验证'),
      ],
    },
    {
      name: '收入与结算',
      description: '按收益类型查看可结算收入与失败收款方的独立重试状态。',
      rows: [
        row('mcn-income-1', '林一 × 周末居家好物佣金', 'PENDING_CONFIRMATION', ['预计 MCN 收益 ¥900', '费率 20%', '达人确认前已披露'], '今天 09:30', '查看快照'),
        row('mcn-income-2', '余小满 × 秋日焕新服务费', 'INCOME_AVAILABLE', ['MCN 服务费 ¥500', '商家额外支付', '可随结算单查看'], '今天 09:12', '查看结算单'),
        row('mcn-income-3', '六月出行好物 MCN 收款', 'SETTLEMENT_PARTIAL', ['MCN 收款失败 ¥1,240', '达人已成功结算', '仅可重试本收款方'], '7 月 26 日', '查看失败原因', 'SETTLEMENT_PENDING'),
      ],
    },
    {
      name: '消息',
      description: '查看达人确认、审核协作与结算异常通知。',
      rows: [
        row('mcn-message-1', '林一待确认周末居家好物合作', 'PENDING_CONFIRMATION', ['商业预览已生成', '佣金已明确展示', '需在接受前确认'], '30 分钟前', '提醒达人'),
        row('mcn-message-2', '林一的内容有待处理 Issue', 'REVISION_REQUIRED', ['商家已创建结构化问题', '截止明天 18:00', '审核协作'], '今天 08:42', '标为已读', 'READ'),
        row('mcn-message-3', '六月出行好物 MCN 收款失败', 'SETTLEMENT_PARTIAL', ['达人收款不受影响', '支持单独重试', '结算通知'], '7 月 26 日', '查看结算'),
      ],
    },
    {
      name: '组织设置',
      description: '查看服务商组织成员和其模拟权限范围。',
      rows: [
        row('mcn-member-1', '周运营', 'ACTIVE', ['MCN 超级管理员', '可管理关系、项目与结算', '当前登录账号'], '今天', '查看权限'),
        row('mcn-member-2', '吴经纪', 'ACTIVE', ['达人经纪', '可管理达人关系', '不含结算权限'], '昨天', '查看权限'),
        row('mcn-member-3', '赵结算', 'ACTIVE', ['结算专员', '可查看结算与重试', '不含合作编辑权限'], '7 月 21 日', '查看权限'),
      ],
    },
  ],
};
