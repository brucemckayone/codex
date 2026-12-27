import { describe, expect, it } from 'vitest';
import { NO_SCOPE } from '$lib/search/screen';
import { addressOf, soughtIn } from './address';

describe('a search in the address', () => {
  it('comes back as it was', () => {
    const scope = {
      ...NO_SCOPE,
      kind: 'audio' as const,
      topic: 'healing',
      who: 'open' as const,
      lib: true,
    };
    const address = addressOf(' smoke & copal ', scope);
    expect(address.startsWith('#search=')).toBe(true);
    expect(soughtIn(address)).toEqual({ words: 'smoke & copal', scope });
  });

  it('may have no words, only what was chosen', () => {
    expect(soughtIn(addressOf('', { ...NO_SCOPE, kind: 'portal' }))).toEqual({
      words: '',
      scope: { ...NO_SCOPE, kind: 'portal' },
    });
  });

  it('is not any other place on a page', () => {
    expect(soughtIn('')).toBeNull();
    expect(soughtIn('#more')).toBeNull();
    expect(soughtIn('#searching=x')).toBeNull();
  });

  it('takes nothing it does not know from an address somebody wrote', () => {
    expect(soughtIn('#search=x&kind=<b>&who=everyone&len=9&yours=yes')).toEqual(
      { words: 'x', scope: NO_SCOPE }
    );
    expect(soughtIn(`#search=${'a'.repeat(500)}`)?.words).toHaveLength(80);
  });
});
