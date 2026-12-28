/**
 * Portals in the states a drawn sales page has to survive, as the page load
 * hands them over. For tests: the words are made up.
 */
import type { CourseOffer, JourneyStageView } from '@codex/shared-types';
import { type KitSection, starterPage } from '$lib/page-builder/kit';
import type { SalesInput } from '../chapters';

const section = (
  type: KitSection['type'],
  props: Record<string, unknown>
): KitSection => ({ id: type, type, enabled: true, props });

type Practice = JourneyStageView['practices'][number];
const practices = (
  n: number,
  of: (i: number) => Partial<Practice> = () => ({})
): Practice[] =>
  Array.from({ length: n }, (_, i) => ({
    contentId: `p${i}`,
    slug: null,
    title: ['The long exhale', 'What the body keeps', 'Keeping watch'][
      i % 3
    ] as string,
    contentType: (['audio', 'written', 'video'] as const)[i % 3] ?? 'audio',
    sortOrder: i,
    durationSeconds: i % 3 === 1 ? null : 540 + 60 * i,
    ...of(i),
  }));
const stage = (
  i: number,
  name: string,
  gloss: string | null,
  own: Practice[],
  over: Partial<JourneyStageView> = {}
): JourneyStageView => ({
  id: `s${i}`,
  name,
  gloss,
  sortOrder: i,
  practices: own,
  ...over,
});

const NO_OFFER: CourseOffer = {
  courseId: 'c',
  organizationId: 'o',
  paths: [],
  purchase: null,
  subscription: null,
  tiers: [],
  entitled: false,
};
const EVERY_WAY: CourseOffer = {
  ...NO_OFFER,
  paths: ['purchase', 'subscription', 'tier'],
  purchase: { priceCents: 89800 },
  subscription: { planId: 'p', priceMonthly: 7500, priceAnnual: 75000 },
  tiers: [
    {
      tierId: 't1',
      tierName: 'Soul Path',
      priceMonthly: 499,
      priceAnnual: 4990,
    },
  ],
};
const ONCE: CourseOffer = {
  ...NO_OFFER,
  paths: ['purchase'],
  purchase: { priceCents: 6900 },
};

const course = (
  over: Partial<SalesInput['course']> = {}
): SalesInput['course'] => ({
  title: 'The Descent',
  lede: null,
  kicker: null,
  heroImageUrl: null,
  coverImageUrl: null,
  filmsAttached: { intro: false, reel: false, hero: false },
  ...over,
});
const base: Omit<SalesInput, 'stages' | 'course'> = {
  sections: [],
  testimonials: [],
  offer: ONCE,
  orgName: 'MARROW',
};

const THREE = [
  stage(
    0,
    'The threshold',
    'Cross over, and say what you bring.',
    practices(3)
  ),
  stage(1, 'The dark', 'Stay with what is there.', practices(2)),
  stage(2, 'The return', 'Come back up, changed.', practices(2)),
];
const MADE = starterPage({
  courseTitle: 'The Descent',
  courseLede: null,
}).sections;
const LONG_NAME =
  'Crossing the river that does not want to be crossed before the rains';
const LONG_LINE =
  'A sentence that goes on for a good deal longer than anyone sensible would write, because someone will, and the page has to hold it.';

export const PORTALS = {
  /** Everything a creator can write today. */
  full: {
    ...base,
    course: course({
      filmsAttached: { intro: true, reel: false, hero: false },
    }),
    stages: THREE.map((s) => ({
      ...s,
      about:
        'Nothing is asked of you yet except to arrive. You learn the breath the rest of the path stands on.',
    })),
    offer: EVERY_WAY,
    needs: 'A quiet room, and an hour nobody will ask you for.',
    sections: [
      section('hero', {
        eyebrow: 'For the time after',
        body: 'Seven practices that take you down into the dark, and back out again.',
      }),
      section('problem', {
        heading: 'Something has ended, and nobody knows what to say to you',
        body: 'Being told to look on the bright side is no help at all. This does not ask you to. It asks you to sit down where you are, and it stays there with you.',
      }),
      section('transformation', {
        after: [
          'You will know how to go down, and how to come back.',
          'You will have something to do on the nights you used to dread.',
        ],
      }),
      section('instructor', {
        name: 'Nell Ashworth',
        role: 'Somatic guide',
        quote:
          'I do not take you anywhere I have not been myself. I go first, and I stay where you can hear me.',
      }),
      section('testimonials', {
        items: [
          {
            quote: 'The second time I was not afraid of it.',
            name: 'Someone who walked it',
          },
          { quote: 'It is slower than you want it to be.', name: 'A member' },
        ],
      }),
      section('faq', {
        items: [
          { question: 'Do I need to have done this before?', answer: 'No.' },
          {
            question: 'What if I am having a hard time right now?',
            answer:
              'Please start with someone who can sit with you in person. This will still be here.',
          },
        ],
      }),
    ],
  },
  /** A title, and one stage with one practice. Nothing is for sale. */
  bare: {
    ...base,
    course: course({ title: 'Stillness' }),
    stages: [stage(0, '', null, practices(1))],
    offer: NO_OFFER,
  },
  /** Not even a stage. */
  empty: {
    ...base,
    course: course({ title: 'Stillness', kicker: 'A place to stop' }),
    stages: [],
  },
  /** One stage: nothing to compare it with. */
  single: {
    ...base,
    course: course({ title: 'Stillness' }),
    stages: [stage(0, 'Arrive', 'Let the day fall away.', practices(2))],
  },
  /** The stages have their names, and nothing is in them yet; the last has not even been told. */
  hollow: {
    ...base,
    course: course({ title: 'Stillness' }),
    stages: [
      stage(0, 'Arrive', 'Let the day fall away.', []),
      stage(1, 'Stay', 'Stay when you want to leave.', []),
      stage(2, 'Leave', null, []),
    ],
  },
  two: {
    ...base,
    course: course({ title: 'Stillness' }),
    stages: [
      stage(0, 'Arrive', 'Let the day fall away.', practices(2)),
      stage(1, 'Stay', 'Stay when you want to leave.', practices(1)),
    ],
  },
  /** Twelve stages, one with fifteen practices, some with nothing said. */
  many: {
    ...base,
    course: course({ title: 'The Long Walk Home' }),
    stages: Array.from({ length: 12 }, (_, i) =>
      stage(
        i,
        i % 4 === 3
          ? ''
          : (['The stair', 'The well', 'The ember'][i % 4] ?? ''),
        i % 5 === 2 ? null : 'Go down slowly, with the breath.',
        practices(i === 7 ? 15 : 1 + (i % 4))
      )
    ),
    offer: EVERY_WAY,
  },
  /** Far more words than there is room for. */
  long: {
    ...base,
    course: course({
      title: 'The Long Walk Home Through the Seven Valleys of the Grandmothers',
      lede: LONG_LINE,
      kicker: LONG_LINE,
    }),
    stages: THREE.map((s, i) => ({
      ...s,
      name: LONG_NAME,
      gloss: LONG_LINE,
      about: `${LONG_LINE} ${LONG_LINE}`,
      practices: practices(i === 0 ? 8 : 2, () => ({ title: LONG_NAME })),
    })),
    offer: EVERY_WAY,
    needs: LONG_LINE,
    sections: [
      section('problem', { heading: LONG_NAME, body: LONG_LINE.repeat(3) }),
      section('transformation', {
        after: [LONG_LINE, LONG_NAME, LONG_LINE, LONG_NAME],
      }),
      section('instructor', {
        name: 'Doña María Concepción Xiloj Ajquijay de Morales',
        role: LONG_NAME,
        body: LONG_LINE.repeat(4),
      }),
      section('faq', {
        items: [{ question: LONG_NAME, answer: LONG_LINE.repeat(3) }],
      }),
    ],
  },
  /** Somebody is writing it: an empty one first and one in the middle, in every list. */
  writing: {
    ...base,
    course: course(),
    stages: THREE.map((s, i) => ({ ...s, name: i ? s.name : '' })),
    sections: [
      section('transformation', {
        after: ['', 'You will know how to go down.', '  ', 'And come back.'],
      }),
      section('testimonials', {
        items: [
          { quote: '', name: 'Nobody yet' },
          { quote: 'It is slower than you want it to be.', name: 'A member' },
          { quote: ' ' },
          { quote: 'I went back twice.', name: 'Another' },
        ],
      }),
      section('faq', {
        items: [
          { question: '', answer: '' },
          { question: 'Do I need to have done this before?', answer: 'No.' },
          { question: 'Can I stop?', answer: '' },
          { question: 'Is it dark?', answer: 'Yes, and then it is not.' },
        ],
      }),
    ],
    testimonials: ['', 'I was not afraid of it.', '', 'I slept.'].map(
      (quote, i) => ({
        id: `t${i}`,
        quote,
        authorName: `Walker ${i}`,
        authorContext: null,
        sortOrder: i,
      })
    ),
  },
  /** Its page was made and nobody has written in it. */
  untouched: { ...base, course: course(), stages: THREE, sections: MADE },
  /** Half of it is written: who it is for, and who leads. */
  half: {
    ...base,
    course: course(),
    stages: THREE,
    sections: MADE.map((made) => {
      const own = {
        problem: { heading: 'You have been strong for a long time' },
        instructor: { name: 'Nell Ashworth' },
      }[made.type as string];
      return own ? { ...made, props: { ...made.props, ...own } } : made;
    }),
  },
  /** One way in, at a long price, and one long word where a row of them would be. */
  dear: {
    ...base,
    course: course({ title: 'Transformation' }),
    stages: THREE.map((s) => ({ ...s, gloss: 'Transformation, slowly.' })),
    offer: { ...ONCE, purchase: { priceCents: 124999 } },
  },
  /** The price could not be read. */
  unread: { ...base, course: course(), stages: THREE, offer: null },
  /** Read, and there is no way in. */
  closed: { ...base, course: course(), stages: THREE, offer: NO_OFFER },
  /** It was on sale. An offer kept from then must sell nothing. */
  offSale: {
    ...base,
    course: course(),
    stages: THREE,
    offer: EVERY_WAY,
    offSale: true,
  },
  /** They have it, and a payment on it is disputed. */
  paused: {
    ...base,
    course: course(),
    stages: THREE,
    hold: 'purchase_dispute' as const,
  },
} satisfies Record<string, SalesInput>;

export type PortalState = keyof typeof PORTALS;
