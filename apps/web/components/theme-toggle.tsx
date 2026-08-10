'use client';

import { resolveTheme, themeStorageKey, type Theme } from '../lib/theme';

function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  if (theme === 'dark') {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
}

function SunIcon() {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height="18"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
      width="18"
    >
      <circle cx="12" cy="12" r="5" />
      <line x1="12" x2="12" y1="1" y2="3" />
      <line x1="12" x2="12" y1="21" y2="23" />
      <line x1="4.22" x2="5.64" y1="4.22" y2="5.64" />
      <line x1="18.36" x2="19.78" y1="18.36" y2="19.78" />
      <line x1="1" x2="3" y1="12" y2="12" />
      <line x1="21" x2="23" y1="12" y2="12" />
      <line x1="4.22" x2="5.64" y1="19.78" y2="18.36" />
      <line x1="18.36" x2="19.78" y1="5.64" y2="4.22" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height="18"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
      width="18"
    >
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  );
}

export function ThemeToggle() {
  function toggleTheme(): void {
    const currentTheme = document.documentElement.dataset.theme;
    const activeTheme: Theme =
      currentTheme === 'dark' || currentTheme === 'light'
        ? currentTheme
        : resolveTheme(null, window.matchMedia('(prefers-color-scheme: dark)').matches);
    const nextTheme = activeTheme === 'light' ? 'dark' : 'light';
    applyTheme(nextTheme);
    try {
      window.localStorage.setItem(themeStorageKey, nextTheme);
    } catch {
      // 浏览器隐私设置可能禁止本地存储；当前页面仍已切换主题。
    }
  }

  return (
    <button
      aria-label="切换主题"
      className="theme-toggle"
      onClick={toggleTheme}
      title="切换主题"
      type="button"
    >
      <span className="theme-toggle__sun"><SunIcon /></span>
      <span className="theme-toggle__moon"><MoonIcon /></span>
    </button>
  );
}
