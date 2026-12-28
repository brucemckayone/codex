/**
 * What somebody calls themselves: how long it may be when they join, and how
 * an account email greets them.
 */
import { PERSON_NAME_MAX_LENGTH } from '@codex/validation/pure';
import { APIError } from 'better-auth/api';

const SIGN_UP_PATH = '/sign-up/email';

/**
 * A longest name when somebody joins, the same as the form's. BetterAuth asks
 * only that there is one. What is in a name is never a reason to refuse it.
 */
export function refuseLongName(ctx: { path?: string; body?: unknown }): void {
  if (ctx.path !== SIGN_UP_PATH) return;
  const { name } = (ctx.body ?? {}) as { name?: unknown };
  if (typeof name !== 'string' || name.length <= PERSON_NAME_MAX_LENGTH) return;
  throw new APIError('BAD_REQUEST', {
    code: 'NAME_TOO_LONG',
    message: `Name must be ${PERSON_NAME_MAX_LENGTH} characters or fewer`,
  });
}

/**
 * `://`, `www.`, an `@`, or a word with a dot inside it and two letters or
 * more after that, as in `example.com`. Initials and titles have one letter
 * or a space there: "J.R. Smith", "St. John".
 */
const READS_AS_ADDRESS = /:\/\/|\bwww\.|@|[\p{L}\p{N}]\.\p{L}{2,}/iu;

/**
 * The name to greet somebody by: as they typed it, or undefined ("there")
 * when there is none, or it reads as an address or is longer than a name may
 * be now.
 */
export function nameToGreet(
  name: string | null | undefined
): string | undefined {
  if (!name?.trim() || name.length > PERSON_NAME_MAX_LENGTH) return undefined;
  return READS_AS_ADDRESS.test(name) ? undefined : name;
}
