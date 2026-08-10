import { describe, expect, it } from 'vitest';

import { resolveTheme } from './theme';

describe('resolveTheme', () => {
  it('prefers an explicitly saved user choice over the system preference', () => {
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('light', true)).toBe('light');
  });

  it('uses the system preference only when no saved choice is available', () => {
    expect(resolveTheme(null, true)).toBe('dark');
    expect(resolveTheme('unsupported', false)).toBe('light');
  });
});
