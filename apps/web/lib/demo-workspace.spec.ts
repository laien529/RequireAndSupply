import { describe, expect, it } from 'vitest';

import { DEMO_STATUSES, portalModules, statusPresentation } from './demo-workspace';
import { PORTALS } from './demo-accounts';
import { portalContent } from './portal';

describe('demo workspace fixtures', () => {
  it('covers every non-home navigation module for all portals', () => {
    for (const portal of PORTALS) {
      expect(portalModules[portal].map((module) => module.name)).toEqual(portalContent[portal].navigation.slice(1));
    }
  });

  it('gives each fixture status a presentation instead of rendering raw status codes', () => {
    for (const status of DEMO_STATUSES) {
      expect(statusPresentation[status].title).not.toBe(status);
    }
  });
});
