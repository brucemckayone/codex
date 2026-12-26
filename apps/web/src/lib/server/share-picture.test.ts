import { describe, expect, it } from 'vitest';
import { withShare } from './share-picture';

const BASE = 'https://content-api.test';
const PATH = '/api/content/public/share/topic/t-1/1600x900-0a1b2c3d.jpg';

describe('withShare', () => {
  it('makes the whole picture of what content-api says', () => {
    expect(withShare({ id: 't-1', sharePath: PATH }, BASE, 'Roots')).toEqual({
      id: 't-1',
      share: { url: `${BASE}${PATH}`, width: 1200, height: 675, alt: 'Roots' },
    });
  });

  it('says no size where the address records none', () => {
    const { share } = withShare(
      { sharePath: '/api/content/public/share/piece/p/picture.jpg' },
      BASE,
      'A film'
    );
    expect(share).toMatchObject({ width: null, height: null });
  });

  it('is null where there is no picture, and absent where the read does not say', () => {
    expect(withShare({ sharePath: null }, BASE, 'x')).toEqual({ share: null });
    const older: { id: string; sharePath?: string | null } = { id: 'a' };
    expect(withShare(older, BASE, 'x')).toEqual({ id: 'a' });
  });
});
