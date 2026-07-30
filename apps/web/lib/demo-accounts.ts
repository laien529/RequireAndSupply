export const PORTALS = ['merchant', 'creator', 'mcn'] as const;

export type Portal = (typeof PORTALS)[number];

export type DemoAccount = {
  id: string;
  portal: Portal;
  displayName: string;
  organizationName: string;
  role: string;
  email: string;
};

export const DEMO_ACCOUNTS: Record<Portal, DemoAccount> = {
  merchant: {
    id: 'demo-merchant-admin',
    portal: 'merchant',
    displayName: '陈商家',
    organizationName: '星河品牌管理有限公司',
    role: '商家超级管理员',
    email: 'merchant.admin@demo.creator-collab.local',
  },
  creator: {
    id: 'demo-creator-owner',
    portal: 'creator',
    displayName: '林达人',
    organizationName: '林一内容工作室',
    role: '达人工作室所有者',
    email: 'creator.owner@demo.creator-collab.local',
  },
  mcn: {
    id: 'demo-mcn-admin',
    portal: 'mcn',
    displayName: '周运营',
    organizationName: '明澈 MCN',
    role: 'MCN 超级管理员',
    email: 'mcn.admin@demo.creator-collab.local',
  },
};
