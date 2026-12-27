/**
 * A topic's own page (Codex-4mxee.6.2), for someone inside, drawn from the
 * browser's copy of the org's sets since part 10.10 (Codex-4mxee.10.10):
 * THIS PLACE HAS NO SERVER LOAD, so a move here, or from one topic to
 * another, asks the server nothing. Its first page is drawn by the server
 * from the three sets, which the frame awaits for it, as the old load
 * awaited its reads.
 *
 * A visitor is sent to Explore filtered to the topic. An unknown topic is a
 * 404 through the app's error page, never an empty page; a topics read that
 * FAILED is a 503 (it is not "no such topic"). The page is this person's
 * (what opens the cards), so it is never shared-cached.
 *
 * Where the org's look draws this page, its load brings it (`drawn`), over
 * the same sets.
 */
import { error, redirect } from '@sveltejs/kit';
import { drawnPage } from '$lib/look/pages';
import { drawPlace } from '$lib/org-copy/ensure-drawn';
import { placeSets } from '$lib/org-copy/place-sets';
import type { PageLoad } from './$types';

/**
 * A slug no topic can have is a 404 before anything else, as the API's
 * own rule says (`topicSlugSchema` in @codex/validation: letters, numbers
 * and hyphens, at most 120). Not imported: that package would ship every
 * schema to the browser with this place.
 */
const TOPIC_SLUG = /^[\p{L}\p{N}-]{1,120}$/u;

export const load: PageLoad = async (event) => {
  const { params, parent, route, setHeaders } = event;
  const slug = params.topicSlug;
  if (!TOPIC_SLUG.test(slug)) error(404, 'Topic not found');
  const { org, inside, sets, setsLater } = await parent();
  if (!inside) redirect(303, `/explore?category=${encodeURIComponent(slug)}`);
  const [drawn] = await Promise.all([
    drawnPage(event, () => import('$lib/look/drawn/pages/Topic.svelte')),
    drawPlace({ route, setHeaders }, org, { sets, setsLater }),
  ]);
  const topics = placeSets(org, { sets, setsLater }).now('catalogue')?.topics;
  if (!topics?.ok) error(503, 'Topics are not available');
  if (!topics.value.some((topic) => topic.slug === slug)) {
    error(404, 'Topic not found');
  }
  return { slug, drawn };
};
