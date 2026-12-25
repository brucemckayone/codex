/**
 * What did not work, from how the server answered: its status, and which
 * fields it refused. Never from its sentence: that is written for no look in
 * particular, and one of them says that an address has an account.
 */
import * as m from '$paraglide/messages';

/** A form action's answer, as much of it as is read. */
export type Answer = { errors?: Record<string, string | undefined> } | null;

export type Refusal =
  /** The address and the password do not go together. */
  | 'pair'
  /** Right, but the address was never confirmed: a new link is on its way. */
  | 'unconfirmed'
  | 'many'
  /** Joining was refused. Why is never said, for it may be that they are here already. */
  | 'refused'
  | 'later';

const fieldsOnly = (answer: Answer) =>
  Object.values(answer?.errors ?? {}).some(Boolean);

export function signInRefusal(status: number, answer: Answer): Refusal | null {
  if (!answer || fieldsOnly(answer)) return null;
  if (status === 401) return 'pair';
  if (status === 403) return 'unconfirmed';
  return status === 429 ? 'many' : 'later';
}

export function joinRefusal(status: number, answer: Answer): Refusal | null {
  if (!answer || fieldsOnly(answer)) return null;
  if (status === 429) return 'many';
  return status >= 400 && status < 500 ? 'refused' : 'later';
}

/** What a field needs, where it was refused. */
export const FIELD = {
  email: m.drawn_joining_no_email,
  /** Signing in: only that there is one. */
  password: m.drawn_joining_no_password,
  /** Choosing one. */
  newPassword: m.drawn_joining_rule,
  again: m.drawn_joining_not_same,
  name: m.drawn_joining_long_name,
} as const;
