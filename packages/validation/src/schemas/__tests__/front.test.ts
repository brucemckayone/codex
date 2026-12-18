/**
 * The Front's settings (Codex-4mxee.12.3, D2 decision 1): one column beside
 * the brand row, its own rules. The org writes the look, the layouts, the
 * words, the switches, the note and the quotes; the server alone writes the
 * picture and the poster, so a save that names either is refused.
 */
import { describe, expect, it } from 'vitest';
import {
  FRONT_LAYOUTS,
  FRONT_LIMITS,
  frontPictureKey,
  frontPosterKey,
  readFront,
} from '../../pure/front';
import { frontJsonSchema, frontSettingsSchema } from '../front';

const ORG = '6e555555-5555-4555-8555-555555555555';
const IMAGE = '7f666666-6666-4666-8666-666666666666';

describe('frontSettingsSchema', () => {
  it('takes every bounded choice and the words at their limits', () => {
    const parsed = frontSettingsSchema.parse({
      look: 'stage',
      layouts: { top: 'side', media: 'picture', taste: 'lead', offer: 'table' },
      say: 'a'.repeat(FRONT_LIMITS.say),
      line: 'b'.repeat(FRONT_LIMITS.line),
      cta: 'own',
      ctaWords: 'c'.repeat(FRONT_LIMITS.ctaWords),
      pictureAlt: "Light falling into a cenote, don't miss it",
      off: ['who'],
      note: ['First paragraph.', 'Second one.'],
      quotes: [
        { text: 'It changed my mornings.', by: 'Ana', permission: true },
      ],
    });
    expect(parsed.look).toBe('stage');
    expect(parsed.layouts?.taste).toBe('lead');
  });

  it('keeps an apostrophe, which a token override would refuse', () => {
    expect(frontSettingsSchema.parse({ say: "Don't wait" }).say).toBe(
      "Don't wait"
    );
  });

  it.each([
    ['a look that is not one of the three', { look: 'old' }],
    ['a layout a block does not have', { layouts: { top: 'billboard' } }],
    ['a block that does not exist', { layouts: { hero: 'centre' } }],
    ['a headline past 80', { say: 'a'.repeat(FRONT_LIMITS.say + 1) }],
    ['a line past 140', { line: 'a'.repeat(FRONT_LIMITS.line + 1) }],
    [
      'button words past 18',
      { ctaWords: 'a'.repeat(FRONT_LIMITS.ctaWords + 1) },
    ],
    ['markup in the words', { say: '<img src=x onerror=alert(1)>' }],
    ['a switch on a block that is always there', { off: ['offer'] }],
    [
      'four quotes',
      { quotes: Array(4).fill({ text: 'Yes', by: 'A', permission: true }) },
    ],
    [
      'a quote without permission',
      { quotes: [{ text: 'Yes', by: 'A', permission: false }] },
    ],
    [
      'a picture written by the org',
      { picture: { key: frontPictureKey(ORG, IMAGE), w: 10, h: 10 } },
    ],
    [
      'a poster written by the org',
      { poster: { colours: 'abcdef0123456789' } },
    ],
  ])('refuses %s', (_why, value) => {
    expect(frontSettingsSchema.safeParse(value).success).toBe(false);
  });
});

describe('frontJsonSchema (the save)', () => {
  it('takes null and absence', () => {
    expect(frontJsonSchema.safeParse(null).success).toBe(true);
    expect(frontJsonSchema.safeParse(undefined).success).toBe(true);
  });

  it('refuses a string that is not JSON, or JSON that breaks a rule', () => {
    expect(frontJsonSchema.safeParse('{').success).toBe(false);
    expect(frontJsonSchema.safeParse('[]').success).toBe(false);
    expect(
      frontJsonSchema.safeParse(JSON.stringify({ look: 'old' })).success
    ).toBe(false);
  });

  it('takes a valid settings object as a string', () => {
    expect(
      frontJsonSchema.safeParse(JSON.stringify({ look: 'letter' })).success
    ).toBe(true);
  });
});

describe('readFront (every reader)', () => {
  it('reads nothing as the defaults', () => {
    expect(readFront(null)).toEqual({});
    expect(readFront('not json')).toEqual({});
  });

  it('keeps each good field and drops each bad one, never the whole', () => {
    const raw = JSON.stringify({
      look: 'letter',
      say: '<b>no</b>',
      layouts: { top: 'side', taste: 'nope' },
      picture: { key: frontPictureKey(ORG, IMAGE), w: 1400, h: 1050 },
      poster: { colours: 'abcdef0123456789' },
    });
    const front = readFront(raw);
    expect(front.look).toBe('letter');
    expect(front.say).toBeUndefined();
    expect(front.layouts).toEqual({ top: 'side' });
    expect(front.picture?.w).toBe(1400);
    expect(front.poster?.colours).toBe('abcdef0123456789');
  });

  it('drops a picture key the upload could not have made', () => {
    const raw = JSON.stringify({
      picture: { key: 'https://evil.example/x', w: 1, h: 1 },
    });
    expect(readFront(raw).picture).toBeUndefined();
  });
});

describe('keys', () => {
  it('names one folder per picture and one per set of colours', () => {
    expect(frontPictureKey(ORG, IMAGE)).toBe(`front/${ORG}/pictures/${IMAGE}`);
    expect(frontPosterKey(ORG, 'abcdef0123456789')).toBe(
      `front/${ORG}/posters/abcdef0123456789`
    );
  });

  it('lists every block H has, with its layouts', () => {
    expect(Object.keys(FRONT_LAYOUTS)).toEqual([
      'top',
      'media',
      'taste',
      'inside',
      'portal',
      'who',
      'proof',
      'offer',
      'close',
    ]);
  });
});
