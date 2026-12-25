/**
 * The org's look, read before the frame draws: today's frame needs nothing
 * (null), a look its stylesheets and its own frame, and a visitor on a page
 * drawn for visitors its typeface. Everything else is the
 * server load's, handed on untouched.
 *
 * IN A SPACE WITH A LOOK THIS RUNS AT EVERY MOVE, for the studio has none
 * (`lookHere`). So with nothing new it hands back the very object it gave
 * before: Kit then sees no change, and nothing under it takes the server's
 * older data for news and writes it over what has come since.
 */
import { browser } from '$app/environment';
import { type Look, lookHere } from '$lib/look/pages';
import type { LayoutLoad, LayoutLoadEvent } from './$types';

type Given = LayoutLoadEvent['data'] & { look: Look | null };

/** The browser's only: a server's module is shared by everybody's requests. */
let last: { data: LayoutLoadEvent['data']; given: Given } | null = null;

export const load: LayoutLoad = async (event) => {
  const { data } = event;
  const look = await lookHere(event, data.org, data.inside);
  if (last && last.data === data && last.given.look === look) return last.given;
  const given: Given = { ...data, look };
  if (browser) last = { data, given };
  return given;
};
