// @vitest-environment node
/**
 * The motion language's springs (Codex-4mxee.4.1): the stylesheet's curves
 * and script's are one set of numbers, so a CSS transition and a Svelte
 * transition never move differently.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { FADE_MS, SPRINGS, springEasing } from './springs';

const MOTION_CSS = join(
  dirname(fileURLToPath(import.meta.url)),
  '../styles/tokens/motion.css'
);
const css = readFileSync(MOTION_CSS, 'utf8');
// The first `:root` block holds the tokens; later blocks override them.
const rootAt = css.indexOf(':root');
const base = css.slice(rootAt, css.indexOf('}', rootAt));

function token(name: string): string {
  const match = base.match(new RegExp(`${name}:\\s*([^;]+);`));
  if (!match?.[1]) throw new Error(`${name} is not in motion.css's :root`);
  return match[1].trim();
}

describe('the springs', () => {
  for (const [name, spring] of Object.entries(SPRINGS)) {
    it(`${name}: the stylesheet's curve is script's`, () => {
      const curve = token(`--ease-${name}`);
      const points = curve
        .replace(/^linear\(|\)$/g, '')
        .split(',')
        .map((p) => Number(p.trim()));
      expect(points).toEqual([...spring.points]);
    });

    it(`${name}: the stylesheet's duration is script's`, () => {
      expect(token(`--duration-${name}`)).toBe(`${spring.duration}ms`);
    });

    it(`${name}: starts at rest, ends at rest`, () => {
      const ease = springEasing(spring);
      expect(ease(0)).toBe(0);
      expect(ease(1)).toBe(1);
    });
  }

  it('the fade is the stylesheet fade', () => {
    expect(token('--duration-fade')).toBe(`${FADE_MS}ms`);
  });

  it('quick feels done in about 170ms, settle 210, travel 290 (90% of the way)', () => {
    const at90 = (name: keyof typeof SPRINGS) => {
      const spring = SPRINGS[name];
      const ease = springEasing(spring);
      let ms = 0;
      while (ease(ms / spring.duration) < 0.9) ms += 1;
      return ms;
    };
    expect(at90('quick')).toBeGreaterThanOrEqual(155);
    expect(at90('quick')).toBeLessThanOrEqual(185);
    expect(at90('settle')).toBeGreaterThanOrEqual(195);
    expect(at90('settle')).toBeLessThanOrEqual(225);
    expect(at90('travel')).toBeGreaterThanOrEqual(270);
    expect(at90('travel')).toBeLessThanOrEqual(310);
  });

  it('joins its points with straight lines, as linear() does', () => {
    const spring = { duration: 100, points: [0, 0.5, 1] };
    const ease = springEasing(spring);
    expect(ease(0.25)).toBeCloseTo(0.25);
    expect(ease(0.75)).toBeCloseTo(0.75);
  });
});
