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
  type Look,
  lookIn,
  mayChooseLook,
  parseStoredOverrides,
} from '@codex/validation/pure';

/** The server's own two rules, asked here too: who may choose, and what a map says. */
export { lookIn, mayChooseLook };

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
