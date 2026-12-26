/**
 * Whether a box still says a sentence of ours that the creator never replaced.
 * It holds only while it says exactly one, so the first letter they change
 * makes it theirs, and our name never stands on words of theirs.
 */
import type { PortalDoc } from '@codex/shared-types';

export const isOurs = (doc: Pick<PortalDoc, 'ours'>, words: string): boolean =>
  !!words.trim() && doc.ours.includes(words.trim());
