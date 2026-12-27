<!--
  @component Maker

  One portal and the step it is open at: the frame, the step's own work, and the
  page visitors see beside it. It stays while the steps change, so the draft,
  what is being saved and the page's own place all stay too.

  Pressing something on the page goes to where it is written.

  @prop maker     The portal being worked on (`maker.svelte.ts`)
  @prop step      The step that is open
  @prop acts      What the More menu does with the portal as a whole
  @prop children  A step that has no work of its own here yet
-->
<script lang="ts">
  import { type Snippet, tick, untrack } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { toast } from '$lib/components/ui/Toast/toast-store';
  import { type Maker, stepOfPart } from '$lib/portal-maker/maker.svelte';
  import { cardOf } from '$lib/portal-maker/page-cards';
  import { placeAt, placesOf } from '$lib/portal-maker/page-list';
  import { asking, partOfWord, wordsOn, writeWord } from '$lib/portal-maker/page-writing';
  import type { Check } from '$lib/portal-maker/checks';
  import type { PagePart } from '$lib/portal-maker/page-talk';
  import { stageAt } from '$lib/portal-maker/path';
  import {
    deleteHref,
    type MakerStep,
    portalHref,
    saleHref,
  } from '$lib/portal-maker/row-words';
  import { troubleWords } from '$lib/portal-maker/trouble-words';
  import * as m from '$paraglide/messages';
  import WhatItIs from './about/WhatItIs.svelte';
  import MakerFrame from './MakerFrame.svelte';
  import PageBeside from './PageBeside.svelte';
  import ThePage from './page/ThePage.svelte';
  import ThePath from './path/ThePath.svelte';
  import ThePeople from './people/ThePeople.svelte';
  import ThePrice from './price/ThePrice.svelte';
  import ThePublish from './publish/ThePublish.svelte';

  interface Props {
    maker: Maker;
    step: MakerStep;
    acts: {
      oncopy: () => void;
      onsale: (on: boolean) => void;
      onfront: (on: boolean) => void;
      ondelete: () => void;
    };
    children?: Snippet;
  }
  const { maker, step, acts, children }: Props = $props();

  let visitors: ReturnType<typeof PageBeside> | undefined = $state();
  let about: ReturnType<typeof WhatItIs> | undefined = $state();
  let path: ReturnType<typeof ThePath> | undefined = $state();
  let thePage: ReturnType<typeof ThePage> | undefined = $state();

  const link = $derived(`${page.url.origin}/journeys/${maker.slug}`);

  /** Where the page stands when a step is opened. The page's own step leaves it be. */
  const PLACE: Partial<Record<MakerStep, PagePart>> = {
    about: 'start',
    path: 'stage-1',
    price: 'price',
    publish: 'start',
    people: 'start',
  };
  $effect(() => {
    const place = PLACE[step];
    if (place) untrack(() => goTo(place));
  });
  // On its own step the page is the work, and as large as it can be. A phone
  // shows it at its own width.
  const wide = new MediaQuery('(min-width: 64rem)');
  $effect(() => {
    const size = step === 'page' && wide.current ? 'desktop' : 'phone';
    untrack(() => visitors?.sized(size));
  });

  /**
   * Of the people, everything is said of the portal as visitors have it. A
   * stage there may stand elsewhere in the draft by now, or not at all.
   */
  const isLive = $derived(step === 'people');

  /** The part of the page that is in view, as the page says. */
  let at = $state<PagePart>('start');
  const places = $derived.by(() => {
    const doc = (isLive && maker.live) || maker.desk.doc;
    const { page: uses } = isLive ? maker.shownLive : maker.shown;
    return placesOf(doc, cardOf(uses));
  });
  const place = $derived(placeAt(places, at));
  /**
   * Where the page was asked to go. What it passes on its way there is not what
   * somebody looks at. And a short part may end up with the page's own end in
   * view, which nobody writes: then the one asked for is the one.
   */
  let asked: { id: string; until: number } | null = null;
  const GOING_MS = 3000;
  function goTo(part: PagePart): void {
    visitors?.go(part);
    const to = placeAt(places, part);
    // Where it is already, it has nothing to say on arriving.
    if (!to || to.id === place?.id) return;
    at = part;
    asked = { id: to.id, until: performance.now() + GOING_MS };
  }
  /** A page has parts that are nobody's to write, such as its end. */
  function came(part: PagePart): void {
    const to = placeAt(places, part);
    if (!to || (asked && asked.id !== to.id && performance.now() < asked.until)) return;
    asked = null;
    at = part;
  }
  function toStage(id: string | undefined): void {
    const at = id ? stageAt(maker.desk.doc, id) : -1;
    if (at >= 0) void pressed(`stage-${at + 1}`);
  }
  // ── Writing on the page, on its own step ──
  let writing = $state<string | null>(null);
  const visitorsPage = $derived.by(() => {
    if (isLive) return maker.shownLive;
    if (step !== 'page') return maker.shown;
    const doc = $state.snapshot(maker.desk.doc) as typeof maker.desk.doc;
    const now = writing === null ? doc : asking(doc, writing);
    return {
      ...(now === doc ? maker.shown : maker.draw(now)),
      words: wordsOn(doc),
    };
  });
  function onwriting(key: string | null): void {
    writing = key;
    // Its boxes beside the page say the same. A phone has no room for them there.
    if (key !== null && wide.current) thePage?.reveal(partOfWord(key));
  }

  function onpressed(part: PagePart): void {
    const [, n] = /^stage-(\d+)$/.exec(part) ?? [];
    if (isLive && n) toStage(maker.shownLive.input.stages[Number(n) - 1]?.id);
    // On the page's own step every part of it is there, so nobody is led away.
    else if (step === 'page') void thePage?.open(part);
    else void pressed(part);
  }

  async function pressed(part: PagePart): Promise<void> {
    const to = stepOfPart(part);
    const here = to === step;
    if (!here) {
      await goto(portalHref(maker.id, to));
      await tick();
    }
    if (to === 'about' && here) about?.focus(part === 'title' ? 'title' : 'line');
    if (to === 'path') void path?.show(Number(part.slice('stage-'.length)));
    if (to === 'page') void thePage?.open(part);
  }
  // ── The portal as a whole ──
  const { whole } = $derived(maker);
  /** What it means is read there, before it is pressed. */
  const toSale = () => void goto(saleHref(maker));
  const toDelete = () => void goto(deleteHref(maker.id));
  async function onfront(on: boolean): Promise<void> {
    if (await whole?.show(on))
      toast.success(on ? m.portal_maker_front_on_done() : m.portal_maker_front_off_done());
    else if (whole?.trouble) toast.error(troubleWords(whole.trouble, maker.state));
  }
  async function toFix({ step: to, stage }: Check): Promise<void> {
    if (!to) return;
    await goto(portalHref(maker.id, to));
    await tick();
    const at = stage ? stageAt(maker.desk.doc, stage) : -1;
    if (at >= 0) void path?.show(at + 1);
  }
  async function toOldWords(): Promise<void> {
    await goto(portalHref(maker.id, 'page'));
    await tick();
    thePage?.showOldWords();
  }
  async function gone(): Promise<void> {
    toast.success(
      m.portal_maker_out_deleted({
        title: maker.desk.doc.title.trim() || m.portal_maker_out_no_name(),
      })
    );
    await goto('/studio/portals');
  }

  async function toLook(): Promise<void> {
    await goto(portalHref(maker.id, 'about'));
    await tick();
    about?.showLook();
  }

  async function copy(): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(link);
      return true;
    } catch {
      // The browser may not let a page write there. The address can be chosen.
      return false;
    }
  }
  async function copyLink(): Promise<void> {
    if (await copy()) toast.success(m.portal_maker_link_copied());
    else toast.error(m.portal_maker_link_not_copied({ link }));
  }
  async function takeTheirs(): Promise<void> {
    if (!(await maker.takeTheirs())) toast.error(m.portal_maker_stale_unread());
  }
</script>

<MakerFrame
  desk={maker.desk}
  title={maker.desk.doc.title}
  portal={{
    id: maker.id,
    slug: maker.slug,
    state: maker.state,
    pageUp: maker.pageUp,
    inside: maker.inside,
    onFront: maker.onFront,
  }}
  {step}
  changes={maker.changes}
  wants={maker.wants}
  ontheirs={() => void takeTheirs()}
  onaside={() => maker.bringBack()}
  oncopylink={() => void copyLink()}
  {...acts}
  {...whole ? { onsale: toSale, onfront, ondelete: toDelete } : {}}
>
  {#if step === 'about'}
    <WhatItIs
      bind:this={about}
      desk={maker.desk}
      cover={maker.cover}
      portal={{ slug: maker.slug, pageUp: maker.pageUp }}
      address={maker.coverAddress}
      before="{page.url.host}/journeys/"
      draws={maker.draws}
      page={maker.shown.page}
      first={maker.addressOf(maker.desk.doc.firstPicture)}
      changeAddress={maker.changeAddress}
      copyAddress={copy}
    />
  {:else if step === 'path'}
    <ThePath bind:this={path} {maker} onsee={(n) => goTo(`stage-${n}`)} />
  {:else if step === 'page'}
    <ThePage
      bind:this={thePage}
      {maker}
      at={place?.id ?? null}
      onsee={goTo}
      onshow={() => visitors?.show()}
      onwrite={(part) => void pressed(part)}
      onlook={() => void toLook()}
    />
  {:else if step === 'price'}
    <ThePrice {maker} />
  {:else if step === 'people'}
    <ThePeople
      {maker}
      onsee={toStage}
      oncopy={() => void copyLink()}
    />
  {:else if whole}
    <ThePublish
      {maker}
      {whole}
      {link}
      onfix={(check) => void toFix(check)}
      onwords={() => void toOldWords()}
      oncopy={() => void copyLink()}
      ongone={() => void gone()}
    />
  {:else}
    {@render children?.()}
  {/if}
  {#snippet beside()}
    <PageBeside
      bind:this={visitors}
      portal={visitorsPage}
      place={place?.name}
      onat={came}
      {onpressed}
      {onwriting}
      onwrote={(key, text) =>
        maker.desk.edit((doc) => writeWord(doc, key, text), `page.${key}`)}
    />
  {/snippet}
</MakerFrame>
