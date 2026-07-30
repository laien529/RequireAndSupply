import { describe, expect, it } from 'vitest';

import { assertPublicationApprovable, assertSubmissionState } from './submissions.policy.js';

describe('submission and review policy', () => {
  it('allows a first submission only from IN_PROGRESS', () => {
    expect(() => assertSubmissionState('IN_PROGRESS', 'CONTENT')).not.toThrow();
    expect(() => assertSubmissionState('REVISION_REQUIRED', 'CONTENT')).toThrow(
      expect.objectContaining({ code: 'SUBMISSION_STATE_CONFLICT' }),
    );
  });

  it('requires a revision-required collaboration for an issue resolution', () => {
    expect(() => assertSubmissionState('REVISION_REQUIRED', 'ISSUE_RESOLUTION')).not.toThrow();
    expect(() => assertSubmissionState('IN_PROGRESS', 'ISSUE_RESOLUTION')).toThrow(
      expect.objectContaining({ code: 'SUBMISSION_STATE_CONFLICT' }),
    );
  });

  it('blocks publication approval when a critical issue remains open', () => {
    expect(() => assertPublicationApprovable('CONTENT_SUBMITTED', 1)).toThrow(
      expect.objectContaining({ code: 'CRITICAL_REVIEW_ISSUES_OPEN' }),
    );
    expect(() => assertPublicationApprovable('CONTENT_SUBMITTED', 0)).not.toThrow();
  });
});
