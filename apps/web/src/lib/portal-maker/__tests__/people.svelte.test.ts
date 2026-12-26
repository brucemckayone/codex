/** The people of a portal: when they are read, whose answer counts, and what is said of them. */
import type { PortalPeople } from '@codex/shared-types';
import { describe, expect, it, vi } from 'vitest';
import { freshStage } from '../path';
import { createPeopleRead } from '../people.svelte';
import {
  comeOf,
  finishedOf,
  gapOf,
  headOf,
  kindsOf,
  reachedOf,
  timeOf,
} from '../people-words';

const people = (over: Partial<PortalPeople> = {}): PortalPeople => ({
  bought: 3,
  given: 0,
  monthly: 0,
  members: 0,
  inside: 3,
  active: 2,
  finished: 0,
  reached: [],
  earned: 0,
  ...over,
});

function open() {
  const waiting: Record<
    string,
    { yes: (a: unknown) => void; no: (e: Error) => void }
  > = {};
  const readPeople = vi.fn(
    (period: string) =>
      new Promise<never>((yes, no) => {
        waiting[period] = { yes: yes as never, no };
      })
  );
  const read = createPeopleRead({ readPeople });
  const ok = (period: string, over?: Partial<PortalPeople>) =>
    waiting[period].yes({ ok: true, people: people(over) });
  return { read, readPeople, waiting, ok };
}

describe('reading them', () => {
  it('is for thirty days at first, and only when it is asked for', async () => {
    const { read, readPeople, ok } = open();
    expect(readPeople).not.toHaveBeenCalled();
    const done = read.read();
    expect(read.now).toBeNull();
    ok('30d', { earned: 900 });
    await done;
    expect(readPeople.mock.calls).toEqual([['30d']]);
    expect([read.now?.earned, read.latest?.earned]).toEqual([900, 900]);
  });

  it('over another time keeps what the time does not change', async () => {
    const { read, ok } = open();
    const first = read.read();
    ok('30d', { finished: 5 });
    await first;
    const next = read.over('7d');
    expect([read.period, read.now, read.latest?.finished]).toEqual([
      '7d',
      null,
      5,
    ]);
    ok('7d', { finished: 6 });
    await next;
    expect([read.now?.finished, read.latest?.finished]).toEqual([6, 6]);
    // Gone back to: it is there at once, and is read again.
    void read.over('30d');
    expect(read.now?.finished).toBe(5);
  });

  it('never takes a late answer for the time that is asked about now', async () => {
    const { read, ok } = open();
    const slow = read.over('90d');
    const quick = read.over('7d');
    ok('7d', { earned: 7, inside: 9 });
    await quick;
    ok('90d', { earned: 90, inside: 8 });
    await slow;
    expect([read.now?.earned, read.latest?.inside]).toEqual([7, 9]);
    void read.over('90d');
    expect(read.now?.earned).toBe(90);
  });

  it('that fails says so, in the server’s words when it gave some, and keeps what it had', async () => {
    const { read, ok, waiting } = open();
    const first = read.read();
    ok('30d');
    await first;
    const refused = read.over('7d');
    waiting['7d'].yes({ ok: false, message: 'Not yours to see.' });
    await refused;
    expect([read.trouble, read.now, read.latest?.inside]).toEqual([
      'Not yours to see.',
      null,
      3,
    ]);
    const lost = read.read();
    expect(read.trouble).toBeNull();
    waiting['7d'].no(new Error('offline'));
    await lost;
    expect(read.trouble).toBe('');
  });

  it('that fails late is not said of a time nobody asks about any more', async () => {
    const { read, ok, waiting } = open();
    const slow = read.over('90d');
    const quick = read.over('7d');
    ok('7d');
    await quick;
    waiting['90d'].no(new Error('offline'));
    await slow;
    expect(read.trouble).toBeNull();
  });
});

describe('the words', () => {
  const NONE = { bought: 0, given: 0, monthly: 0, members: 0 };

  it('are right for many, for one and for nobody', () => {
    expect([37, 1, 0].map(headOf)).toEqual([
      '37 people inside.',
      'One person inside.',
      'Nobody is inside yet.',
    ]);
    expect(kindsOf({ bought: 14, given: 2, monthly: 3, members: 23 })).toBe(
      '14 bought it, 3 pay monthly, 23 came with a membership and 2 were given it.'
    );
    expect(kindsOf({ bought: 1, given: 1, monthly: 1, members: 1 })).toBe(
      '1 bought it, 1 pays monthly, 1 came with a membership and 1 was given it.'
    );
    expect(kindsOf(NONE)).toBe('');
    expect([7, 1, 0].map(finishedOf)).toEqual([
      '7 have finished.',
      'One has finished.',
      'Nobody has finished yet.',
    ]);
    expect([reachedOf(9, 0), reachedOf(9, 1), reachedOf(0, 0)]).toEqual([
      '9 began',
      '9 reached it',
      'Nobody yet',
    ]);
  });

  it('for a time say what was paid and who was here', () => {
    expect(timeOf(people({ earned: 269_400, active: 12 }))).toBe(
      'People paid £2,694. 12 people were here.'
    );
    expect(timeOf(people({ earned: 1250, active: 1 }))).toBe(
      'People paid £12.50. One person was here.'
    );
    expect(timeOf(people({ earned: 0, active: 0 }))).toBe(
      'Nothing was paid. Nobody was here.'
    );
  });
});

describe('how far they have come', () => {
  const stages = ['a', 'b', 'c', 'd'].map((id) => ({ ...freshStage(id), id }));
  const reached = (...counts: number[]) =>
    counts.map((n, i) => ({ stageId: stages[i].id, people: n }));

  it('is by the stage and not by its place, and not known until it is read', () => {
    expect(comeOf(stages, undefined).map((c) => c.people)).toEqual([
      null,
      null,
      null,
      null,
    ]);
    const [first, ...others] = reached(9, 8, 7);
    expect(comeOf(stages, [...others, first]).map((c) => c.people)).toEqual([
      9, 8, 7, 0,
    ]);
  });

  it('has its biggest gap where most stayed behind', () => {
    const gap = (...counts: number[]) =>
      gapOf(comeOf(stages, reached(...counts)));
    expect(gap(37, 29, 16, 9)).toEqual({ at: 2, people: 13 });
    // Of two that are the same, the first: it is the one to look at first.
    expect(gap(30, 20, 10, 10)).toEqual({ at: 1, people: 10 });
    expect(gap(3, 2, 1, 0)).toBeNull();
    expect(gap(5, 5, 5, 5)).toBeNull();
    expect(gapOf(comeOf(stages, undefined))).toBeNull();
    expect(gapOf([])).toBeNull();
  });
});
