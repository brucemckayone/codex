import { describe, expect, it } from 'vitest';
import { groundOf, landOf } from './lands';

const SPACE = '/_org/[slug]/(space)';

describe('the ground a page stands on', () => {
  it('is dark inside a portal, and paper everywhere else', () => {
    expect(groundOf(`${SPACE}/journeys/[journeySlug]/dashboard`)).toBe('dark');
    for (const route of [SPACE, `${SPACE}/portals`, `${SPACE}/explore`, null]) {
      expect(groundOf(route)).toBeUndefined();
    }
    expect(groundOf('/_org/[slug]/studio/journeys')).toBeUndefined();
  });

  it('has no land at its end where it is dark', () => {
    expect(landOf(`${SPACE}/journeys/[journeySlug]/dashboard`)).toBeUndefined();
    expect(landOf(SPACE)).toBe('sea');
  });
});
