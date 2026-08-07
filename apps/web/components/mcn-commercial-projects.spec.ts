import { describe, expect, it } from 'vitest';

import { projectGoalIsComplete, type ProjectExecution } from './mcn-commercial-projects';

const baseExecution: ProjectExecution = {
  targetCreatorCount: 2,
  projectGoal: '两位达人均完成审核达标。',
  creatorTasks: [
    { id: 'creator-1', displayName: '达人 1', platform: '小红书', deliverable: '图文', dueAt: '明天', stage: 'QUALITY_APPROVED' },
    { id: 'creator-2', displayName: '达人 2', platform: '抖音', deliverable: '视频', dueAt: '明天', stage: 'CONTENT_REVIEW' },
  ],
};

describe('service-provider project execution', () => {
  it('moves to merchant acceptance only after recruitment is full and every creator is quality-approved', () => {
    expect(projectGoalIsComplete(baseExecution)).toBe(false);
    expect(projectGoalIsComplete({
      ...baseExecution,
      creatorTasks: baseExecution.creatorTasks.map((task) => ({ ...task, stage: 'QUALITY_APPROVED' as const })),
    })).toBe(true);
    expect(projectGoalIsComplete({ ...baseExecution, targetCreatorCount: 3 })).toBe(false);
  });
});
