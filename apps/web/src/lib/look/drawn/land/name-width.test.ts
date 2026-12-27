import { describe, expect, it } from 'vitest';
import { widthOf } from './name-width';

describe('the name’s width, reckoned before its letters can be measured', () => {
  it('is what the browser measures for MARROW, so nothing moves', () => {
    // Measured in Chromium in Libre Baskerville 500: 5.502.
    expect(Number(widthOf('MARROW'))).toBeCloseTo(5.5, 1);
  });

  it('is less for small letters, and never nothing', () => {
    expect(Number(widthOf('Marrow'))).toBeLessThan(Number(widthOf('MARROW')));
    expect(Number(widthOf('I'))).toBeGreaterThan(0.5);
  });
});
