/**
 * Which look an org's member pages wear: THE one reader of the brand's
 * `org-look` key. Every page and the frame ask this; none reads the key.
 *
 * A look changes how a page is drawn, never what it reads. So a page keeps
 * its load, its sets and its commands, and only picks which component draws
 * them (`./pages`), and an org without the look downloads none of it.
 *
 * Pure and dependency-light: every page of every org downloads this.
 */
import {
  DEFAULT_LOOK,
  LOOK_KEY,
  LOOKS,
  type Look,
} from '@codex/validation/pure';
import { parseStoredOverrides } from '$lib/front/stored-overrides';

/**
 * The spaces that may wear a look other than today's, by their slug (the
 * owner, 2026-12-25: MARROW only for now). The studio offers the choice to
 * these alone, and a saved value counts for nothing anywhere else, so no
 * space can turn it on by accident. MARROW's slug is its first name.
 */
const MAY_CHOOSE: ReadonlySet<string> = new Set(['of-blood-and-bones']);

/** Whether this space may choose its look (the studio's switch asks this). */
export function mayChooseLook(slug: string | null | undefined): boolean {
  return !!slug && MAY_CHOOSE.has(slug);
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

/** The look an org saved. */
export function lookOf(
  org:
    | {
        slug?: string | null;
        brandFineTune?: { tokenOverrides?: string | null } | null;
      }
    | null
    | undefined
): Look {
  return lookIn(
    org?.slug,
    parseStoredOverrides(org?.brandFineTune?.tokenOverrides)
  );
}
