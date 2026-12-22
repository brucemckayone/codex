// @vitest-environment node
/**
 * The sidebar's memory (Codex-4mxee.4.2): folded or open, per width band,
 * and a fresh browser starts open from 1280 and folded below it.
 */
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SIDEBAR_FOLD,
  parseSidebarFold,
  serializeSidebarFold,
  withBandFolded,
} from './sidebar-fold';

describe('the sidebar fold', () => {
  it('starts open when wide and folded when narrower', () => {
    expect(parseSidebarFold(undefined)).toEqual({ wide: false, narrow: true });
    expect(DEFAULT_SIDEBAR_FOLD).toEqual({ wide: false, narrow: true });
  });

  it('remembers each band apart', () => {
    const fold = withBandFolded(DEFAULT_SIDEBAR_FOLD, 'wide', true);
    expect(fold).toEqual({ wide: true, narrow: true });
    const opened = withBandFolded(fold, 'narrow', false);
    expect(opened).toEqual({ wide: true, narrow: false });
    expect(parseSidebarFold(serializeSidebarFold(opened))).toEqual(opened);
  });

  it('reads what it wrote', () => {
    expect(serializeSidebarFold({ wide: false, narrow: false })).toBe(
      'wide:open,narrow:open'
    );
    expect(parseSidebarFold('wide:fold,narrow:open')).toEqual({
      wide: true,
      narrow: false,
    });
  });

  it('keeps a band’s default when its part is unreadable', () => {
    expect(parseSidebarFold('wide:sideways,narrow:open,junk')).toEqual({
      wide: false,
      narrow: false,
    });
    expect(parseSidebarFold('')).toEqual(DEFAULT_SIDEBAR_FOLD);
  });
});
