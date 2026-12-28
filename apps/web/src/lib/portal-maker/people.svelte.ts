/**
 * Who is inside a portal, and how far they have come: read when it is looked
 * at, and never by itself after that.
 *
 * The time asked about only changes what was paid and who was here. So while
 * another time is being read, the newest answer to any of them still holds for
 * the rest, and only those two wait.
 */
import type { PortalPeople } from '@codex/shared-types';
import type { Kept } from './cover.svelte';

export type PeoplePeriod = '7d' | '30d' | '90d' | 'all';

export interface PeopleServer {
  readPeople(period: PeoplePeriod): Promise<Kept<{ people: PortalPeople }>>;
}

export type PeopleRead = ReturnType<typeof createPeopleRead>;

export function createPeopleRead(server: PeopleServer) {
  let period = $state<PeoplePeriod>('30d');
  let answers = $state.raw<Partial<Record<PeoplePeriod, PortalPeople>>>({});
  let latest = $state.raw<PortalPeople | null>(null);
  /** The server's own words, or '' when it gave none; null while all is well. */
  let trouble = $state<string | null>(null);
  let turn = 0;

  async function read(): Promise<void> {
    turn += 1;
    const mine = turn;
    const asked = period;
    trouble = null;
    const answer = await server
      .readPeople(asked)
      .catch(() => ({ ok: false as const, message: undefined }));
    // An answer is about the time it was asked for, however late it comes.
    if (answer.ok) answers = { ...answers, [asked]: answer.people };
    if (mine !== turn) return;
    if (answer.ok === false) trouble = answer.message ?? '';
    else latest = answer.people;
  }

  return {
    get period() {
      return period;
    },
    /** For the time asked about; null while it isn't known. */
    get now() {
      return answers[period] ?? null;
    },
    get latest() {
      return latest;
    },
    get trouble() {
      return trouble;
    },
    read,
    async over(next: PeoplePeriod): Promise<void> {
      period = next;
      await read();
    },
  };
}
