/**
 * An org installs as its own app (Codex-4mxee.10.5, owner 2026-12-15): its
 * name, its brand's colours, and its logo as the icon when the logo can be
 * one. Otherwise the platform's icon, and nothing claims the org's.
 */
import { describe, expect, it } from 'vitest';
import {
  APP_ICON_MIN_PX,
  ORG_APP_ICON_PATH,
  orgManifest,
  pngSize,
  servesAsIcon,
} from './app-icon';

/** The first 24 bytes of a PNG: its signature, then IHDR's width and height. */
function pngHead(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const view = new DataView(bytes.buffer);
  view.setUint32(8, 13);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

describe('pngSize: a PNG’s size, from its header', () => {
  it('reads the width and height', () => {
    expect(pngSize(pngHead(512, 480))).toEqual({ width: 512, height: 480 });
  });

  it('is null for anything that is not a PNG', () => {
    const webp = new TextEncoder().encode(
      'RIFF\u0000\u0000\u0000\u0000WEBPVP8 ...........'
    );
    expect(pngSize(webp)).toBeNull();
    const svg = new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>'
    );
    expect(pngSize(svg)).toBeNull();
  });

  it('is null for a header cut short', () => {
    expect(pngSize(pngHead(512, 512).slice(0, 20))).toBeNull();
  });
});

describe('servesAsIcon: a logo that can stand as a home-screen icon', () => {
  it('takes a square at least the size the platforms draw from', () => {
    expect(APP_ICON_MIN_PX).toBe(192);
    expect(servesAsIcon({ width: 512, height: 512 })).toBe(true);
    expect(servesAsIcon({ width: 192, height: 192 })).toBe(true);
  });

  it('allows a hair off square, not a wordmark', () => {
    expect(servesAsIcon({ width: 1000, height: 990 })).toBe(true);
    expect(servesAsIcon({ width: 800, height: 200 })).toBe(false);
    expect(servesAsIcon({ width: 600, height: 540 })).toBe(false);
  });

  it('refuses one too small to draw an icon from', () => {
    expect(servesAsIcon({ width: 128, height: 128 })).toBe(false);
  });
});

const MARROW = {
  name: 'MARROW',
  brandColors: { primary: '#E11D48', background: '#FAF7F2' },
};

describe('orgManifest: the org’s own app', () => {
  it('is named for the org, opens its home, and wears its brand', () => {
    const manifest = orgManifest(MARROW, null);
    expect(manifest).toMatchObject({
      name: 'MARROW',
      short_name: 'MARROW',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      theme_color: '#E11D48',
      background_color: '#FAF7F2',
    });
  });

  it('uses the org’s logo as its icon when the logo can be one', () => {
    expect(orgManifest(MARROW, { width: 512, height: 512 }).icons).toEqual([
      {
        src: ORG_APP_ICON_PATH,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
    ]);
  });

  it('falls back to the platform’s icons when it cannot', () => {
    const icons = orgManifest(MARROW, null).icons;
    expect(icons.map((icon) => icon.src)).toEqual([
      '/icon-192.png',
      '/icon-512.png',
    ]);
  });

  it('takes the page’s own ground with no brand background (white), and never a colour it cannot read', () => {
    const manifest = orgManifest(
      {
        name: 'Org',
        brandColors: { primary: 'url(javascript:1)', background: null },
      },
      null
    );
    expect(manifest.background_color).toBe('#ffffff');
    expect(manifest).not.toHaveProperty('theme_color');
  });
});
