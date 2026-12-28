import { describe, expect, it } from 'vitest';
import { finishedAddress, toAddress } from '../address';

describe('the end of an address', () => {
  it('is small letters, numbers and single hyphens, whatever is typed', () => {
    expect(toAddress('Quiet Water')).toBe('quiet-water');
    expect(toAddress('Été à l’eau')).toBe('ete-a-leau');
    expect(toAddress('--a__b//c')).toBe('a-b-c');
    expect(toAddress('🜂 ')).toBe('');
    expect(toAddress('x'.repeat(200))).toHaveLength(160);
  });

  it('keeps the hyphen a next word will follow, until it is sent', () => {
    expect(toAddress('quiet ')).toBe('quiet-');
    expect(finishedAddress('quiet ')).toBe('quiet');
    expect(finishedAddress(' - ')).toBe('');
  });
});
