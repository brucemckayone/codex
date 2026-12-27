/** The steps of one portal in the maker, and its page as a visitor has it. */
import type { ParamMatcher } from '@sveltejs/kit';

const STEPS: ReadonlySet<string> = new Set([
  'about',
  'path',
  'page',
  'price',
  'publish',
  'people',
  'see',
]);

export const match = ((param: string) =>
  STEPS.has(param)) satisfies ParamMatcher;
