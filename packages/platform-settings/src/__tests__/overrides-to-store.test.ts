/**
 * What a brand save stores as its override map: the look only ever changes
 * when the save asks for it, and every other key is the save's own.
 */
import { LOOK_KEY } from '@codex/validation';
import { describe, expect, it } from 'vitest';
import { UnreadableOverridesError } from '../errors';
import {
  overridesToStore,
  readOverrides,
} from '../services/overrides-to-store';

const DRAWN = { [LOOK_KEY]: 'drawn' };
const text = (map: Record<string, unknown>) => JSON.stringify(map);
const stored = text({ 'card-style': 'soft', ...DRAWN });
const read = (value: string | null) => (value ? JSON.parse(value) : null);

describe('overridesToStore: the look stands unless the save asks', () => {
  it("keeps the look when an older tab's map has none", () => {
    const next = overridesToStore({
      stored,
      sent: text({ 'card-style': 'frost' }),
    });
    expect(read(next)).toEqual({ 'card-style': 'frost', ...DRAWN });
  });

  it.each([
    ['an empty map', '{}'],
    ['empty text', ''],
    ['null', null],
  ])('keeps the look when %s is sent, and drops the rest', (_name, sent) => {
    expect(read(overridesToStore({ stored, sent }))).toEqual(DRAWN);
  });

  it('never takes a look from the map, only from `look`', () => {
    const plain = text({ 'card-style': 'soft' });
    expect(
      read(
        overridesToStore({
          stored: plain,
          sent: text({ 'card-style': 'frost', ...DRAWN }),
        })
      )
    ).toEqual({ 'card-style': 'frost' });
  });

  it("'today' removes that key and no other", () => {
    expect(read(overridesToStore({ stored, look: 'today' }))).toEqual({
      'card-style': 'soft',
    });
    expect(overridesToStore({ stored: text(DRAWN), look: 'today' })).toBeNull();
  });

  it("'drawn' writes that key and keeps every other", () => {
    expect(
      read(
        overridesToStore({
          stored: text({ 'card-style': 'soft', 'org-focus': 'read' }),
          look: 'drawn',
        })
      )
    ).toEqual({ 'card-style': 'soft', 'org-focus': 'read', ...DRAWN });
    expect(read(overridesToStore({ stored: null, look: 'drawn' }))).toEqual(
      DRAWN
    );
  });

  it('takes the rest from the sent map when both are sent', () => {
    expect(
      read(
        overridesToStore({
          stored,
          sent: text({ 'card-style': 'frost', ...DRAWN }),
          look: 'today',
        })
      )
    ).toEqual({ 'card-style': 'frost' });
  });
});

describe('overridesToStore: a map that cannot be read', () => {
  const broken = '{"card-style":';

  it('is kept when it is sent back exactly as it is stored', () => {
    expect(overridesToStore({ stored: broken, sent: broken })).toBe(broken);
    expect(overridesToStore({ stored: broken })).toBe(broken);
  });

  it('is replaced by a map that can be read, which is how one is repaired', () => {
    const sent = text({ 'card-style': 'frost' });
    expect(read(overridesToStore({ stored: broken, sent }))).toEqual({
      'card-style': 'frost',
    });
    expect(
      read(overridesToStore({ stored: broken, sent, look: 'drawn' }))
    ).toEqual({ 'card-style': 'frost', ...DRAWN });
  });

  it.each([
    ['a look with no map to put it in', { stored: broken, look: 'drawn' }],
    ['today with no map to take it from', { stored: broken, look: 'today' }],
    [
      'a look beside the broken text',
      { stored: broken, sent: broken, look: 'drawn' },
    ],
    ['broken text over a good map', { stored, sent: broken }],
    ['broken text over nothing', { stored: null, sent: broken }],
    [
      'other broken text over broken text',
      { stored: broken, sent: `${broken} ` },
    ],
  ] as const)('refuses %s', (_name, save) => {
    expect(() => overridesToStore(save)).toThrow(UnreadableOverridesError);
  });

  it.each(['[]', '"drawn"', '7', 'null'])('counts %s as unreadable', (odd) => {
    expect(readOverrides(odd)).toBeNull();
  });
});
