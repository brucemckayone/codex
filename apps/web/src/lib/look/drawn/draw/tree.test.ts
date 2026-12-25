/** Somebody's tree: a ring for each thing they have finished, and never one more or less. */
import { describe, expect, it } from 'vitest';
import { inkedRing, lastTurn, treeOf } from './tree';

/** Each turn of the line is one closed outline. */
const outlines = (d: string) => d.match(/Z/g)?.length ?? 0;
const rings = (n: number) => {
  const tree = treeOf(n);
  return [...tree.groups, ...(tree.last ? [tree.last] : [])].reduce(
    (all, part) => ({
      plain: all.plain + outlines(part.ring),
      tenth: all.tenth + outlines(part.tenth),
    }),
    { plain: 0, tenth: 0 }
  );
};
const words = (n: number) => JSON.stringify(treeOf(n));

describe('the tree', () => {
  it('has a ring for each, and every tenth is a dark one', () => {
    for (const n of [1, 2, 9, 10, 11, 29, 30, 100]) {
      const { plain, tenth } = rings(n);
      expect(plain + tenth, `${n} rings`).toBe(n);
      expect(tenth, `the tenth ones of ${n}`).toBe(Math.floor(n / 10));
    }
  });

  it('is only its heart, and a pencil line, before the first', () => {
    const tree = treeOf(0);
    expect(tree.pencil).toMatch(/^M/);
    expect(tree.last).toBeNull();
    expect(tree.wood).toBeNull();
    expect(treeOf(1).pencil).toBeNull();
  });

  it('is the same tree every time, and nothing in it is not a number', () => {
    for (const n of [0, 1, 7, 40, 137]) {
      expect(words(n)).toBe(words(n));
      expect(words(n)).not.toMatch(/NaN|undefined|Infinity/);
    }
  });

  it('stays inside its picture however old, and close rings say so', () => {
    for (const n of [12, 60, 300]) {
      const [x = 0, , width = 0] = treeOf(n).viewBox.split(' ').map(Number);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x + width).toBeLessThanOrEqual(240);
      const reach = lastTurn(n).steps.map((s) =>
        Math.hypot(s.x - 120, s.y - 120)
      );
      expect(Math.max(...reach)).toBeLessThan(120);
    }
    expect(treeOf(12).close).toBe(false);
    expect(treeOf(100).close).toBe(true);
  });

  it('is seen from closer while it is young', () => {
    const width = (n: number) => Number(treeOf(n).viewBox.split(' ')[2]);
    expect(width(1)).toBeLessThan(width(12));
  });

  it('a new ring begins where the one before ended, and only goes outward', () => {
    for (const n of [2, 12, 50]) {
      const from = lastTurn(n).steps[0];
      const to = lastTurn(n).steps.at(-1);
      const out = (p?: { x: number; y: number }) =>
        p ? Math.hypot(p.x - 120, p.y - 120) : 0;
      expect(out(to)).toBeGreaterThan(out(from));
      expect(from?.far).toBe(0);
      expect(to?.far).toBeCloseTo(1);
    }
  });

  it('inks a ring it has, and none it has not', () => {
    expect(inkedRing(3, 2)).toMatch(/^M.*Z$/);
    expect(inkedRing(3, 3)).toBe('');
    expect(inkedRing(3, -1)).toBe('');
  });
});
