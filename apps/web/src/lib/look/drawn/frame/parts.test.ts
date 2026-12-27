import { describe, expect, it } from 'vitest';
import type { BarTools } from '$lib/components/layout/ActionBar/bar-tools.svelte';
import { addressOf, type Chosen } from '../explore/choose';
import { hasChoice, kindParts, pageParts, partsOf } from './parts';

const url = (path: string) => new URL(path, 'http://a.test');
const tools = (over: Partial<BarTools> = {}): BarTools => ({
  label: 'On this page',
  jumps: [],
  current: null,
  searchLabel: null,
  ...over,
});
const none = () => false;

describe('the kinds in the bar', () => {
  it('stand on Explore and on each kind’s own page, everything first', () => {
    expect(kindParts(url('/explore')).map((p) => p.key)).toEqual([
      'all',
      'video',
      'audio',
      'written',
    ]);
    expect(kindParts(url('/portals'))).toEqual([]);
  });

  it('mark the one they are at, by path or by Explore’s own filter', () => {
    const at = (path: string) =>
      kindParts(url(path))
        .filter((p) => p.current)
        .map((p) => p.key);
    expect(at('/explore')).toEqual(['all']);
    expect(at('/listen')).toEqual(['audio']);
    expect(at('/explore?type=written')).toEqual(['written']);
  });

  it('take what is chosen along, in the words Explore has for it', () => {
    const chosen: Chosen = {
      kind: 'video',
      topic: 'breath',
      who: 'member',
      len: 'short',
      by: 'u1',
      pick: true,
      ord: 'az',
      topics: false,
    };
    const ways = kindParts(url(addressOf(chosen))).map((part) =>
      part.does === 'go' ? part.href : null
    );
    expect(ways).toEqual(
      ([null, 'video', 'audio', 'written'] as const).map((kind) =>
        addressOf({ ...chosen, kind })
      )
    );
    // Nothing is chosen, or only what is Explore's own: the plain places.
    const plain = kindParts(url('/explore?topics=1&type=video'));
    expect(plain.map((part) => part.does === 'go' && part.href)).toEqual([
      '/explore',
      '/watch',
      '/listen',
      '/read',
    ]);
  });
});

describe('a page’s own parts', () => {
  it('keep their order, with a rule between what is different', () => {
    const parts = pageParts(
      tools({
        jumps: [
          { target: 'mine', label: 'For me' },
          { target: 'theirs', label: 'From MARROW' },
        ],
        actions: [
          {
            id: 'topics',
            label: 'Topic',
            icon: 'topics',
            open: false,
            onclick: () => {},
          },
          {
            id: 'filters',
            label: 'Filters',
            icon: 'filters',
            count: 2,
            open: false,
            onclick: () => {},
          },
        ],
        go: { label: 'Next: Breath', href: '/journeys/a' },
        more: { label: '3 new', href: '/new' },
      }),
      (jump) => jump.target === 'theirs'
    );
    expect(parts.map((p) => [p.does, p.label, p.apart, p.current])).toEqual([
      ['jump', 'For me', false, false],
      ['jump', 'From MARROW', false, true],
      ['press', 'Topic', true, false],
      ['press', 'Filters', false, false],
      ['go', 'Next: Breath', true, false],
      ['go', '3 new', true, false],
    ]);
    expect(parts[3]?.count).toBe(2);
  });

  it('a part with nothing in it is no way anywhere, unless they are at it', () => {
    const jumps = [
      {
        target: 'saved',
        label: 'Saved',
        href: '/library?part=saved',
        count: 0,
        disabled: true,
      },
    ];
    expect(pageParts(tools({ jumps }), none)[0]).toMatchObject({ off: true });
    expect(pageParts(tools({ jumps }), () => true)[0]).toMatchObject({
      off: false,
    });
  });

  it('come after the kinds, apart from them', () => {
    const page = pageParts(
      tools({ jumps: [{ target: 'a', label: 'A' }] }),
      none
    );
    const all = partsOf(kindParts(url('/watch')), page);
    expect(all.at(-1)).toMatchObject({ label: 'A', apart: true });
    expect(partsOf([], page)[0]).toMatchObject({ apart: false });
  });
});

describe('whether there is a bar at all', () => {
  it('one part alone is no choice, unless it does something', () => {
    const one = pageParts(
      tools({ jumps: [{ target: 'a', label: 'A' }] }),
      none
    );
    expect(hasChoice([])).toBe(false);
    expect(hasChoice(one)).toBe(false);
    expect(
      hasChoice(pageParts(tools({ go: { label: 'Next', href: '/x' } }), none))
    ).toBe(true);
    expect(
      hasChoice(
        pageParts(tools({ more: { label: '3 new', href: '/new' } }), none)
      )
    ).toBe(false);
  });
});
