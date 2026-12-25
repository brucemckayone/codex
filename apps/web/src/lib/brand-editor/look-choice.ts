/**
 * Choosing an org's look on the brand page: what the choice writes to the
 * draft, and what a save says about it. Which look is on, and who may choose,
 * is `$lib/look/look`'s to answer; nothing here reads the key another way.
 *
 * The look lives in `tokenOverrides`, and a brand save sends that whole map.
 * So a tab opened before the look was chosen still holds a map without it,
 * and its next save would put the org back on today's pages unasked. The save
 * therefore also says, on its own, whether THIS tab changed the look: the
 * server keeps the look it has unless it is told a new one.
 */
import { DEFAULT_LOOK, LOOK_KEY, type Look } from '@codex/validation/pure';
import { parseStoredOverrides } from '$lib/front/stored-overrides';
import { lookIn, mayChooseLook } from '$lib/look/look';

type Overrides = Readonly<Record<string, string | null>>;

/** The draft's map with `look` chosen. Today's is the absence of the key. */
export function withLook(
  overrides: Overrides,
  look: Look
): Record<string, string | null> {
  const { [LOOK_KEY]: _was, ...rest } = overrides;
  return look === DEFAULT_LOOK ? rest : { ...rest, [LOOK_KEY]: look };
}

/**
 * The look a save asks for: the draft's when it was changed here, undefined
 * when it was not (so the stored one stands, whatever it is by now).
 */
export function lookToSave(
  slug: string | null | undefined,
  saved: Overrides | null | undefined,
  pending: Overrides | null | undefined
): Look | undefined {
  if (!mayChooseLook(slug)) return undefined;
  const look = lookIn(slug, pending);
  return look === lookIn(slug, saved) ? undefined : look;
}

/**
 * The look the server kept, from the map its answer to a save holds. It is not
 * always the one this tab shows: another tab may have chosen since. Undefined
 * where a space has none to choose.
 */
export function lookKept(
  slug: string | null | undefined,
  stored: string | null | undefined
): Look | undefined {
  return mayChooseLook(slug)
    ? lookIn(slug, parseStoredOverrides(stored))
    : undefined;
}
