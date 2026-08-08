import { NextResponse } from 'next/server';

import {
  DEMO_SESSION_COOKIE,
  getDemoSessionCookieName,
  isDemoPortal,
  PORTALS,
} from '../../../../lib/demo-auth';

type LogoutRequest = {
  portal?: unknown;
};

export async function POST(request: Request): Promise<NextResponse> {
  let portal: unknown;
  try {
    const body = (await request.json()) as LogoutRequest;
    portal = body.portal;
  } catch {
    // Body is optional
  }

  const response = NextResponse.json({ ok: true });

  const cookiesToClear = isDemoPortal(portal)
    ? [getDemoSessionCookieName(portal)]
    : [...PORTALS.map((p) => getDemoSessionCookieName(p)), DEMO_SESSION_COOKIE];

  for (const cookieName of cookiesToClear) {
    response.cookies.set({
      name: cookieName,
      value: '',
      httpOnly: true,
      maxAge: 0,
      path: '/',
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    });
  }

  return response;
}
