// @vitest-environment node
/**
 * The action bar's tools (Codex-4mxee.4.3): Watch, Listen and Read on the
 * places that browse (For you and Browse), the current one marked, and a
 * second press going back to everything.
 */
import { describe, expect, it } from 'vitest';
import {
  barShowsKinds,
  currentKind,
  FRAME_KINDS,
  kindHref,
} from './action-bar';

const params = (q: string) => new URLSearchParams(q);

describe('the action bar’s kinds', () => {
  it('are Watch, Listen and Read: video, audio and written', () => {
    expect(FRAME_KINDS).toEqual(['video', 'audio', 'written']);
  });

  it('show on For you and Browse, not on the other places', () => {
    expect(barShowsKinds('/')).toBe(true);
    expect(barShowsKinds('/explore')).toBe(true);
    expect(barShowsKinds('/library')).toBe(false);
    expect(barShowsKinds('/journeys/descent')).toBe(false);
    expect(barShowsKinds('/content/a-piece')).toBe(false);
  });

  it('mark the kind Browse is filtered to, and only a real one', () => {
    expect(currentKind('/explore', params('type=audio'))).toBe('audio');
    expect(currentKind('/explore', params('type=podcast'))).toBeNull();
    expect(currentKind('/explore', params(''))).toBeNull();
    // For you is never filtered.
    expect(currentKind('/', params('type=audio'))).toBeNull();
  });

  it('lead to Browse filtered to that kind; the current one leads back to everything', () => {
    expect(kindHref('video', null)).toBe('/explore?type=video');
    expect(kindHref('video', 'video')).toBe('/explore');
    expect(kindHref('written', 'video')).toBe('/explore?type=written');
  });
});
