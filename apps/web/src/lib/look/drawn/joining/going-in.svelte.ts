/**
 * Going in: the words leave, the sun comes up, and the next page is there.
 *
 * THE NEXT PAGE IS ASKED FOR AT ONCE, by whoever calls `arrive`, and only
 * held back until the sun is up. So the sunrise costs what is left of it once
 * the page is ready, and nothing more. With less movement, or where the water
 * is not drawn, nobody waits for a picture.
 *
 * INTO FOR YOU THE SUN GOES ALONG: the page is let in under the water, and
 * the sun ends where For you's own stands (`./carry`). Onto any other page the
 * light opens, and leaves clean paper.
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
import type { Lifted } from './carry';
import { forgetEmail } from './typed-email';

/** The water, as going in needs it (`./lake`). */
export interface Water {
  /** The words are gone, or are back: 0 or 1. */
  hush(to: number): void;
  rise(ms: number): Promise<void>;
  /** The light opens, and leaves clean paper. */
  open(ms: number): Promise<void>;
  /** Out of this page, to go along to the next. Null: it cannot. */
  lift(): Lifted | null;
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

/** What takes the sun along, and For you's own sky, read while it still comes up. */
const readCarry = () =>
  Promise.all([import('./carry'), import('../sky/horizon')]).then(
    ([{ carryTheSun }, { bringTheSun }]) =>
      (lifted: Lifted, ms: number, complete: Promise<void>) =>
        carryTheSun(lifted, bringTheSun, ms, complete),
    () => null
  );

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
  let complete: Promise<void> = Promise.resolve();
  let held: Promise<void> | null = null;
  let letGo: () => void = () => {};

  /** On, now: "Go straight in", the end of it, or they left another way. */
  const release = () => {
    through = true;
    letGo();
  };

  onNavigate(({ type, complete: done }) => {
    // Back is theirs to press at any moment.
    if (type === 'popstate') release();
    // Asked for again, last of all: opened from their email, the page has them
    // in before the look's own moves are read, and those took this one back.
    // The app's fade then stood over the sunrise, and stopped it.
    if (held) giveBack = takeMoves(SUN);
    complete = done;
    isHere();
    return held ?? undefined;
  });
  onDestroy(() => {
    gone = true;
    release();
    giveBack?.();
  });

  async function sunrise(kind: keyof typeof TAKES, address: string) {
    if (kind === 'first') await Promise.race([watered, wait(WATER_COMES)]);
    if (gone) return;
    // Held on to: taken away in the middle of it, it answers at once to all of this.
    const lake = water;
    if (!lake || reducedMotion()) {
      // Signing in, there is nothing to read that the next page does not say.
      if (kind === 'back') return;
      light = 'day';
      return wait(READ);
    }
    const isForYou = new URL(address, location.href).pathname === '/';
    const carry = isForYou ? readCarry() : null;
    light = 'turning';
    lake.hush(0);
    await wait(WORDS_GO);
    const ms = TAKES[kind] - WORDS_GO;
    const up = lake.rise(ms * 0.61);
    await Promise.race([up, wait(ms * 0.49)]);
    light = 'day';
    lake.hush(1);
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
    lake.hush(0);
    if (carry) {
      await wait(WORDS_GO);
      // Pressed meanwhile, or gone: then there is nothing to go along with.
      if (through || gone) return;
      // It was asked for as the sun came up. Not here yet, it is not waited for.
      const along = await Promise.race([carry, wait(0)]);
      const lifted = along ? lake.lift() : null;
      if (along && lifted) {
        void along(lifted, ms * 0.26, complete);
        // The page is let in under it.
        return;
      }
    }
    await lake.open(ms * 0.26);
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
      forgetEmail();
      who = kind;
      to = address;
      held = new Promise((done) => {
        letGo = done;
      });
      giveBack = takeMoves(SUN);
      void sunrise(kind, address).then(release, release);
    },
    release,
  };
}

export const shareJoining = (going: GoingIn) => setContext(KEY, going);
export const joiningOf = () => getContext<GoingIn>(KEY);
