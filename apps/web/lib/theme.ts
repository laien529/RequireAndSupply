export type Theme = 'light' | 'dark';

export const themeStorageKey = 'collab-one-theme';

export function resolveTheme(savedTheme: string | null, prefersDark: boolean): Theme {
  if (savedTheme === 'dark' || savedTheme === 'light') {
    return savedTheme;
  }
  return prefersDark ? 'dark' : 'light';
}

export const themeInitializationScript = `
(() => {
  let savedTheme = null;
  try {
    savedTheme = window.localStorage.getItem('${themeStorageKey}');
  } catch {}

  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  const theme = savedTheme === 'dark' || savedTheme === 'light'
    ? savedTheme
    : prefersDark
      ? 'dark'
      : 'light';
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  root.classList.toggle('dark', theme === 'dark');
})();
`;
