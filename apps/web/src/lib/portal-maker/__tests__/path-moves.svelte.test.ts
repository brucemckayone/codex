/**
 * The moves as a creator makes them: one step to undo each, said aloud, and
 * what was taken away offered back by itself.
 */
import type { PortalDoc } from '@codex/shared-types';
import { describe, expect, it, vi } from 'vitest';
import { blankPortal } from '../blank';
import { createDesk } from '../desk.svelte';
import { MOST } from '../limits';
import { freshStage } from '../path';
import { createMoves } from '../path-moves';

const stage = (id: string, name: string, pieces = '') => ({
  ...freshStage(name),
  id,
  practices: [...pieces].map((content) => ({ content, tryIt: false })),
});

function open(...stages: PortalDoc['stages']) {
  const desk = createDesk<PortalDoc>({
    doc: { ...blankPortal('Ash'), stages },
    rev: 1,
    send: async (rev) => ({ ok: true, rev: rev + 1 }),
  });
  const heard: string[] = [];
  const offers: { words: string; putBack: () => void }[] = [];
  const warn = vi.fn();
  const around = vi.fn((change: () => void) => change());
  const moves = createMoves({
    desk,
    titleOf: (content) => content.toUpperCase(),
    isClosed: (content) => content === 'b',
    around,
    say: (words) => heard.push(words),
    offer: (words, putBack) => offers.push({ words, putBack }),
    warn,
  });
  const path = () =>
    desk.doc.stages
      .map((s) => `${s.name}:${s.practices.map((p) => p.content).join('')}`)
      .join(' ');
  return { desk, moves, heard, offers, warn, around, path };
}

describe('stages', () => {
  it('are added one by one, or as a list in one step', () => {
    const { desk, moves, heard, path } = open();
    moves.add(['  The gate ']);
    moves.add(['Down', 'Salt']);
    expect(path()).toBe('The gate: Down: Salt:');
    expect(heard).toEqual(['Stage 1, The gate, added', '2 stages added']);
    desk.undo();
    expect(path()).toBe('The gate:');
  });

  it('are cut to the room a name has', () => {
    const { desk, moves } = open();
    moves.add(['a'.repeat(90)]);
    expect(desk.doc.stages[0]?.name).toHaveLength(60);
  });

  it('that there is no room for are said, and make no step when none came', () => {
    const { desk, moves, warn } = open();
    moves.add(Array.from({ length: MOST.stages + 1 }, () => 'One'));
    expect(warn).toHaveBeenCalledTimes(1);
    desk.undo();
    desk.redo();
    expect(moves.add(['More'])).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(2);
    desk.undo();
    expect(desk.doc.stages).toHaveLength(0);
  });

  it('move, and one that did not move is no step', () => {
    const { desk, moves, heard, path } = open(
      stage('1', 'A'),
      stage('2', ''),
      stage('3', 'C')
    );
    moves.shiftStage('1', -1);
    moves.dropStage('1', 1);
    expect(desk.canUndo).toBe(false);
    moves.shiftStage('1', 1);
    moves.shiftStage('2', 1);
    moves.dropStage('3', 0);
    expect(path()).toBe('C: A: :');
    // One without a name goes by its number, where it stands now.
    moves.shiftStage('2', -1);
    expect(heard).toEqual([
      'A is now stage 2 of 3',
      'Stage II is now stage 2 of 3',
      'C is now stage 1 of 3',
      'Stage II is now stage 2 of 3',
    ]);
  });

  it('taken out come back by the offer, and what was written since stays', () => {
    const { desk, moves, offers, path } = open(
      stage('1', 'A', 'ab'),
      stage('2', 'B')
    );
    moves.takeStageOut('1');
    expect(offers[0]?.words).toBe(
      'A is out of the portal. Its practices are still in your content.'
    );
    moves.write('2', 'name', 'Bee');
    offers[0]?.putBack();
    offers[0]?.putBack();
    expect(path()).toBe('A:ab Bee:');
    desk.undo();
    desk.undo();
    expect(path()).toBe('Bee:');
  });

  it('with nothing in them are not said to have practices', () => {
    const { moves, offers } = open(stage('1', 'A'), stage('2', 'B', 'b'));
    moves.takeStageOut('1');
    expect(offers[0]?.words).toBe('A is out of the portal.');
  });

  it('are written a sentence a step', () => {
    const { desk, moves } = open(stage('1', 'A'));
    moves.write('1', 'gloss', 'G');
    moves.write('1', 'gloss', 'Go');
    moves.write('1', 'about', 'M');
    desk.undo();
    expect(desk.doc.stages[0]).toMatchObject({ gloss: 'Go', about: '' });
    desk.undo();
    expect(desk.doc.stages[0]?.gloss).toBe('');
  });
});

describe('practices', () => {
  const two = () => open(stage('1', 'A', 'ab'), stage('2', 'B', 'c'));

  it('are dropped, and a drop in their own place is no step', () => {
    const { desk, moves, heard, path } = two();
    moves.dropPiece({ stage: '1', content: 'a' }, { stage: '1', gap: 1 });
    expect(desk.canUndo).toBe(false);
    expect(heard).toEqual([]);
    moves.dropPiece({ stage: '1', content: 'a' }, { stage: '2', gap: 1 });
    expect(path()).toBe('A:b B:ca');
    expect(heard).toEqual(['A is now in B']);
    desk.undo();
    expect(path()).toBe('A:ab B:c');
  });

  it('go by step, say where they are, and stop at the ends', () => {
    const { desk, moves, heard, path } = two();
    expect(moves.stepPiece({ stage: '1', content: 'a' }, -1)).toBeNull();
    expect(desk.canUndo).toBe(false);
    expect(moves.stepPiece({ stage: '1', content: 'a' }, 1)?.stage).toBe('1');
    expect(moves.stepPiece({ stage: '1', content: 'a' }, 1)?.stage).toBe('2');
    expect(path()).toBe('A:b B:ac');
    expect(heard).toEqual(['A, 2 of 2', 'A is now in B']);
  });

  it('taken out come back where they were', () => {
    const { moves, offers, path } = two();
    moves.takePieceOut({ stage: '1', content: 'a' });
    expect(path()).toBe('A:b B:c');
    expect(offers[0]?.words).toBe('“A” is out of A.');
    offers[0]?.putBack();
    expect(path()).toBe('A:ab B:c');
    // Nobody could open it then, and nothing else says so.
    moves.takePieceOut({ stage: '1', content: 'b' });
    expect(offers[1]?.words).toBe(
      '“B” is out of A. Only portals open it, until you choose who else can.'
    );
  });

  it('are chosen in, moved here from another stage, and pressed out again', () => {
    const { moves, heard, path } = two();
    moves.choose({ id: 'n', title: 'New' }, '1');
    moves.choose({ id: 'c', title: 'C' }, '1');
    moves.choose({ id: 'a', title: 'A' }, '1');
    expect(path()).toBe('A:bnc B:');
    expect(heard).toEqual([
      'New added to A',
      'C added to A',
      '“A” is out of A.',
    ]);
  });

  it('are changed for another, and let people try them', () => {
    const { desk, moves, heard, path } = two();
    moves.letTry({ stage: '1', content: 'a' }, true);
    expect(desk.doc.stages[0]?.practices[0]?.tryIt).toBe(true);
    moves.swapPiece({ stage: '1', content: 'a' }, 'z');
    expect(path()).toBe('A:zb B:c');
    expect(heard).toEqual(['Z is there now']);
  });
});
