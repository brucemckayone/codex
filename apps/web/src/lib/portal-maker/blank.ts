/** A portal with nothing in it but its name, and the page it starts on. */
import type { PortalDoc } from '@codex/shared-types';
import { DEFAULT_PORTAL_PAGE } from '@codex/validation/pure';
import { lookOf } from '$lib/look/look';
import { TODAY } from './visitor';

export const blankPortal = (title = ''): PortalDoc => ({
  title,
  line: '',
  forYou: '',
  after: [],
  needs: '',
  guide: { name: '', role: '', words: '', picture: null },
  voices: [],
  faq: [],
  off: [],
  page: null,
  choices: {},
  cover: null,
  firstPicture: null,
  film: null,
  searchWords: { title: '', line: '' },
  stages: [],
  price: { once: null, monthly: null, yearly: null, memberships: [] },
  payWords: { ways: {}, best: null, note: '' },
  ours: [],
  oldWords: [],
});

/**
 * The page that draws a portal: the one it chose, else the space's first. Only
 * a space whose look is drawn has the drawn ones; every other has today's.
 */
export function pageOf(
  doc: Pick<PortalDoc, 'page'>,
  org: Parameters<typeof lookOf>[0]
): string {
  if (lookOf(org) !== 'drawn') return TODAY;
  return doc.page ?? DEFAULT_PORTAL_PAGE;
}
