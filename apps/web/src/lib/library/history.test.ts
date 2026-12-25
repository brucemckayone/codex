/**
 * History's one rule (Codex-4mxee.7.2), shared by Your library's History part
 * and the sidebar's History: finished (played to its end, or a practice marked
 * done), and after the person last cleared their History at the piece's org.
 */
import { describe, expect, it } from 'vitest';
import { historyFinishedAt } from './history';

const CLEARED = '2026-12-14T16:00:00.000Z';
const BEFORE = '2026-12-14T15:00:00.000Z';
const AFTER = '2026-12-14T17:00:00.000Z';

function item(
  progress: {
    completed?: boolean;
    updatedAt?: string;
    practiceCompletedAt?: string | null;
  } | null,
  historyClearedAt?: string | null
) {
  return {
    progress: progress && {
      positionSeconds: 0,
      durationSeconds: 0,
      percentComplete: 0,
      dismissedAt: null,
      completed: progress.completed ?? false,
      updatedAt: progress.updatedAt ?? BEFORE,
      practiceCompletedAt: progress.practiceCompletedAt ?? null,
    },
    ...(historyClearedAt === undefined ? {} : { historyClearedAt }),
  };
}

describe('historyFinishedAt', () => {
  it('a piece played to its end is finished when last played', () => {
    expect(
      historyFinishedAt(item({ completed: true, updatedAt: BEFORE }))
    ).toBe(BEFORE);
  });

  it('a practice marked done is finished when marked', () => {
    expect(historyFinishedAt(item({ practiceCompletedAt: BEFORE }))).toBe(
      BEFORE
    );
  });

  it('one ticked and never played is finished when ticked, and your clear hides it', () => {
    const ticked = { ...item(null), practiceCompletedAt: BEFORE };
    expect(historyFinishedAt(ticked)).toBe(BEFORE);
    expect(
      historyFinishedAt({ ...ticked, historyClearedAt: CLEARED })
    ).toBeNull();
  });

  it('a piece under way, or never opened, is not in History', () => {
    expect(historyFinishedAt(item({ completed: false }))).toBeNull();
    expect(historyFinishedAt(item(null))).toBeNull();
  });

  it('a finish before your clear leaves History', () => {
    expect(
      historyFinishedAt(item({ completed: true, updatedAt: BEFORE }, CLEARED))
    ).toBeNull();
    expect(
      historyFinishedAt(item({ practiceCompletedAt: BEFORE }, CLEARED))
    ).toBeNull();
  });

  it('a finish after your clear shows again', () => {
    expect(
      historyFinishedAt(item({ completed: true, updatedAt: AFTER }, CLEARED))
    ).toBe(AFTER);
    expect(
      historyFinishedAt(item({ practiceCompletedAt: AFTER }, CLEARED))
    ).toBe(AFTER);
  });

  it('a finish at the very moment of the clear is cleared with it', () => {
    expect(
      historyFinishedAt(item({ completed: true, updatedAt: CLEARED }, CLEARED))
    ).toBeNull();
  });

  it('never cleared, or a row stored before the field, keeps every finish', () => {
    expect(historyFinishedAt(item({ completed: true }, null))).toBe(BEFORE);
    expect(historyFinishedAt(item({ completed: true }))).toBe(BEFORE);
  });
});
