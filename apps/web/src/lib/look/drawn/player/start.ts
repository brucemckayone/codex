/**
 * What stands on something before it plays. On a piece's own page it is the
 * piece's next step (`../piece/step`), in its words; inside a portal, where a
 * practice has no step, it is Play, or from where they were.
 */
import { clock } from '$lib/utils/format';
import * as m from '$paraglide/messages';
import type { Step } from '../piece/step';

export interface Start {
  /** The one big button. */
  words: string;
  /** What you get, or where you are in it. */
  line: string;
  /** The big button plays it from its beginning. */
  fromStart: boolean;
  /** From its beginning instead, where that is another thing. */
  again: string | null;
  /** What would be good after it, once it is finished. */
  after: { words: string; href: string } | null;
}

export function startOf(
  step: Step | null | undefined,
  resumeAt: number | null,
  mayRestart = true
): Start {
  if (step?.main) {
    const { main, second, line } = step;
    return {
      words: main.words,
      line: line ?? '',
      fromStart: 'act' in main && main.act === 'again',
      again:
        second && 'act' in second && second.act === 'again'
          ? second.words
          : null,
      after: second && 'href' in second ? second : null,
    };
  }
  const on = resumeAt !== null;
  return {
    words: on
      ? m.drawn_step_carry({ time: clock(resumeAt) })
      : m.drawn_step_play(),
    line: '',
    fromStart: false,
    again: on && mayRestart ? m.drawn_step_start_again() : null,
    after: null,
  };
}
