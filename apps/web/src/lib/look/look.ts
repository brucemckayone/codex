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
  mayChooseLook,
} from '@codex/validation/pure';
import { parseStoredOverrides } from '$lib/front/stored-overrides';

/** Whether this space may choose its look: the server's own rule, asked here too. */
export { mayChooseLook };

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
