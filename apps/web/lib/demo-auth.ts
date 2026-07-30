import { createHmac, timingSafeEqual } from 'node:crypto';

import { DEMO_ACCOUNTS, PORTALS, type DemoAccount, type Portal } from './demo-accounts';

export { DEMO_ACCOUNTS, PORTALS, type DemoAccount, type Portal } from './demo-accounts';

type DemoUser = DemoAccount & {
  password: string;
};

type SessionPayload = {
  exp: number;
  portal: Portal;
  userId: string;
};

const demoUsers: Record<Portal, DemoUser> = {
  merchant: { ...DEMO_ACCOUNTS.merchant, password: 'MerchantAdmin2026!' },
  creator: { ...DEMO_ACCOUNTS.creator, password: 'CreatorOwner2026!' },
  mcn: { ...DEMO_ACCOUNTS.mcn, password: 'McnAdmin2026!' },
};

export const DEMO_SESSION_COOKIE = 'creator_collab_demo_session';
const sessionLifetimeSeconds = 8 * 60 * 60;

function sessionSecret(): string {
  return process.env.DEMO_SESSION_SECRET ?? 'creator-collab-local-demo-session-only';
}

function sign(value: string): string {
  return createHmac('sha256', sessionSecret()).update(value).digest('base64url');
}

function isPortal(value: string): value is Portal {
  return PORTALS.includes(value as Portal);
}

export function isDemoPortal(value: unknown): value is Portal {
  return typeof value === 'string' && isPortal(value);
}

export function verifyDemoCredentials(
  portal: Portal,
  email: string,
  password: string,
): DemoAccount | null {
  const user = demoUsers[portal];

  if (user.email !== email.trim().toLowerCase() || user.password !== password) {
    return null;
  }

  return DEMO_ACCOUNTS[portal];
}

export function createDemoSession(account: DemoAccount, now = Date.now()): string {
  const payload: SessionPayload = {
    exp: Math.floor(now / 1000) + sessionLifetimeSeconds,
    portal: account.portal,
    userId: account.id,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');

  return `${encodedPayload}.${sign(encodedPayload)}`;
}

export function readDemoSession(token: string | undefined, now = Date.now()): DemoAccount | null {
  if (!token) {
    return null;
  }

  const [encodedPayload, signature, ...extraParts] = token.split('.');
  if (!encodedPayload || !signature || extraParts.length > 0) {
    return null;
  }

  const expectedSignature = sign(encodedPayload);
  const receivedSignature = Buffer.from(signature);
  const expectedSignatureBuffer = Buffer.from(expectedSignature);

  if (
    receivedSignature.length !== expectedSignatureBuffer.length ||
    !timingSafeEqual(receivedSignature, expectedSignatureBuffer)
  ) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as Partial<SessionPayload>;
    if (
      !isDemoPortal(payload.portal) ||
      typeof payload.userId !== 'string' ||
      typeof payload.exp !== 'number' ||
      payload.exp <= Math.floor(now / 1000)
    ) {
      return null;
    }

    const account = DEMO_ACCOUNTS[payload.portal];
    return account.id === payload.userId ? account : null;
  } catch {
    return null;
  }
}

export const demoSessionMaxAge = sessionLifetimeSeconds;
