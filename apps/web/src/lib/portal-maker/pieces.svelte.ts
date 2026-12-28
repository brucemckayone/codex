/**
 * The pieces a portal is made of, as far as its maker knows them: what each is
 * called, how long it is, and whether people can open it. And those on their
 * way up from this device.
 *
 * IT BELONGS TO THE PORTAL and not to the path's step: a creator sets the price
 * while a film is on its way. The document names a piece by its id, so a file
 * is only in the document once the server has a piece for it. Until then it is
 * shown in its stage from here.
 */
import type {
  PortalDoc,
  PortalPiece,
  PortalPieceNamed,
} from '@codex/shared-types';
import type { Kept } from './cover.svelte';
import type { Desk } from './desk.svelte';
import { placePiece, stageAt } from './path';

/** 24 at a time (`portalPiecesQuerySchema`). */
export interface PieceQuery {
  q: string;
  kind: PortalPiece['kind'] | null;
  /** Only those in no portal yet. */
  unused: boolean;
  page: number;
}

/**
 * What is told of a file on its way. After `ready`, no more. One that stopped
 * can be tried again from the studio's list of uploads, and is heard of again.
 */
export interface UploadHearing {
  /** The server has a piece for it, so the document can name it. */
  made(piece: PortalPiece): void;
  sent(percent: number): void;
  /** All of it arrived, and it is being made to play. */
  settling(): void;
  /** It plays. It is published by itself then, unless something else forbids it. */
  ready(piece: {
    minutes: number | null;
    picture: string | null;
    published: boolean;
  }): void;
  stopped(message?: string): void;
}

export interface PieceServer {
  findPieces(
    query: PieceQuery
  ): Promise<Kept<{ pieces: PortalPiece[]; total: number }>>;
  /**
   * Publish a piece FOR PORTALS: one with no gate of its own is opened only by
   * portals from then on. Without that it would be free to everybody from this
   * press until the portal itself is published.
   */
  publishPiece(id: string): Promise<Kept<object>>;
  /**
   * Send a file up and make a piece of it that only portals open, published
   * by itself once it can be played.
   */
  uploadPiece(file: File, title: string, hear: UploadHearing): void;
}

/** A file on its way into a stage. */
export interface Coming {
  readonly key: string;
  readonly stage: string;
  readonly title: string;
  readonly kind: 'video' | 'audio';
  /** The piece, once there is one. */
  content: string | null;
  step: 'sending' | 'settling' | 'stopped';
  percent: number;
  message?: string;
}

export interface PiecesOptions {
  desk: Pick<Desk<PortalDoc>, 'doc' | 'edit'>;
  server: PieceServer;
  known: Record<string, PortalPieceNamed>;
}

/** Free and published, it is in the library, and a portal closes it. */
export const namedOf = (piece: PortalPiece): PortalPieceNamed => ({
  title: piece.title,
  kind: piece.kind,
  minutes: piece.minutes,
  picture: piece.picture,
  published: piece.published,
  leavesLibrary: piece.free && piece.published,
  portalsOnly: piece.portalsOnly,
  gone: false,
  // They can't be chosen: the server leaves them out.
  left: false,
});

const titleOfFile = (file: File) =>
  file.name
    .replace(/\.[^/.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .trim() || file.name;

export type Pieces = ReturnType<typeof createPieces>;

export function createPieces({ desk, server, known }: PiecesOptions) {
  let named = $state.raw(known);
  let comings = $state<Coming[]>([]);
  /** Being published, and those that could not be, with the server's reason. */
  let publishing = $state.raw<readonly string[]>([]);
  let troubles = $state.raw<Readonly<Record<string, string | null>>>({});

  const tell = (id: string, fact: Partial<PortalPieceNamed>) => {
    const piece = named[id];
    if (piece) named = { ...named, [id]: { ...piece, ...fact } };
  };
  const letGo = (key: string) => {
    comings = comings.filter((coming) => coming.key !== key);
  };

  return {
    get named() {
      return named;
    },
    /** Those that no piece stands for yet, by the stage they go into. */
    waitingIn: (stage: string) =>
      comings.filter((c) => c.stage === stage && !c.content),
    comingOf: (content: string) => comings.find((c) => c.content === content),
    isPublishing: (id: string) => publishing.includes(id),
    /** Null when it was refused without a reason, undefined when it wasn't. */
    troubleOf: (id: string) => troubles[id],

    /** One that was found in the chooser. What is known already is newer. */
    meet(piece: PortalPiece): void {
      if (!named[piece.id]) named = { ...named, [piece.id]: namedOf(piece) };
    },
    /** Read again, or read for the first time. */
    learn(pieces: Record<string, PortalPieceNamed>): void {
      named = { ...named, ...pieces };
    },

    async publish(id: string): Promise<boolean> {
      if (publishing.includes(id)) return false;
      publishing = [...publishing, id];
      const { [id]: _, ...others } = troubles;
      troubles = others;
      const answer = await server
        .publishPiece(id)
        .catch(() => ({ ok: false as const, message: undefined }));
      publishing = publishing.filter((other) => other !== id);
      if (answer.ok === false) {
        troubles = { ...troubles, [id]: answer.message ?? null };
        return false;
      }
      tell(id, { published: true });
      return true;
    },

    upload(
      file: File,
      stage: string,
      onready?: (title: string) => void
    ): string {
      const key = crypto.randomUUID();
      const title = titleOfFile(file);
      comings.push({
        key,
        stage,
        title,
        kind: file.type.startsWith('audio') ? 'audio' : 'video',
        content: null,
        step: 'sending',
        percent: 0,
      });
      const coming = () => comings.find((c) => c.key === key);
      server.uploadPiece(file, title, {
        made(piece) {
          const mine = coming();
          // Let go of meanwhile, or its stage was taken out: the piece is in
          // their content, and not in this portal.
          if (!mine) return;
          if (stageAt(desk.doc, stage) < 0) return letGo(key);
          named = { ...named, [piece.id]: namedOf(piece) };
          desk.edit((doc) => placePiece(doc, piece.id, stage));
          mine.content = piece.id;
        },
        sent(percent) {
          const mine = coming();
          if (!mine) return;
          mine.step = 'sending';
          mine.percent = Math.round(percent);
        },
        settling() {
          const mine = coming();
          if (mine) mine.step = 'settling';
        },
        ready(fact) {
          const content = coming()?.content;
          if (content) tell(content, fact);
          letGo(key);
          onready?.(title);
        },
        stopped(message) {
          const mine = coming();
          if (!mine) return;
          mine.step = 'stopped';
          mine.message = message;
        },
      });
      return key;
    },
    letGo,
  };
}
