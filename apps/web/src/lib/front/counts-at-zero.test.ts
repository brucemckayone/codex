/**
 * A space with everything it has inside portals. What is only in a portal is
 * in no public count (Codex-i1o4a), so its counts are read, and are nothing,
 * with somebody in the space all the same. No page may then say "0 films".
 */
import { describe, expect, it } from 'vitest';
import { howMuch, needsOf } from '$lib/look/drawn/pages/front';
import { whatIsHere } from '$lib/look/drawn/plans/words';
import { countsOf } from './front-data';
import { factsOf } from './front-model';

const NOTHING = {
  content: { total: 0, video: 0, audio: 0, written: 0 },
  totalDurationSeconds: 0,
  creators: 1,
  totalViews: 0,
  categories: [],
};

describe('a space with nothing outside its portals', () => {
  const counts = countsOf(NOTHING, [], 3);

  it('today’s front page has no line of numbers', () => {
    expect(factsOf(counts)).toEqual([]);
  });

  it('the drawn one says no number, and names the portals alone', () => {
    expect(howMuch(counts, 3)).toBe('');
    const { needs } = needsOf([], counts);
    expect(needs.map(({ key }) => key)).toEqual(['portal']);
    expect(JSON.stringify(needs)).not.toMatch(/\b0\b|\bno\b|zero/i);
  });

  it('the drawn plans do not say what is here', () => {
    expect(whatIsHere(NOTHING)).toBeNull();
  });
});
