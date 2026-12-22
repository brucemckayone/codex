/**
 * New since you were last here, its own page (Codex-4mxee.10.5; prototype H,
 * kit/app.js `viewOne` for `view=new`, kit/newsince.js `nsAll`, `nsHead`).
 */
import { describe, expect, it } from 'vitest';
import type { Piece, PieceType } from '$lib/kinds/filters';
import {
  NEW_SINCE_ROW_SHOWN,
  newSinceEmpty,
  newSinceLine,
  newSinceMix,
  newSinceSeeAll,
  newSinceTitle,
} from './page';

const NOW = new Date('2026-12-15T12:00:00.000Z');
const DAY = 864e5;
const ago = (days: number) =>
  new Date(NOW.getTime() - days * DAY).toISOString();

const piece = (id: string, contentType: PieceType): Piece => ({
  id,
  slug: id,
  title: id,
  contentType,
  thumbnail: null,
  durationSeconds: null,
  publishedAt: null,
  featured: false,
  categorySlugs: [],
  organizationSlug: null,
  creator: { id: 'c', name: null },
});

describe('newSinceTitle: since when, as the row and the page both say it', () => {
  it('names the day of the last visit', () => {
    // 2026-12-08 is a Tuesday: seven days back reads "last Tuesday" (H).
    expect(newSinceTitle({ from: ago(7), first: false }, NOW)).toBe(
      'New since last Tuesday'
    );
    expect(newSinceTitle({ from: ago(1.5), first: false }, NOW)).toBe(
      'New since yesterday'
    );
  });

  it('reads "this week" with no earlier visit to go by', () => {
    expect(newSinceTitle({ from: ago(7), first: true }, NOW)).toBe(
      'New this week'
    );
  });
});

describe('newSinceMix: what came in, kind by kind, in H’s order', () => {
  it('counts videos, then recordings, then articles, leaving out a kind with none', () => {
    const list = [
      piece('a', 'audio'),
      piece('v1', 'video'),
      piece('v2', 'video'),
    ];
    expect(newSinceMix(list)).toBe('2 videos, 1 recording');
  });

  it('says one of each in the singular', () => {
    const list = [
      piece('w', 'written'),
      piece('v', 'video'),
      piece('a', 'audio'),
    ];
    expect(newSinceMix(list)).toBe('1 video, 1 recording, 1 article');
  });
});

describe('newSinceLine: the heading’s line', () => {
  it('says what came in, newest first', () => {
    expect(
      newSinceLine([
        piece('v1', 'video'),
        piece('v2', 'video'),
        piece('a', 'audio'),
      ])
    ).toBe('2 videos, 1 recording. Newest first.');
  });

  it('says nothing new when none came in', () => {
    expect(newSinceLine([])).toBe('Nothing new.');
  });
});

describe('newSinceEmpty: the body when nothing came in', () => {
  it('names since when', () => {
    expect(newSinceEmpty({ from: ago(1.5), first: false }, NOW)).toBe(
      'Nothing new since yesterday. You have seen it all.'
    );
  });

  it('says this week on a first visit', () => {
    expect(newSinceEmpty({ from: ago(7), first: true }, NOW)).toBe(
      'Nothing new since this week. You have seen it all.'
    );
  });
});

describe('newSinceSeeAll: For you’s row links to the page once not all are in sight', () => {
  it('holds three in sight, so See all from four', () => {
    expect(NEW_SINCE_ROW_SHOWN).toBe(3);
    expect(newSinceSeeAll(3)).toBe(false);
    expect(newSinceSeeAll(4)).toBe(true);
  });

  it('never links from nothing', () => {
    expect(newSinceSeeAll(0)).toBe(false);
  });
});
