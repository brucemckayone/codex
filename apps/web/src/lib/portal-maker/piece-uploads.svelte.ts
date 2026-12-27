/**
 * A file, sent up into a portal: from the studio's upload queue to a piece that
 * people in portals can open.
 *
 * CLOSED BEFORE IT IS PUBLISHED. A new piece is free to everybody until it is
 * told otherwise, and one that is published goes live by itself once it plays,
 * which may be days before its portal does. So it is told first that only
 * portals open it, and when that could not be said it is not published: what is
 * left then is a draft that nobody sees.
 *
 * The bytes are the queue's, with its two at a time, its Cancel and its Try
 * again. This only follows one row of it, and it goes on while the creator is
 * somewhere else in the studio.
 */
import type { PortalPiece } from '@codex/shared-types';
import { untrack } from 'svelte';
import type { UploadQueue } from '$lib/client/upload-queue.svelte';
import type { UploadHearing } from './pieces.svelte';

export interface UploadDeps {
  queue: Pick<UploadQueue, 'add' | 'items'>;
  /** Make a piece of the media, a draft. */
  draft(from: {
    title: string;
    kind: 'video' | 'audio';
    media: string;
  }): Promise<string>;
  /** Only portals open it, from now on. */
  close(content: string): Promise<unknown>;
  /** The file was sent again, as other media. */
  attach(content: string, media: string): Promise<unknown>;
  /** Publish it now, or by itself once its media plays. */
  publishWhenReady(content: string): Promise<unknown>;
  /** Take away the draft this upload made: a soft delete. */
  discard(content: string): Promise<unknown>;
  /** Called once, when the media plays or never will. Gives the way to stop. */
  watch(media: string, settled: (plays: boolean) => void): () => void;
  /** As it stands on the server. */
  read(
    content: string,
    media: string
  ): Promise<{
    minutes: number | null;
    picture: string | null;
    published: boolean;
  }>;
  /** The server's own words for a refusal, when they are for a creator. */
  reason(error: unknown): string | undefined;
  /** For one that never will play. */
  unplayable: string;
  /** For one that no piece could be made of, when the server gives no reason. */
  unmade: string;
  wait?: (ms: number) => Promise<void>;
}

/** It goes live a moment after its media is ready: asked for this often, and no more. */
const LOOKS_MS = [0, 1500, 4000];

export function createUploader(deps: UploadDeps) {
  const wait =
    deps.wait ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));

  return function upload(file: File, title: string, hear: UploadHearing): void {
    const [key] = deps.queue.add([file]);
    // The queue says why itself, in the studio's list of uploads.
    if (!key) {
      hear.stopped();
      return;
    }

    /** The media it is sent as now. Tried again, it is sent as another. */
    let media: string | null = null;
    /** The piece, from its first moment as a draft, and what is true of it. */
    let content: string | null = null;
    let holds: string | null = null;
    let closed = false;
    let told = false;
    let asked: string | null = null;

    let bringing = false;
    /** The media that no piece could be made of. */
    let failed: string | null = null;
    let cancelled = false;
    let arrived = false;
    let unwatch = () => {};

    async function look(id: string, of: string): Promise<void> {
      for (const ms of LOOKS_MS) {
        await wait(ms);
        const now = await deps.read(id, of).catch(() => null);
        if (now?.published) return hear.ready(now);
        if (now && ms === LOOKS_MS.at(-1)) return hear.ready(now);
      }
      hear.stopped();
    }

    /**
     * One step towards a piece that holds this media, is closed, is in its
     * stage and is asked to be published; false when there is none left.
     */
    async function step(of: string, kind: 'video' | 'audio'): Promise<boolean> {
      if (!content) {
        content = await deps.draft({ title, kind, media: of });
        holds = of;
      } else if (holds !== of) {
        await deps.attach(content, of);
        holds = of;
      } else if (!closed) {
        await deps.close(content);
        closed = true;
      } else if (!told) {
        told = true;
        hear.made({
          id: content,
          title,
          kind,
          minutes: null,
          picture: null,
          published: false,
          free: false,
          // It was closed above, before anybody could see it.
          portalsOnly: true,
          inPortals: [],
        } satisfies PortalPiece);
      } else if (asked !== of) {
        // Refused, it stays a draft, and its row offers to publish it by hand.
        await deps.publishWhenReady(content).catch(() => undefined);
        asked = of;
      } else return false;
      return true;
    }

    /**
     * ONE RUN, however often it is tried again, and it looks at how things
     * stand before each step: the file may have been cancelled, or sent as
     * other media, while the server was answering.
     */
    async function bring(kind: 'video' | 'audio'): Promise<void> {
      if (bringing) return;
      bringing = true;
      while (!cancelled && media && failed !== media) {
        const of = media;
        try {
          const went = await step(of, kind);
          if (went || cancelled || of !== media) continue;
        } catch (error) {
          // Of media that was given up meanwhile, nothing needs to be said.
          if (cancelled || of !== media) continue;
          failed = of;
          hear.stopped(deps.reason(error) ?? deps.unmade);
          break;
        }
        watch(of);
        break;
      }
      bringing = false;
      tidy();
    }

    /**
     * A file that was called off leaves nothing behind: not even the empty
     * draft made for it. Only a draft this run made, and only while it is in no
     * stage and was never asked to be published. One that failed by itself
     * stays, for it is used when it is tried again. If it can't be taken away,
     * only its creator sees it, and nothing is said.
     */
    function tidy(): void {
      if (!cancelled || bringing || !content || told || asked) return;
      deps.discard(content).catch(() => undefined);
    }

    function watch(of: string): void {
      const id = content;
      unwatch = deps.watch(of, (plays) => {
        unwatch();
        end();
        if (plays) void look(id, of);
        else hear.stopped(deps.unplayable);
      });
    }

    function heard(
      row: { id: string | null; status: string; percent: number } | null,
      kind: 'video' | 'audio' | undefined
    ): void {
      if (!row) {
        // Taken off the list when it had arrived is only tidying up.
        if (arrived) return;
        cancelled = true;
        unwatch();
        end();
        hear.stopped();
        tidy();
        return;
      }
      if (row.id && row.id !== media && kind) {
        unwatch();
        media = row.id;
        void bring(kind);
      }
      arrived = row.status === 'completing' || row.status === 'done';
      // The bytes go on, but nothing will come of them: that was said already.
      if (failed && failed === media) return;
      if (row.status === 'error') hear.stopped();
      else if (arrived) hear.settling();
      else if (row.status === 'uploading') hear.sent(row.percent);
    }

    // It outlives the page it was started on, so no component owns it.
    const end = $effect.root(() => {
      $effect(() => {
        const row = deps.queue.items.find((item) => item.key === key);
        const now = row
          ? { id: row.id, status: row.status, percent: row.progress }
          : null;
        const kind = row?.mediaType;
        untrack(() => heard(now, kind));
      });
    });
  };
}
