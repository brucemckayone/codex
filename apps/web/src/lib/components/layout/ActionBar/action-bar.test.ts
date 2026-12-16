// @vitest-environment node
/**
 * The action bar's tools (Codex-4mxee.4.3, and 6.1): Watch, Listen and Read
 * on the places that browse (Browse and the kinds' own views), the current
 * one marked; for someone inside each leads to its own view. For you holds
 * its own halves instead (prototype H, kit/side.js `toolsHtml`).
 */
import { describe, expect, it } from 'vitest';
import {
  barShowsKinds,
  barToolsHold,
  currentKind,
  FRAME_KINDS,
  KIND_SEARCH,
  kindHref,
} from './action-bar';

const params = (q: string) => new URLSearchParams(q);

describe('the action bar’s kinds', () => {
  it('are Watch, Listen and Read: video, audio and written', () => {
    expect(FRAME_KINDS).toEqual(['video', 'audio', 'written']);
  });

  it('show on Browse and the kinds’ own views, not on For you or the other places', () => {
    expect(barShowsKinds('/')).toBe(false);
    expect(barShowsKinds('/explore')).toBe(true);
    expect(barShowsKinds('/watch')).toBe(true);
    expect(barShowsKinds('/listen')).toBe(true);
    expect(barShowsKinds('/read')).toBe(true);
    expect(barShowsKinds('/library')).toBe(false);
    expect(barShowsKinds('/journeys/descent')).toBe(false);
    expect(barShowsKinds('/content/a-piece')).toBe(false);
    expect(barShowsKinds('/topics/ritual')).toBe(false);
    expect(barShowsKinds('/watchlist')).toBe(false);
    expect(barShowsKinds('/constructor')).toBe(false);
  });

  it('mark the kind view you are in, or the kind Explore is filtered to', () => {
    expect(currentKind('/watch', params(''))).toBe('video');
    expect(currentKind('/listen', params('type=video'))).toBe('audio');
    expect(currentKind('/read', params(''))).toBe('written');
    expect(currentKind('/explore', params('type=audio'))).toBe('audio');
    expect(currentKind('/explore', params('type=podcast'))).toBeNull();
    expect(currentKind('/explore', params(''))).toBeNull();
    // For you is never filtered.
    expect(currentKind('/', params('type=audio'))).toBeNull();
  });

  it('lead someone inside to each kind’s own view, wherever they are', () => {
    expect(kindHref('video')).toBe('/watch');
    expect(kindHref('audio')).toBe('/listen');
    expect(kindHref('written')).toBe('/read');
  });
});

// Codex-4mxee.10.6 (prototype H, kit/side.js `SCOPE`): the bar's search
// button is named for its place.
describe('the bar’s search, named for its place', () => {
  it('a kind’s view searches its own kind', () => {
    expect(FRAME_KINDS.map((kind) => KIND_SEARCH[kind]())).toEqual([
      'Search videos',
      'Search recordings',
      'Search articles',
    ]);
  });
});

// H hides the bar's group when it holds nothing (kit/side.js `toolsHtml`,
// `${inner ? '' : ' hidden'}`): a page that only names its search draws none.
describe('the bar’s own tools', () => {
  const none = { jumps: [], actions: [], go: null, more: null };
  it('hold something only with a jump, an action, a link or More', () => {
    expect(barToolsHold(none)).toBe(false);
    expect(barToolsHold({ ...none, actions: undefined })).toBe(false);
    expect(
      barToolsHold({
        ...none,
        go: { label: 'Next: The long exhale', href: '/x' },
      })
    ).toBe(true);
    expect(
      barToolsHold({ ...none, jumps: [{ target: 'a', label: 'A' }] })
    ).toBe(true);
    expect(
      barToolsHold({ ...none, more: { label: 'New since', href: '/new' } })
    ).toBe(true);
  });
});
