/** Which of the things a page was given each one it shows is. */
import { describe, expect, it } from 'vitest';
import { PORTALS } from './__fixtures__/portals';
import { portalDocumentOf } from './document';
import { placesIn } from './places';

const read = (one: unknown) =>
  typeof one === 'string' ? one.trim() || undefined : undefined;

describe('places', () => {
  it('count what is not shown', () => {
    expect(placesIn(['', 'a', ' ', 'b '], ['a', 'b'], read)).toEqual([1, 3]);
  });

  it('tell two that say the same apart, by their order', () => {
    expect(
      placesIn(['a', '', 'a', 'b', 'a'], ['a', 'a', 'b', 'a'], read)
    ).toEqual([0, 2, 3, 4]);
  });

  it('pass over what is not a thing of its kind', () => {
    expect(placesIn([null, 7, {}, 'a'], ['a'], read)).toEqual([3]);
  });

  it('name none for what was never given, and still the ones after it', () => {
    expect(placesIn(['a', 'b'], ['x', 'b'], read)).toEqual([-1, 1]);
    expect(placesIn(undefined, ['a'], read)).toEqual([-1]);
  });
});

describe('a portal somebody is writing', () => {
  it('has each of its lists numbered as it was given', () => {
    const { after, voices, faq } = portalDocumentOf(PORTALS.writing);
    expect(after.map(({ at }) => at)).toEqual([1, 3]);
    expect(voices.map(({ at }) => at)).toEqual([1, 3, 5, 7]);
    expect(faq.map(({ at }) => at)).toEqual([1, 3]);
  });

  it('counts a sentence of ours that a drawn page leaves out', () => {
    const { sections } = PORTALS.untouched;
    const own = 'You will sleep the night after.';
    const input = {
      ...PORTALS.untouched,
      sections: sections.map((made) =>
        made.type === 'transformation'
          ? {
              ...made,
              props: {
                ...made.props,
                after: [...((made.props.after as string[]) ?? []), own],
              },
            }
          : made
      ),
    };
    const given = input.sections.find(({ type }) => type === 'transformation')
      ?.props.after as string[];
    expect(given.length).toBeGreaterThan(1);
    expect(portalDocumentOf(input).after).toEqual([
      { text: own, at: given.length - 1 },
    ]);
  });
});
