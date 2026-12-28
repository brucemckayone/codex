/**
 * The end of a portal's address, as it is typed: small letters, numbers and
 * single hyphens, whatever the keyboard or a paste gives. A letter with an
 * accent keeps the letter.
 */
const MAX = 160;

export function toAddress(typed: string): string {
  return typed
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-/, '')
    .slice(0, MAX);
}

/** What is sent: the hyphen a word would have followed goes. */
export const finishedAddress = (typed: string): string =>
  toAddress(typed).replace(/-$/, '');
