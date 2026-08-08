export const PORTALS = ['merchant', 'creator', 'mcn'] as const;

export type Portal = (typeof PORTALS)[number];

export type UserAccount = {
  id: string;
  portal: Portal;
  displayName: string;
  organizationName: string;
  role: string;
  email: string;
};

export type DemoAccount = UserAccount;

export const SYSTEM_ACCOUNTS: Record<Portal, UserAccount> = {
  merchant: {
    id: '00000000-0000-4000-8000-000000000101',
    portal: 'merchant',
    displayName: '陈商家',
    organizationName: '星河品牌',
    role: '商家超级管理员',
    email: 'merchant@example.test',
  },
  creator: {
    id: '00000000-0000-4000-8000-000000000103',
    portal: 'creator',
    displayName: '林达人',
    organizationName: '林一内容工作室',
    role: '达人工作室所有者',
    email: 'creator-a@example.test',
  },
  mcn: {
    id: '00000000-0000-4000-8000-000000000102',
    portal: 'mcn',
    displayName: 'C运营',
    organizationName: '星芒文化传媒（MCN）',
    role: 'MCN 超级管理员',
    email: 'mcn@example.test',
  },
};

export const DEMO_ACCOUNTS = SYSTEM_ACCOUNTS;
