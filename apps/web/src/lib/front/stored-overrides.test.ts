import { describe, expect, it } from 'vitest';
import { parseStoredOverrides } from './stored-overrides';

describe('parseStoredOverrides', () => {
  it('reads the stored JSON object', () => {
    expect(
      parseStoredOverrides(
        '{"shader-preset":"flow","shader-use-custom-colors":"1"}'
      )
    ).toEqual({ 'shader-preset': 'flow', 'shader-use-custom-colors': '1' });
  });

  it('reads nothing from anything but a JSON object', () => {
    for (const raw of [
      null,
      undefined,
      '',
      '{not json',
      '[1,2]',
      '"grow"',
      'null',
      '42',
    ]) {
      expect(parseStoredOverrides(raw)).toEqual({});
    }
  });
});
