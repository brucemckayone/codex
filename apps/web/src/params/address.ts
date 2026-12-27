/**
 * An address in a space that no page answers: the space says so itself, in its
 * own name (`(space)/[...lost=address]`). Not every one, for answering reads
 * the space first:
 *
 *   - one with a dot in it is a file nobody has (`.env`, `wp-login.php`), and
 *     mostly a robot trying doors: the platform's page, which reads nothing
 *   - one in the studio is the studio's, whose own pages say what is missing
 */
import type { ParamMatcher } from '@sveltejs/kit';

export const match = ((param: string) =>
  param !== '' &&
  !param.includes('.') &&
  param.split('/')[0] !== 'studio') satisfies ParamMatcher;
