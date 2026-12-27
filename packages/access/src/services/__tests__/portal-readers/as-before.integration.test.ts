/**
 * Everything open today opens exactly as before (the portal maker, first
 * release).
 *
 * Every read here that looks at a portal's practice list is asked about every
 * person, portal and piece of one fixed world, and the answers are held to
 * `before.json` to the letter. That file was written on the code BEFORE the
 * readers learned that a practice can be taken out and kept by those inside.
 * It is not a snapshot to refresh (`answersBefore`).
 */
import { PURCHASE_STATUS } from '@codex/constants';
import { purchases } from '@codex/database/schema';
import type { PurchaseService } from '@codex/purchase';
import {
  type Database,
  setupTestDatabase,
  teardownTestDatabase,
} from '@codex/test-utils';
import {
  type Answers,
  answersBefore,
  askEach as each,
  PEOPLE,
  PIECES,
  PORTALS,
  type PortalReadersWorld,
  portalReadersWorld,
  askWhich as yesTo,
} from '@codex/test-utils/portal-readers-world';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ContentAccessService } from '../../ContentAccessService';
import { CourseAccessService } from '../../course-access-service';
import { CourseJourneyService } from '../../course-journey-service';
import { PlanAccessService } from '../../plan-access-service';

const FILE = new URL('./before.json', import.meta.url);
const PICTURES = 'https://pictures.test';
const LIST = { page: 1, limit: 50, filter: 'all' } as const;
const LIBRARY = {
  page: 1,
  limit: 100,
  filter: 'all',
  sortBy: 'title',
  contentType: 'all',
  accessType: 'all',
  search: '',
} as const;

function services(db: Database) {
  const config = { db, environment: 'test' };
  const journey = new CourseJourneyService({ ...config, offers: undefined });
  const offers = new CourseAccessService({
    ...config,
    offers: undefined,
  });
  const plans = new PlanAccessService({ ...config, offers: undefined });
  const access = new ContentAccessService({
    ...config,
    r2: { generateSignedUrl: vi.fn(), getObjectText: vi.fn() },
    contentApiBaseUrl: 'https://api.test',
    hlsTokenSecret: 'test-worker-shared-secret',
    r2PublicUrlBase: PICTURES,
    purchaseService: {
      verifyPurchase: async (contentId: string, customerId: string) =>
        (
          await db
            .select({ id: purchases.id })
            .from(purchases)
            .where(
              and(
                eq(purchases.contentId, contentId),
                eq(purchases.customerId, customerId),
                eq(purchases.status, PURCHASE_STATUS.COMPLETED)
              )
            )
        ).length > 0,
    } as unknown as PurchaseService,
  });
  return { journey, offers, plans, access };
}

/** A refusal, by the code a caller sees: a class's name is lost in a build. */
const refusal = (error: unknown) =>
  `refused: ${(error as { code?: string }).code ?? 'without a code'}`;

/** Every question, in three parts: what anybody sees, what each person sees, and what a tick does. */
async function askEverything(db: Database, world: PortalReadersWorld) {
  const { journey, offers, plans, access } = services(db);
  const { orgId, person, portal, piece, slug } = world;

  const anybody = {
    // What a plan costs came to the cards later: it has a test of its own.
    'the portals on offer': (
      await journey.listPublishedJourneys(orgId, {
        limit: 50,
        r2PublicUrlBase: PICTURES,
      })
    ).map(({ planPrice: _, ...card }) => card),
    'the courses on offer': await journey.listPublishedCourses(orgId, PICTURES),
    'found by a practice’s name': await each(PIECES, async (name) =>
      (await journey.listPublishedJourneys(orgId, { q: `piece ${name}` })).map(
        ({ slug: found }) => found
      )
    ),
    'found by a stage’s name': await each(
      ['one', 'two', 'three', 'dropped'],
      async (name) =>
        (
          await journey.listPublishedJourneys(orgId, { q: `Stage ${name}` })
        ).map(({ slug: found }) => found)
    ),
    'practice names': await journey.listPortalPracticeNames(orgId),
    'a sales page': await each(PORTALS, (name) =>
      journey.getCoursePage(orgId, slug(`portal-${name}`), PICTURES)
    ),
    'what holds a piece': await each(PIECES, (name) =>
      journey.getContentCourses(piece(name), PICTURES)
    ),
    'a piece’s portals, in the studio': await each(PIECES, (name) =>
      journey.getContentPortalUses(piece(name), person('creator'))
    ),
    'the curriculum editor': await each(PORTALS, async (name) => {
      // A deleted course is refused there: that refusal is the answer.
      try {
        return await journey.getCourseCurriculumForEditor(
          orgId,
          portal(name),
          PICTURES
        );
      } catch (error) {
        return refusal(error);
      }
    }),
    'the studio’s list': await journey.listJourneysForOrg(orgId),
    'an offer': await each(PORTALS, async (name) => {
      try {
        return await offers.getCourseOffer(portal(name), null);
      } catch (error) {
        return refusal(error);
      }
    }),
    'what the memberships open': await plans.getAccessSummary(orgId),
    'a membership’s list': {
      all: await plans.listTierItems(orgId, world.tierAll, {
        ...LIST,
        cheaperTierId: world.tierOther,
      }),
      other: await plans.listTierItems(orgId, world.tierOther, {
        ...LIST,
        cheaperTierId: world.tierAll,
      }),
    },
    'what goes with a membership': {
      all: await plans.getDeleteImpact(orgId, world.tierAll),
      other: await plans.getDeleteImpact(orgId, world.tierOther),
    },
    'open to a stranger': await yesTo(PIECES, (name) =>
      access.canView(null, piece(name))
    ),
  };

  const people = await each(PEOPLE, async (who) => {
    const me = person(who);
    return {
      'may enter': await yesTo(PORTALS, (name) =>
        access.canEnterCourse(me, portal(name))
      ),
      'may enter, asked at once': await access.canEnterCoursesBatch(
        me,
        PORTALS.map(portal)
      ),
      'at the door': await each(PORTALS, (name) =>
        access.getCourseEntry(me, portal(name))
      ),
      opens: await yesTo(PIECES, (name) => access.canView(me, piece(name))),
      'may tick': await yesTo(PIECES, (name) =>
        access.mayTick(me, piece(name))
      ),
      'cards that say it is theirs': (
        await access.listPiecesOpenedByPortals(me, orgId)
      ).sort(),
      library: await access.listUserLibrary(me, LIBRARY),
      'their portals': await journey.listEnrolledJourneys(me, orgId, PICTURES, {
        paths: true,
      }),
      'their courses': await journey.listEnrolledCourses(me, orgId, PICTURES),
    };
  });

  // The player and the inside don't ask who may come in: their callers have.
  // So two people are enough: one with ticks, and one with none.
  const inside = await each(['finished', 'given'] as const, async (who) => ({
    dashboard: await each(PORTALS, (name) =>
      journey.getCourseDashboard(person(who), portal(name), PICTURES)
    ),
    'plays in': await each(PORTALS, (name) =>
      yesTo(
        PIECES,
        async (held) =>
          (await journey.getInCoursePractice(
            person(who),
            portal(name),
            slug(held),
            PICTURES
          )) !== null
      )
    ),
    player: await journey.getInCoursePractice(
      person(who),
      portal('live'),
      slug('written'),
      PICTURES
    ),
  }));

  // What a tick moves: last, because it writes.
  const after = async (who: 'given' | 'finished' | 'follower') =>
    (await journey.listEnrolledCourses(person(who), orgId)).map(
      ({ course, enrollment }) => ({ course: course.title, enrollment })
    );
  const ticks: Answers = {};
  ticks['the last practices of a portal'] = [
    await journey.recordPracticeCompletion(
      person('given'),
      piece('inTwoPortals'),
      'manual'
    ),
    await journey.recordPracticeCompletion(
      person('given'),
      piece('paid'),
      'manual'
    ),
    await journey.recordPracticeCompletion(
      person('given'),
      piece('only'),
      'manual'
    ),
    await after('given'),
  ];
  ticks['one from a stage that was dropped'] = [
    await journey.recordPracticeCompletion(
      person('given'),
      piece('inDeletedStage'),
      'manual'
    ),
    await after('given'),
  ];
  ticks['going in with everything done'] = await each(PORTALS, async (name) => {
    try {
      return await journey.enterPortal(person('finished'), portal(name));
    } catch (error) {
      return refusal(error);
    }
  });
  ticks['one taken back'] = [
    await journey.takeBackPractice(person('finished'), piece('members')),
    await after('finished'),
  ];
  return { anybody, people, inside, ticks };
}

describe('every reader of a portal’s practice list', () => {
  const db = setupTestDatabase();
  let world: PortalReadersWorld;
  let answers: Record<string, Answers>;
  let stored: Record<string, Answers>;

  beforeAll(async () => {
    world = await portalReadersWorld(db, 'readers-access');
    answers = world.written(await askEverything(db, world)) as typeof answers;
    stored = answersBefore(FILE, answers) as typeof answers;
  }, 120_000);
  afterAll(async () => {
    await world?.clear();
    await teardownTestDatabase();
  });

  // Two empty answers are the same to the letter as well.
  it('asked a world with something in it', () => {
    const { anybody, people, inside } = answers as unknown as {
      anybody: { 'practice names': unknown[] };
      people: Record<
        string,
        { opens: string[]; library: { items: unknown[] } }
      >;
      inside: { given: { 'plays in': Record<string, string[]> } };
    };
    expect(anybody['practice names'].length).toBe(2);
    expect(people.bought?.opens).toEqual(
      expect.arrayContaining(['only', 'paid', 'followers', 'recording'])
    );
    expect(people.bought?.library.items.length).toBeGreaterThan(3);
    expect(people.nobody?.opens).toEqual(['free', 'written']);
    expect(inside.given['plays in'].live?.length).toBe(10);
  });

  it.each([
    'anybody',
    'people',
    'inside',
    'ticks',
  ])('answers as before: %s', (part) => {
    expect(Object.keys(answers[part] ?? {}).length).toBeGreaterThan(0);
    for (const [question, answer] of Object.entries(stored[part] ?? {})) {
      expect(answers[part]?.[question], question).toEqual(answer);
    }
    expect(answers[part]).toEqual(stored[part]);
  });
});
