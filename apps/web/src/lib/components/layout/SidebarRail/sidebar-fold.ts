/**
 * What the sidebar remembers (Codex-4mxee.4.2): whether it is folded to
 * icons, for a wide window (1280 and up) and a narrower one (1024 to 1279) apart. Apple: a
 * sidebar may fold itself as its window narrows, so the narrower one starts
 * folded and the wide one open, until you choose otherwise there.
 *
 * Kept in a cookie, not localStorage, because the fold sets the page
 * column's width: the org layout's server load reads it, so the first HTML
 * already has the width you left it at (as the theme cookie does for the
 * theme). One host's cookie: each org remembers its own.
 */

export type SidebarBand = 'wide' | 'narrow';

/** `true`: folded to icons in that band. */
export interface SidebarFold {
  wide: boolean;
  narrow: boolean;
}

export const SIDEBAR_FOLD_COOKIE = 'codex-sidebar';

/** Open from 1280, folded from 1024 to 1279 (the owner's pick, round D1). */
export const DEFAULT_SIDEBAR_FOLD: SidebarFold = { wide: false, narrow: true };

const WORD = { fold: true, open: false } as const;

/** `wide:open,narrow:fold`; anything unreadable keeps that band's default. */
export function parseSidebarFold(raw: string | null | undefined): SidebarFold {
  const fold = { ...DEFAULT_SIDEBAR_FOLD };
  for (const part of (raw ?? '').split(',')) {
    const [band, word] = part.split(':');
    if (
      (band === 'wide' || band === 'narrow') &&
      (word === 'fold' || word === 'open')
    ) {
      fold[band] = WORD[word];
    }
  }
  return fold;
}

export function serializeSidebarFold(fold: SidebarFold): string {
  const word = (folded: boolean) => (folded ? 'fold' : 'open');
  return `wide:${word(fold.wide)},narrow:${word(fold.narrow)}`;
}

/** The same memory with one band changed. */
export function withBandFolded(
  fold: SidebarFold,
  band: SidebarBand,
  folded: boolean
): SidebarFold {
  return { ...fold, [band]: folded };
}

/** Remember it in this browser, a year, for this host only. */
export function rememberSidebarFold(fold: SidebarFold): void {
  if (typeof document === 'undefined') return;
  // biome-ignore lint/suspicious/noDocumentCookie: SSR needs it on first paint
  document.cookie = `${SIDEBAR_FOLD_COOKIE}=${serializeSidebarFold(fold)};path=/;max-age=${60 * 60 * 24 * 365};SameSite=Lax`;
}
