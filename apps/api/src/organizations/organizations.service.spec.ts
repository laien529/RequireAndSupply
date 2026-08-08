import { describe, expect, it, vi } from 'vitest';

import { DomainError } from '@creator-collab/shared';

import type { SqlExecutor } from '../database/database.service.js';
import { assertExpectedVersion, readIdempotency } from './organizations.service.js';

describe('critical-action safeguards', () => {
  it('returns the original idempotent response for the same request', async () => {
    const query = vi
      .fn()
      .mockResolvedValue({ rows: [{ request_hash: 'same', response: { id: 'result' } }] });
    const response = await readIdempotency<{ id: string }>(
      { query } as unknown as SqlExecutor,
      'scope',
      'key',
      'same',
    );
    expect(response).toEqual({ id: 'result' });
    expect(query).toHaveBeenCalledOnce();
  });

  it('rejects reuse of an idempotency key with a changed request', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [{ request_hash: 'original', response: {} }] });
    await expect(
      readIdempotency({ query } as unknown as SqlExecutor, 'scope', 'key', 'different'),
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED' });
  });

  it('rejects stale expected versions before a lifecycle write', () => {
    expect(() => assertExpectedVersion(3, 2)).toThrow(DomainError);
    expect(() => assertExpectedVersion(3, 3)).not.toThrow();
  });

  it('throws DomainError when version conflict occurs during membership update', () => {
    expect(() => assertExpectedVersion(5, 4)).toThrowError(
      expect.objectContaining({ code: 'VERSION_CONFLICT' }),
    );
  });
});
