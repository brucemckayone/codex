import { describe, expect, it } from 'vitest';
import { lightAt, partOfDay, sunIn } from './hour';

const at = (hour: number, minute = 0, month = 11, day = 25) =>
  new Date(2026, month, day, hour, minute);

describe('the hour', () => {
  it('says morning from five, afternoon from noon, evening from six', () => {
    const said = [4, 5, 11, 12, 17, 18, 23].map((h) => partOfDay(at(h)));
    expect(said).toEqual([
      'evening',
      'morning',
      'morning',
      'afternoon',
      'afternoon',
      'evening',
      'evening',
    ]);
  });

  it('has the sun up at midday and the moon at midnight', () => {
    expect(lightAt(at(12)).night).toBe(0);
    expect(lightAt(at(12)).up).toBeGreaterThan(0.95);
    expect(lightAt(at(0)).night).toBe(1);
    expect(lightAt(at(23, 59)).night).toBe(1);
  });

  it('is light for longer in summer than in winter', () => {
    const eight = (month: number) => lightAt(at(20, 0, month, 21)).night;
    expect(eight(5)).toBe(0);
    expect(eight(11)).toBe(1);
  });

  it('is never out of its box, at any hour of any month', () => {
    const box = { width: 390, horizon: 160, edge: 300, small: true };
    for (let month = 0; month < 12; month++) {
      for (let hour = 0; hour < 24; hour++) {
        const light = lightAt(at(hour, 30, month, 15));
        for (const part of [light.gold, light.pink, light.dusk, light.across]) {
          expect(part).toBeGreaterThanOrEqual(0);
          expect(part).toBeLessThanOrEqual(1);
        }
        const { x, y } = sunIn(box, light);
        expect(x).toBeGreaterThan(0);
        expect(x).toBeLessThan(box.width);
        expect(y).toBeGreaterThan(0);
      }
    }
  });
});
