import { describe, expect, it } from 'vitest';
import { frameCover } from './frame-cover.svelte';

describe('frameCover: a piece page lies over the frame while open', () => {
  it('covers while any holds it, and a second release changes nothing', () => {
    expect(frameCover.on).toBe(false);
    const page = frameCover.hold();
    const peek = frameCover.hold();
    peek();
    expect(frameCover.on).toBe(true);
    peek();
    expect(frameCover.on).toBe(true);
    page();
    expect(frameCover.on).toBe(false);
  });
});
