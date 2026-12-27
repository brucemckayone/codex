/**
 * A portal's cover, from the file somebody picked to the picture and its two
 * drawings, kept.
 *
 * THE PHOTOGRAPH FIRST. It is made smaller, sent, and named by the draft before
 * anything is drawn, so it is never only in this browser. The drawings follow
 * and may fail: then the photograph is shown instead, and can be drawn later.
 *
 * It belongs to the portal and not to the step it is chosen on: a creator goes
 * on to the path while it is drawn. One that was changed meanwhile, or taken
 * off, gets nothing of what was on its way.
 */
import type { PortalDoc, PortalPictureKept } from '@codex/shared-types';
import {
  type DrawCoverResult,
  type DrawnCover,
  drawCover,
} from '$lib/portals/engraving/draw-cover';
import { INKS_NAME } from '$lib/portals/engraving/inks';
import { getThumbnailUrl } from '$lib/utils/image';
import { shrinkPhoto } from '$lib/utils/shrink-photo';
import type { Desk } from './desk.svelte';

export type PictureFor = 'cover' | 'stage' | 'guide' | 'choice';
export type Kept<T> = ({ ok: true } & T) | { ok: false; message?: string };

export interface PictureServer {
  keepPicture(
    file: File,
    kind: Exclude<PictureFor, 'stage'>
  ): Promise<Kept<{ picture: PortalPictureKept }>>;
  /** A stage's is kept by its stage, which may not have been saved yet. */
  keepPicture(
    file: File,
    kind: 'stage',
    stage: string
  ): Promise<Kept<{ picture: PortalPictureKept }>>;
  keepDrawings(
    pair: { key: string; inks: string } & DrawnCover
  ): Promise<Kept<{ drawn: string }>>;
}

export type CoverStep = 'sending' | 'drawing' | 'keeping';
/** `message` is the server's own words, when it gave a reason. */
export interface CoverTrouble {
  why: 'unsent' | 'unreadable' | 'undrawn' | 'unkept';
  message?: string;
}

export interface CoverOptions {
  desk: Pick<Desk<PortalDoc>, 'doc' | 'edit' | 'learn'>;
  server: PictureServer;
  /** This space's pages show a cover as drawings. */
  draws: boolean;
  /** A picture's address, once it has one. */
  onaddress(key: string, address: string): void;
  addressOf(key: string): string | undefined;
  /** For tests. */
  shrink?: (file: File) => Promise<File>;
  draw?: (url: string) => Promise<DrawCoverResult>;
}

export interface CoverWork {
  readonly step: CoverStep | null;
  readonly trouble: CoverTrouble | null;
  /** The picture just picked, from this device, until the kept one is there. */
  readonly picked: string | null;
  /** It was drawn while this portal was open, so it may arrive. */
  readonly fresh: boolean;
  choose(file: File): Promise<void>;
  /** Draw the cover that is there. */
  draw(): Promise<void>;
  /** The old page's first picture becomes the cover. */
  takeFirst(): Promise<void>;
  takeOff(): void;
  dispose(): void;
}

export function createCover(options: CoverOptions): CoverWork {
  const { desk, server, draws, onaddress, addressOf } = options;
  const shrink = options.shrink ?? shrinkPhoto;
  const toDrawings = options.draw ?? drawCover;

  let step = $state<CoverStep | null>(null);
  let trouble = $state.raw<CoverTrouble | null>(null);
  let picked = $state<string | null>(null);
  let fresh = $state(false);
  /** Each new choice, and taking it off, ends what was on its way before. */
  let turn = 0;

  function letGo(): void {
    if (picked) URL.revokeObjectURL(picked);
    picked = null;
  }
  function begin(): number {
    turn += 1;
    trouble = null;
    fresh = false;
    return turn;
  }
  function end(mine: number, why?: CoverTrouble): void {
    if (mine !== turn) return;
    step = null;
    if (why) trouble = why;
  }

  async function drawIt(
    mine: number,
    key: string,
    from: string
  ): Promise<void> {
    step = 'drawing';
    const drawn = await toDrawings(from);
    if (mine !== turn) return;
    if (drawn.ok === false) return end(mine, { why: drawn.why });
    step = 'keeping';
    const kept = await server
      .keepDrawings({ key, inks: INKS_NAME, ...drawn.drawings })
      .catch(() => ({ ok: false as const, message: undefined }));
    if (kept.ok === false)
      return end(mine, { why: 'unkept', message: kept.message });
    // By its key: an undo may have brought another cover back meanwhile, and
    // this one can still come back with a redo.
    desk.learn((doc) => {
      if (doc.cover?.key === key) doc.cover.drawn = kept.drawn;
    });
    if (mine === turn) fresh = true;
    end(mine);
  }

  return {
    get step() {
      return step;
    },
    get trouble() {
      return trouble;
    },
    get picked() {
      return picked;
    },
    get fresh() {
      return fresh;
    },
    async choose(file) {
      const mine = begin();
      letGo();
      step = 'sending';
      const small = await shrink(file);
      if (mine !== turn) return;
      picked = URL.createObjectURL(small);
      const kept = await server
        .keepPicture(small, 'cover')
        .catch(() => ({ ok: false as const, message: undefined }));
      if (mine !== turn) return;
      if (kept.ok === false) {
        letGo();
        return end(mine, { why: 'unsent', message: kept.message });
      }
      const { address, ...picture } = kept.picture;
      onaddress(picture.key, address);
      desk.edit((doc) => {
        doc.cover = { ...picture, drawn: null };
      });
      if (draws) await drawIt(mine, picture.key, picked ?? address);
      else end(mine);
    },
    async draw() {
      const { cover } = desk.doc;
      const address = cover && addressOf(cover.key);
      if (!draws || !cover || !address || step) return;
      const mine = begin();
      await drawIt(mine, cover.key, getThumbnailUrl(address, 'xl') ?? address);
    },
    async takeFirst() {
      const { firstPicture: picture } = desk.doc;
      if (!picture) return;
      const mine = begin();
      step = null;
      letGo();
      desk.edit((doc) => {
        doc.cover = { ...picture, drawn: null };
        doc.firstPicture = null;
      });
      const address = addressOf(picture.key);
      if (draws && address)
        await drawIt(
          mine,
          picture.key,
          getThumbnailUrl(address, 'xl') ?? address
        );
    },
    takeOff() {
      begin();
      step = null;
      letGo();
      desk.edit((doc) => {
        doc.cover = null;
      });
    },
    dispose() {
      turn += 1;
      letGo();
    },
  };
}
