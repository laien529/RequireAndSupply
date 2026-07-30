import { DomainError } from '@creator-collab/shared';

export function assertSubmissionState(status: string, kind: 'CONTENT' | 'ISSUE_RESOLUTION'): void {
  const expected = kind === 'CONTENT' ? 'IN_PROGRESS' : 'REVISION_REQUIRED';
  if (status !== expected) {
    throw new DomainError({
      code: 'SUBMISSION_STATE_CONFLICT',
      title: `当前合作不能提交${kind === 'CONTENT' ? '内容' : '问题解决版本'}`,
      status: 409,
    });
  }
}

export function assertPublicationApprovable(
  status: string,
  unresolvedCriticalIssues: number,
): void {
  if (status !== 'CONTENT_SUBMITTED') {
    throw new DomainError({
      code: 'PUBLICATION_APPROVAL_STATE_CONFLICT',
      title: '当前合作没有待批准内容',
      status: 409,
    });
  }
  if (unresolvedCriticalIssues > 0) {
    throw new DomainError({
      code: 'CRITICAL_REVIEW_ISSUES_OPEN',
      title: '存在未关闭的关键审核问题',
      status: 409,
    });
  }
}
