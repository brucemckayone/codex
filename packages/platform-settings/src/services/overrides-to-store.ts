/**
 * The `tokenOverrides` a brand save stores.
 *
 * A save sends the whole map, and the look is one key of it. A tab opened
 * before the look was chosen holds a map without that key, so storing what it
 * sends would turn the look off, whatever the save was for. The look is
 * therefore only ever changed by the save's own `look`: without it the stored
 * one stands, whatever the map says.
 *
 * Every other key is still the last save's. Pure, so each case is tested
 * without a database.
 */
import { DEFAULT_LOOK, LOOK_KEY, type Look } from '@codex/validation';
import { UnreadableOverridesError } from '../errors';

/** The map in a text: `{}` for none, null for text that isn't one. */
export function readOverrides(
  text: string | null | undefined
): Record<string, unknown> | null {
  if (!text) return {};
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/**
 * A stored map that can't be read holds no look to keep: no page can read one
 * in it either, so that space is on today's pages already. A readable map sent
 * over it is taken, as it always was, which is how a creator repairs one.
 *
 * @param save.stored - The map's text as the row holds it now.
 * @param save.sent - The map's text as the save sent it; undefined when it
 *   sent none, so the stored one is kept.
 * @param save.look - The look the save asks for; undefined when it asks for
 *   none, so the stored one is kept.
 * @throws {UnreadableOverridesError} The map to write can't be read, and it is
 *   not the stored one sent back: storing it would lose what is there, or
 *   there is no map to put the look in.
 */
export function overridesToStore(save: {
  stored: string | null;
  sent?: string | null;
  look?: Look;
}): string | null {
  const { stored, sent, look } = save;
  // Sent back exactly as it is stored. The brand page does this on purpose
  // with a map it couldn't read, so a save of something else never blanks it.
  if (look === undefined && (sent === undefined || sent === stored)) {
    return stored;
  }

  const map = readOverrides(sent === undefined ? stored : sent);
  if (!map) throw new UnreadableOverridesError();

  const { [LOOK_KEY]: _sentLook, ...next } = map;
  const stands = look ?? readOverrides(stored)?.[LOOK_KEY];
  if (stands !== undefined && stands !== DEFAULT_LOOK) next[LOOK_KEY] = stands;
  return Object.keys(next).length > 0 ? JSON.stringify(next) : null;
}
