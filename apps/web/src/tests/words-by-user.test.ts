import { describe, expect, it } from 'vitest';
import {
  cutWords,
  lotModule,
  lotsOf,
  makeModule,
} from '../../scripts/words-by-user';

const HEAD = `import { getLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

function __make(name, locale0) {
  return Object.assign((i) => locale0(i, getLocale()), { word: name });
}`;
const word = (name: string, said: string) =>
  `/** @typedef {{}} ${name}Inputs */

/**
* | output |
* | --- |
* | "${said}" |
**/
const ${name} = /** @type {X<${name}Inputs>} */ (/* @__PURE__ */ __make("${name}", () => \`${said}\`));
export { ${name} as "${name}" };`;
const module = (...words: string[]) => [HEAD, ...words].join('\n\n');

describe('the words, by who says them', () => {
  const cut = cutWords([
    module(word('a_save', 'Save'), word('b_play', 'Play')),
    module(word('c_burn', 'Burn'), word('d_none', 'None')),
  ]);

  it('takes each message out whole', () => {
    expect([...cut.words.keys()]).toEqual([
      'a_save',
      'b_play',
      'c_burn',
      'd_none',
    ]);
    expect(cut.words.get('c_burn')).toBe(word('c_burn', 'Burn'));
  });

  it('puts a word with the file that says it, and one said twice among what is shared', () => {
    const lots = lotsOf(cut.words.keys(), [
      ['routes/you.svelte', 'm.a_save() m.b_play()'],
      ['lib/Card.svelte', 'm.b_play()'],
    ]);
    expect(Object.fromEntries(lots)).toEqual({
      'lib/Card.svelte+': ['b_play'],
      'routes/you.svelte': ['a_save'],
      nobody: ['c_burn', 'd_none'],
    });
  });

  it('never puts what a look alone says with what another page says', () => {
    const lots = lotsOf(cut.words.keys(), [
      ['lib/look/drawn/Front.svelte', 'm.a_save() m.c_burn()'],
      ['routes/you.svelte', 'm.a_save()'],
    ]);
    // The word both say is the page's, though the look's file comes first by name.
    expect(lots.get('routes/you.svelte+')).toEqual(['a_save']);
    expect(lots.get('lib/look/drawn/Front.svelte')).toEqual(['c_burn']);
  });

  it('writes modules that say the words', async () => {
    const runtime = 'data:text/javascript,export const getLocale = () => "en"';
    const url = (code: string) =>
      `data:text/javascript,${encodeURIComponent(code)}`;
    const maker = url(makeModule(cut, runtime));
    const lot = await import(
      /* @vite-ignore */ url(lotModule(cut, ['a_save', 'd_none'], maker))
    );
    expect(Object.keys(lot)).toEqual(['a_save', 'd_none']);
    expect(lot.a_save()).toBe('Save');
    expect(lot.a_save.word).toBe('a_save');
  });

  it('stops at modules written another way, rather than lose a word', () => {
    expect(() => cutWords([`${HEAD}\n\nexport const a = 1;`])).toThrow();
    expect(() =>
      cutWords([module(word('a_save', 'Save')).replace('as "a_save"', 'as a')])
    ).toThrow();
    expect(() =>
      cutWords([
        module(word('a_save', 'Save')),
        module(word('b_play', 'Play')).replace('getLocale())', 'null)'),
      ])
    ).toThrow();
  });
});
