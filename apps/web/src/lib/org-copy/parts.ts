/**
 * The parts of the org's sets (`./sets`), the frame's unit (part 10.10's
 * follow-up, the lead's step 2, 2026-12-17): it waits for the parts a place
 * draws and streams the rest, so a first answer never waits on a read its
 * place does not draw.
 *
 * Its own module, imported by the frame, the places and `./place-sets`
 * only: what the copy (`./org-copy.svelte`) imports, every place downloads,
 * so the copy imports nothing from here but types (the dashboard's script
 * grew 2 kB when a value from `./sets` pulled that whole module into the
 * copy's chunk).
 */

import type { ForYouRead } from '$lib/for-you/types';
import type {
  OrgActivity,
  OrgCatalogue,
  OrgSetName,
  OrgStanding,
} from './sets';

/**
 * Each set's parts. Start here's pick (`startHere`) rides with the kinds: it
 * is picked from them, and a description is kept for it alone as they are
 * read.
 */
export const SET_PARTS = {
  catalogue: [
    'kinds',
    'topics',
    'portals',
    'portalCounts',
    'people',
    'plans',
    'appIcon',
  ],
  standing: ['standing'],
  activity: ['underWay', 'underWayIds', 'yours', 'since', 'courses'],
} as const satisfies Record<OrgSetName, readonly string[]>;

export type CataloguePart = (typeof SET_PARTS.catalogue)[number];
export type ActivityPart = (typeof SET_PARTS.activity)[number];
/** One part of one set: a catalogue's, the standing (whole), or an activity's. */
export type SetPart = CataloguePart | 'standing' | ActivityPart;

/** Every part, in its set's order. */
export const ALL_PARTS: readonly SetPart[] = [
  ...SET_PARTS.catalogue,
  ...SET_PARTS.standing,
  ...SET_PARTS.activity,
];

/** The set a part belongs to. */
export function setOfPart(part: SetPart): OrgSetName {
  if (part === 'standing') return 'standing';
  return (SET_PARTS.catalogue as readonly string[]).includes(part)
    ? 'catalogue'
    : 'activity';
}

/** Parts or whole sets, as asked: a set's name is every part of it. */
export function partsOf(asked: readonly (SetPart | OrgSetName)[]): SetPart[] {
  const parts = asked.flatMap((name): readonly SetPart[] =>
    name === 'catalogue' || name === 'activity' ? SET_PARTS[name] : [name]
  );
  return ALL_PARTS.filter((part) => parts.includes(part));
}

/** The sets these parts belong to, each once. */
export function setsOfParts(parts: readonly SetPart[]): OrgSetName[] {
  return [...new Set(parts.map(setOfPart))];
}

/** Whether a value of this set carries every part of it (`later` waits for no more). */
export function isWholeSet(
  name: OrgSetName,
  value: OrgCatalogue | OrgActivity | ForYouRead<OrgStanding> | undefined
): boolean {
  if (value === undefined) return false;
  if (name === 'standing') return true;
  const parts = SET_PARTS[name] as readonly string[];
  const held = value as Record<string, unknown>;
  return (
    parts.every((part) => held[part] !== undefined) &&
    (name !== 'catalogue' || held.startHere !== undefined)
  );
}
