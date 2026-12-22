/**
 * What a portal card stands on, by its card style (Codex-4mxee.10.3;
 * prototype H round B2 `kit/portalfade.js` WORLD_CARDS, TINT_CARDS).
 */
import { CARD_STYLES } from '@codex/validation';
import { describe, expect, test } from 'vitest';
import { cardGround } from '../card-ground';

describe('cardGround', () => {
  test('a world on the dark and glass styles, in both themes', () => {
    for (const style of [
      'smoke',
      'glass-sheet',
      'prism',
      'stained',
      'clear-glass',
    ]) {
      expect(cardGround(style, 'light', 'tile')).toBe('world');
      expect(cardGround(style, 'dark', 'featured')).toBe('world');
    }
  });

  test('a tint on the soft styles', () => {
    for (const style of ['soft', 'tonal', 'bento', 'hard-shadow']) {
      expect(cardGround(style, 'light', 'tile')).toBe('tint');
      expect(cardGround(style, 'dark', 'tile')).toBe('tint');
    }
  });

  test('frost and floating-sheet: a tint in the light theme, the world in the dark', () => {
    for (const style of ['frost', 'floating-sheet']) {
      expect(cardGround(style, 'light', 'tile')).toBe('tint');
      expect(cardGround(style, 'dark', 'tile')).toBe('world');
    }
  });

  test('none on the paper styles and Today, and none on a row card', () => {
    for (const style of [
      'cinema',
      'album',
      'aurora',
      'duotone',
      'editorial',
      'gallery-mat',
      'index',
      'pass',
      'today',
    ]) {
      expect(cardGround(style, 'light', 'tile')).toBe('none');
      expect(cardGround(style, 'dark', 'tile')).toBe('none');
    }
    expect(cardGround('smoke', 'dark', 'row')).toBe('none');
    expect(cardGround('soft', 'light', 'row')).toBe('none');
  });

  test('every card style is placed in one family on purpose', () => {
    const placed = new Set(
      CARD_STYLES.map(
        (style) =>
          `${style}:${cardGround(style, 'light', 'tile')}/${cardGround(style, 'dark', 'tile')}`
      )
    );
    expect(placed.size).toBe(CARD_STYLES.length);
    expect(CARD_STYLES).toHaveLength(20);
  });
});
