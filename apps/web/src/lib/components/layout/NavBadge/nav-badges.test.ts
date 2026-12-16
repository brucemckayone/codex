// @vitest-environment node
/**
 * The frame's badges (Codex-4mxee.10.6; prototype H, kit/app.js `.ap-dot`):
 * each is found by what it means, never by its place, so one badge's change
 * never touches another (round U2 found H's "first .ap-dot" hid the payment
 * dot). The first is Saved, on Your library.
 */
import { describe, expect, it } from 'vitest';
import { savedHere } from './nav-badges';

const ORG = 'org-1';
const saved = (id: string, organizationId: string | null) =>
  ({ content: { id, organizationId } }) as never;

describe('savedHere: the dock’s dot on Your library', () => {
  it('shows while something of this org’s is saved', () => {
    expect(savedHere([saved('a', ORG)], ORG)).toBe(true);
  });

  it('not for another org’s Saved, nor with nothing saved', () => {
    expect(savedHere([saved('a', 'org-2'), saved('b', null)], ORG)).toBe(false);
    expect(savedHere([], ORG)).toBe(false);
  });

  it('not without an org to be inside', () => {
    expect(savedHere([saved('a', ORG)], null)).toBe(false);
  });
});
