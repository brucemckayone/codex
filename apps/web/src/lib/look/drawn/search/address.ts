/**
 * A search in the address: `#search=smoke&kind=video`. After the `#`, so what
 * somebody looks for never leaves this browser, no load of the page beneath
 * runs again for it, and that page's own address (its filters, its field)
 * stays as it was. Pure.
 */
import {
  NO_SCOPE,
  SEARCH_KINDS,
  type SearchKind,
  type SearchScope,
} from '$lib/search/screen';
import { START } from './at';

export interface Sought {
  words: string;
  scope: SearchScope;
}

const WHO = ['open', 'member', 'buy'] as const;
const LEN = ['short', 'mid', 'long'] as const;
/** As long as the field takes. */
const MOST = 80;

/** The address of a search, whatever page it stands over. */
export function addressOf(words: string, scope: SearchScope): string {
  const params = new URLSearchParams({ search: words.trim() });
  for (const facet of ['kind', 'topic', 'maker', 'who', 'len'] as const) {
    const value = scope[facet];
    if (value) params.set(facet, value);
  }
  if (scope.lib) params.set('yours', '1');
  return `#${params}`;
}

const among = <T extends string>(
  value: string | null,
  known: readonly T[]
): T | null => known.find((one) => one === value) ?? null;

/** The search an address holds; null when it holds none. Anybody can write an address: what is not known is left out. */
export function soughtIn(hash: string): Sought | null {
  if (!hash.startsWith(START)) return null;
  const params = new URLSearchParams(hash.slice(1));
  return {
    words: (params.get('search') ?? '').slice(0, MOST),
    scope: {
      ...NO_SCOPE,
      kind: among<SearchKind>(params.get('kind'), SEARCH_KINDS),
      topic: params.get('topic') || null,
      maker: params.get('maker') || null,
      who: among(params.get('who'), WHO),
      len: among(params.get('len'), LEN),
      lib: params.get('yours') === '1',
    },
  };
}
