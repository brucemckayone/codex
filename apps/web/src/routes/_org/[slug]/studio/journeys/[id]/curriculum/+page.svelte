<!--
  @component Journey curriculum editor (Codex-2pryk · Codex-03cwh · WP-5)

  The course-editor surface (prototype: course-editor.html): a TWO-PANE editor —
  left, the curriculum tree (ordered stages, each holding an ordered practice
  pool); right, an INSPECTOR for the selected stage or practice. A "practice" is
  a JOIN to an existing content row (`stage_practices.contentId`), NOT free text,
  so practices are added via a content-library PICKER ("Choose from your
  library"), never a title box.

  Client-only (studio `ssr = false`); admin/owner gate in +page.server.ts. Reads
  the REAL curriculum via `getCourseCurriculum` and persists via
  `saveCourseCurriculum` (bulk diff + reconcile in one worker transaction). Local
  edits are optimistic; Save swaps them for the authoritative server payload
  (which carries server ids for newly-added stages).
-->
<script lang="ts">
  import { STAGE_ABOUT_MAX_LENGTH } from '@codex/validation/pure';
  import { getThumbnailUrl } from '$lib/utils/image';
  import { beforeNavigate, goto } from '$app/navigation';
  import { page } from '$app/state';
  import type { CurriculumContentOption, EditorCurriculum, JourneyContentType } from '$lib/page-builder';
  import { toast } from '$lib/components/ui/Toast/toast-store';
  import * as Dialog from '$lib/components/ui/Dialog';
  import {
    leavingWords,
    titlesLeaving,
  } from '$lib/components/studio/curriculum/leaving-library';
  import PictureBox from '$lib/components/studio/portal-picture/PictureBox.svelte';
  import { mayChooseLook } from '$lib/look/look';
  import { portalHref } from '$lib/portal-maker/row-words';
  import * as m from '$paraglide/messages';
  import {
    ChevronUpIcon,
    ChevronDownIcon,
    FileTextIcon,
    MusicIcon,
    PlusIcon,
    SearchIcon,
    TrashIcon,
    VideoIcon,
  } from '$lib/components/ui/Icon';
  import {
    getCourseCurriculum,
    getJourneyForBuilder,
    listCurriculumContentOptions,
    saveCourseCurriculum,
  } from '$lib/remote/journeys.remote';
  import { queryErrorMessage } from '$lib/remote/query-result';

  const { data } = $props();

  const pageId = $derived(page.params.id ?? '');

  // ── Local editable model ────────────────────────────────────────────────────
  // `key` is a client-only identity for `{#each}` + selection (stable across
  // edits); `id` is the persisted stage id (null for a stage not yet saved).
  interface LocalPractice {
    key: string;
    contentId: string;
    title: string;
    contentType: JourneyContentType;
    status: string;
    thumbnailUrl: string | null;
    /** The server's word: a save would take it out of the public library. */
    leavesLibrary: boolean;
  }
  interface LocalStage {
    key: string;
    id: string | null;
    name: string;
    gloss: string;
    /** Undefined when the server did not send it: then a save leaves it alone. */
    about: string | undefined;
    /** Kept apart from the save: `null` for none, undefined when not said. */
    pictureUrl: string | null | undefined;
    practices: LocalPractice[];
  }

  function uid(): string {
    return crypto.randomUUID();
  }

  const curriculumQuery = $derived(getCourseCurriculum({ pageId }));

  /**
   * WHY the curriculum read failed — the SERVER's sentence, not a guess.
   *
   * The error ARM already existed and worked (it tests the raw `.error` object
   * for truthiness, which is sound — unlike the `.error?.message` trap this
   * codebase documents at `query-result.ts`). What it printed was a hardcoded
   * disjunction, "it may not exist, or you may not have access", on a read that
   * fails for several distinguishable reasons: a non-UUID `[id]` segment, a page
   * that resolves to no subject course, a page in another org (404), a session
   * that no longer manages this org (403), and a plain worker outage. Guessing
   * two of five in a sentence a creator cannot act on is worse than saying which
   * one it was, and the text is already on the wire.
   *
   * The guidance is KEPT as a second line — a 404 here most often means the URL
   * carries the COURSE id rather than the portal page id, which the message
   * alone does not say.
   */
  const loadError = $derived(queryErrorMessage(curriculumQuery.error));

  let stages = $state<LocalStage[]>([]);
  let loadedForPage = $state<string | null>(null);
  let dirty = $state(false);
  /** Whether anybody can join this portal now; undefined when not said. */
  let joinable = $state<boolean | undefined>(undefined);
  let saving = $state(false);
  // Selection: a stage (practiceKey null) or a practice within it.
  let sel = $state<{ stageKey: string; practiceKey: string | null } | null>(null);

  const seeded = $derived(loadedForPage === pageId);

  function seed(curr: EditorCurriculum): void {
    joinable = curr.joinable;
    stages = curr.stages.map((s) => ({
      key: uid(),
      id: s.id,
      name: s.name,
      gloss: s.gloss ?? '',
      about: s.about === undefined ? undefined : (s.about ?? ''),
      pictureUrl: s.pictureUrl,
      practices: s.practices.map((p) => ({
        key: uid(),
        contentId: p.contentId,
        title: p.title,
        contentType: p.contentType,
        status: p.status,
        thumbnailUrl: p.thumbnailUrl,
        leavesLibrary: p.leavesLibrary === true,
      })),
    }));
    dirty = false;
    sel = null;
  }

  // Seed local state once per page from the loaded curriculum. A later refresh
  // (e.g. post-save) does NOT reseed here — Save reseeds explicitly — so live
  // edits are never clobbered; navigating to another journey reseeds.
  $effect(() => {
    const curr = curriculumQuery.current;
    if (curr?.inMaker) void goto(portalHref(pageId), { replaceState: true });
    else if (curr && loadedForPage !== pageId) {
      seed(curr);
      loadedForPage = pageId;
    }
  });

  function markDirty(): void {
    dirty = true;
  }

  const practiceCount = $derived(stages.reduce((n, s) => n + s.practices.length, 0));
  // Every stage needs a name and every practice its content — the save schema
  // enforces this too, but a client guard keeps Save honest + explains why.
  const invalid = $derived(stages.some((s) => !s.name.trim()));
  /**
   * What a save would take out of the public library, said at the Save. There
   * before anything is changed: coming with the first letter typed, it would
   * push the page down under the creator's hands.
   */
  const leavingTitles = $derived(titlesLeaving(stages));
  /** Whether the portal is still a draft: read only when it is to be said. */
  const portal = $derived(
    leavingTitles.length > 0 ? getJourneyForBuilder({ id: pageId }) : null
  );
  const draft = $derived(
    portal?.current ? portal.current.status !== 'published' : undefined
  );
  const leaving = $derived(leavingWords(leavingTitles, joinable, draft));

  const selStage = $derived(sel ? (stages.find((s) => s.key === sel.stageKey) ?? null) : null);
  const selPractice = $derived(
    sel?.practiceKey && selStage
      ? (selStage.practices.find((p) => p.key === sel.practiceKey) ?? null)
      : null
  );

  function typeIcon(t: JourneyContentType) {
    return t === 'audio' ? MusicIcon : t === 'written' ? FileTextIcon : VideoIcon;
  }

  /**
   * A stage's picture is saved on its own, not with the curriculum. Found by
   * its id, because a save meanwhile replaces every stage here.
   */
  function setPicture(stageId: string | undefined, url: string | null): void {
    const stage = stages.find((s) => s.id === stageId);
    if (stage) stage.pictureUrl = url;
  }

  /**
   * What the drawn page shows for a stage with no picture: that of its first
   * practice that has one, of those visitors see (`stagesOf`, sales/document).
   */
  const standInFor = (stage: LocalStage): string | null =>
    stage.practices.find((p) => p.status === 'published' && p.thumbnailUrl)
      ?.thumbnailUrl ?? null;

  // ── Stage mutations ─────────────────────────────────────────────────────────
  function addStage(): void {
    const stage: LocalStage = { key: uid(), id: null, name: '', gloss: '', about: '', pictureUrl: null, practices: [] };
    stages.push(stage);
    sel = { stageKey: stage.key, practiceKey: null };
    markDirty();
  }
  function removeStage(key: string): void {
    stages = stages.filter((s) => s.key !== key);
    if (sel?.stageKey === key) sel = null;
    markDirty();
  }
  function moveStage(key: string, dir: -1 | 1): void {
    const i = stages.findIndex((s) => s.key === key);
    const target = i + dir;
    if (i < 0 || target < 0 || target >= stages.length) return;
    [stages[i], stages[target]] = [stages[target], stages[i]];
    markDirty();
  }

  // ── Practice mutations ───────────────────────────────────────────────────────
  function removePractice(stage: LocalStage, key: string): void {
    stage.practices = stage.practices.filter((p) => p.key !== key);
    if (sel?.practiceKey === key) sel = { stageKey: stage.key, practiceKey: null };
    markDirty();
  }
  function movePractice(stage: LocalStage, key: string, dir: -1 | 1): void {
    const i = stage.practices.findIndex((p) => p.key === key);
    const target = i + dir;
    if (i < 0 || target < 0 || target >= stage.practices.length) return;
    [stage.practices[i], stage.practices[target]] = [
      stage.practices[target],
      stage.practices[i],
    ];
    markDirty();
  }
  function movePracticeToStage(practice: LocalPractice, destStageKey: string): void {
    if (!selStage || destStageKey === selStage.key) return;
    const dest = stages.find((s) => s.key === destStageKey);
    if (!dest) return;
    // A content id can't appear twice in the destination stage (join PK).
    if (dest.practices.some((p) => p.contentId === practice.contentId)) {
      toast.error('That practice is already in the destination stage');
      return;
    }
    selStage.practices = selStage.practices.filter((p) => p.key !== practice.key);
    dest.practices.push(practice);
    sel = { stageKey: dest.key, practiceKey: practice.key };
    markDirty();
  }

  // ── Content picker ───────────────────────────────────────────────────────────
  let pickerOpen = $state(false);
  // Set as the picker adds a practice. Adding one selects it, and the
  // stage inspector's Add practice that opened the picker goes with the
  // stage view: focus fell to the page. It goes to the new practice
  // instead, from either Add (Codex-p10nx).
  let addedPracticeKey = $state<string | null>(null);
  const addedPracticeFocus = (): HTMLElement | null =>
    addedPracticeKey === null
      ? null
      : document.querySelector<HTMLElement>(
          `[data-practice-select="${CSS.escape(addedPracticeKey)}"]`
        );
  let pickerStageKey = $state<string | null>(null);
  let pickerReplaceKey = $state<string | null>(null);
  let pickerSearch = $state('');
  let pickerType = $state<'' | JourneyContentType>('');

  const pickerQuery = $derived(pickerOpen ? listCurriculumContentOptions({}) : null);
  const pickerLoading = $derived(pickerQuery?.loading ?? false);
  /**
   * WHY the picker's options read failed, if it did.
   *
   * Without this the failure rendered as the picker's EMPTY state — "No content
   * matches. Publish or upload content, then link it here." — because `.current`
   * is `undefined` after a rejection as well as in flight (Codex-xo3bl), so
   * `pickerOptions` fell to `[]` and `pickerLoading` went false. A creator with a
   * full library was told to go and make some content, and the instruction was
   * the one thing they could not act on. Exactly the defect the portals INDEX
   * carried until its own error arm landed; this dialog is the same shape.
   */
  const pickerError = $derived(
    queryErrorMessage(
      pickerQuery?.error,
      'Could not load your library. Please try again.'
    )
  );
  const pickerTargetStage = $derived(
    pickerStageKey ? (stages.find((s) => s.key === pickerStageKey) ?? null) : null
  );
  const pickerOptions = $derived.by<CurriculumContentOption[]>(() => {
    const all = pickerQuery?.current ?? [];
    const q = pickerSearch.trim().toLowerCase();
    return all.filter(
      (o) =>
        (!pickerType || o.contentType === pickerType) &&
        (!q || o.title.toLowerCase().includes(q))
    );
  });

  function openAddPractice(stageKey: string): void {
    pickerStageKey = stageKey;
    pickerReplaceKey = null;
    addedPracticeKey = null;
    pickerSearch = '';
    pickerType = '';
    pickerOpen = true;
  }
  function openReplacePractice(stageKey: string, practiceKey: string): void {
    pickerStageKey = stageKey;
    pickerReplaceKey = practiceKey;
    addedPracticeKey = null;
    pickerSearch = '';
    pickerType = '';
    pickerOpen = true;
  }

  function isAlreadyInStage(contentId: string): boolean {
    const stage = pickerTargetStage;
    if (!stage) return false;
    // When replacing, the practice being replaced doesn't count against itself.
    return stage.practices.some(
      (p) => p.contentId === contentId && p.key !== pickerReplaceKey
    );
  }

  function pickContent(opt: CurriculumContentOption): void {
    const stage = pickerTargetStage;
    if (!stage || isAlreadyInStage(opt.contentId)) return;

    if (pickerReplaceKey) {
      const practice = stage.practices.find((p) => p.key === pickerReplaceKey);
      if (practice) {
        practice.contentId = opt.contentId;
        practice.title = opt.title;
        practice.contentType = opt.contentType;
        practice.status = opt.status;
        practice.thumbnailUrl = opt.thumbnailUrl;
        practice.leavesLibrary = opt.leavesLibrary === true;
        sel = { stageKey: stage.key, practiceKey: practice.key };
      }
    } else {
      const practice: LocalPractice = {
        key: uid(),
        contentId: opt.contentId,
        title: opt.title,
        contentType: opt.contentType,
        status: opt.status,
        thumbnailUrl: opt.thumbnailUrl,
        leavesLibrary: opt.leavesLibrary === true,
      };
      stage.practices.push(practice);
      sel = { stageKey: stage.key, practiceKey: practice.key };
      addedPracticeKey = practice.key;
    }
    markDirty();
    pickerOpen = false;
  }

  // ── Save ──────────────────────────────────────────────────────────────────
  async function handleSave(): Promise<void> {
    if (invalid) {
      toast.error('Every stage needs a name before you can save');
      return;
    }
    saving = true;
    try {
      const result = await saveCourseCurriculum({
        pageId,
        stages: stages.map((s) => ({
          id: s.id,
          name: s.name.trim(),
          gloss: s.gloss.trim() ? s.gloss.trim() : null,
          about: s.about === undefined ? undefined : s.about.trim() || null,
          practices: s.practices.map((p) => ({ contentId: p.contentId })),
        })),
      });
      seed(result);
      loadedForPage = pageId;
      await curriculumQuery.refresh?.();
      toast.success('Curriculum saved');
    } catch (err) {
      /*
        THE SERVER'S OWN SENTENCE. This was a bare `catch {}` — no binding, so
        the reason was discarded before anything could read it — under a fixed
        "please try again", which is advice for a transient failure and wrong for
        every failure this write actually produces.

        What was being thrown away: "A practice can only appear once per stage"
        (the save schema's own refine), the space guard's refusal for a content
        row that belongs to another org, a 404 for a page that no longer resolves
        here, and the 400 for a stage name that has gone empty. Every one of them
        names a specific thing on screen for the creator to change, and "try
        again" re-sends the identical body for the identical refusal.

        Read through `queryErrorMessage`, never `err.message`: SvelteKit rejects
        with `HttpError`, which does not extend `Error` and carries its text at
        `.body.message` (Codex-xo3bl).

        The draft stays dirty and Save stays available, so a genuinely transient
        failure is still one press from a retry.
      */
      toast.error(
        queryErrorMessage(err, 'Could not save the curriculum — please try again') ??
          'Could not save the curriculum — please try again'
      );
    } finally {
      saving = false;
    }
  }

  /**
   * THE UNSAVED-WORK GUARD, which this editor did not have.
   *
   * Every edit here lives in local `$state` only — `stages` is seeded once from
   * the read and then mutated in place, and nothing persists until Save. So
   * adding three stages, filling them from the picker and then clicking either
   * link in this page's OWN header ("Portals", "Edit sales page") discarded the
   * lot with no prompt, while the Save button sat lit beside them. `dirty` was
   * already tracked and already gating Save; only the guard was missing.
   *
   * MODELLED ON THE BUILDER'S (`journeys/[id]/page/+page.svelte`), including the
   * part that is easy to get wrong: `type === 'leave'` (a tab close or a reload)
   * gets `cancel()` with NO `confirm()`, because browsers suppress a dialog
   * during unload — `confirm()` returns false immediately and it is `cancel()`
   * that raises the browser's own "Leave site?" prompt. Calling both asks the
   * creator twice, once through a dialog they never see.
   *
   * The copy says "curriculum changes" rather than the builder's "changes"
   * because this surface holds one resource, and naming it is what tells a
   * creator with both editors open which one is about to lose work.
   */
  beforeNavigate((navigation) => {
    if (!dirty) return;
    if (navigation.type === 'leave') {
      navigation.cancel();
      return;
    }
    if (!confirm('You have unsaved curriculum changes. Discard?')) {
      navigation.cancel();
    }
  });
</script>

<svelte:head>
  <title>Curriculum | {data.org.name}</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<div class="ce">
  <header class="ce__head">
    <nav class="ce__crumbs" aria-label="Breadcrumb">
      <a href="/studio/journeys">Portals</a>
      <span aria-hidden="true">/</span>
      <span aria-current="page">Curriculum</span>
    </nav>
    <div class="ce__head-row">
      <div>
        <h1 class="ce__title">Curriculum</h1>
        <p class="ce__count">
          {stages.length} {stages.length === 1 ? 'stage' : 'stages'} · {practiceCount}
          {practiceCount === 1 ? 'practice' : 'practices'}
        </p>
        <p class="ce__rule">{m.studio_curriculum_rule()}</p>
      </div>
      <div class="ce__head-actions">
        <a href="/studio/journeys/{pageId}/page" class="ce__link">Edit sales page</a>
        <button
          type="button"
          class="ce__save"
          disabled={!dirty || saving || invalid}
          aria-describedby={leaving ? 'ce-leaving' : undefined}
          onclick={handleSave}
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>
    </div>
    <!-- Always there, so it is spoken when a practice added makes it true. -->
    <p class="ce__leaving" id="ce-leaving" role="status">{leaving}</p>
  </header>

  {#if !seeded && (curriculumQuery.loading || curriculumQuery.current?.inMaker)}
    <div class="ce__loading" aria-hidden="true">
      <div class="ce__skeleton"></div>
      <div class="ce__skeleton"></div>
      <div class="ce__skeleton"></div>
    </div>
  {:else if loadError}
    <!--
      The server's reason first, then the guidance — and a way back out, which
      this arm did not have. The whole editor is behind it, so with no link a
      creator who landed here from a bookmark had only the browser's own
      controls.
    -->
    <div class="ce__error" role="alert">
      <p class="ce__error-title">This curriculum could not be loaded</p>
      <p class="ce__error-body">{loadError}</p>
      <p class="ce__error-hint">
        This URL takes the PORTAL page id, not the course id — open the portal from
        All portals and use “Curriculum”.
      </p>
      <div class="ce__error-acts">
        <button
          type="button"
          class="ce__error-btn"
          onclick={() => curriculumQuery.refresh?.()}
        >
          Try again
        </button>
        <a class="ce__link" href="/studio/journeys">All portals</a>
      </div>
    </div>
  {:else}
    <div class="ce__shell">
      <!-- ── Structure column ── -->
      <section class="ce__struct" aria-label="Curriculum structure">
        {#if stages.length === 0}
          <p class="ce__empty-tree">
            No stages yet. A stage is a chapter of the journey — add one, then fill it
            with practices from your library.
          </p>
        {/if}

        <ol class="ce__stages" role="list">
          {#each stages as stage, si (stage.key)}
            {@const isStageSel = sel?.stageKey === stage.key && sel?.practiceKey === null}
            <li class="stage" class:stage--sel={isStageSel}>
              <div class="stage__head">
                <div class="reorder">
                  <button
                    type="button"
                    class="icon-btn"
                    aria-label="Move stage up"
                    disabled={si === 0}
                    onclick={() => moveStage(stage.key, -1)}
                  >
                    <ChevronUpIcon size={15} />
                  </button>
                  <button
                    type="button"
                    class="icon-btn"
                    aria-label="Move stage down"
                    disabled={si === stages.length - 1}
                    onclick={() => moveStage(stage.key, 1)}
                  >
                    <ChevronDownIcon size={15} />
                  </button>
                </div>
                <button
                  type="button"
                  class="stage__select"
                  aria-pressed={isStageSel}
                  onclick={() => (sel = { stageKey: stage.key, practiceKey: null })}
                >
                  <span class="stage__ordinal">{(si + 1).toString().padStart(2, '0')}</span>
                  <span class="stage__label">
                    <span class="stage__name-text">{stage.name || 'Untitled stage'}</span>
                    {#if stage.gloss}<span class="stage__gloss-text">{stage.gloss}</span>{/if}
                  </span>
                  <span class="stage__ct">
                    {stage.practices.length}
                    {stage.practices.length === 1 ? 'practice' : 'practices'}
                  </span>
                </button>
              </div>

              <ul class="stage__practices" role="list">
                {#each stage.practices as practice, pi (practice.key)}
                  {@const isPracticeSel = sel?.practiceKey === practice.key}
                  {@const Glyph = typeIcon(practice.contentType)}
                  <li class="prow" class:prow--sel={isPracticeSel}>
                    <div class="reorder">
                      <button
                        type="button"
                        class="icon-btn"
                        aria-label="Move practice up"
                        disabled={pi === 0}
                        onclick={() => movePractice(stage, practice.key, -1)}
                      >
                        <ChevronUpIcon size={13} />
                      </button>
                      <button
                        type="button"
                        class="icon-btn"
                        aria-label="Move practice down"
                        disabled={pi === stage.practices.length - 1}
                        onclick={() => movePractice(stage, practice.key, 1)}
                      >
                        <ChevronDownIcon size={13} />
                      </button>
                    </div>
                    <button
                      type="button"
                      class="prow__select"
                      aria-pressed={isPracticeSel}
                      data-practice-select={practice.key}
                      onclick={() =>
                        (sel = { stageKey: stage.key, practiceKey: practice.key })}
                    >
                      <span class="prow__glyph"><Glyph size={15} /></span>
                      <span class="prow__words">
                        <span class="prow__title">{practice.title}</span>
                        {#if practice.leavesLibrary}
                          <span class="prow__leaves">{m.studio_curriculum_leaves()}</span>
                        {/if}
                      </span>
                      {#if practice.status !== 'published'}
                        <span class="prow__badge">{practice.status}</span>
                      {/if}
                    </button>
                    <button
                      type="button"
                      class="icon-btn icon-btn--danger"
                      aria-label="Remove practice"
                      onclick={() => removePractice(stage, practice.key)}
                    >
                      <TrashIcon size={14} />
                    </button>
                  </li>
                {/each}

                <li>
                  <button
                    type="button"
                    class="add-practice"
                    onclick={() => openAddPractice(stage.key)}
                  >
                    <PlusIcon size={13} />
                    Add a practice
                  </button>
                </li>
              </ul>

              {#if si < stages.length - 1}
                {@const next = stages[si + 1]}
                <div class="gate" aria-hidden="true">
                  <span class="gate__line"></span>
                  <span class="gate__txt">
                    then {next?.name || 'the next stage'}
                  </span>
                </div>
              {/if}
            </li>
          {/each}
        </ol>

        <button type="button" class="add-stage" onclick={addStage}>
          <PlusIcon size={16} />
          Add a stage
        </button>
      </section>

      <!-- ── Inspector column ── -->
      <aside class="ce__insp" aria-label="Inspector">
        {#if selPractice && selStage}
          {@const Glyph = typeIcon(selPractice.contentType)}
          <div class="insp__head">
            <div class="insp__t">{selPractice.title}</div>
            <div class="insp__s">Practice · {selPractice.contentType}</div>
          </div>
          <div class="insp__body">
            <p class="insp__group">Content</p>
            <div class="media-slot">
              <span class="media-slot__th">
                {#if selPractice.thumbnailUrl}
                  <img src={getThumbnailUrl(selPractice.thumbnailUrl, 'sm')} alt="" />
                {:else}
                  <Glyph size={18} />
                {/if}
              </span>
              <span class="media-slot__nm">
                {selPractice.title}
                <small>
                  linked content{selPractice.status !== 'published'
                    ? ` · ${selPractice.status}`
                    : ''}
                </small>
              </span>
              <button
                type="button"
                class="media-slot__act"
                onclick={() => openReplacePractice(selStage.key, selPractice.key)}
              >
                Choose…
              </button>
            </div>

            <p class="insp__hint">
              A practice points at one piece of content. Pick from your library — the
              same item can appear in more than one journey.
            </p>

            {#if stages.length > 1}
              <p class="insp__group">Stage</p>
              <div class="fld">
                <select
                  aria-label="Move this practice to another stage"
                  value={selStage.key}
                  onchange={(e) =>
                    movePracticeToStage(selPractice, e.currentTarget.value)}
                >
                  {#each stages as s (s.key)}
                    <option value={s.key}>{s.name || 'Untitled stage'}</option>
                  {/each}
                </select>
                <p class="fld__hint">Move this practice to another stage.</p>
              </div>
            {/if}

            <div class="insp__foot">
              <button
                type="button"
                class="btn-danger"
                onclick={() => removePractice(selStage, selPractice.key)}
              >
                Remove practice
              </button>
            </div>
          </div>
        {:else if selStage}
          <!-- Keyed each-of-one, never a bare {#if} child: a save puts the
               selection away, and the boxes' bindings would read it as null. -->
          {#each selStage ? [selStage] : [] as stage (stage.key)}
            <div class="insp__head">
              <div class="insp__t">{stage.name || 'Untitled stage'}</div>
              <div class="insp__s">Stage</div>
            </div>
            <div class="insp__body">
              <div class="fld">
                <label for="stage-name">Stage name</label>
                <input
                  id="stage-name"
                  type="text"
                  placeholder="e.g. Arriving"
                  bind:value={stage.name}
                  oninput={markDirty}
                />
              </div>
              <div class="fld">
                <label for="stage-gloss">Felt meaning</label>
                <textarea
                  id="stage-gloss"
                  placeholder="The one line a member reads at the top of the stage…"
                  bind:value={stage.gloss}
                  oninput={markDirty}
                ></textarea>
                <p class="fld__hint">What this part of the work is <em>for</em>.</p>
              </div>
              <div class="fld">
                <label for="stage-about">A little more</label>
                <textarea
                  id="stage-about"
                  class="fld__long"
                  maxlength={STAGE_ABOUT_MAX_LENGTH}
                  aria-describedby="stage-about-hint"
                  placeholder="What happens here, and what someone leaves with…"
                  bind:value={stage.about}
                  oninput={markDirty}
                ></textarea>
                <p class="fld__hint" id="stage-about-hint">
                  Two or three sentences for the sales page. {(stage.about ?? '').length} of
                  {STAGE_ABOUT_MAX_LENGTH} letters.
                </p>
              </div>
              <!-- Only the drawn pages show it, so only a space that may have them is asked. -->
              {#if mayChooseLook(data.org?.slug)}
                {@const standIn = standInFor(stage)}
                <div class="fld">
                  <PictureBox
                    {pageId}
                    stageId={stage.id ?? undefined}
                    title={m.studio_portal_picture_stage_title()}
                    choose={m.studio_portal_picture_stage_choose()}
                    empty={standIn
                      ? m.studio_portal_picture_stage_stand_in()
                      : m.studio_portal_picture_stage_empty()}
                    url={stage.pictureUrl}
                    {standIn}
                    blocked={stage.id ? null : m.studio_portal_picture_stage_unsaved()}
                    onChange={(url, from) => setPicture(from.stageId, url)}
                  />
                </div>
              {/if}
              <p class="insp__callout">
                <b>Guided, not locked.</b> The portal leads people through the stages in
                this order, and brings them back to where they left off. They can open any
                practice, in any stage, whenever they like.
              </p>
              <div class="insp__foot">
                <button
                  type="button"
                  class="btn"
                  onclick={() => openAddPractice(stage.key)}
                >
                  <PlusIcon size={13} /> Add practice
                </button>
                <button
                  type="button"
                  class="btn-danger"
                  onclick={() => removeStage(stage.key)}
                >
                  Remove stage
                </button>
              </div>
            </div>
          {/each}
        {:else}
          <div class="insp__head">
            <div class="insp__t">Nothing selected</div>
            <div class="insp__s">Pick a stage or practice</div>
          </div>
          <div class="insp__body">
            <p class="insp__empty">
              Select a practice to see its content, or a stage to name it and write its
              felt meaning.
            </p>
          </div>
        {/if}
      </aside>
    </div>
  {/if}
</div>

<!-- ── Content-library picker ── -->
<Dialog.Root
  bind:open={pickerOpen}
  closeFocus={addedPracticeKey === null ? undefined : addedPracticeFocus}
>
  <Dialog.Content size="md" class="picker">
    <Dialog.Header>
      <Dialog.Title>Choose from your library</Dialog.Title>
    </Dialog.Header>
    <Dialog.Toolbar direction="column">
      <div class="picker__search" data-field-box>
        <SearchIcon size={16} />
        <input
          type="search"
          placeholder="Search your content…"
          bind:value={pickerSearch}
          aria-label="Search your content"
        />
      </div>
      <div class="picker__types" role="group" aria-label="Filter by type">
        {#each [{ id: '', label: 'All' }, { id: 'video', label: 'Video' }, { id: 'audio', label: 'Audio' }, { id: 'written', label: 'Written' }] as t (t.id)}
          <button
            type="button"
            class="picker__type"
            aria-pressed={pickerType === t.id}
            onclick={() => (pickerType = t.id as '' | JourneyContentType)}
          >
            {t.label}
          </button>
        {/each}
      </div>
    </Dialog.Toolbar>
    <Dialog.Body>
      {#if pickerLoading}
        <p class="picker__state">Loading your library…</p>
      {:else if pickerError}
        <!--
          ABOVE the empty arm, and that order is the whole fix: an unanswered
          question must never fall through to a claim about the data. "No content
          matches. Publish or upload content" is an instruction a creator with a
          full library cannot act on.
        -->
        <p class="picker__state picker__state--error" role="alert">
          {pickerError}
        </p>
      {:else if pickerOptions.length === 0}
        <p class="picker__state">
          No content matches. Publish or upload content, then link it here.
        </p>
      {:else}
        <ul class="picker__list" role="list">
          {#each pickerOptions as opt (opt.contentId)}
            {@const Glyph = typeIcon(opt.contentType)}
            {@const added = isAlreadyInStage(opt.contentId)}
            <li>
              <button
                type="button"
                class="picker__opt"
                disabled={added}
                onclick={() => pickContent(opt)}
              >
                <span class="picker__glyph"><Glyph size={16} /></span>
                <span class="picker__opt-main">
                  <span class="picker__opt-title">{opt.title}</span>
                  <span class="picker__opt-meta">
                    {opt.contentType}{opt.status !== 'published' ? ` · ${opt.status}` : ''}
                  </span>
                </span>
                {#if added}<span class="picker__added">Added</span>{/if}
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    </Dialog.Body>
  </Dialog.Content>
</Dialog.Root>

<style>
  .ce {
    display: flex;
    flex-direction: column;
    gap: var(--space-5);
    width: 100%;
  }

  /* ── Header ── */
  .ce__head {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding-bottom: var(--space-4);
    border-bottom: var(--border-width) var(--border-style) var(--color-border);
  }
  .ce__crumbs {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    font-size: var(--text-sm);
    color: var(--color-text-muted);
  }
  .ce__crumbs a {
    color: var(--color-text-secondary);
    text-decoration: none;
  }
  .ce__crumbs a:hover {
    color: var(--color-text);
  }
  .ce__head-row {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--space-3);
  }
  .ce__title {
    margin: 0;
    font-family: var(--font-heading);
    font-size: var(--text-2xl);
    font-weight: var(--font-semibold);
    color: var(--color-text);
  }
  .ce__count {
    margin: var(--space-1) 0 0;
    font-size: var(--text-sm);
    color: var(--color-text-muted);
  }
  .ce__rule {
    margin: var(--space-1) 0 0;
    max-width: 65ch;
    font-size: var(--text-sm);
    line-height: var(--leading-normal, 1.5);
    color: var(--color-text-secondary);
  }
  .ce__leaving {
    align-self: flex-end;
    max-width: 65ch;
    margin: 0;
    padding: var(--space-3);
    border: var(--border-width) var(--border-style) var(--color-status-warning-border);
    border-radius: var(--radius-md);
    background-color: var(--color-status-warning-surface);
    font-size: var(--text-sm);
    line-height: var(--leading-normal, 1.5);
    color: var(--color-status-warning-text);
    overflow-wrap: anywhere;
  }
  .ce__leaving:empty {
    position: absolute;
    padding: 0;
    border: 0;
  }
  .ce__head-actions {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }
  .ce__link {
    padding: var(--space-2) var(--space-3);
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-md);
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
    text-decoration: none;
    transition: var(--transition-colors);
  }
  .ce__link:hover {
    color: var(--color-text);
    background-color: var(--color-surface-secondary);
  }
  .ce__save {
    padding: var(--space-2) var(--space-4);
    border: var(--border-width) var(--border-style) transparent;
    border-radius: var(--radius-md);
    background-color: var(--color-interactive);
    color: var(--color-on-interactive);
    font-size: var(--text-sm);
    font-weight: var(--font-semibold);
    cursor: pointer;
    transition: var(--transition-colors);
  }
  .ce__save:hover:not(:disabled) {
    background-color: var(--color-interactive-hover);
    color: var(--color-on-interactive-hover);
  }
  .ce__save:disabled {
    opacity: var(--opacity-40);
    cursor: not-allowed;
  }

  /* ── Loading / error ── */
  .ce__loading {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }
  .ce__skeleton {
    height: var(--space-16, 4rem);
    border-radius: var(--radius-lg);
    background-image: linear-gradient(
      100deg,
      var(--color-surface-secondary) 30%,
      var(--color-surface) 50%,
      var(--color-surface-secondary) 70%
    );
    background-size: 200% 100%;
    animation: ce-shimmer var(--duration-slower) var(--ease-default) infinite;
  }
  @keyframes ce-shimmer {
    from {
      background-position: 200% 0;
    }
    to {
      background-position: -200% 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .ce__skeleton {
      animation: none;
    }
  }
  /*
    The FAILED-READ block. Keeps the card the single `<p>` version already had —
    same border, radius and surface — and only gains a heading, the server's
    sentence, the id-class hint and the two acts. Token-only: this editor sits
    inside the studio shell and inherits the org brand.
  */
  .ce__error {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-4);
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-lg);
    background-color: var(--color-surface);
    color: var(--color-text-secondary);
    font-size: var(--text-sm);
  }

  .ce__error-title {
    margin: 0;
    font-family: var(--font-heading);
    font-size: var(--text-lg);
    color: var(--color-text);
  }

  .ce__error-body {
    margin: 0;
    max-width: 60ch;
    color: var(--color-text);
    line-height: var(--leading-relaxed);
  }

  .ce__error-hint {
    margin: 0;
    max-width: 60ch;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    line-height: var(--leading-relaxed);
  }

  .ce__error-acts {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    margin-top: var(--space-1);
  }

  .ce__error-btn {
    padding: var(--space-1) var(--space-3);
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-full);
    background-color: var(--color-surface);
    color: var(--color-text);
    font-family: var(--font-sans);
    font-size: var(--text-sm);
    cursor: pointer;
    transition: var(--transition-colors);
  }

  .ce__error-btn:hover {
    background-color: var(--color-surface-secondary);
  }

  .ce__error-btn:focus-visible {
    outline: none;
    box-shadow: var(--shadow-focus-ring);
  }

  /* ── Two-pane shell ── */
  .ce__shell {
    display: grid;
    grid-template-columns: 1fr minmax(300px, 360px);
    gap: var(--space-5);
    align-items: start;
  }
  @media (max-width: 900px) {
    .ce__shell {
      grid-template-columns: 1fr;
    }
  }

  .ce__struct {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
  .ce__empty-tree {
    margin: 0 0 var(--space-2);
    padding: var(--space-4);
    border: var(--border-width) dashed var(--color-border);
    border-radius: var(--radius-lg);
    font-size: var(--text-sm);
    color: var(--color-text-muted);
  }
  .ce__stages {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  /* ── Stage card ── */
  .stage {
    display: flex;
    flex-direction: column;
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-lg);
    background-color: var(--color-surface);
    overflow: hidden;
  }
  .stage--sel {
    border-color: var(--color-interactive);
  }
  .stage__head {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-2) var(--space-3);
  }
  .stage__select {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-1) var(--space-1);
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    cursor: pointer;
    text-align: left;
    color: inherit;
  }
  .stage__select:hover {
    background-color: var(--color-surface-secondary);
  }
  .stage__ordinal {
    flex: none;
    font-family: var(--font-mono, monospace);
    font-size: var(--text-sm);
    font-weight: var(--font-semibold);
    color: var(--color-text-muted);
  }
  .stage__label {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-0-5);
  }
  .stage__name-text {
    font-family: var(--font-heading);
    font-size: var(--text-base);
    font-weight: var(--font-semibold);
    color: var(--color-text);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .stage__gloss-text {
    font-size: var(--text-xs);
    color: var(--color-text-muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .stage__ct {
    flex: none;
    font-size: var(--text-xs);
    color: var(--color-text-muted);
  }

  .stage__practices {
    list-style: none;
    margin: 0;
    padding: 0 var(--space-3) var(--space-3) var(--space-6);
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }
  .prow {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    border-radius: var(--radius-md);
    border: var(--border-width) var(--border-style) transparent;
  }
  .prow--sel {
    border-color: var(--color-interactive);
    background-color: color-mix(in oklch, var(--color-interactive) 9%, transparent);
  }
  .prow__select {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1-5) var(--space-2);
    border: 0;
    background: none;
    cursor: pointer;
    text-align: left;
    color: inherit;
    border-radius: var(--radius-md);
  }
  .prow__select:hover {
    background-color: var(--color-surface-secondary);
  }
  .prow__glyph {
    flex: none;
    display: inline-flex;
    color: var(--color-text-secondary);
  }
  .prow__words {
    display: grid;
    flex: 1;
    gap: var(--space-0-5);
    min-width: 0;
  }
  .prow__leaves {
    font-size: var(--text-xs);
    color: var(--color-status-warning-text);
  }
  .prow__title {
    min-width: 0;
    font-size: var(--text-sm);
    color: var(--color-text);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .prow__badge {
    flex: none;
    padding: var(--space-0-5) var(--space-2);
    border-radius: var(--radius-full);
    font-size: var(--text-2xs, 0.6875rem);
    font-weight: var(--font-medium);
    text-transform: capitalize;
    background-color: var(--color-surface-secondary);
    color: var(--color-text-muted);
  }

  .add-practice {
    align-self: flex-start;
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    padding: var(--space-1-5) var(--space-2);
    border: var(--border-width) dashed var(--color-border);
    border-radius: var(--radius-md);
    background: none;
    color: var(--color-text-secondary);
    font-size: var(--text-xs);
    font-weight: var(--font-medium);
    cursor: pointer;
    transition: var(--transition-colors);
  }
  .add-practice:hover {
    color: var(--color-text);
    border-color: var(--color-interactive);
  }

  .gate {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1) var(--space-3) var(--space-2) var(--space-6);
    font-size: var(--text-xs);
    font-style: italic;
    color: var(--color-text-muted);
  }
  .gate__line {
    flex: none;
    width: var(--border-width-thick, 2px);
    height: var(--space-4);
    background-color: var(--color-border);
  }

  .add-stage {
    align-self: flex-start;
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    margin-top: var(--space-2);
    padding: var(--space-2) var(--space-4);
    border: var(--border-width) dashed var(--color-border);
    border-radius: var(--radius-md);
    background: none;
    color: var(--color-text-secondary);
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    cursor: pointer;
    transition: var(--transition-colors);
  }
  .add-stage:hover {
    color: var(--color-text);
    border-color: var(--color-interactive);
  }

  /* ── Inspector ── */
  .ce__insp {
    position: sticky;
    top: var(--space-4);
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-lg);
    background-color: var(--color-surface);
    overflow: hidden;
  }
  @media (max-width: 900px) {
    .ce__insp {
      position: static;
    }
  }
  .insp__head {
    padding: var(--space-3) var(--space-4);
    border-bottom: var(--border-width) var(--border-style) var(--color-border);
  }
  .insp__t {
    font-size: var(--text-base);
    font-weight: var(--font-semibold);
    color: var(--color-text);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .insp__s {
    margin-top: var(--space-0-5);
    font-size: var(--text-xs);
    color: var(--color-text-muted);
    text-transform: capitalize;
  }
  .insp__body {
    padding: var(--space-4);
  }
  .insp__group {
    margin: 0 0 var(--space-2);
    font-size: var(--text-2xs, 0.6875rem);
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--color-text-muted);
  }
  .insp__group:not(:first-child) {
    margin-top: var(--space-5);
  }
  .insp__hint,
  .fld__hint {
    margin: var(--space-2) 0 0;
    font-size: var(--text-xs);
    color: var(--color-text-muted);
    line-height: var(--leading-normal, 1.5);
  }
  .insp__empty {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--color-text-muted);
    line-height: var(--leading-normal, 1.5);
  }
  .insp__callout {
    margin: var(--space-4) 0 0;
    padding: var(--space-3);
    border-radius: var(--radius-md);
    background-color: var(--color-surface-secondary);
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
    line-height: var(--leading-normal, 1.5);
  }
  .insp__foot {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin-top: var(--space-5);
    padding-top: var(--space-4);
    border-top: var(--border-width) var(--border-style) var(--color-border);
  }

  .media-slot {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-2) var(--space-3);
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-md);
  }
  .media-slot__th {
    flex: none;
    width: var(--space-12, 3rem);
    height: var(--space-8, 2rem);
    border-radius: var(--radius-sm);
    background-color: var(--color-surface-secondary);
    display: grid;
    place-items: center;
    color: var(--color-text-muted);
    overflow: hidden;
  }
  .media-slot__th img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .media-slot__nm {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-0-5);
    font-size: var(--text-sm);
    color: var(--color-text);
    overflow: hidden;
  }
  .media-slot__nm small {
    font-size: var(--text-xs);
    color: var(--color-text-muted);
    text-transform: capitalize;
  }
  .media-slot__act {
    flex: none;
    padding: var(--space-1-5) var(--space-3);
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-md);
    background: none;
    color: var(--color-text-secondary);
    font-size: var(--text-xs);
    font-weight: var(--font-medium);
    cursor: pointer;
    transition: var(--transition-colors);
  }
  .media-slot__act:hover {
    color: var(--color-text);
    border-color: var(--color-interactive);
  }

  .fld {
    margin-bottom: var(--space-4);
  }
  .fld label {
    display: block;
    margin-bottom: var(--space-1-5);
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
  }
  .fld input,
  .fld textarea,
  .fld select {
    width: 100%;
    padding: var(--space-2) var(--space-3);
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-md);
    background-color: var(--color-surface);
    color: var(--color-text);
    font-family: var(--font-sans);
    font-size: var(--text-sm);
    transition: var(--transition-colors);
  }
  .fld textarea {
    resize: vertical;
    min-height: var(--space-16, 4rem);
    line-height: var(--leading-normal, 1.5);
  }
  .fld textarea.fld__long {
    min-height: var(--space-24, 6rem);
  }
  .fld input:focus-visible,
  .fld textarea:focus-visible,
  .fld select:focus-visible {
    outline: none;
    border-color: var(--color-interactive);
    box-shadow: var(--shadow-focus-ring);
  }

  .btn,
  .btn-danger {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    padding: var(--space-1-5) var(--space-3);
    border-radius: var(--radius-md);
    border: var(--border-width) var(--border-style) var(--color-border);
    background: none;
    font-size: var(--text-xs);
    font-weight: var(--font-medium);
    cursor: pointer;
    transition: var(--transition-colors);
  }
  .btn {
    color: var(--color-text-secondary);
  }
  .btn:hover {
    color: var(--color-text);
    border-color: var(--color-interactive);
  }
  .btn-danger {
    color: var(--color-danger, var(--color-text-secondary));
  }
  .btn-danger:hover {
    background-color: color-mix(in oklch, var(--color-danger, red) 10%, transparent);
    border-color: var(--color-danger, var(--color-border));
  }

  /* ── Shared icon button ── */
  .reorder {
    display: flex;
    flex-direction: column;
    flex: none;
  }
  .icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: var(--space-6);
    height: var(--space-5);
    padding: 0;
    border: 0;
    border-radius: var(--radius-sm);
    background: none;
    color: var(--color-text-muted);
    cursor: pointer;
    transition: var(--transition-colors);
  }
  .icon-btn:hover:not(:disabled) {
    color: var(--color-text);
    background-color: color-mix(in oklch, var(--color-interactive) 12%, transparent);
  }
  .icon-btn--danger {
    flex: none;
    width: var(--space-7, 1.75rem);
    height: var(--space-7, 1.75rem);
  }
  .icon-btn--danger:hover:not(:disabled) {
    color: var(--color-danger, var(--color-text));
    background-color: color-mix(in oklch, var(--color-danger, red) 12%, transparent);
  }
  .icon-btn:disabled {
    opacity: var(--opacity-40);
    cursor: not-allowed;
  }
  .icon-btn:focus-visible,
  .stage__select:focus-visible,
  .prow__select:focus-visible,
  .add-practice:focus-visible,
  .add-stage:focus-visible,
  .media-slot__act:focus-visible,
  .btn:focus-visible,
  .btn-danger:focus-visible,
  .ce__save:focus-visible,
  .ce__link:focus-visible {
    outline: none;
    box-shadow: var(--shadow-focus-ring);
  }

  /* ── Picker dialog ── */
  .picker__search {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-2) var(--space-3);
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-md);
    color: var(--color-text-muted);
  }
  .picker__search input {
    flex: 1;
    min-width: 0;
    border: 0;
    background: none;
    color: var(--color-text);
    font-family: var(--font-sans);
    font-size: var(--text-sm);
  }
  .picker__search input:focus-visible {
    outline: none;
  }
  .picker__types {
    display: flex;
    gap: var(--space-1);
  }
  .picker__type {
    padding: var(--space-1) var(--space-3);
    border: 0;
    border-radius: var(--radius-full);
    background-color: var(--color-surface-secondary);
    color: var(--color-text-secondary);
    font-size: var(--text-xs);
    font-weight: var(--font-medium);
    cursor: pointer;
    transition: var(--transition-colors);
  }
  .picker__type[aria-pressed='true'] {
    background-color: var(--color-text);
    color: var(--color-background);
  }
  .picker__type:focus-visible {
    outline: none;
    box-shadow: var(--shadow-focus-ring);
  }
  .picker__state {
    padding: var(--space-6) var(--space-2);
    text-align: center;
    font-size: var(--text-sm);
    color: var(--color-text-muted);
  }
  /*
    A failure reads at full text weight, not at the muted weight the empty and
    loading states share — those are statements about the data, this is a
    statement about the request. No red: the dialog has one job left (close it
    and retry), and colouring the only line in it as an alarm is louder than the
    situation.
  */
  .picker__state--error {
    color: var(--color-text);
  }
  .picker__list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }
  .picker__opt {
    width: 100%;
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-2) var(--space-3);
    border: var(--border-width) var(--border-style) transparent;
    border-radius: var(--radius-md);
    background: none;
    cursor: pointer;
    text-align: left;
    color: inherit;
    transition: var(--transition-colors);
  }
  .picker__opt:hover:not(:disabled) {
    background-color: var(--color-surface-secondary);
  }
  .picker__opt:disabled {
    opacity: var(--opacity-60, 0.6);
    cursor: not-allowed;
  }
  .picker__opt:focus-visible {
    outline: none;
    box-shadow: var(--shadow-focus-ring);
  }
  .picker__glyph {
    flex: none;
    display: inline-flex;
    color: var(--color-text-secondary);
  }
  .picker__opt-main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-0-5);
  }
  .picker__opt-title {
    font-size: var(--text-sm);
    color: var(--color-text);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .picker__opt-meta {
    font-size: var(--text-xs);
    color: var(--color-text-muted);
    text-transform: capitalize;
  }
  .picker__added {
    flex: none;
    font-size: var(--text-xs);
    color: var(--color-text-muted);
  }
</style>
