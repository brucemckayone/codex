/**
 * What people type for how they feel, and the topic nearest to it: "tired"
 * has no piece of its own, and To settle is where to go. Asked only when
 * nothing else answers.
 *
 * Somebody who types that they are in pain, hurt or in a panic may need more
 * than a film: those lead nowhere, and stay out. And a topic is only ever "the
 * nearest", never said to be for what was typed.
 *
 * WRITTEN BY HAND, by us, for MARROW's own topics (their slugs). It wants
 * reading by somebody who knows the work; the creator's own words are to take
 * its place, and then this file goes. A topic that is not here, or not in the
 * space, is simply never led to.
 */
const FEELINGS: Readonly<Record<string, string>> = {
  breathwork:
    'sleep asleep sleepless rest calm calmer stress stressed anxious anxiety worry worried breathe tired exhausted relax slow overwhelmed insomnia',
  somatics:
    'stretch yoga dance exercise walk posture shoulders tension tense stiff restless gym',
  healing:
    'sad sadness lost cry crying heartbreak broken recover comfort lonely alone sorry tender',
  'sound-vibration': 'music song sing singing gong noise quiet hum tone hear',
  ceremony:
    'birthday wedding anniversary candle ending beginning goodbye altar celebrate new',
  'ancestral-medicine':
    'family mother father mum dad grandmother grandfather grandparents home history parents tradition',
};

/**
 * Whether a topic here answers to a feeling. Only then is anybody asked for
 * one: a space with other topics would lead them nowhere.
 */
export const answersFeelings = (slugs: readonly string[]): boolean =>
  slugs.some((slug) => Object.hasOwn(FEELINGS, slug));

/**
 * The topic a feeling leads to, among the space's own. A word begun is enough
 * ("anxi"), and so is one that goes on ("stressful"); two letters are not.
 */
export function topicForFeeling(
  tokens: readonly string[],
  slugs: readonly string[]
): string | null {
  const typed = tokens.filter((token) => token.length > 2);
  return (
    slugs.find((slug) =>
      FEELINGS[slug]
        ?.split(' ')
        .some((word) =>
          typed.some(
            (token) =>
              word.startsWith(token) ||
              (word.length > 3 && token.startsWith(word))
          )
        )
    ) ?? null
  );
}
