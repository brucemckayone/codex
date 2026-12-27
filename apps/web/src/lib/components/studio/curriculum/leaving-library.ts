/**
 * What a curriculum save takes out of the public library, in words.
 *
 * Saving closes a portal's free practices to anyone outside it. Which ones is
 * the server's rule, and it says so on each practice (`leavesLibrary`); this
 * only counts and names them.
 */
import * as m from '$paraglide/messages';

/** Past this many, the rest are counted and not named. */
const NAMED = 4;

const listed = new Intl.ListFormat('en-GB', {
  style: 'long',
  type: 'conjunction',
});

interface Practice {
  readonly contentId: string;
  readonly title: string;
  readonly leavesLibrary?: boolean;
}

/** The titles of the pieces that would leave: each once, in the page's order. */
export function titlesLeaving(
  stages: readonly { readonly practices: readonly Practice[] }[]
): string[] {
  const leaving = new Map<string, string>();
  for (const { practices } of stages) {
    for (const { contentId, title, leavesLibrary } of practices) {
      if (leavesLibrary) leaving.set(contentId, title);
    }
  }
  return [...leaving.values()];
}

/**
 * What is said at the Save, or '' when nothing would leave.
 *
 * `joinable` is whether the portal has a way in, and `draft` whether it is
 * still one: nobody new can join a draft, whatever it costs. Either is
 * undefined when it was not read, and then nothing is claimed that hangs on it.
 */
export function leavingWords(
  titles: readonly string[],
  joinable: boolean | undefined,
  draft: boolean | undefined
): string {
  if (titles.length === 0) return '';
  const one = titles.length === 1;
  const words = [
    one
      ? m.studio_curriculum_leaving_one({ title: titles[0] })
      : m.studio_curriculum_leaving({
          count: titles.length,
          titles: namesOf(titles),
        }),
  ];
  if (draft) {
    words.push(
      one
        ? m.studio_curriculum_leaving_draft_one()
        : m.studio_curriculum_leaving_draft()
    );
  } else if (joinable === true && draft === false) {
    words.push(
      one
        ? m.studio_curriculum_leaving_stays_one()
        : m.studio_curriculum_leaving_stays()
    );
  } else if (joinable === false) {
    words.push(
      one
        ? m.studio_curriculum_leaving_closed_one()
        : m.studio_curriculum_leaving_closed()
    );
  }
  return words.join(' ');
}

/** "X, Y and Z", or the first few "and 3 more". */
function namesOf(titles: readonly string[]): string {
  // Never "and 1 more": that one's name is no longer than the words.
  if (titles.length <= NAMED + 1) return listed.format(titles);
  const more = titles.length - NAMED;
  return listed.format([
    ...titles.slice(0, NAMED),
    m.studio_curriculum_leaving_more({ count: more }),
  ]);
}
