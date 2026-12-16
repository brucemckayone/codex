/**
 * The org footer, both ways (Codex-4mxee.10.9; owner, 2026-12-16: "Hide it
 * inside, as H"): a visitor keeps it, someone inside never sees it, and the
 * studio never had it.
 */
import { describe, expect, it } from 'vitest';
import { showsOrgFooter } from '../org-footer';

describe('the org footer', () => {
  it('stays for a visitor', () => {
    expect(showsOrgFooter({ studio: false, inside: false })).toBe(true);
  });

  it('is hidden inside the org, as H', () => {
    expect(showsOrgFooter({ studio: false, inside: true })).toBe(false);
  });

  it('is never in the studio', () => {
    expect(showsOrgFooter({ studio: true, inside: false })).toBe(false);
    expect(showsOrgFooter({ studio: true, inside: true })).toBe(false);
  });
});
