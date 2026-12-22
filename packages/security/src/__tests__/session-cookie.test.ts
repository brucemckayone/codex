/**
 * `presentedSessionTokens`: every token a Cookie header presents under the
 * named cookies, each once (the change-password limit's subjects, Codex-4mxee
 * R1). The auth worker's integration test proves the limit itself.
 */

import {
  BETTER_AUTH_COOKIES,
  COOKIES,
  FORWARDED_SESSION_COOKIES,
} from '@codex/constants';
import { describe, expect, it } from 'vitest';
import { presentedSessionTokens } from '../session-cookie';

describe('presentedSessionTokens', () => {
  it('reads every named cookie, not only the first it finds', () => {
    const header = `${COOKIES.SESSION_NAME}=decoy; ${BETTER_AUTH_COOKIES.SECURE_SESSION}=real.sig`;
    expect(presentedSessionTokens(header, FORWARDED_SESSION_COOKIES)).toEqual([
      'decoy',
      'real',
    ]);
  });

  it('reads one session forwarded under all three names as one token', () => {
    const header = FORWARDED_SESSION_COOKIES.map(
      (name) => `${name}=same.sig`
    ).join('; ');
    expect(presentedSessionTokens(header, FORWARDED_SESSION_COOKIES)).toEqual([
      'same',
    ]);
  });

  it('matches a name whole, and reads every occurrence of it', () => {
    expect(
      presentedSessionTokens(`${BETTER_AUTH_COOKIES.SECURE_SESSION}=t.sig`, [
        BETTER_AUTH_COOKIES.SESSION,
      ])
    ).toEqual([]);
    expect(
      presentedSessionTokens(
        `${BETTER_AUTH_COOKIES.SESSION}=one; ${BETTER_AUTH_COOKIES.SESSION}=two`,
        FORWARDED_SESSION_COOKIES
      )
    ).toEqual(['one', 'two']);
  });

  it('names nothing without a session cookie, and keeps a malformed escape as sent', () => {
    expect(
      presentedSessionTokens(undefined, FORWARDED_SESSION_COOKIES)
    ).toEqual([]);
    expect(
      presentedSessionTokens('theme=dark', FORWARDED_SESSION_COOKIES)
    ).toEqual([]);
    expect(
      presentedSessionTokens(
        `${COOKIES.SESSION_NAME}=%E0%A4%A`,
        FORWARDED_SESSION_COOKIES
      )
    ).toEqual(['%E0%A4%A']);
  });
});
