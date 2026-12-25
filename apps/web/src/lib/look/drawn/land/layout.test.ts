import { describe, expect, it } from 'vitest';
import { layOut, type Measured, scenesNear } from './layout';

const page = (more: Partial<Measured> = {}): Measured => ({
  vw: 1440,
  vh: 900,
  H: 24000,
  phone: false,
  name: { x: 72, y: 98, w: 1296, h: 200 },
  corner: 600,
  burn: 3000,
  inn: 7000,
  lake: { l: 300, t: 9000, r: 1140, b: 9400 },
  shot: null,
  figure: { x: 800, y: 20000, w: 500, h: 677 },
  begin: { x: 400, y: 21000, w: 600, h: 400 },
  river: { l: 72, t: 15000, r: 700, b: 16000 },
  ...more,
});

describe('where everything is', () => {
  it('goes down the page: the mark, the sun, the water, the fall, the pool', () => {
    for (const phone of [false, true]) {
      const l = layOut(page({ phone, vw: phone ? 390 : 1440 }));
      const down = [
        l.mark.y,
        l.sun.y,
        l.water[0],
        l.lake.t,
        l.lip,
        l.pool,
        l.fig.y,
      ];
      expect(down).toEqual([...down].sort((a, b) => a - b));
      // The sun is whole in the sky before it goes down.
      expect(l.sun.y + l.sun.R).toBeLessThan(l.water[0]);
    }
  });

  it('keeps the mark between the name and the end of the screen', () => {
    const l = layOut(page());
    expect(l.mark.y - l.mark.w / 2).toBeGreaterThan(98 + 200);
    expect(l.mark.y + l.mark.w / 2).toBeLessThan(900);
    // On a phone it stands over the words of the first screen.
    const small = layOut(page({ phone: true, vw: 390, corner: 560 }));
    expect(small.mark.y + small.mark.w / 2).toBeLessThan(560);
  });

  it('has a jungle under the fall when there are no portals to come after', () => {
    const l = layOut(page({ river: null }));
    expect(l.land[1]).toBeGreaterThan(l.pool);
    expect(l.land[1]).toBeLessThan(l.land[2]);
  });
});

describe('what is made ready', () => {
  const l = layOut(page());

  it('is the mark alone at the top, and the rest as it comes near', () => {
    expect(scenesNear(l, 0)).toEqual(['mark']);
    expect(scenesNear(l, l.water[0] - 900 * 4)).toEqual(['mark', 'land']);
    expect(scenesNear(l, l.pool - 900 * 3)).toContain('river');
    expect(scenesNear(l, l.fig.y - 900 * 6)).not.toContain('someone');
    expect(scenesNear(l, l.H - 900)).toEqual([
      'mark',
      'land',
      'river',
      'someone',
      'end',
    ]);
  });

  it('is ready before it can be seen', () => {
    for (let sy = 0; sy < l.H; sy += 100) {
      const near = scenesNear(l, sy);
      const seen = (y: number) => y < sy + l.vh;
      if (seen(l.water[0] - l.vh * 0.72)) expect(near).toContain('land');
      if (seen(l.fig.y)) expect(near).toContain('someone');
      if (seen(l.begin.y)) expect(near).toContain('end');
    }
  });
});
