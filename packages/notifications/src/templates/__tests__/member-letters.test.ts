/**
 * The letters to a space's members (`packages/database/scripts/member-letters`)
 * filled in as they are sent: nothing blank, readable in every colour a space
 * may choose, and whole in a mail program that drops the styles in the head.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { contrastRatio } from '@codex/validation/pure';
import { describe, expect, it } from 'vitest';
import { letterDress } from '../../services/letter-dress';
import {
  emptyPicturesToWords,
  getAllowedTokens,
  renderTemplate,
} from '../renderer';

const here = path.dirname(fileURLToPath(import.meta.url));
const { MEMBER_LETTERS } = (await import(
  path.resolve(here, '../../../../database/scripts/member-letters.ts')
)) as { MEMBER_LETTERS: Record<string, string> };

const dress = letterDress({
  look: 'drawn',
  primaryColor: '#7a1f1f',
  backgroundColor: null,
});
const fill = (name: string, more: Record<string, string> = {}) => {
  const template = MEMBER_LETTERS[name] ?? '';
  const allowedTokens = getAllowedTokens(name);
  const data = {
    ...Object.fromEntries(allowedTokens.map((token) => [token, `a ${token}`])),
    ...dress,
    ...more,
  };
  return renderTemplate({ template, data, allowedTokens });
};

describe.each(Object.keys(MEMBER_LETTERS))('%s', (name) => {
  it('uses nothing its template may not', () => {
    const { missingTokens, unknownTokens } = fill(name);
    expect({ missingTokens, unknownTokens }).toEqual({
      missingTokens: [],
      unknownTokens: [],
    });
  });

  it('names the space and signs for the platform at the foot', () => {
    const { content } = fill(name, {
      platformName: 'MARROW',
      poweredBy: 'Powered by Revelations',
    });
    expect(content).toMatch(/>MARROW<\/td>/);
    expect(content).toMatch(/MARROW, .*Powered by Revelations<\/p>/);
  });

  it('has its colours on the elements, not only in the head', () => {
    const body = fill(name).content.replace(/<style>.*?<\/style>/s, '');
    expect(body).toContain(`background:${dress.lookPaper}`);
    expect(body).toContain(`color:${dress.lookInk}`);
    for (const [link] of body.matchAll(/<a [^>]*>/g)) {
      expect(link).toMatch(/style="[^"]*color:#[0-9a-f]{6}/);
    }
  });
});

describe('a space without a logo', () => {
  it('has its name alone: no broken picture', () => {
    const content = emptyPicturesToWords(
      fill('welcome', { logoUrl: '', platformName: 'Still Water' }).content
    );
    expect(content).not.toContain('<img');
    expect(content).toContain('>Still Water</td>');
  });
});

describe('emptyPicturesToWords', () => {
  it('leaves the words of a picture that has some, and every other picture', () => {
    expect(
      emptyPicturesToWords(
        '<img src="" alt="Tom &amp; Li" class="logo" /><img alt="x" src="a.png"><img src="" class="y">'
      )
    ).toBe('Tom &amp; Li<img alt="x" src="a.png">');
    expect(emptyPicturesToWords('<img data-src="" src="a.png">')).toBe(
      '<img data-src="" src="a.png">'
    );
  });
});

describe('letterDress', () => {
  // A walk through the colours somebody can pick, the greys and the edges too.
  const steps = ['00', '33', '66', '99', 'cc', 'ff'];
  const colours = steps.flatMap((r) =>
    steps.flatMap((g) => steps.map((b) => `#${r}${g}${b}`))
  );

  it('reads at 4.5 to 1 in every colour, by day and in the dark', () => {
    const low: string[] = [];
    const check = (of: Record<string, string>, where: string) => {
      for (const when of ['', 'Dark']) {
        for (const [words, ground] of [
          ['lookInk', 'lookPaper'],
          ['lookSoft', 'lookPaper'],
          ['lookHeading', 'lookPaper'],
          ['lookButtonInk', 'lookButton'],
        ]) {
          const ratio = contrastRatio(
            of[`${words}${when}`] ?? '',
            of[`${ground}${when}`] ?? ''
          );
          if (ratio === null || ratio < 4.5) {
            low.push(`${where} ${words}${when} ${ratio}`);
          }
        }
        const button = contrastRatio(
          of[`lookButton${when}`] ?? '',
          of[`lookPaper${when}`] ?? ''
        );
        if (button === null || button < 1.5) low.push(`${where} button${when}`);
      }
    };
    check(dress, 'drawn');
    for (const colour of colours) {
      check(
        letterDress({
          look: 'today',
          primaryColor: colour,
          backgroundColor: null,
        }),
        `button ${colour}`
      );
      check(
        letterDress({
          look: 'today',
          primaryColor: '#2563eb',
          backgroundColor: colour,
        }),
        `paper ${colour}`
      );
    }
    expect(low).toEqual([]);
  });
});
