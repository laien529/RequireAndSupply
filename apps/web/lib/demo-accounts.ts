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
    id: '00000000-0000-4000-8000-000000000101',
    portal: 'merchant',
    displayName: '陈商家',
    organizationName: 'Demo Brand',
    role: '商家超级管理员',
    email: 'merchant@example.test',
  },
  creator: {
    id: '00000000-0000-4000-8000-000000000103',
    portal: 'creator',
    displayName: '林达人',
    organizationName: 'Creator A Studio',
    role: '达人工作室所有者',
    email: 'creator-a@example.test',
  },
  mcn: {
    id: '00000000-0000-4000-8000-000000000102',
    portal: 'mcn',
    displayName: '周运营',
    organizationName: 'Demo MCN',
    role: 'MCN 超级管理员',
    email: 'mcn@example.test',
  },
};
