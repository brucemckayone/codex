/**
 * Moving between the org's places (Codex-4mxee.10.18; prototype H, round M1
 * section 3, choice 1 "A quick fade"): only the place moves. The frame
 * around it (the sidebar, the dock, the action bar, Now playing) stays live
 * and never moves, and H has no leaving fade: the old place answers the press
 * at once and the new one fades in once it is drawn (`--duration-fade`).
 *
 * So a place move is no view transition at all, as H fades only its `#view`
 * with none: nothing is pictured, the move costs no snapshot, and it ends
 * when the place's fade ends. `view-transition.ts` starts none for it, and
 * the org layout dims the old place from the press and fades the new one in.
 *
 * What is not a place move keeps its view transition: a topic's move travels
 * (`topic-move.ts`), the studio's sidebar morphs into the org's rail, and a
 * page outside the org's frame (sign-in, the platform) has no frame to keep.
 */
import { topicMoveOf } from './topic-move';

/** One end of a navigation, as SvelteKit gives it (`NavigationTarget`). */
export interface MoveEnd {
  url: URL;
  route: { id: string | null };
}

/**
 * A route of the org's frame: every page under `/_org/[slug]/` but the
 * studio's, which has its own sidebar.
 */
const FRAME_ROUTE = /^\/_org\/\[slug\]\/(?!studio)/;

/**
 * Whether a navigation is a move between two of the org's places: both ends
 * in its frame, the path changes, and no topic's move travels it.
 */
export function isPlaceMove(
  from: MoveEnd | null | undefined,
  to: MoveEnd | null | undefined
): boolean {
  // Optional chains: the types say each part is set, but first-load and HMR
  // edge cases hand a navigation without them (`routes/+layout.svelte`).
  const fromPath = from?.url?.pathname;
  const toPath = to?.url?.pathname;
  return (
    !!fromPath &&
    !!toPath &&
    fromPath !== toPath &&
    FRAME_ROUTE.test(from?.route?.id ?? '') &&
    FRAME_ROUTE.test(to?.route?.id ?? '') &&
    !topicMoveOf(fromPath, toPath)
  );
}
