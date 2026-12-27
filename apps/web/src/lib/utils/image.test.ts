/**
 * Thumbnail size swapping. Only a URL that ends in one of the stored sizes
 * (`{dir}/sm|md|lg|xl.webp`) has siblings to swap to (Codex-kk9nv.4). A
 * directory named for the picture's size (`{w}x{h}-{nonce}`, Codex-kk9nv.5)
 * also has `xl`, and its files are never wider than the picture.
 */
import { describe, expect, it } from 'vitest';
import {
  cappedSizes,
  clampedSizes,
  containSizes,
  coverCropSizes,
  getShareImage,
  getThumbnailDimensions,
  getThumbnailSrcset,
  getThumbnailUrl,
  headPicture,
} from './image';

const SIZED = 'https://cdn.example.test/u1/avatar/md.webp';
/** A 1600x900 upload's folder (sizes in the address since kk9nv.5). */
const FOLDER =
  'https://cdn.example.test/u1/content-thumbnails/c1/1600x900-0a1b2c3d';

describe('getThumbnailUrl', () => {
  it('swaps a stored size for its sibling', () => {
    expect(getThumbnailUrl(SIZED, 'lg')).toBe(
      'https://cdn.example.test/u1/avatar/lg.webp'
    );
    expect(getThumbnailUrl(SIZED, 'sm')).toBe(
      'https://cdn.example.test/u1/avatar/sm.webp'
    );
  });

  it('swaps from an xl URL too: its directory has every size', () => {
    expect(
      getThumbnailUrl('https://cdn.example.test/p1/hero/xl.webp', 'lg')
    ).toBe('https://cdn.example.test/p1/hero/lg.webp');
  });

  it('answers xl only where the directory has one', () => {
    expect(getThumbnailUrl(`${FOLDER}/lg.webp`, 'xl')).toBe(
      `${FOLDER}/xl.webp`
    );
    // An older upload has sm/md/lg only, so its largest is lg.
    expect(getThumbnailUrl(SIZED, 'xl')).toBe(
      'https://cdn.example.test/u1/avatar/lg.webp'
    );
  });

  it.each([
    [
      'an OAuth provider avatar',
      'https://lh3.googleusercontent.com/a/abc123=s96-c',
    ],
    ['a legacy seed image', 'https://cdn.example.test/seed/thumb.jpg'],
    ['an external picture', 'https://images.example.org/photo.png'],
  ])('leaves %s unchanged, which has no sized siblings', (_what, url) => {
    expect(getThumbnailUrl(url, 'lg')).toBe(url);
  });
});

describe('getThumbnailSrcset', () => {
  it('offers the three stored sizes of an older upload', () => {
    expect(getThumbnailSrcset(SIZED)).toBe(
      [
        'https://cdn.example.test/u1/avatar/sm.webp 200w',
        'https://cdn.example.test/u1/avatar/md.webp 400w',
        'https://cdn.example.test/u1/avatar/lg.webp 800w',
      ].join(', ')
    );
  });

  it('offers all four sizes of a folder that records its size', () => {
    expect(getThumbnailSrcset(`${FOLDER}/lg.webp`)).toBe(
      [
        `${FOLDER}/sm.webp 200w`,
        `${FOLDER}/md.webp 400w`,
        `${FOLDER}/lg.webp 800w`,
        `${FOLDER}/xl.webp 1600w`,
      ].join(', ')
    );
  });

  it('never offers a file as wider than the picture, and lists a width once', () => {
    // A 300px upload: md, lg and xl were all written 300 wide.
    const small = 'https://cdn.example.test/avatars/u2/300x200-ffffffff';
    expect(getThumbnailSrcset(`${small}/lg.webp`)).toBe(
      [`${small}/sm.webp 200w`, `${small}/md.webp 300w`].join(', ')
    );
  });

  it('offers nothing for a URL with no sized siblings', () => {
    expect(getThumbnailSrcset('https://cdn.example.test/seed/thumb.jpg')).toBe(
      ''
    );
  });
});

describe('getThumbnailDimensions', () => {
  it('reads the picture size a folder records', () => {
    expect(getThumbnailDimensions(`${FOLDER}/md.webp`)).toEqual({
      width: 1600,
      height: 900,
    });
  });

  it.each([
    ['an older upload', SIZED],
    ['an external picture', 'https://images.example.org/1600x900-0a1b2c3d.png'],
    ['nothing', null],
  ])('is null for %s', (_what, url) => {
    expect(getThumbnailDimensions(url)).toBeNull();
  });
});

describe('coverCropSizes', () => {
  it('scales the slot by how much wider than the frame the picture is drawn', () => {
    // 16:9 into 3:4 is (16/9) / (3/4) = 2.37x the tile's width.
    expect(coverCropSizes('min(15rem, 82vw)', 3 / 4, `${FOLDER}/md.webp`)).toBe(
      'calc(min(15rem, 82vw) * 2.37)'
    );
  });

  it('keeps the slot when the picture is no wider than its frame', () => {
    expect(coverCropSizes('20rem', 16 / 9, `${FOLDER}/md.webp`)).toBe('20rem');
    expect(
      coverCropSizes(
        '20rem',
        16 / 9,
        'https://cdn.example.test/a/900x1600-0a1b2c3d/md.webp'
      )
    ).toBe('20rem');
  });

  it('keeps the slot when the size is unknown', () => {
    expect(coverCropSizes('20rem', 3 / 4, SIZED)).toBe('20rem');
  });

  it("takes the slot's assumed ratio for a picture that does not record its size", () => {
    // A video poster is 16:9 but never records it: in a 3:4 tile it is still
    // drawn 2.37x the tile's width.
    expect(coverCropSizes('20rem', 3 / 4, SIZED, 16 / 9)).toBe(
      'calc(20rem * 2.37)'
    );
    // A recorded size wins over the assumption.
    expect(
      coverCropSizes(
        '20rem',
        3 / 4,
        'https://cdn.example.test/a/900x1600-0a1b2c3d/md.webp',
        16 / 9
      )
    ).toBe('20rem');
  });

  it('scales every length of a sizes list and keeps its media conditions', () => {
    // A condition cannot sit inside calc(), and commas inside min() are not
    // entry separators.
    expect(
      coverCropSizes(
        '(min-width: 64rem) min(calc((100vw - 6rem) / 3), 25rem), (min-width: 40rem) 50vw, calc(100vw - 2rem)',
        3 / 4,
        `${FOLDER}/md.webp`
      )
    ).toBe(
      '(min-width: 64rem) calc(min(calc((100vw - 6rem) / 3), 25rem) * 2.37), (min-width: 40rem) calc(50vw * 2.37), calc(calc(100vw - 2rem) * 2.37)'
    );
  });

  it('keeps a condition of more than one group whole', () => {
    // Taking only the first group put the rest inside calc(), which the
    // browser drops without a word.
    expect(
      coverCropSizes(
        '(min-width: 40rem) and (max-width: 63.9375rem) 50vw, not (min-width: 40rem) 100vw, 20rem',
        3 / 4,
        `${FOLDER}/md.webp`
      )
    ).toBe(
      '(min-width: 40rem) and (max-width: 63.9375rem) calc(50vw * 2.37), not (min-width: 40rem) calc(100vw * 2.37), calc(20rem * 2.37)'
    );
  });
  it('leaves the slots alone when a ratio is not a number', () => {
    // A NaN scale would put every entry inside a calc() the browser drops.
    expect(coverCropSizes('10rem', Number.NaN, `${FOLDER}/md.webp`)).toBe(
      '10rem'
    );
  });
});

describe('containSizes', () => {
  it('is the box height times the picture ratio, up to the width', () => {
    // A 4:1 signature in a 4.3rem-tall box; a square one is drawn 4.3rem wide.
    expect(
      containSizes(
        'https://cdn.example.test/c/signature/1600x400-0a1b2c3d/md.webp',
        4.3,
        '20.5rem',
        4
      )
    ).toBe('17.2rem');
    expect(
      containSizes(
        'https://cdn.example.test/c/signature/1200x1200-0a1b2c3d/md.webp',
        4.3,
        '20.5rem',
        4
      )
    ).toBe('4.3rem');
  });

  it('takes the assumed ratio for a picture that does not record its size', () => {
    // An upload from before kk9nv.5: sized files, but no size in the folder.
    const unsized = 'https://cdn.example.test/c/signature/md.webp';
    expect(containSizes(unsized, 3.5, '100vw', 4)).toBe(
      '(min-width: 14rem) 14rem, 100vw'
    );
  });
});

describe('cappedSizes', () => {
  // Safari before 26.4 ignores min() in `sizes` (WebKit bug 304915), so the
  // slot is written as the viewport width where its two lengths meet.
  it('is vw of the viewport up to the cap, switching where they meet', () => {
    // 82vw is 24rem at 24 / 0.82 = 29.27rem.
    expect(cappedSizes(82, '24rem')).toBe('(min-width: 29.27rem) 24rem, 82vw');
    expect(cappedSizes(100, '28rem')).toBe('(min-width: 28rem) 28rem, 100vw');
  });

  it('keeps a px cap in px', () => {
    expect(cappedSizes(82, '280px')).toBe('(min-width: 341.46px) 280px, 82vw');
  });
});

describe('clampedSizes (Codex-sntzy)', () => {
  // clamp() is ignored in `sizes` as min() is, so the slot is written as the
  // two viewport widths where its fluid width meets its bounds.
  it('is the fluid width between its bounds, switching where it meets each', () => {
    // 34vw is 16rem at 16 / 0.34 = 47.06rem, and 28rem at 28 / 0.34 = 82.35rem.
    expect(clampedSizes(16, { vw: 34 }, 28)).toBe(
      '(min-width: 82.35rem) 28rem, (min-width: 47.06rem) 34vw, 16rem'
    );
  });

  it('keeps a fixed part of the fluid width in a calc()', () => {
    // 12rem + 24vw is 19.5rem at 7.5 / 0.24 = 31.25rem, and 39rem at
    // 27 / 0.24 = 112.5rem.
    expect(clampedSizes(19.5, { rem: 12, vw: 24 }, 39)).toBe(
      '(min-width: 112.5rem) 39rem, (min-width: 31.25rem) calc(12rem + 24vw), 19.5rem'
    );
  });

  // At each switch the entries either side give the same width, so the slot
  // never jumps: it is what clamp() itself draws there.
  it('switches where the fluid width reaches each bound', () => {
    const sizes = clampedSizes(10.4, { rem: 6.4, vw: 12.8 }, 20.8);
    expect(sizes).toBe(
      '(min-width: 112.5rem) 20.8rem, (min-width: 31.25rem) calc(6.4rem + 12.8vw), 10.4rem'
    );
    const [high, low] = [...sizes.matchAll(/min-width: ([\d.]+)rem/g)].map(
      (match) => Number(match[1])
    );
    expect(6.4 + (12.8 * high) / 100).toBeCloseTo(20.8, 2);
    expect(6.4 + (12.8 * low) / 100).toBeCloseTo(10.4, 2);
  });
});

describe('getShareImage', () => {
  it('is the xl file, with its own size, when the folder records the picture', () => {
    expect(getShareImage(`${FOLDER}/md.webp`)).toEqual({
      url: `${FOLDER}/xl.webp`,
      width: 1600,
      height: 900,
    });
    // xl is never wider than the picture.
    const small =
      'https://cdn.example.test/c/courses/k/cover/1200x630-0a1b2c3d';
    expect(getShareImage(`${small}/md.webp`)).toEqual({
      url: `${small}/xl.webp`,
      width: 1200,
      height: 630,
    });
  });

  it('is the lg file, with no size, for an older upload', () => {
    expect(getShareImage(SIZED)).toEqual({
      url: 'https://cdn.example.test/u1/avatar/lg.webp',
    });
  });
});

describe('headPicture', () => {
  const share = {
    url: 'https://api/a.jpg',
    width: null,
    height: null,
    alt: '',
  };
  const drawn = 'https://cdn/a/1600x900-0a1b2c3d/md.webp';

  it('is the JPEG made for links where there is one', () => {
    expect(headPicture(share, drawn)).toEqual(share);
  });

  it.each([
    null,
    undefined,
  ])('is what the page draws where share is %s: an older content-api takes no picture away', (none) => {
    expect(headPicture(none, drawn)).toEqual(getShareImage(drawn));
    expect(headPicture(none, null)).toBeNull();
  });
});
