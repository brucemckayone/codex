/**
 * A stand-in for the browser's live Saved (`useLiveQuery` over
 * `savedCollection`), for the dock's dot (Codex-4mxee.10.6): a test sets
 * `live.data` as a save or an unsave would, and the dock reads it live.
 */
export const live = $state<{ data: unknown[] }>({ data: [] });

export function useLiveQuery() {
  return live;
}
