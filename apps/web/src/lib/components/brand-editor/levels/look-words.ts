/** What each look is called, and says of itself, wherever the studio names one. */
import type { Look } from '@codex/validation/pure';

export const LOOK_WORDS: Readonly<
  Record<Look, { readonly label: string; readonly says: string }>
> = {
  today: {
    label: 'Today’s pages',
    says: 'The pages you have now, in your own colours and fonts.',
  },
  drawn: {
    label: 'Drawn',
    says: 'Paper, red ink and drawings made by hand.',
  },
};
