/**
 * What the starters said before, so a page made then is still recognised
 * (`./starter-words`). REWORD A STARTER AND ITS OLD WORDS GO HERE, in the same
 * change: `starter-words.test.ts` fails until they do.
 *
 * Only what differs from today's starter is written out.
 */
import type { SectionTypeId } from './ids';

type Starter = (courseTitle: string) => Readonly<Record<string, unknown>>;

const EARLIER: Partial<Record<SectionTypeId, readonly Starter[]>> = {
  curriculum: [
    (title) => ({
      heading: `Inside ${title}`,
      body: 'Here is how the course unfolds, stage by stage.',
    }),
  ],
  faq: [
    (title) => ({
      heading: 'Questions',
      items: [
        {
          question: `Who is ${title} for?`,
          answer:
            'Anyone ready to take the first step. You do not need any experience to begin.',
        },
        {
          question: 'How much time will it take?',
          answer: 'Each lesson is short, so it fits around a busy week.',
        },
      ],
    }),
  ],
  preview: [() => ({ body: 'Watch a short excerpt from one of the lessons.' })],
  problem: [
    () => ({
      body: 'Most people try to fix it alone, in the gaps between everything else. It rarely lasts.',
      points: ['You know what to do but cannot make it stick.'],
    }),
  ],
  story: [
    (title) => ({
      heading: `How ${title} unfolds`,
      steps: [
        {
          heading: 'Where you begin',
          body: 'Arrive as you are. The first stage meets you there.',
        },
        {
          heading: 'What starts to shift',
          body: 'Small practices, repeated, begin to change how the days feel.',
        },
        {
          heading: 'Where you arrive',
          body: 'You leave with a practice of your own, and the way back to it.',
        },
      ],
    }),
  ],
  testimonials: [() => ({ heading: 'What members say' })],
  transformation: [
    (title) => ({
      heading: `How ${title} changes things`,
      beforeLabel: 'Before',
      afterLabel: 'After',
      before: ['Doing it all alone'],
      after: ['Guidance along the way'],
    }),
  ],
  video: [
    (title) => ({
      heading: `See what ${title} is like`,
      body: 'A short film about how the course works and who it is for.',
    }),
  ],
};

/** A type's earlier starters, newest or oldest first: the order is nothing. */
export function earlierStarters(type: string): readonly Starter[] {
  return EARLIER[type as SectionTypeId] ?? [];
}
