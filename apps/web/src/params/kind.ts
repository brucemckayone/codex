/**
 * Watch, Listen and Read's own addresses (Codex-4mxee.6.1): `/watch`,
 * `/listen` and `/read`, and nothing else, so the kind route never shadows
 * another page.
 */
import type { ParamMatcher } from '@sveltejs/kit';
import { isKindRoute } from '$lib/kinds/view';

export const match = ((param: string) =>
  isKindRoute(param)) satisfies ParamMatcher;
