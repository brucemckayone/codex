/**
 * The moves of `path.ts` as a creator makes them: each is one step that an
 * undo takes back, is read out, and, when it takes something away, is offered
 * back where it was.
 *
 * THE OFFER PUTS BACK THAT ONE THING. It is not the bar's Undo: a creator may
 * have written half a page between taking a stage out and wanting it back.
 */
import type {
  PortalDoc,
  PortalDocStage,
  PortalPiece,
} from '@codex/shared-types';
import { romanOf } from '$lib/for-you/portal-path';
import * as m from '$paraglide/messages';
import type { Desk } from './desk.svelte';
import { LIMIT, MOST } from './limits';
import {
  addStages,
  freshStage,
  letTry,
  movePiece,
  moveStage,
  placePiece,
  putPieceBack,
  putStageBack,
  type Spot,
  stageAt,
  stageWith,
  stepPiece,
  swapPiece,
  takePieceOut,
  takeStageOut,
} from './path';

export interface MovesOptions {
  desk: Pick<Desk<PortalDoc>, 'doc' | 'edit'>;
  titleOf(content: string): string;
  /** Nobody outside a portal can open it. */
  isClosed(content: string): boolean;
  /** Do this, and draw what moved as moving. */
  around(change: () => void): void;
  /** For somebody who does not see it. */
  say(words: string): void;
  /** What was taken away, and the press that puts it back. */
  offer(words: string, putBack: () => void): void;
  /** Something could not be done. */
  warn(words: string): void;
}

/** What a stage is called where it is spoken of: by its number until it has a name. */
export const stageName = (stage: PortalDocStage, i: number): string =>
  stage.name.trim() || m.portal_maker_path_stage({ n: romanOf(i + 1) });

export type StageWords = 'name' | 'gloss' | 'about';
export type PathMoves = ReturnType<typeof createMoves>;

export function createMoves(options: MovesOptions) {
  const { desk, titleOf, isClosed, around, say, offer, warn } = options;
  const stages = () => desk.doc.stages;
  const nameOf = (id: string) => {
    const i = stageAt(desk.doc, id);
    const stage = stages()[i];
    return stage ? stageName(stage, i) : '';
  };
  const change = (made: (doc: PortalDoc) => void) =>
    around(() => desk.edit(made));

  function dropStage(id: string, gap: number): void {
    // Asked of a copy first: a step for the undo is only made for a change.
    if (moveStage({ stages: [...stages()] }, id, gap) < 0) return;
    change((doc) => moveStage(doc, id, gap));
    say(
      m.portal_maker_path_said_stage({
        name: nameOf(id),
        n: stageAt(desk.doc, id) + 1,
        count: stages().length,
      })
    );
  }

  function saidIn(content: string, stage: string): void {
    say(
      m.portal_maker_path_said_in({
        title: titleOf(content),
        name: nameOf(stage),
      })
    );
  }

  return {
    /** The new stages' ids. A list from somewhere else comes in as one step. */
    add(names: readonly string[], after?: string): string[] {
      const fresh = names.map((name) =>
        freshStage(name.trim().slice(0, LIMIT.stage))
      );
      const room = MOST.stages - stages().length;
      if (fresh.length > room)
        warn(m.portal_maker_path_full({ count: MOST.stages }));
      if (room <= 0) return [];
      let ids: string[] = [];
      change((doc) => {
        ids = addStages(doc, fresh, after);
      });
      const [first = ''] = ids;
      if (ids.length > 1)
        say(m.portal_maker_path_said_stages_added({ count: ids.length }));
      else {
        const n = stageAt(desk.doc, first) + 1;
        const name = stages()[n - 1]?.name;
        say(
          name
            ? m.portal_maker_path_said_stage_added({ n, name })
            : m.portal_maker_path_said_blank_added({ n })
        );
      }
      return ids;
    },

    write(id: string, field: StageWords, words: string): void {
      desk.edit((doc) => {
        const stage = doc.stages[stageAt(doc, id)];
        if (stage) stage[field] = words;
      }, `stage.${id}.${field}`);
    },

    dropStage,
    shiftStage(id: string, by: -1 | 1): void {
      const at = stageAt(desk.doc, id);
      if (at >= 0) dropStage(id, by < 0 ? at - 1 : at + 2);
    },
    takeStageOut(id: string): void {
      const name = nameOf(id);
      let taken: ReturnType<typeof takeStageOut> = null;
      change((doc) => {
        taken = takeStageOut(doc, id);
      });
      if (!taken) return;
      const back = taken;
      const words = back.stage.practices.length
        ? m.portal_maker_path_stage_taken({ name })
        : m.portal_maker_path_stage_taken_empty({ name });
      offer(words, () => change((doc) => putStageBack(doc, back)));
    },

    dropPiece(from: Spot, to: { stage: string; gap: number }): void {
      let moved = false;
      const asked = {
        stages: stages().map((s) => ({ ...s, practices: [...s.practices] })),
      };
      if (!movePiece(asked, from, to)) return;
      change((doc) => {
        moved = movePiece(doc, from, to);
      });
      if (moved) saidIn(from.content, to.stage);
    },
    /** Where it is now, for the cursor to follow it. */
    stepPiece(from: Spot, by: -1 | 1): Spot | null {
      const i = stageAt(desk.doc, from.stage);
      const held = stages()[i]?.practices ?? [];
      const at = held.findIndex((p) => p.content === from.content) + by;
      if ((at < 0 || at >= held.length) && !stages()[i + by]) return null;
      let spot: Spot | null = null;
      change((doc) => {
        spot = stepPiece(doc, from, by);
      });
      if (!spot) return null;
      const { stage, content }: Spot = spot;
      if (stage !== from.stage) saidIn(content, stage);
      else
        say(
          m.portal_maker_path_said_place({
            title: titleOf(content),
            n: at + 1,
            count: held.length,
          })
        );
      return spot;
    },
    takePieceOut(spot: Spot): void {
      const [title, name] = [titleOf(spot.content), nameOf(spot.stage)];
      let taken: ReturnType<typeof takePieceOut> = null;
      change((doc) => {
        taken = takePieceOut(doc, spot);
      });
      if (!taken) return;
      const back = taken;
      const words = m.portal_maker_path_piece_taken({ title, name });
      offer(
        isClosed(spot.content)
          ? `${words} ${m.portal_maker_path_piece_closed()}`
          : words,
        () => change((doc) => putPieceBack(doc, back))
      );
    },
    swapPiece(spot: Spot, next: string): void {
      change((doc) => swapPiece(doc, spot, next));
      say(m.portal_maker_path_said_swapped({ title: titleOf(next) }));
    },
    letTry(spot: Spot, on: boolean): void {
      desk.edit((doc) => letTry(doc, spot, on));
    },

    /** A press on a piece in the chooser: into the stage, or out of it again. */
    choose(piece: Pick<PortalPiece, 'id' | 'title'>, stage: string): void {
      const { id, title } = piece;
      const name = nameOf(stage);
      if (stageWith(desk.doc, id)?.id === stage) {
        change((doc) => takePieceOut(doc, { stage, content: id }));
        say(m.portal_maker_path_piece_taken({ title, name }));
        return;
      }
      let placed = false;
      change((doc) => {
        placed = placePiece(doc, id, stage);
      });
      if (placed) say(m.portal_maker_path_said_added({ title, name }));
    },
  };
}
