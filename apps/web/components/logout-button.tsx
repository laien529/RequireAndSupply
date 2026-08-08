'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import type { Portal } from '../lib/demo-accounts';

export function LogoutButton({ portal }: { portal?: Portal }) {
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  async function logout(): Promise<void> {
    setIsLoggingOut(true);
    await fetch('/api/auth/logout', {
      body: JSON.stringify({ portal }),
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
    });
    router.push(portal ? `/${portal}/login` : '/');
    router.refresh();
  }

  return (
    <button
      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
      disabled={isLoggingOut}
      onClick={logout}
      type="button"
    >
      {isLoggingOut ? '退出中…' : '退出登录'}
    </button>
  );
}
