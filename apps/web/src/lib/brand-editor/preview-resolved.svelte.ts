import type { FrontFacts } from '$lib/front/front-editor';

/**
 * What the framed Front last reported it has to draw from (Codex-4mxee.12.3),
 * or null before its first report and once the frame loads another page.
 * "Your selling page" greys the choices that would break from it; with none,
 * nothing is greyed by what the org has, and the page still falls back.
 */
export const previewFrontFacts: { current: FrontFacts | null } = $state({
  current: null,
});
