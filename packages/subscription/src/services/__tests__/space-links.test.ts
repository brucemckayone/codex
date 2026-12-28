/** The addresses of a portal's plan, in its space and for a course of none. */
import { describe, expect, it } from 'vitest';
import { courseManageUrl, coursePageUrl } from '../space-links';

const PLATFORM = 'https://revelations.studio';
const course = (over: Partial<Parameters<typeof coursePageUrl>[1]> = {}) => ({
  courseSlug: 'bone-deep',
  courseGone: false,
  orgSlug: 'marrow',
  ...over,
});

describe('where a portal subscriber is sent', () => {
  it.each([
    'marrow',
    'yoga-studio',
  ])('looks after it in its space: %s', (orgSlug) => {
    const space = `https://${orgSlug}.revelations.studio`;
    expect(courseManageUrl('production', orgSlug, PLATFORM)).toBe(
      `${space}/account/subscriptions`
    );
    expect(coursePageUrl('production', course({ orgSlug }), PLATFORM)).toBe(
      `${space}/journeys/bone-deep`
    );
    // Gone, it has no page: the space's own start.
    expect(
      coursePageUrl(
        'production',
        course({ orgSlug, courseGone: true }),
        PLATFORM
      )
    ).toBe(`${space}/`);
  });

  it('a course of no space: the platform page, the only one that lists it', () => {
    const page = `${PLATFORM}/account/subscriptions`;
    expect(courseManageUrl('production', null, PLATFORM)).toBe(page);
    expect(
      coursePageUrl('production', course({ orgSlug: null }), PLATFORM)
    ).toBe(page);
  });
});
