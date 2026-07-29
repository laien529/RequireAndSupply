export interface RetryableOutboxState { publishedAt: Date | null; lastError: string | null; lockedAt: Date | null; }

export function canRetryOutboxEvent(state: RetryableOutboxState, now: Date): boolean {
  return state.publishedAt === null && (state.lastError !== null || (state.lockedAt !== null && state.lockedAt.getTime() <= now.getTime() - 120_000));
}
