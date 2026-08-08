import { NextResponse } from 'next/server';

import {
  createDemoSession,
  demoSessionMaxAge,
  demoSessionRememberMaxAge,
  getDemoSessionCookieName,
  isDemoPortal,
  verifyDemoCredentials,
} from '../../../../lib/demo-auth';

type LoginRequest = {
  email?: unknown;
  password?: unknown;
  portal?: unknown;
  remember?: unknown;
};

export async function POST(request: Request): Promise<NextResponse> {
  let body: LoginRequest;

  try {
    body = (await request.json()) as LoginRequest;
  } catch {
    return NextResponse.json(
      { code: 'AUTH_INVALID_REQUEST', message: '请输入邮箱和密码。' },
      { status: 400 },
    );
  }

  if (
    !isDemoPortal(body.portal) ||
    typeof body.email !== 'string' ||
    typeof body.password !== 'string'
  ) {
    return NextResponse.json(
      { code: 'AUTH_INVALID_REQUEST', message: '请输入邮箱和密码。' },
      { status: 400 },
    );
  }

  const account = verifyDemoCredentials(body.portal, body.email, body.password);
  if (!account) {
    return NextResponse.json(
      { code: 'AUTH_INVALID_CREDENTIALS', message: '账号、密码或登录入口不匹配。' },
      { status: 401 },
    );
  }

  const remember = typeof body.remember === 'boolean' ? body.remember : true;
  const cookieMaxAge = remember ? demoSessionRememberMaxAge : demoSessionMaxAge;

  const response = NextResponse.json({
    account: {
      displayName: account.displayName,
      organizationName: account.organizationName,
      role: account.role,
    },
    redirectTo: `/${account.portal}`,
  });
  response.cookies.set({
    name: getDemoSessionCookieName(account.portal),
    value: createDemoSession(account, remember),
    httpOnly: true,
    maxAge: cookieMaxAge,
    path: '/',
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  });

  return response;
}
