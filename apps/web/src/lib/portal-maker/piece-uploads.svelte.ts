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

    let content: string | null = null;
    let media: string | null = null;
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

    async function make(of: string, kind: 'video' | 'audio'): Promise<void> {
      try {
        if (content) await deps.attach(content, of);
        else {
          const id = await deps.draft({ title, kind, media: of });
          await deps.close(id);
          content = id;
          const piece: PortalPiece = {
            id,
            title,
            kind,
            minutes: null,
            picture: null,
            published: false,
            free: false,
            inPortals: [],
          };
          hear.made(piece);
        }
      } catch (error) {
        if (of === media) hear.stopped(deps.reason(error));
        return;
      }
      const id = content;
      // Refused, it stays a draft, and its row offers to publish it by hand.
      await deps.publishWhenReady(id).catch(() => undefined);
      if (of !== media) return;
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
        unwatch();
        end();
        hear.stopped();
        return;
      }
      if (row.id && row.id !== media && kind) {
        unwatch();
        media = row.id;
        void make(row.id, kind);
      }
      arrived = row.status === 'completing' || row.status === 'done';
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
