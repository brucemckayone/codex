/**
 * Going in: the words leave, the sun comes up, and the next page is there.
 *
 * THE NEXT PAGE IS ASKED FOR AT ONCE, by whoever calls `arrive`, and only
 * held back until the sun is up. So the sunrise costs what is left of it once
 * the page is ready, and nothing more. With less movement, or where the water
 * is not drawn, nobody waits for a picture.
 *
 * NOBODY IS KEPT. "Go straight in" stands there from the first moment, with
 * the focus (`./Shell.svelte`), and Back works at any.
 *
 * The shell makes one, and the forms in it ask for it (`joiningOf`).
 */
import { getContext, onDestroy, setContext } from 'svelte';
import { onNavigate } from '$app/navigation';
import { type OwnMoves, takeMoves } from '$lib/motion/own-moves';
import { reducedMotion } from '$lib/motion/view-transition';

/** The water, as going in needs it (`./lake`). */
export interface Water {
  /** The words are gone, or are back: 0 or 1. */
  hush(to: number): void;
  rise(ms: number): Promise<void>;
  /** The light opens, and leaves clean paper. */
  open(ms: number): Promise<void>;
  /** A field needs them: a ring comes back to it. */
  back(field: Element): void;
}

/**
 * From the press to the next page, in milliseconds: the one place to change
 * it. The whole sunrise is for the day somebody joins; the same one, quicker,
 * for every day after.
 */
const TAKES = { back: 3000, first: 8000 };
/** The words take this long to go. */
const WORDS_GO = 300;
/** Whoever opened the link from their email may wait this long for the water to be read. */
const WATER_COMES = 2500;
/** Without a sunrise, "You are in" stands this long. */
const READ = 3000;

/** Night: the forms. Turning: no words. Day: "You are in". */
export type Light = 'night' | 'turning' | 'day';

const KEY = Symbol('joining');

export type GoingIn = ReturnType<typeof createGoingIn>;

/** The sunrise is this move, so nothing else pictures it. */
const SUN: OwnMoves = () => ({});

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

export function createGoingIn() {
  let light = $state<Light>('night');
  let who = $state<keyof typeof TAKES | null>(null);
  let to = $state<string | null>(null);
  let opens = $state(false);
  let through = $state(false);
  let slow = $state(false);
  let water: Water | null = null;
  let gone = false;
  let giveBack: (() => void) | undefined;

  let comes: () => void = () => {};
  const watered = new Promise<void>((done) => {
    comes = done;
  });
  /** The next page is here, and waits to be let in. */
  let isHere: () => void = () => {};
  const here = new Promise<void>((done) => {
    isHere = done;
  });
  let held: Promise<void> | null = null;
  let letGo: () => void = () => {};

  /** On, now: "Go straight in", the end of it, or they left another way. */
  const release = () => {
    through = true;
    letGo();
  };

  onNavigate(({ type }) => {
    // Back is theirs to press at any moment.
    if (type === 'popstate') release();
    // Asked for again, last of all: opened from their email, the page has them
    // in before the look's own moves are read, and those took this one back.
    // The app's fade then stood over the sunrise, and stopped it.
    if (held) giveBack = takeMoves(SUN);
    isHere();
    return held ?? undefined;
  });
  onDestroy(() => {
    gone = true;
    release();
    giveBack?.();
  });

  async function sunrise(kind: keyof typeof TAKES) {
    if (kind === 'first') await Promise.race([watered, wait(WATER_COMES)]);
    if (gone) return;
    if (!water || reducedMotion()) {
      // Signing in, there is nothing to read that the next page does not say.
      if (kind === 'back') return;
      light = 'day';
      return wait(READ);
    }
    light = 'turning';
    water.hush(0);
    await wait(WORDS_GO);
    const ms = TAKES[kind] - WORDS_GO;
    const up = water.rise(ms * 0.61);
    await Promise.race([up, wait(ms * 0.49)]);
    light = 'day';
    water.hush(1);
    await wait(ms * 0.25);
    // Only as the day is whole does the light open.
    await Promise.race([up, wait(ms * 0.2)]);
    // And only onto a page that is there: on a slow line "You are in" stands
    // for as long as it takes, and not an empty sheet.
    slow = true;
    await here;
    slow = false;
    if (gone) return;
    // The words leave, and it stays day: in the night's ink they were gone at once.
    opens = true;
    water.hush(0);
    await water.open(ms * 0.26);
  }

  return {
    get light() {
      return light;
    },
    /** The light opens onto the next page, and the last words leave. */
    get opens() {
      return opens;
    },
    /** Who is going in: somebody back again, or on the day they joined. */
    get who() {
      return who;
    },
    /** Where they are going, from the moment they are in. */
    get to() {
      return to;
    },
    /** Nothing holds the page any more. */
    get through() {
      return through;
    },
    /** It is the page they wait for now, and not the sun: said as any wait is. */
    get waits() {
      return through || slow;
    },
    /** The water can be drawn on now, or no more. */
    watered(now: Water | null) {
      water = now;
      if (now) comes();
    },
    wrong: (field: Element) => water?.back(field),
    /** They are in. Ask for the next page straight after: it is held, not waited for. */
    arrive(kind: keyof typeof TAKES, address: string) {
      if (who) return;
      who = kind;
      to = address;
      held = new Promise((done) => {
        letGo = done;
      });
      giveBack = takeMoves(SUN);
      void sunrise(kind).then(release);
    },
    release,
  };
}

export const shareJoining = (going: GoingIn) => setContext(KEY, going);
export const joiningOf = () => getContext<GoingIn>(KEY);
