/**
 * What a visitor's page costs: how often it asks the database, and how often it
 * waits for an answer before it asks again. A portal that is still today's
 * builder's costs what it did before there was a maker.
 */
import { setupTestDatabase, teardownTestDatabase } from '@codex/test-utils';
import {
  type PortalReadersWorld,
  portalReadersWorld,
} from '@codex/test-utils/portal-readers-world';
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { CourseJourneyService } from '../../course-journey-service';
import {
  canBePaid,
  docOf,
  makerOn,
  PICTURES,
  stageOf,
} from '../helpers/portal-maker';

const db = setupTestDatabase();
const maker = makerOn(db);
const journey = new CourseJourneyService({
  db,
  environment: 'test',
  offers: undefined,
});
let world: PortalReadersWorld;

beforeEach(async () => {
  world = await portalReadersWorld(db, 'maker-reads');
  await canBePaid(db, world.person('creator'), world.orgId);
}, 60_000);
afterEach(() => world.clear());
afterAll(teardownTestDatabase);

/** The page, the course, what is asked for beside each other, the practices. */
const [PAGE, COURSE, BESIDE, PRACTICES] = [0, 1, 2, 3];

/**
 * For each question, how many had been answered when it was asked. Those of one
 * round are asked after the same ones; from the fourth on it depends on which
 * answer comes first, so they count as one.
 */
async function asked<T>(read: () => Promise<T>) {
  const rounds: number[] = [];
  let answered = 0;
  const pool = db.$client;
  const query = pool.query.bind(pool) as (...of: unknown[]) => Promise<unknown>;
  const spy = vi.spyOn(pool, 'query').mockImplementation((async (
    ...of: unknown[]
  ) => {
    rounds.push(Math.min(answered, PRACTICES));
    const rows = await query(...of);
    answered += 1;
    return rows;
  }) as never);
  try {
    return { page: await read(), rounds };
  } finally {
    spy.mockRestore();
  }
}

describe.each([
  'getCoursePage',
  'getCoursePagePreview',
] as const)('%s', (name) => {
  const visit = () =>
    asked(() =>
      journey[name](world.orgId, world.slug('portal-live'), PICTURES)
    );

  it('asks for an old portal what it always did', async () => {
    const { page, rounds } = await visit();
    expect(page).not.toHaveProperty('maker');
    // The stages and the testimonials.
    expect(rounds).toEqual([PAGE, COURSE, BESIDE, BESIDE, PRACTICES]);
  });

  it('asks for one of the maker two things more, in the same round', async () => {
    const portal = world.portal('live');
    const word = { name: 'A way in', line: '', points: [] };
    const sold = {
      purchase: word,
      'subscription-monthly': word,
      'subscription-annual': word,
      [`tier:${world.tierAll}`]: word,
    };
    const { rev } = await maker.save(
      world.orgId,
      portal,
      world.person('team'),
      {
        rev: 0,
        changes: 1,
        doc: docOf({
          stages: [stageOf(world.stage('live', 'one'), [world.piece('paid')])],
          price: {
            once: 4000,
            monthly: 700,
            yearly: 7000,
            memberships: [world.tierAll],
          },
          payWords: {
            ways: { ...sold, [`tier:${world.tierOther}`]: word },
            best: `tier:${world.tierAll}`,
            note: '',
          },
        }),
      }
    );
    const { liveRev } = await maker.open(
      world.orgId,
      portal,
      world.person('team'),
      PICTURES
    );
    await maker.publish(world.orgId, portal, world.person('team'), {
      rev,
      liveRev,
    });
    const { page, rounds } = await visit();
    // The stages, the plan, the memberships and the space's look.
    expect(rounds).toEqual([
      PAGE,
      COURSE,
      BESIDE,
      BESIDE,
      BESIDE,
      BESIDE,
      PRACTICES,
    ]);
    // And they are what it is made of.
    expect(page?.maker?.doc.payWords).toEqual({
      ways: sold,
      best: `tier:${world.tierAll}`,
      note: '',
    });
  });
});
