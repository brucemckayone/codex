/**
 * A wrong address in a space is answered by the space. What the matcher leaves
 * alone stays as it was: the files robots try read no space, and the studio's
 * addresses are the studio's.
 */
import { describe, expect, it } from 'vitest';
import { match } from '../../../../../../params/address';
import { load } from '../+page';

describe('a wrong address in a space', () => {
  it.each([
    'nothing-here',
    'of-blood-and-bones',
    'not/a/thing',
    'content',
    'studios',
    'a studio',
  ])('/%s is the space’s to answer', (address) => {
    expect(match(address)).toBe(true);
  });

  it.each([
    '.env',
    'wp-login.php',
    '.git/config',
    'wp-content/plugins/x.php',
    'favicon.ico',
    '.well-known/security.txt',
  ])('/%s never reads a space', (address) => {
    expect(match(address)).toBe(false);
  });

  it.each([
    'studio',
    'studio/anything',
    'studio/content/not/a/thing',
  ])('/%s is untouched', (address) => {
    expect(match(address)).toBe(false);
  });

  it('nor is the space’s front page', () => {
    expect(match('')).toBe(false);
  });

  it('is not found, whatever it is', () => {
    expect(() => load({} as never)).toThrow(
      expect.objectContaining({ status: 404 })
    );
  });
});
