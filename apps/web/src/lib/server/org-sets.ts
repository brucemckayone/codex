/**
 * The org's sets, read on the server (Org Home part 10.9, Codex-4mxee.10.9):
 * THE ONE PLACE in the web app that asks for the catalogue and for your
 * standing here (the lead's decision on the design's fourth open point: one
 * place in the web app, no new endpoint).
 *
 * Two callers, one reading:
 * - the org layout, on arrival: the sets ride along with the frame, so the
 *   first page is drawn complete and every move after it is drawn from the
 *   browser's copy (`$lib/org-copy`);
 * - the refresh (`$lib/remote/org-sets.remote`), when a version moved: only
 *   the set that moved is read again.
 *
 * Every read goes through the request's memoised api (`request-reads`,
 * part 10.8), so the standing shares the frame's own reads of who you are
 * (the subscription, the membership and the follow the inside check asks)
 * instead of asking again. The catalogue is the public list's own KV-cached
 * pages, the same slots every visitor reads.
 *
 * And the versions the browser checks its copy against: the KV version keys
 * the workers move when the data under them changes.
 */
import type { KVNamespace } from '@cloudflare/workers-types';
import { CacheType, VersionedCache } from '@codex/cache';
import type { ForYouRead } from '$lib/for-you/types';
import { startPickOf } from '$lib/for-you/yours';
import type { PieceType } from '$lib/kinds/filters';
import { KIND_ROUTES } from '$lib/kinds/view';
import { mayChooseLook } from '$lib/look/look';
import { logger } from '$lib/observability';
import {
  type ActivityPart,
  type CataloguePart,
  partsOf,
  SET_PARTS,
  type SetPart,
  setOfPart,
} from '$lib/org-copy/parts';
import {
  type OrgActivity,
  type OrgCatalogue,
  type OrgPerson,
  type OrgSetName,
  type OrgStanding,
  type PiecesRead,
  PORTALS_PAGE_LIMIT,
  type SomeSets,
  type UnderWay,
} from '$lib/org-copy/sets';
import { TOPIC_PORTALS, TOPIC_UNDER_WAY } from '$lib/org-copy/views/common';
import { forYouNewestOf } from '$lib/org-copy/views/for-you';
import type { TopicPortal } from '$lib/topics/page';
import {
  isInProgress,
  selectContinueWatching,
} from '$lib/utils/continue-watching';
import type { createServerApi } from './api';
import {
  accessOf,
  CONTINUE_POOL,
  readBought,
  readViewer,
  readVisitSince,
  readYourPortals,
} from './for-you';
import { readEveryPiece, readTopics } from './kind-view';
import { logReadFailure } from './read-failure';

type Api = ReturnType<typeof createServerApi>;

/** The org the sets are read for: its id, and its slug (its people are listed by it). */
export interface SetsOrg {
  id: string;
  slug: string;
}

/**
 * What a read of the sets needs beyond the api: the request's time (where
 * "since" starts on a first visit) and the org's app icon check, which reads
 * the logo's bytes through the request's own platform.
 */
export interface SetsContext {
  now?: Date;
  appIcon?: () => Promise<boolean>;
  /** The space's look names a portal's stages on its card. Asked with the portals. */
  namesStages?: () => Promise<boolean>;
  /**
   * The request's one read of the org's portals, shared by the frame's two
   * reads of the sets: a topic awaits the portals' counts and streams the
   * rows, both from this read (set on first use).
   */
  portalsRead?: Promise<ForYouRead<TopicPortal[]>>;
  /**
   * The request's one read of what is under way, shared the same way: a
   * topic awaits each topic's ids and streams the rows (set on first use).
   */
  underWayRead?: Promise<ForYouRead<{ items: UnderWay[]; total: number }>>;
}

/** The people read: the org's creators, its public list's largest page. */
const PEOPLE_LIMIT = 100;

const TYPES = Object.values(KIND_ROUTES) as PieceType[];

/** One kind's every piece, up to the kind view's cap; a failure is that kind's alone. */
function readKind(
  api: Api,
  orgId: string,
  type: PieceType,
  described?: Map<string, string | null>
): Promise<PiecesRead> {
  return readEveryPiece(
    api,
    { orgId, contentType: type },
    undefined,
    described
  ).then(
    (value): PiecesRead => ({ ok: true, ...value }),
    (error: unknown): PiecesRead => {
      logger.warn('Org sets: a kind was not read', {
        orgId,
        type,
        error: error instanceof Error ? error.message : String(error),
      });
      return { ok: false };
    }
  );
}

/** Settle one part where it is read: `{ ok }`, never a rejection, and a failure is logged. */
function part<T>(
  name: string,
  orgId: string,
  read: () => Promise<T>
): Promise<ForYouRead<T>> {
  return Promise.resolve()
    .then(read)
    .then(
      (value): ForYouRead<T> => ({ ok: true, value }),
      (error: unknown): ForYouRead<T> => {
        logger.warn('Org sets: a part was not read', {
          orgId,
          part: name,
          error: error instanceof Error ? error.message : String(error),
        });
        return { ok: false };
      }
    );
}

/**
 * Whether this space's look names a portal's stages. A space that may not wear
 * a look is not asked: it answers no, and waits for nothing. Not known is not
 * "no": portals without their names would pass for a good read of them, and be
 * written over the browser's copy that has them.
 */
async function readNamesStages(
  org: SetsOrg,
  ask: SetsContext['namesStages']
): Promise<ForYouRead<boolean>> {
  if (!ask || !mayChooseLook(org.slug)) return { ok: true, value: false };
  try {
    return { ok: true, value: await ask() };
  } catch (error) {
    logReadFailure(
      'Org sets: whether the look names a portal’s stages was not read',
      { orgId: org.id },
      error
    );
    return { ok: false };
  }
}

/**
 * What a portal card draws, and so what the catalogue sends of a portal row:
 * a field the worker adds is not sent until a place draws it. Every field of
 * the card's type is named here, so a field added to the type fails the type
 * check until it is decided.
 */
const PORTAL_FIELDS = {
  pageId: true,
  slug: true,
  title: true,
  kicker: true,
  tagline: true,
  courseId: true,
  courseSlug: true,
  priceCents: true,
  stageCount: true,
  practiceCount: true,
  featured: true,
  coverImageUrl: true,
  coverEngraving: true,
  includedInTierIds: true,
  world: true,
  lettered: true,
  categorySlugs: true,
  // Sent only where the look draws them (`namesStages`): some 95 bytes over
  // the wire for four portals, 1.3 kB for a full page of 48.
  stageNames: false,
} satisfies Record<keyof TopicPortal, boolean>;

/** Each topic's number of the org's first portals, as a topic's page reads them. */
function countsOf(
  read: ForYouRead<TopicPortal[]>
): ForYouRead<Record<string, number>> {
  if (!read.ok) return { ok: false };
  const counts: Record<string, number> = {};
  for (const portal of read.value.slice(0, TOPIC_PORTALS)) {
    for (const slug of portal.categorySlugs ?? []) {
      counts[slug] = (counts[slug] ?? 0) + 1;
    }
  }
  return { ok: true, value: counts };
}

/**
 * The catalogue as the frame sends it, the same values in fewer bytes (the
 * lead's step 3, 2026-12-17: the frame's data had passed its 24 kB). Kit's
 * wire (devalue) sends a value it meets twice ONCE, so each creator is one
 * object and each same list of topics or plans one list, shared by every
 * piece and portal that has it; a piece of the org's own leaves out the
 * org's slug (every reader falls back to the page's org); a portal sends its
 * card's fields alone. Nothing reads a piece's fields to change them.
 */
function compact(
  catalogue: OrgCatalogue,
  orgSlug: string,
  namesStages: boolean
): void {
  const once = new Map<string, unknown>();
  const shared = <T>(value: T): T => {
    const key = JSON.stringify(value);
    if (!once.has(key)) once.set(key, value);
    return once.get(key) as T;
  };
  for (const read of Object.values(catalogue.kinds ?? {})) {
    if (!read.ok) continue;
    for (const piece of read.pieces) {
      piece.creator = shared(piece.creator);
      piece.categorySlugs = shared(piece.categorySlugs);
      if (piece.includedInTierIds) {
        piece.includedInTierIds = shared(piece.includedInTierIds);
      }
      if (piece.organizationSlug === orgSlug) delete piece.organizationSlug;
    }
  }
  if (catalogue.portals?.ok) {
    catalogue.portals = {
      ok: true,
      value: catalogue.portals.value.map((row) => {
        const card: Record<string, unknown> = {};
        for (const [field, sent] of Object.entries(PORTAL_FIELDS) as [
          keyof TopicPortal,
          boolean,
        ][]) {
          if (sent && field in row) card[field] = row[field];
        }
        if (namesStages && row.stageNames) card.stageNames = row.stageNames;
        if (row.categorySlugs) card.categorySlugs = shared(row.categorySlugs);
        if (row.includedInTierIds) {
          card.includedInTierIds = shared(row.includedInTierIds);
        }
        return card as unknown as TopicPortal;
      }),
    };
  }
}

/**
 * The catalogue's parts asked for, all in parallel: the three kinds (with
 * Start here's pick), the topics, the portals, the people, the plans, and
 * whether the logo serves as the app's icon. Every part is public (the same
 * for everyone) and KV-cached by its worker. A part not asked for is not
 * read, and is absent (never a failure): the frame streams it.
 */
export async function readCatalogue(
  api: Api,
  org: SetsOrg,
  context: SetsContext = {},
  parts: readonly CataloguePart[] = SET_PARTS.catalogue
): Promise<OrgCatalogue> {
  const want = (name: CataloguePart) => parts.includes(name);
  // Each piece's description, kept here only: Start here's alone goes out.
  const described = new Map<string, string | null>();
  // One read of the portals for the request: its counts and its rows may be
  // asked by the frame's two reads (a topic awaits one, streams the other).
  if ((want('portals') || want('portalCounts')) && !context.portalsRead) {
    context.portalsRead = part(
      'portals',
      org.id,
      async () =>
        ((await api.access.listPublishedJourneys(org.id, {
          limit: PORTALS_PAGE_LIMIT,
        })) ?? []) as TopicPortal[]
    );
  }
  const portalsRead =
    want('portals') || want('portalCounts') ? context.portalsRead : undefined;
  // Begun beside the reads, and never a rejection.
  const askNames = want('portals')
    ? readNamesStages(org, context.namesStages)
    : undefined;
  const [kinds, topics, portals, people, plans, appIcon] = await Promise.all([
    want('kinds')
      ? Promise.all(TYPES.map((type) => readKind(api, org.id, type, described)))
      : undefined,
    want('topics') ? readTopics(api, org.id) : undefined,
    portalsRead,
    want('people')
      ? part('people', org.id, async () => {
          const list = await api.org.getPublicCreators(
            org.slug,
            new URLSearchParams({ limit: String(PEOPLE_LIMIT) })
          );
          return (list?.items ?? []).map(
            (person): OrgPerson => ({
              id: person.id,
              name: person.name,
              username: person.username,
              avatarUrl: person.avatarUrl,
            })
          );
        })
      : undefined,
    want('plans')
      ? part('plans', org.id, async () => (await api.tiers.list(org.id)) ?? [])
      : undefined,
    want('appIcon')
      ? (context.appIcon ?? (async () => false))().catch(() => false)
      : undefined,
  ]);
  const namesStages = await askNames;
  const catalogue: OrgCatalogue = {
    ...(kinds
      ? {
          kinds: Object.fromEntries(
            TYPES.map((type, i) => [type, kinds[i]])
          ) as Record<PieceType, PiecesRead>,
        }
      : {}),
    ...(topics ? { topics } : {}),
    ...(portals && namesStages
      ? { portals: namesStages.ok ? portals : { ok: false } }
      : {}),
    ...(portals && want('portalCounts')
      ? { portalCounts: countsOf(portals) }
      : {}),
    ...(people ? { people } : {}),
    ...(plans ? { plans } : {}),
    ...(appIcon !== undefined ? { appIcon } : {}),
  };
  compact(catalogue, org.slug, !!namesStages?.ok && namesStages.value);
  if (!catalogue.kinds) return catalogue;
  // Start here rides with the kinds: picked from them, as they are read.
  const start = startPickOf(forYouNewestOf(catalogue));
  return {
    ...catalogue,
    startHere: start
      ? { id: start.id, description: described.get(start.id) ?? null }
      : null,
  };
}

/**
 * Your standing: what opens the cards and the membership behind it. All
 * or nothing, as the cards' access always was: a card must never price
 * what was bought or what a portal of theirs opens, nor say Members to a
 * member.
 *
 * WHAT MAKES IT STALE. Their library version moves with what they bought, a
 * refund, a dispute opened, won or lost, a portal's subscription begun or
 * ended, and a support grant given or taken back; their membership moves its
 * own; a portal changed, or a practice added to one, moves the org's portals
 * version. What simply runs out on its date (a membership, a portal's
 * subscription, a grant) moves none of them until its event arrives, so its
 * cards wait for that or for the next read.
 */
export function readStanding(
  api: Api,
  orgId: string
): Promise<ForYouRead<OrgStanding>> {
  return part('standing', orgId, async () => {
    const [viewer, bought, inPortals] = await Promise.all([
      readViewer(api, orgId, false),
      readBought(api),
      api.access.listPiecesOpenedByPortals(orgId),
    ]);
    const member = viewer.member;
    return {
      ...accessOf(viewer, bought, inPortals),
      membership: member
        ? {
            tierId: member.tier.id,
            tierName: member.tier.name,
            status: member.status,
            billingInterval: member.billingInterval ?? null,
            currentPeriodEnd: member.currentPeriodEnd ?? null,
            cancelAtPeriodEnd: !!member.cancelAtPeriodEnd,
            unsettled: !!(member.disputedAt || member.pendingTierChange),
            priceMonthly: member.tier.priceMonthly,
            priceAnnual: member.tier.priceAnnual ?? null,
          }
        : null,
    };
  });
}

/** Every piece under way in this org, newest played first, each with its topics. */
async function readUnderWay(
  api: Api,
  orgId: string
): Promise<{ items: UnderWay[]; total: number }> {
  const library = await api.access.getUserLibrary(
    new URLSearchParams({
      filter: 'in_progress',
      limit: String(CONTINUE_POOL),
      organizationId: orgId,
    })
  );
  const rows = library?.items ?? [];
  const topics = new Map(
    rows.map((row) => [row.content.id, row.content.categorySlugs ?? []])
  );
  const items = selectContinueWatching(rows, { limit: CONTINUE_POOL }).map(
    (item): UnderWay => ({ ...item, topics: [...(topics.get(item.id) ?? [])] })
  );
  // Past the pool, the worker's count; within it, the rows truly under way.
  const total = library?.pagination?.total ?? rows.length;
  return {
    items,
    total: total > rows.length ? total : rows.filter(isInProgress).length,
  };
}

/** Each topic's first pieces under way, by id, as a topic's Carry on takes them. */
function idsOf(
  read: ForYouRead<{ items: UnderWay[]; total: number }>
): ForYouRead<Record<string, string[]>> {
  if (!read.ok) return { ok: false };
  const ids: Record<string, string[]> = {};
  for (const item of read.value.items) {
    for (const slug of item.topics) {
      const here = ids[slug] ?? [];
      if (here.length < TOPIC_UNDER_WAY) here.push(item.id);
      ids[slug] = here;
    }
  }
  return { ok: true, value: ids };
}

/**
 * Your activity here, each part asked for on its own. Reading `since`
 * RECORDS THE VISIT (where "since" starts): once per arrival, the frame's
 * home for it since no place has a server load to record it
 * (perf/design.html, "Things a place's server load does besides data").
 */
export async function readActivity(
  api: Api,
  orgId: string,
  context: SetsContext = {},
  parts: readonly ActivityPart[] = SET_PARTS.activity
): Promise<OrgActivity> {
  const want = (name: ActivityPart) => parts.includes(name);
  // One read of what is under way for the request: its ids and its rows may
  // be asked by the frame's two reads (a topic awaits one, streams the other).
  const under = want('underWay') || want('underWayIds');
  if (under && !context.underWayRead) {
    context.underWayRead = part('under-way', orgId, () =>
      readUnderWay(api, orgId)
    );
  }
  const underWayRead = under ? context.underWayRead : undefined;
  const now = context.now ?? new Date();
  const [underWay, yours, since, courses] = await Promise.all([
    underWayRead,
    want('yours')
      ? part('yours', orgId, () => readYourPortals(api, orgId))
      : undefined,
    want('since')
      ? part('since', orgId, () => readVisitSince(api, orgId, now))
      : undefined,
    want('courses')
      ? part(
          'courses',
          orgId,
          async () => (await api.access.listEnrolledCourses(orgId)) ?? []
        )
      : undefined,
  ]);
  return {
    ...(underWay && want('underWay') ? { underWay } : {}),
    ...(underWay && want('underWayIds')
      ? { underWayIds: idsOf(underWay) }
      : {}),
    ...(yours ? { yours } : {}),
    ...(since ? { since } : {}),
    ...(courses ? { courses } : {}),
  };
}

/**
 * The parts asked for, each read once, with the time they were read. A set's
 * name asks for every part of it (a refresh); the frame asks for parts.
 */
export async function readOrgSets(
  api: Api,
  org: SetsOrg,
  asked: readonly (SetPart | OrgSetName)[] = ['catalogue', 'standing'],
  context: SetsContext = {}
): Promise<SomeSets> {
  const at = Date.now();
  const parts = partsOf(asked);
  const catalogueParts = parts.filter(
    (name): name is CataloguePart => setOfPart(name) === 'catalogue'
  );
  const activityParts = parts.filter(
    (name): name is ActivityPart => setOfPart(name) === 'activity'
  );
  const [catalogue, standing, activity] = await Promise.all([
    catalogueParts.length > 0
      ? readCatalogue(api, org, context, catalogueParts)
      : undefined,
    parts.includes('standing') ? readStanding(api, org.id) : undefined,
    activityParts.length > 0
      ? readActivity(api, org.id, context, activityParts)
      : undefined,
  ]);
  return {
    orgId: org.id,
    at,
    ...(catalogue ? { catalogue } : {}),
    ...(standing ? { standing } : {}),
    ...(activity ? { activity } : {}),
  };
}

/**
 * The version keys the browser's copy and the frame are checked against, by
 * what each moves. Built from the same `CacheType` builders the workers
 * invalidate, so a key here is exactly the key a writer bumps.
 */
export function orgVersionKeys(
  org: { id: string; slug: string },
  userId?: string
): Record<string, string> {
  return {
    pieces: CacheType.COLLECTION_ORG_CONTENT(org.id),
    topics: CacheType.CATEGORIES(org.id),
    portals: CacheType.COLLECTION_ORG_JOURNEYS(org.id),
    people: CacheType.COLLECTION_ORG_CREATORS(org.slug),
    // The plans' own signal: a tier write puts the list into its slot without
    // moving the org's version, so it bumps this (Codex-4mxee.10.9).
    plans: CacheType.COLLECTION_ORG_TIERS(org.id),
    // The org's public info (its brand, its settings) is cached by slug.
    config: org.slug,
    ...(userId
      ? {
          library: CacheType.COLLECTION_USER_LIBRARY(userId),
          subscription: CacheType.COLLECTION_USER_SUBSCRIPTION(userId, org.id),
        }
      : {}),
  };
}

/**
 * Read the versions from KV, keyed by the version key itself (the browser's
 * manifest stores them so). `{}` when KV is unavailable: no staleness check.
 * Moved here from the org layout (part 10.9), so the frame on arrival and the
 * tab-return check read the same keys.
 *
 * Never `org:config:{orgId}` (Codex-kgrdp.6): nothing ever bumps it. The org
 * worker caches the public info by SLUG, so its version is `{slug}`, which
 * `orgVersionKeys` reads as `config`.
 */
export async function readOrgVersions(
  platform: App.Platform | undefined,
  org: { id: string; slug: string },
  userId?: string
): Promise<Record<string, string | null>> {
  const versions: Record<string, string | null> = {};
  if (!platform?.env?.CACHE_KV) return versions;
  try {
    const cache = new VersionedCache({
      kv: platform.env.CACHE_KV as KVNamespace,
      waitUntil: platform.context
        ? (promise: Promise<unknown>) => platform.context.waitUntil(promise)
        : undefined,
    });
    const keys = Object.values(orgVersionKeys(org, userId));
    const results = await Promise.all(keys.map((k) => cache.getVersion(k)));
    keys.forEach((key, i) => {
      versions[key] = results[i] ?? null;
    });
  } catch (error) {
    // Graceful degradation: versions stay empty, no staleness detection.
    logger.warn('Org versions not read; no staleness check', {
      orgId: org.id,
      error: error instanceof Error ? error.message : String(error),
    });
  }
  return versions;
}
