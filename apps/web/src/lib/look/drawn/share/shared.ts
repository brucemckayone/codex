/**
 * What a page gives the share drawer: plain facts of the thing itself, and
 * nothing of whoever shares it. A page only names these types; what is made of
 * them is read with the drawer, on the press (`./ShareButton.svelte`).
 */
import type { portalTakesOf, TakesItem } from '$lib/for-you/takes';
import type { SharePicture } from '$lib/utils/image';

export type PieceKind = 'video' | 'audio' | 'written';

interface Common {
  title: string;
  /** What its page says of it. Its first sentence is shown. */
  about: string | null;
  /** Its public page. What stands after a `?` or a `#` is left off. */
  url: string;
  /** The space's name. */
  space: string;
  /** The picture its page draws. */
  picture: string | null;
  /**
   * The picture a chat shows. Often missing: only a thing's own page has it,
   * and no list does. Then it is `picture`.
   */
  share?: SharePicture | null;
}

export type Shared = Common &
  (
    | {
        kind: PieceKind;
        /** How it is had. */
        piece: TakesItem & { courseOnly?: boolean | null };
      }
    | {
        kind: 'portal';
        /** Null when its price is not known here: then only its page is spoken of. */
        portal: Parameters<typeof portalTakesOf>[0] | null;
      }
    | {
        kind: 'topic';
        /** How many pieces are in it. */
        pieces: number;
      }
  );
