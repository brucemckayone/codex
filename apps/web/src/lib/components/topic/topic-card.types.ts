import type { SharePicture } from '$lib/utils/image';

/**
 * Minimal, typed shape for one topic — the item every topic selector in
 * Browse everything (`browse/topics/`) renders. Mirrors ONE row of
 * `GET /api/content/public/categories`
 * (workers/content-api/src/routes/public.ts). The endpoint never exposes the
 * raw R2 `coverImageKey`; it resolves the md variant to a CDN URL and hands
 * back `coverImageUrl` (or `null`). It also returns rows already ordered by the
 * curator's `sortOrder`, so consumers render them in array order — the card
 * itself is order-agnostic and `sortOrder` is intentionally omitted here.
 *
 * Lives in a plain `.ts` module (NOT the component's `<script module>`) so
 * consumers can `import type { TopicItem }` under plain `tsc` — an ambient
 * `*.svelte` module only declares a default export, so a `<script module>`
 * re-export trips TS2614. Mirrors `feature-carousel.types.ts`.
 *
 * Value types are `string | null` to match the endpoint exactly, and marked
 * optional so callers assembling `TopicItem[]` may simply omit them.
 */
export interface TopicItem {
  id: string;
  name: string;
  slug: string;
  /** Curator blurb. Endpoint returns `null` when unset. */
  description?: string | null;
  /**
   * The few words that lead the name where it is drawn: "To mend". Null when
   * the curator wrote none; absent when the response predates it.
   */
  leadIn?: string | null;
  /**
   * NOTE — there is deliberately no `icon` here. The endpoint still returns the
   * `categories.icon` column (an emoji, from the retired quick-add glyph field),
   * but the topic card no longer renders it: an emoji is drawn by the platform's
   * colour-emoji font, so it answers to no colour, weight or family token and
   * reads as a foreign design system on a brand-token surface. Topic identity is
   * typographic instead. Omitting the field from the card contract is the point
   * — a future consumer cannot quietly reintroduce the glyph.
   */
  /**
   * md-variant CDN URL for the topic cover, or `null` when the category has no
   * cover — in which case the card paints a brand-duotone gradient fallback.
   */
  coverImageUrl?: string | null;
  /**
   * Published pieces in the topic (≥ 1 on a listed topic). Absent when the
   * response predates the count: a consumer hides a missing count, never
   * renders it as 0.
   */
  contentCount?: number;
}

/**
 * The topic an address names, for the title of its page and the card a link to
 * it makes. Its own type, because the lists of topics ride along on every page
 * of a space, and `share` is for this one page.
 */
export type LinkedTopic = Pick<
  TopicItem,
  'name' | 'slug' | 'description' | 'coverImageUrl'
> & {
  /** What a link shows. Absent when the response predates it. */
  share?: SharePicture | null;
};
