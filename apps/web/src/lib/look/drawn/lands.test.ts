import { describe, expect, it, vi } from 'vitest';
import { groundOf, landOf } from './lands';
import { room } from './player/room.svelte';

const SPACE = '/_org/[slug]/(space)';

describe('the ground a page stands on', () => {
  it('is dark inside a portal, and paper everywhere else', () => {
    expect(groundOf(`${SPACE}/journeys/[journeySlug]/dashboard`)).toBe('dark');
    for (const route of [SPACE, `${SPACE}/portals`, `${SPACE}/explore`, null]) {
      expect(groundOf(route)).toBeUndefined();
    }
    expect(groundOf('/_org/[slug]/studio/journeys')).toBeUndefined();
  });

  it('is dark on a recording’s page, open or not, and not on a film’s', () => {
    const page = `${SPACE}/content/[contentSlug]`;
    const of = (contentType: string) => ({ content: { contentType } });
    expect(groundOf(page, of('audio'))).toBe('dark');
    expect(groundOf(page, of('video'))).toBeUndefined();
    expect(groundOf(page, {})).toBeUndefined();
    // Another page may hold a recording too: the ground is the page's own.
    expect(groundOf(`${SPACE}/explore`, of('audio'))).toBeUndefined();
  });

  it('is dark while a film has the page in cinema, and is what it was after', () => {
    const page = `${SPACE}/content/[contentSlug]`;
    vi.stubGlobal('scrollTo', () => {});
    const off = room.stand(document.createElement('div'), true);
    room.set('cinema');
    expect(groundOf(page, {})).toBe('dark');
    room.set(null);
    expect(groundOf(page, {})).toBeUndefined();
    off();
    vi.unstubAllGlobals();
  });

  it('has no land at its end where it is dark', () => {
    expect(landOf(`${SPACE}/journeys/[journeySlug]/dashboard`)).toBeUndefined();
    expect(landOf(SPACE)).toBe('sea');
  });
});
