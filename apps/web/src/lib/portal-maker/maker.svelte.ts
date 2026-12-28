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
import { type Known, type SaidChange, sayChange } from './change-words';
import { changesOf, type PortalChange } from './changes';
import { type Check, missingOf, worthALook } from './checks';
import {
  type CoverWork,
  createCover,
  type Kept,
  type PictureServer,
} from './cover.svelte';
import { createDesk, type Desk, keepInBrowser } from './desk.svelte';
import { type FirstTime, firstTimeOf, lineBeside } from './old-page-words';
import type { PagePart, ShownPortal } from './page-talk';
import {
  createPeopleRead,
  type PeopleRead,
  type PeopleServer,
} from './people.svelte';
import { insideOf } from './people-words';
import { createPieces, type PieceServer, type Pieces } from './pieces.svelte';
import type { Plan } from './plan-words';
import {
  createPublish,
  type PublishServer,
  type PublishWork,
} from './publish-work.svelte';
import { putBack } from './put-back';
import type { MakerStep } from './row-words';
import {
  createStagePictures,
  type StagePictures,
} from './stage-pictures.svelte';
import { salesInputOf, TODAY, worldOf } from './visitor';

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
  /** What is done to it as a whole. */
  whole: PublishServer;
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
  /** Each of them, said. */
  readonly changeList: readonly (PortalChange & SaidChange)[];
  /** Undo one of them, as visitors have it. */
  putBack(change: PortalChange): void;
  /** A membership that opens it now wouldn't any more: somebody loses it. */
  readonly takesAway: boolean;
  /**
   * How many pay for it by the month or the year. Not only those inside: one
   * whose payment is late pays, and may not be able to go in.
   */
  readonly paying: number;
  /** What it is and was sold for by the month and the year, and who pays that. */
  readonly plan: Plan;
  readonly needs: readonly PortalNeed[];
  /** What is missing, said. */
  readonly missing: readonly Check[];
  /** The same of what the server says is missing. */
  said(needs: readonly PortalNeed[]): Check[];
  /** What is only worth a look before a publish. */
  readonly look: readonly Check[];
  /** What goes with its first publish from here; null when it had one. */
  readonly firstTime: FirstTime | null;
  /** Published, taken off sale, deleted. */
  readonly whole: PublishWork;
  /** The steps where something is missing. */
  readonly wants: readonly MakerStep[];
  changeAddress(slug: string): Promise<Kept<{ slug: string }>>;
  /** After "changed somewhere else": read that version, and take it. */
  takeTheirs(): Promise<boolean>;
  /** The other way: go on with this one, over that. */
  keepMine(): Promise<void>;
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
  if (need.startsWith('left:')) return 'path';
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
      if (answer.ok === false) return answer;
      // '' is a mark as well: of a portal nobody ever filled.
      if (answer.liveRev !== undefined) learn({ liveRev: answer.liveRev });
      return { ok: true, rev: answer.rev };
    },
    async read() {
      const there = await server.read();
      return there?.draft ? { rev: there.rev, doc: there.draft } : null;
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
  const changed = $derived(changesOf(known.live, desk.doc, page));
  const changes = $derived(changed.length);
  const plan = $derived<Plan>({
    now: known.live?.price ?? { monthly: null, yearly: null },
    last: known.lastPlan,
    payers: known.payers,
    ready: known.plansReady,
  });
  const needs = $derived.by(() => {
    const { film } = desk.doc;
    const named = Object.entries(pieces.named);
    const there = new Set(named.flatMap(([id, p]) => (p.gone ? [] : [id])));
    // One chosen just now isn't among those that came with the portal.
    if (film && !known.films[film]?.gone) there.add(film);
    return portalNeeds(desk.doc, {
      there,
      open: new Set(named.flatMap(([id, p]) => (p.published ? [id] : []))),
      left: new Set(named.flatMap(([id, p]) => (p.left ? [id] : []))),
      memberships: new Set(
        known.memberships.flatMap(({ id, hidden }) => (hidden ? [] : [id]))
      ),
      makerIsHere: known.makerIsHere,
      payoutsReady: known.payoutsReady,
      spacePayoutsReady: known.spacePayoutsReady,
      plan,
      pageLacks: [],
    });
  });

  const paying = $derived(known.payers.monthly + known.payers.yearly);
  const around = $derived<
    Known & Pick<OpenPortal, 'payoutsOf' | 'spacePayoutsOf'> & { plan: Plan }
  >({
    pieces: pieces.named,
    films: known.films,
    memberships: known.memberships,
    inside: known.inside,
    payers: known.payers,
    page,
    plan,
    payoutsOf: known.payoutsOf,
    spacePayoutsOf: known.spacePayoutsOf,
  });
  const changeList = $derived.by(() => {
    const { live } = known;
    const doc = $state.snapshot(desk.doc) as PortalDoc;
    return live
      ? changed.map((one) => ({ ...one, ...sayChange(one, live, doc, around) }))
      : [];
  });

  /** What an answer tells of the portal as it is now. */
  function learn(portal: Partial<OpenPortal>): void {
    known = { ...known, ...portal };
    if (portal.slug) slug = portal.slug;
    // The draft may still name a picture that was kept here since.
    if (portal.pictures) pictures = { ...pictures, ...portal.pictures };
    if (portal.pieces) pieces.learn(portal.pieces);
  }
  const whole = createPublish({
    desk,
    server: server.whole,
    state: () => known.state,
    liveRev: () => known.liveRev,
    changes: () => changes,
    learn,
    /*
     * The page it was shown on, when none was chosen. Left open, a portal that
     * nobody touches would change on the day the standard page does. Today's
     * page is no choice, and is written nowhere.
     */
    writeDown() {
      const shows = page(desk.doc);
      if (desk.doc.page || shows === TODAY) return;
      desk.learn((doc) => {
        doc.page ||= shows;
      });
    },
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
    get changeList() {
      return changeList;
    },
    putBack(change) {
      const { live } = known;
      if (live) desk.edit((doc) => putBack(doc, live, change, page));
    },
    get takesAway() {
      const now = desk.doc.price.memberships;
      return !!known.live?.price.memberships.some((id) => !now.includes(id));
    },
    get paying() {
      return paying;
    },
    get plan() {
      return plan;
    },
    get needs() {
      return needs;
    },
    get missing() {
      return needs.map((need) => missingOf(need, desk.doc, around));
    },
    said: (all) => all.map((need) => missingOf(need, desk.doc, around)),
    get look() {
      return worthALook(desk.doc, around, shown.page === TODAY);
    },
    get firstTime() {
      const { from, live, oldParts, oldLine } = known;
      if (from !== 'oldPage' || !live) return null;
      return {
        ...firstTimeOf(live, oldParts, page(live) === TODAY),
        // As it will be: they may have written another since.
        line: lineBeside(oldLine, desk.doc.line),
      };
    },
    whole,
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
      learn(theirs);
      desk.takeTheirs({ rev: theirs.rev, doc });
      return true;
    },
    async keepMine() {
      // They may have published it: what waits here is told from what visitors
      // have by now. Not read, a publish is refused once, and tells it then.
      const theirs = await server.read().catch(() => null);
      if (theirs) learn(theirs);
      desk.keepMine();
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
