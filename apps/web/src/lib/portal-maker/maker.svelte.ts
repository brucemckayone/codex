/**
 * One portal being worked on: all that stays while its creator goes from step
 * to step. The draft (`desk.svelte.ts`), what is known beside it, its cover on
 * its way, the page as visitors would have it, and what it still wants.
 *
 * It asks nothing of the server itself. Every request is handed in
 * (`MakerServer`), so it can be tried, and tested, with none.
 */
import type {
  OpenPortal,
  PortalChangedElsewhere,
  PortalDoc,
  PortalDraftSaved,
  PortalFee,
  PortalInside,
  PortalMembership,
  PortalNeed,
  PortalState,
} from '@codex/shared-types';
import { coverEngravingAt, portalNeeds } from '@codex/validation/pure';
import { mayChooseLook } from '$lib/look/look';
import { blankPortal, pageOf } from './blank';
import { changesOf } from './changes';
import {
  type CoverWork,
  createCover,
  type Kept,
  type PictureServer,
} from './cover.svelte';
import { createDesk, type Desk, keepInBrowser } from './desk.svelte';
import type { PagePart, ShownPortal } from './page-talk';
import {
  createPeopleRead,
  type PeopleRead,
  type PeopleServer,
} from './people.svelte';
import { insideOf } from './people-words';
import { createPieces, type PieceServer, type Pieces } from './pieces.svelte';
import type { MakerStep } from './row-words';
import {
  createStagePictures,
  type StagePictures,
} from './stage-pictures.svelte';
import { salesInputOf, worldOf } from './visitor';

export interface MakerServer extends PictureServer, PieceServer, PeopleServer {
  save(draft: {
    rev: number;
    doc: PortalDoc;
    changes: number;
  }): Promise<
    | ({ ok: true } & PortalDraftSaved)
    | { ok: false; stale: PortalChangedElsewhere }
    | { ok: false; message?: string }
  >;
  /** The portal as it is on the server now. */
  read(): Promise<OpenPortal | null>;
  changeAddress(slug: string): Promise<Kept<{ slug: string }>>;
}

export type MakerOrg = { id: string; name: string } & NonNullable<
  Parameters<typeof pageOf>[1]
>;

export interface Maker {
  readonly id: string;
  readonly desk: Desk<PortalDoc>;
  readonly cover: CoverWork;
  readonly pieces: Pieces;
  readonly stagePictures: StagePictures;
  findPieces: PieceServer['findPieces'];
  /** A kept picture's address. */
  addressOf(picture: { key: string } | null): string | null;
  readonly state: PortalState;
  /** Its address answers a visitor. */
  readonly pageUp: boolean;
  readonly slug: string;
  /** Shown on the space's landing page. */
  readonly onFront: boolean;
  /** People who can open it now. */
  readonly inside: number;
  /** The same people, by how they got in. */
  readonly people: PortalInside;
  /** How far they have come, read when it is looked at. */
  readonly peopleRead: PeopleRead;
  /** As visitors have it; null when it was never published. */
  readonly live: PortalDoc | null;
  /** The space's memberships, those not sold any more too. */
  readonly memberships: readonly PortalMembership[];
  /** What the platform keeps of a sale; null while that isn't known. */
  readonly fee: PortalFee | null;
  readonly org: MakerOrg;
  /** This space's pages show a cover as two drawings. */
  readonly draws: boolean;
  /** The kept cover's address, and its drawings. */
  readonly coverAddress: string | null;
  readonly drawn: { paper: string; dark: string } | null;
  readonly shown: ShownPortal;
  /** Another version of the draft, as the page would have it. */
  draw(doc: PortalDoc): ShownPortal;
  /** As visitors have it now; the draft while it was never published. */
  readonly shownLive: ShownPortal;
  readonly changes: number;
  readonly needs: readonly PortalNeed[];
  /** The steps where something is missing. */
  readonly wants: readonly MakerStep[];
  changeAddress(slug: string): Promise<Kept<{ slug: string }>>;
  /** After "changed somewhere else": read that version, and take it. */
  takeTheirs(): Promise<boolean>;
  /** Make the version that was put aside the draft again. One undo undoes it. */
  bringBack(): void;
  dispose(): void;
}

/** Where what is missing is put right. */
function stepOf(need: PortalNeed, film: string | null): MakerStep {
  if (need === 'name') return 'about';
  if (need === 'practice') return 'path';
  if (need.startsWith('gone:'))
    return need === `gone:${film}` ? 'about' : 'path';
  return need.startsWith('page:') ? 'page' : 'price';
}

/** Where a part of the page is written. */
export function stepOfPart(part: PagePart): MakerStep {
  if (part === 'title' || part === 'start') return 'about';
  if (part.startsWith('stage-')) return 'path';
  return part === 'price' ? 'price' : 'page';
}

export function createMaker(
  open: OpenPortal,
  org: MakerOrg,
  server: MakerServer
): Maker {
  let known = $state.raw(open);
  let slug = $state(open.slug);
  let pictures = $state.raw(open.pictures);
  const draws = mayChooseLook(org.slug);
  const page = (doc: PortalDoc) => pageOf(doc, org);

  const desk = createDesk<PortalDoc>({
    doc: open.draft ?? open.live ?? blankPortal(),
    rev: open.rev,
    keep: keepInBrowser(open.id),
    async send(rev, doc) {
      const answer = await server.save({
        rev,
        doc,
        changes: changesOf(known.live, doc, page).length,
      });
      return answer.ok ? { ok: true, rev: answer.rev } : answer;
    },
  });

  const onaddress = (key: string, address: string) => {
    pictures = { ...pictures, [key]: address };
  };
  const cover = createCover({
    desk,
    server,
    draws,
    onaddress,
    addressOf: (key) => pictures[key],
  });
  const stagePictures = createStagePictures({ desk, server, onaddress });
  const pieces = createPieces({ desk, server, known: open.pieces });
  const addressOf = (picture: { key: string } | null) =>
    picture ? (pictures[picture.key] ?? null) : null;

  const coverAddress = $derived(addressOf(desk.doc.cover));
  const show = (doc: PortalDoc): ShownPortal => {
    const uses = page(doc);
    const around = {
      ...known,
      pictures,
      pieces: pieces.named,
      orgId: org.id,
      orgName: org.name,
    };
    return {
      input: salesInputOf(doc, around, { page: uses }),
      page: uses,
      world: worldOf(doc, uses),
      guidePicture: addressOf(doc.guide.picture),
      asks: null,
    };
  };
  // Plain, all of it: it goes to another window in a message.
  const shown = $derived(show($state.snapshot(desk.doc) as PortalDoc));
  const shownLive = $derived(known.live ? show(known.live) : shown);
  const changes = $derived(changesOf(known.live, desk.doc, page).length);
  const needs = $derived.by(() => {
    const { film } = desk.doc;
    const named = Object.entries(pieces.named);
    const there = new Set(named.flatMap(([id, p]) => (p.gone ? [] : [id])));
    // One chosen just now isn't among those that came with the portal.
    if (film && !known.films[film]?.gone) there.add(film);
    return portalNeeds(desk.doc, {
      there,
      open: new Set(named.flatMap(([id, p]) => (p.published ? [id] : []))),
      memberships: new Set(
        known.memberships.flatMap(({ id, hidden }) => (hidden ? [] : [id]))
      ),
      payoutsReady: known.payoutsReady,
      pageLacks: [],
    });
  });

  return {
    id: open.id,
    desk,
    cover,
    pieces,
    stagePictures,
    findPieces: (query) => server.findPieces(query),
    peopleRead: createPeopleRead(server),
    addressOf,
    org,
    draws,
    get state() {
      return known.state;
    },
    get pageUp() {
      return known.pageUp;
    },
    get slug() {
      return slug;
    },
    get people() {
      return known.inside;
    },
    get live() {
      return known.live;
    },
    get memberships() {
      return known.memberships;
    },
    get fee() {
      return known.fee ?? null;
    },
    get onFront() {
      return known.onFront;
    },
    get inside() {
      return insideOf(known.inside);
    },
    get coverAddress() {
      return coverAddress;
    },
    get drawn() {
      return coverEngravingAt(coverAddress, desk.doc.cover?.drawn);
    },
    get shown() {
      return shown;
    },
    draw: show,
    get shownLive() {
      return shownLive;
    },
    get changes() {
      return changes;
    },
    get needs() {
      return needs;
    },
    get wants() {
      return [...new Set(needs.map((need) => stepOf(need, desk.doc.film)))];
    },
    async changeAddress(next) {
      const answer = await server.changeAddress(next);
      if (answer.ok) slug = answer.slug;
      return answer;
    },
    async takeTheirs() {
      const theirs = await server.read().catch(() => null);
      const doc = theirs && (theirs.draft ?? theirs.live);
      if (!theirs || !doc) return false;
      known = theirs;
      slug = theirs.slug;
      // The version that was put aside may still name a picture kept here.
      pictures = { ...pictures, ...theirs.pictures };
      pieces.learn(theirs.pieces);
      desk.takeTheirs({ rev: theirs.rev, doc });
      return true;
    },
    bringBack() {
      const mine = desk.leftBehind;
      if (!mine) return;
      desk.edit((doc) => {
        Object.assign(doc, structuredClone(mine));
      });
      desk.letGo();
    },
    dispose() {
      cover.dispose();
      desk.dispose();
    },
  };
}
