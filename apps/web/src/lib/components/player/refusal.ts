/**
 * A refused play says why (Codex-4mxee.8.1; prototype H, kit/app.js's
 * verbs: "Join free to play", "Follow to play", "See membership", "Buy"). A
 * card shows Watch or Listen only when the piece is open to you, so a refusal
 * means something changed since: a lapsed plan, a signed-out session. The
 * stream read's error decides it; what the piece takes fills in a 403.
 */
export type Refusal = 'signin' | 'buy' | 'members' | 'follow' | 'failed';

/** What it takes where it is not open (the card's own access line). */
export type Takes = 'buy' | 'members' | 'follow' | null;

/** Why a stream read refused, from its error: sign in, buy, members, follow. */
export function refusalOf(err: unknown, takes: Takes): Refusal {
  const status =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status: unknown }).status)
      : 0;
  if (status === 401) return 'signin';
  if (status === 403) return takes ?? 'members';
  return 'failed';
}

const WORD: Record<Refusal, string> = {
  signin: 'Sign in to play',
  buy: 'Buy it to play',
  members: 'For members: see membership',
  follow: 'Follow to play',
  failed: 'It would not play. Try again',
};

/** The small player's second line, in place of the piece's. */
export function refusalWord(refusal: Refusal): string {
  return WORD[refusal];
}
