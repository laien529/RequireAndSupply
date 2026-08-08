import { createHmac, timingSafeEqual } from 'node:crypto';

import { PORTALS, SYSTEM_ACCOUNTS, type UserAccount, type Portal } from './accounts';

export { PORTALS, SYSTEM_ACCOUNTS as DEMO_ACCOUNTS, type UserAccount as DemoAccount, type Portal } from './accounts';

type SystemUser = UserAccount & {
  password: string;
};

type SessionPayload = {
  exp: number;
  portal: Portal;
  userId: string;
};

const systemUsers: Record<Portal, SystemUser> = {
  merchant: { ...SYSTEM_ACCOUNTS.merchant, password: 'MerchantAdmin2026!' },
  creator: { ...SYSTEM_ACCOUNTS.creator, password: 'CreatorOwner2026!' },
  mcn: { ...SYSTEM_ACCOUNTS.mcn, password: 'McnAdmin2026!' },
};

export const SESSION_COOKIE = 'creator_collab_session';
export const DEMO_SESSION_COOKIE = SESSION_COOKIE;

export function getSessionCookieName(portal: Portal): string {
  return `creator_collab_session_${portal}`;
}

export function getDemoSessionCookieName(portal: Portal): string {
  return `creator_collab_demo_session_${portal}`;
}

const sessionLifetimeSeconds = 8 * 60 * 60;

function sessionSecret(): string {
  return process.env.SESSION_SECRET ?? process.env.DEMO_SESSION_SECRET ?? 'creator-collab-session-secret';
}

function sign(value: string): string {
  return createHmac('sha256', sessionSecret()).update(value).digest('base64url');
}

function isPortal(value: string): value is Portal {
  return PORTALS.includes(value as Portal);
}

export function isValidPortal(value: unknown): value is Portal {
  return typeof value === 'string' && isPortal(value);
}
export const isDemoPortal = isValidPortal;

export function verifyCredentials(
  portal: Portal,
  email: string,
  password: string,
): UserAccount | null {
  const user = systemUsers[portal];

  if (user.email !== email.trim().toLowerCase() || user.password !== password) {
    return null;
  }

  return SYSTEM_ACCOUNTS[portal];
}
export const verifyDemoCredentials = verifyCredentials;

export const sessionMaxAge = sessionLifetimeSeconds;
export const demoSessionMaxAge = sessionMaxAge;
export const sessionRememberMaxAge = 30 * 24 * 60 * 60;
export const demoSessionRememberMaxAge = sessionRememberMaxAge;

export function createSession(
  account: UserAccount,
  remember = true,
  now = Date.now(),
): string {
  const lifetime = remember ? sessionRememberMaxAge : sessionLifetimeSeconds;
  const payload: SessionPayload = {
    exp: Math.floor(now / 1000) + lifetime,
    portal: account.portal,
    userId: account.id,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');

  return `${encodedPayload}.${sign(encodedPayload)}`;
}
export const createDemoSession = createSession;

export function readSession(token: string | undefined, now = Date.now()): UserAccount | null {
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
      !isValidPortal(payload.portal) ||
      typeof payload.userId !== 'string' ||
      typeof payload.exp !== 'number' ||
      payload.exp <= Math.floor(now / 1000)
    ) {
      return null;
    }

    const account = SYSTEM_ACCOUNTS[payload.portal];
    return account.id === payload.userId ? account : null;
  } catch {
    return null;
  }
}
export const readDemoSession = readSession;
