/**
 * Why a member's own request was not done, in the one word a page picks its
 * sentence by. A command answers `{ ok: false, why }` with it, and does not
 * throw for anything the page has to put into words.
 *
 * Test `ok` with `=== false`: the web compiles without `strictNullChecks`,
 * where `!result.ok` does not narrow to the half that has `why`.
 */
import { ApiError } from '$lib/api/errors';

export type WhyNot =
  /** Nobody is signed in, or their session has ended. */
  | 'signedOut'
  /** It is not open to this person. */
  | 'closed'
  /** It is not there. */
  | 'gone'
  /** Somebody else changed it first. */
  | 'changed'
  /** Too many requests: wait, then ask the same again. */
  | 'busy'
  /** Anything else: it could not be reached, or it broke. */
  | 'failed';

const WHY: Readonly<Record<number, WhyNot>> = {
  401: 'signedOut',
  403: 'closed',
  404: 'gone',
  409: 'changed',
  429: 'busy',
};

export function whyNot(error: unknown): WhyNot {
  return (ApiError.isApiError(error) && WHY[error.status]) || 'failed';
}
