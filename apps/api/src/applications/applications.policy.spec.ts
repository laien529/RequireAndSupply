import { describe, expect, it } from 'vitest';
import { DomainError } from '@creator-collab/shared';
import {
  assertApplicationSelectable,
  assertApplicationWithdrawable,
  assertCapacityAvailable,
  assertInvitationRespondable,
  assertSelectionExpiry,
  assertTaskRecruiting,
} from './applications.policy.js';

function codeOf(fn: () => void): string {
  try {
    fn();
  } catch (error) {
    return (error as DomainError).code;
  }
  throw new Error('expected a domain error');
}

describe('applications policy', () => {
  it('allows only APPLIED applications to be withdrawn or selected', () => {
    expect(() => assertApplicationWithdrawable('APPLIED')).not.toThrow();
    expect(() => assertApplicationSelectable('APPLIED')).not.toThrow();
    expect(codeOf(() => assertApplicationWithdrawable('SELECTED'))).toBe(
      'APPLICATION_STATE_CONFLICT',
    );
    expect(codeOf(() => assertApplicationSelectable('WITHDRAWN'))).toBe(
      'APPLICATION_STATE_CONFLICT',
    );
  });

  it('refuses non-recruiting tasks and exhausted capacity', () => {
    expect(codeOf(() => assertTaskRecruiting('DRAFT'))).toBe('TASK_NOT_RECRUITING');
    expect(codeOf(() => assertCapacityAvailable(1, 1))).toBe('TASK_CAPACITY_FULL');
  });

  it('does not permit expired invitations or a past selection expiry', () => {
    const now = new Date('2026-07-28T00:00:00.000Z');
    expect(codeOf(() => assertInvitationRespondable('PENDING', now, now))).toBe(
      'INVITATION_EXPIRED',
    );
    expect(codeOf(() => assertSelectionExpiry(now, now))).toBe('SELECTION_EXPIRY_INVALID');
  });
});
