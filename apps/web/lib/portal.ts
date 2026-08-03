import type { Portal } from './demo-accounts';
import type { DemoStatus } from './demo-workspace';

export type PortalContent = {
  accent: string;
  eyebrow: string;
  pageTitle: string;
  summary: string;
  primaryAction: string;
  navigation: string[];
  metrics: Array<{ label: string; value: string; hint: string; targetPage: string; statusFilter?: DemoStatus }>;
  todos: Array<{ title: string; description: string; urgency: '今天处理' | '本周处理' | '待关注'; targetPage: string; targetRecordId?: string }>;
};

export const portalContent: Record<Portal, PortalContent> = {
  merchant: {
    accent: 'bg-violet-600',
    eyebrow: '商家工作台',
    pageTitle: '推广与合作，一目了然',
    summary: '从创建推广、托管资金到验收结算，所有关键节点都在同一个协作空间内完成。',
    primaryAction: '创建推广',
    navigation: ['首页', '推广', '合作', '达人', '资金', '消息', '组织设置'],
    metrics: [
      { label: '进行中的推广', value: '12', hint: '2 个待补充托管资金', targetPage: '推广', statusFilter: 'FUNDED' },
      { label: '待处理申请', value: '28', hint: '5 位达人待选择', targetPage: '推广', statusFilter: 'PENDING_SELECTION' },
      { label: '待审核内容', value: '6', hint: '今天到期 2 项', targetPage: '合作', statusFilter: 'CONTENT_REVIEW' },
      { label: '待验收结果', value: '3', hint: '72 小时自动验收保护中', targetPage: '合作', statusFilter: 'ACCEPTANCE_PENDING' },
    ],
    todos: [
      { title: '选择「秋日焕新」推广合作达人', description: '已有 8 位符合条件的达人申请，预算已完成托管。', urgency: '今天处理', targetPage: '推广', targetRecordId: 'campaign-autumn' },
      { title: '审核 2 份内容提交', description: '请通过结构化 Issue 提出需要调整的具体问题。', urgency: '今天处理', targetPage: '合作', targetRecordId: 'collab-yu' },
      { title: '验收发布结果', description: '3 个已验证发布等待验收；争议中的合作不会自动验收。', urgency: '待关注', targetPage: '合作', targetRecordId: 'collab-tang' },
    ],
  },
  creator: {
    accent: 'bg-rose-500',
    eyebrow: '达人工作台',
    pageTitle: '把每一次合作，做成可持续的作品',
    summary: '查看适合自己的推广、确认清晰报价，并按审核 Issue 高效推进内容交付。',
    primaryAction: '浏览任务广场',
    navigation: ['首页', '任务广场', '我的合作', '内容与审核', '收入', '消息', '工作室设置'],
    metrics: [
      { label: '待确认合作', value: '2', hint: '报价与预计实收已冻结', targetPage: '我的合作', statusFilter: 'PENDING_CONFIRMATION' },
      { label: '待提交内容', value: '3', hint: '最近截止于明天 18:00', targetPage: '内容与审核', statusFilter: 'CONTENT_REVIEW' },
      { label: '待处理 Issue', value: '1', hint: '有明确修改项待解决', targetPage: '内容与审核', statusFilter: 'REVISION_REQUIRED' },
      { label: '本月预计收入', value: '¥12,800', hint: '已扣除已确认 MCN 佣金', targetPage: '收入', statusFilter: 'INCOME_AVAILABLE' },
    ],
    todos: [
      { title: '确认「夏日通勤穿搭」合作', description: '请确认需求快照、商业版本与预计实收后接受合作。', urgency: '今天处理', targetPage: '我的合作', targetRecordId: 'creator-collab-1' },
      { title: '提交短视频初稿', description: '合作方已明确素材要求；提交后可在同处处理审核 Issue。', urgency: '本周处理', targetPage: '内容与审核', targetRecordId: 'content-2' },
      { title: '补充发布结果', description: '发布已验证，提交链接和数据截图即可进入商家验收。', urgency: '待关注', targetPage: '内容与审核', targetRecordId: 'content-3' },
    ],
  },
  mcn: {
    accent: 'bg-cyan-600',
    eyebrow: '服务商 / MCN 工作台',
    pageTitle: '管理达人协作，也看清每一笔收益',
    summary: '统一跟进达人关系、合作商业版本与多受益方结算，避免收益规则在合作后被覆盖。',
    primaryAction: '查看达人关系',
    navigation: ['首页', '项目', '达人', '合作', '审核协作', '收入与结算', '消息', '组织设置'],
    metrics: [
      { label: '待跟进合作', value: '9', hint: '3 个达人待确认合作', targetPage: '合作', statusFilter: 'PENDING_CONFIRMATION' },
      { label: '有效达人关系', value: '46', hint: '4 条收费规则待复核', targetPage: '达人', statusFilter: 'ACTIVE' },
      { label: '本月可结算收入', value: '¥8,640', hint: '来自服务费与佣金', targetPage: '收入与结算', statusFilter: 'INCOME_AVAILABLE' },
      { label: '结算异常', value: '1', hint: '单收款方失败，可独立重试', targetPage: '收入与结算', statusFilter: 'SETTLEMENT_PARTIAL' },
    ],
    todos: [
      { title: '确认达人「林一」的商业预览', description: '达人接受前需明确展示佣金、计算基数与预计实收。', urgency: '今天处理', targetPage: '合作', targetRecordId: 'mcn-collab-1' },
      { title: '处理一笔失败的 MCN 收款', description: '其他受益方已成功结算，重试不会重复支付达人。', urgency: '今天处理', targetPage: '收入与结算', targetRecordId: 'mcn-income-3' },
      { title: '复核默认收费规则', description: '新规则仅适用于后续合作，不会影响已冻结的商业版本。', urgency: '本周处理', targetPage: '达人', targetRecordId: 'mcn-creator-1' },
    ],
  },
};
