import { describe, expect, it } from 'vitest';
import { assertPublicHttpsUrl, isLocalHostname } from './public-url.policy.js';

describe('public URL policy', () => {
  it('accepts only structurally public HTTPS URLs', () => {
    expect(() => assertPublicHttpsUrl('https://creator.example/video/1')).not.toThrow();
    expect(() => assertPublicHttpsUrl('http://creator.example/video/1')).toThrow(/公开 HTTPS/);
    expect(() => assertPublicHttpsUrl('https://user:pass@creator.example/video/1')).toThrow(
      /公开 HTTPS/,
    );
  });
  it('rejects obvious local host names before a worker request', () => {
    expect(isLocalHostname('localhost')).toBe(true);
    expect(isLocalHostname('metadata.internal')).toBe(true);
    expect(isLocalHostname('creator.example')).toBe(false);
  });
});
