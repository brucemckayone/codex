/**
 * The brand settings an org's public pages read on every load: its look, its
 * card style, its focus and its Front's lead (Codex-4mxee.10.17 moved them here
 * from `schemas/settings.ts`, so browser code takes them from
 * `@codex/validation/pure` without loading a schema).
 */

// ============================================================================
// Look
// ============================================================================

/**
 * How an org's member pages are drawn. 'today' is the platform's own pages;
 * 'drawn' is the red engraving on parchment, with its own frame, player and
 * pages. A look changes how a page is DRAWN, never what it reads: both draw
 * from the same loads, sets and commands.
 *
 * Stored as a KEY inside the branding `tokenOverrides` JSON, beside
 * CARD_STYLE_KEY, and kept out of the CSS by name (`css-injection.ts`).
 * Nothing on the server limits that map's values, so the one reader
 * ({@link lookIn}) whitelists against this list and falls back to
 * DEFAULT_LOOK. Every page asks it, through apps/web `$lib/look/look`, and so
 * do the emails; none reads the key itself.
 */
export const LOOKS = ['today', 'drawn'] as const;
export type Look = (typeof LOOKS)[number];
export const DEFAULT_LOOK: Look = 'today';
export const LOOK_KEY = 'org-look';

/**
 * The spaces that may wear a look other than today's, by their slug (the
 * owner, 2026-12-25: MARROW only for now; its slug is its first name). The one
 * list: the brand save refuses a look from any other space, and the web app
 * offers the choice and reads the saved value for these alone.
 *
 * Renaming a space's address turns its look off, silently, until the new slug
 * is here.
 */
const MAY_CHOOSE_LOOK: ReadonlySet<string> = new Set(['of-blood-and-bones']);

/** Whether this space may choose its look. */
export function mayChooseLook(slug: string | null | undefined): boolean {
  return !!slug && MAY_CHOOSE_LOOK.has(slug);
}

/**
 * Whether we vouch for this space, so that an account email asked for on its
 * pages (confirm your email, a new password) carries its name, its logo and
 * its name as the sender. From any other space those emails are ours.
 *
 * Today they are the spaces above. The two questions are not the same one, and
 * may part.
 */
export function mayNameAccountEmails(slug: string | null | undefined): boolean {
  return mayChooseLook(slug);
}

/**
 * The stored branding `tokenOverrides` (a JSON string) as a map. A missing,
 * malformed or non-object value reads as no overrides. That is a state a row
 * can stay in: the save schema lets text that isn't JSON through on purpose,
 * and the studio saves it back unchanged (`tokenOverridesJsonSchema`,
 * Codex-cijzb).
 */
export function parseStoredOverrides(
  raw: string | null | undefined
): Readonly<Record<string, unknown>> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

/** The look in one overrides map: anything unknown is the default. */
export function lookIn(
  slug: string | null | undefined,
  overrides: Readonly<Record<string, unknown>> | null | undefined
): Look {
  if (!mayChooseLook(slug)) return DEFAULT_LOOK;
  const value = overrides?.[LOOK_KEY];
  return LOOKS.find((look) => look === value) ?? DEFAULT_LOOK;
}

// ============================================================================
// Card Style
// ============================================================================

/**
 * The one card style every card on an org's public site draws in (Codex-7104r):
 * content, portal and creator cards alike. 'today' is the platform's own card
 * markup; every other id is a stylesheet of the same name under
 * apps/web/src/lib/styles/card-styles/, drawn on StyledCard's one markup.
 *
 * Stored as a KEY inside the branding `tokenOverrides` JSON. Nothing on the
 * server limits that map's values, so every reader whitelists against this
 * list and falls back to DEFAULT_CARD_STYLE.
 * The order is the brand editor's picker order, exactly as it draws them:
 * the groups in turn, Today (the baseline) last. Its keyboard moves through
 * this list, so Home and End land on the first and last option shown.
 *
 * SINGLE SOURCE OF TRUTH — consumed by:
 *   - apps/web/src/lib/card-styles/ (the resolver, the dial registry, the
 *     stylesheet map and its CSS guard test)
 *   - BrandEditorCards.svelte (the studio picker)
 */
export const CARD_STYLES = [
  'glass-sheet',
  'frost',
  'floating-sheet',
  'prism',
  'stained',
  'smoke',
  'clear-glass',
  'cinema',
  'album',
  'aurora',
  'duotone',
  'editorial',
  'gallery-mat',
  'index',
  'pass',
  'soft',
  'tonal',
  'bento',
  'hard-shadow',
  'today',
] as const;

export type CardStyle = (typeof CARD_STYLES)[number];

/** The style an org gets until it picks one, and for any unknown value. */
export const DEFAULT_CARD_STYLE: CardStyle = 'today';

/** The tokenOverrides key the style is stored under. */
export const CARD_STYLE_KEY = 'card-style';

/**
 * Prefix of a card style's dial keys: `card-dial-<style>-<dial>`, one set per
 * style so each keeps its own tuning while an org compares them. The values
 * are option ids or plain numbers (never CSS); the web app's dial registry
 * whitelists and clamps them on read.
 */
export const CARD_DIAL_KEY_PREFIX = 'card-dial-';

// ============================================================================
// Focus and lead (round B3, D1 need 13; Codex-4mxee.12.3)
// ============================================================================

/**
 * What the org mainly makes. It shapes the Home for the people inside (the
 * order of its rows) and bends the Front once: a portals-first org shows its
 * portal straight after the first screen.
 *
 * Stored as a KEY inside the branding `tokenOverrides` JSON, beside
 * CARD_STYLE_KEY, and kept out of the CSS by name (`css-injection.ts`).
 * Nothing on the server limits that map's values, so every reader whitelists
 * against this list and falls back to DEFAULT_FOCUS.
 */
export const FOCUSES = ['mixed', 'watch', 'listen', 'read', 'portals'] as const;
export type Focus = (typeof FOCUSES)[number];
export const DEFAULT_FOCUS: Focus = 'mixed';
export const FOCUS_KEY = 'org-focus';

/**
 * What the Front's first screen opens with. An org that picks none gets the
 * one its focus suggests (LEAD_FOR); a lead that needs what the org has not
 * got (a free piece, a portal, three subjects with pictures, a person) falls
 * back to the idea when the page is drawn.
 */
export const LEADS = ['idea', 'work', 'portal', 'subjects', 'person'] as const;
export type Lead = (typeof LEADS)[number];
export const LEAD_FOR: Record<Focus, Lead> = {
  mixed: 'idea',
  watch: 'work',
  listen: 'work',
  read: 'work',
  portals: 'portal',
};
export const LEAD_KEY = 'front-lead';
