<!--
  @component SectionInspector

  Everything about the selected section, top to bottom in the order a creator
  decides it: which section it is (and its own name in the outline), how it
  is arranged, what colour its band is and any picture behind it, how much
  room it has, then its words and media, then duplicate · hide · delete.

  Every value SHOWN is the resolved one — what the canvas draws — including
  a Style default that steps back to the page colour so two identical bands
  never touch. Every write goes through the store, so undo, autosave and the
  canvas see it at once.

  A simple section (a Picture, Heading, Break or Button, 03 X64) takes the
  colour of the section it joins, so its colour reads "Matches the section
  above" (or below) until the creator picks one; it takes no background
  picture; and a Break has no colour at all. The inspector says when a
  Break sits where the colour already changes, when two Breaks add up, and
  when a Heading has no section below it to introduce.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { page as appPage } from '$app/state';
  import { brandEditor } from '$lib/brand-editor';
  import { CopyIcon, EyeIcon, EyeOffIcon, TrashIcon } from '$lib/components/ui/Icon';
  import type { BrandTokenOverrides } from '$lib/page-builder';
  import {
    type BlockField,
    DEFINITIONS,
    type FocalCrop,
    type KitPage,
    type KitSection,
    OWN_BACKDROP,
    pricingView,
    resolveGroundBands,
    resolveLayout,
    resolveScheme,
    resolveSections,
    resolveSpacing,
    spacingSource,
    resolveStyle,
    SIMPLE_SECTIONS,
  } from '$lib/page-builder/kit';
  import { settled } from '$lib/page-builder/kit/blocks/hero/settled.svelte';
  import { drawsIncluded } from '$lib/page-builder/kit/blocks/pricing/included';
  import { courseFacts } from '$lib/page-builder/kit/model/facts';
  import {
    placeStillFocus,
    readStillFocus,
    STILL_FOCUS_KEY,
    stillCrops,
    stillFocusFor,
  } from '$lib/page-builder/kit/model/still-focus';
  import { deriveOfferPaths } from '$lib/page-builder/offer-paths';
  import type { OfferChoices } from './offer-field';
  import { orgGrounds, orgShader } from '$lib/page-builder/org-grounds';
  import { pageBuilder } from '$lib/page-builder/page-builder-store.svelte';
  import { isImageRef, withFocus } from '$lib/page-builder/page-images';
  import { pageGrounds } from '$lib/page-builder/render/brand-overrides';
  import type { JourneySalesContext } from '$lib/page-builder/render/types';
  import * as m from '$paraglide/messages';
  import FieldControl from './FieldControl.svelte';
  import { fieldsForLayout, sameValue } from './field-values';
  import FocalPointField from './FocalPointField.svelte';
  import ImageField from './ImageField.svelte';
  import IncludedField from './IncludedField.svelte';
  import LayoutPicker from './LayoutPicker.svelte';
  import { sectionIcon } from './outline';
  import SchemeSwatches from './SchemeSwatches.svelte';
  import SpacingControl from './SpacingControl.svelte';

  interface Props {
    page: KitPage;
    section: KitSection;
    context: JourneySalesContext;
    brandOverrides?: BrandTokenOverrides | null;
    theme?: 'light' | 'dark';
    /** Whether the offer read has answered (`BuilderSession.offerRead`). */
    offerRead?: 'read' | 'loading' | 'failed';
    /** What the space's Drawn page does otherwise with it (`drawn-notes`). */
    drawnNote?: string | null;
    onDuplicate: (id: string) => void;
    onToggle: (id: string) => void;
    onDelete: (id: string) => void;
  }

  const {
    page,
    section,
    context,
    brandOverrides = null,
    theme,
    offerRead = 'read',
    drawnNote = null,
    onDuplicate,
    onToggle,
    onDelete,
  }: Props = $props();

  const id = $props.id();

  /**
   * Types with a backdrop of their own — the hero's media, the call to
   * action's own background field (01 A5) — take no generic one, and nor
   * does a simple section, which takes its neighbour's ground (03 X64):
   * `SectionShell`'s own lists, imported, so the two cannot drift.
   */
  const BACKGROUND: BlockField = {
    key: 'background',
    label: m.studio_page_editor_background_title(),
    hint: m.studio_page_editor_background_hint(),
    control: 'image',
    decorative: true,
  };

  /**
   * A background covers its band, whose shape is its contents' height
   * across the screen, so no one cut is every band's: these are the middle
   * band of the ones measured, five section types in every Style at 1440
   * and 390 (Codex-61zsk.58).
   */
  const BACKGROUND_CROPS: readonly FocalCrop[] = [
    { at: 'wide', ratio: '7 / 5' },
    { at: 'phone', ratio: '1 / 2' },
  ];

  // Pinned for the life of this inspector, which Inspector re-creates for
  // every section (`{#key section.id}`). A write that arrives after the
  // creator has moved on — an image upload finishing, say — must land on the
  // section it was made for, never on whichever one the parent shows now
  // (Codex-61zsk review).
  const sectionId = untrack(() => section.id);

  /** A field's value: `section`'s while on screen, the store's once moved on. */
  function valueOf(key: string): unknown {
    if (section.id === sectionId) return section.props[key];
    return pageBuilder.sections.find((s) => s.id === sectionId)?.props[key];
  }

  const background = $derived(valueOf(BACKGROUND.key));

  const definition = $derived(DEFINITIONS[section.type]);
  const Glyph = $derived(sectionIcon(section.type));
  const style = $derived(resolveStyle(page.design));
  const hidden = $derived(section.enabled === false);

  // The colour the canvas draws (03 X48, X50): the org's moving background,
  // and the band its ground is in, as Canvas hands them to the page.
  const drawn = $derived.by(() => {
    const pending = brandEditor.isOpen ? brandEditor.pending : null;
    return {
      orgShader: orgShader(appPage.data.org, pending),
      grounds: resolveGroundBands(
        orgGrounds(appPage.data.org, pending),
        pageGrounds(brandOverrides)
      ),
    };
  });

  // Who may open Brand, where an org with no moving background is pointed
  // (Codex-61zsk.73): the role the studio layout already resolved, the one
  // Brand's own guard reads (`studio/brand/+page.server.ts`).
  const canEditBrand = $derived.by(() => {
    const role: unknown = appPage.data.userRole;
    return role === 'admin' || role === 'owner';
  });

  /** A hidden section is not on the page, so it has no neighbour to step back from. */
  function resolvedIn(target: KitPage) {
    return resolveSections(target, drawn).find((s) => s.id === section.id);
  }

  const current = $derived(resolvedIn(page));
  const simple = $derived(SIMPLE_SECTIONS.has(section.type));
  const takesBackground = $derived(!OWN_BACKDROP.has(section.type) && !simple);

  // The neighbours the canvas draws around this section, for the notes a
  // simple section's joins need.
  const around = $derived.by(() => {
    const drawnSections = resolveSections(page, drawn);
    const at = drawnSections.findIndex((s) => s.id === section.id);
    return at === -1
      ? { above: undefined, below: undefined }
      : { above: drawnSections[at - 1], below: drawnSections[at + 1] };
  });
  const joinNote = $derived(
    !simple || section.design?.scheme !== undefined
      ? null
      : current?.join === 'above'
        ? m.studio_page_editor_colour_matches_above()
        : current?.join === 'below'
          ? m.studio_page_editor_colour_matches_below()
          : null
  );
  const breakNotes = $derived.by(() => {
    if (section.type !== 'break' || !current) return [];
    const notes: string[] = [];
    // It takes the band above, so the colour changes at its foot.
    if (around.below && around.below.scheme !== current.scheme) {
      notes.push(m.studio_page_editor_break_ground_change());
    }
    if (around.above?.type === 'break' || around.below?.type === 'break') {
      notes.push(m.studio_page_editor_break_twice());
    }
    return notes;
  });
  const headingFallback = $derived(section.type === 'heading' && current?.join === 'above');
  const layout = $derived(current?.layout ?? resolveLayout(section.type, section.variant, style));
  // Layered stages draws the course's practices as What's inside's cards, so
  // a page with both shows every card twice. Advice only: nothing is hidden.
  const repeatsInside = $derived(
    section.type === 'curriculum' &&
      layout === 'layered' &&
      page.sections.some((s) => s.type === 'inside' && s.enabled !== false)
  );
  const scheme = $derived(
    current?.scheme ??
      resolveScheme(section.type, section.design, style, drawn, page.design.dials?.colour)
  );
  const spacing = $derived(
    current?.spacing ?? resolveSpacing(section.design, layout, page.design.dials?.spacing)
  );
  const styleLayout = $derived(resolveLayout(section.type, undefined, style));
  const styleScheme = $derived.by(() => {
    const unset = {
      ...page,
      sections: page.sections.map((s) =>
        s.id === section.id ? { ...s, design: { ...s.design, scheme: undefined } } : s
      ),
    };
    return (
      resolvedIn(unset)?.scheme ??
      resolveScheme(section.type, undefined, style, drawn, page.design.dials?.colour)
    );
  });
  // Item fields follow the layout too: a benefits tile's image only shows in `grid`.
  // A field may belong to some Styles only (a Break's mark, 03 X64).
  const fields = $derived(
    fieldsForLayout(
      definition.fields.filter((field) => !field.styles || field.styles.includes(style)),
      layout
    ).map((field) =>
      field.itemFields
        ? { ...field, itemFields: fieldsForLayout(field.itemFields, layout) }
        : field
    )
  );
  // The course still the section draws, read as its block reads it from the
  // streamed preview, so the point is placed on the picture the canvas shows
  // (Codex-61zsk.73). Offered under the field the definition names, when it
  // is on screen, or in a group of its own; not at all with no still.
  const stillFocus = $derived.by(() => {
    const spec = definition.stillFocus;
    if (!spec) return null;
    const still = spec.still(section.props, settled(context.sellPreview), context);
    if (!still) return null;
    return {
      still,
      under: fields.some((field) => field.key === spec.under) ? spec.under : undefined,
      crops: stillCrops(spec.focalLayouts, layout, style),
      point: stillFocusFor(readStillFocus(valueOf(STILL_FOCUS_KEY)), still),
    };
  });
  // The entry this layout draws larger than the rest, its row tagged "Leads"
  // (Codex-61zsk.58); the definition knows, nothing is stored.
  const leading = $derived(definition.leadingItem?.(section.props, layout, context) ?? null);
  // The page's live ways in, for an `offer` field (Codex-61zsk.14): the very
  // derivation the pricing block draws from, so the field offers exactly the
  // options the page shows.
  // An unread offer is null, the same as no offer: the picker is told which.
  const offerPaths: OfferChoices = $derived(
    offerRead === 'read' ? deriveOfferPaths(context.offer, context.course) : offerRead
  );
  // Pricing's "What's included" (Codex-61zsk.73): the course counted as the
  // canvas counts it, and whether the offer draws the list there.
  const included = $derived(
    section.type === 'pricing'
      ? {
          facts: courseFacts(context.stages),
          shown: drawsIncluded(pricingView(context, section.props).paths.length),
        }
      : null
  );

  function writeProp(key: string, value: unknown): void {
    // Deleted by the time a slow write arrived: there is nothing to write to.
    if (!pageBuilder.sections.some((s) => s.id === sectionId)) return;
    if (sameValue(valueOf(key), value)) return;
    pageBuilder.setSectionProp(sectionId, key, value);
  }

  function rename(next: string): void {
    const name = next.trim() ? next : undefined;
    if ((section.name ?? undefined) === name) return;
    const sections = $state.snapshot(pageBuilder.sections).map((s) => {
      if (s.id !== sectionId) return s;
      const { name: _old, ...rest } = s;
      return name === undefined ? rest : { ...rest, name };
    });
    pageBuilder.updateMeta('sections', sections);
  }
</script>

<!-- A course still's point is kept with the section, with the still it was set on. -->
{#snippet stillControl(target: NonNullable<typeof stillFocus>)}
  <FocalPointField
    still={target.still}
    focus={target.point}
    crops={target.crops}
    onChange={(next) => writeProp(STILL_FOCUS_KEY, placeStillFocus(target.still, next))}
  />
{/snippet}

<div class="section-inspector" data-type={section.type}>
  <header class="section-inspector__head">
    <span class="section-inspector__icon" aria-hidden="true"><Glyph size={18} /></span>
    <div class="section-inspector__heading">
      <h2 class="section-inspector__title">{definition.label}</h2>
      <p class="section-inspector__description">{definition.description}</p>
    </div>
  </header>

  <div class="section-inspector__name">
    <label class="section-inspector__label" for="{id}-name">
      {m.studio_page_editor_section_name()}
    </label>
    <input
      id="{id}-name"
      class="section-inspector__input"
      type="text"
      maxlength="60"
      placeholder={definition.label}
      value={section.name ?? ''}
      aria-describedby="{id}-name-hint"
      oninput={(event) => rename(event.currentTarget.value)}
    />
    <p class="section-inspector__hint" id="{id}-name-hint">
      {m.studio_page_editor_section_name_hint()}
    </p>
  </div>

  {#if hidden}
    <p class="section-inspector__notice" role="status">{m.studio_page_editor_section_hidden()}</p>
  {/if}

  {#if definition.layouts.length > 1}
    <section class="section-inspector__group" aria-labelledby="{id}-layout">
      <h3 class="section-inspector__group-title" id="{id}-layout">
        {m.studio_page_editor_layout_title()}
      </h3>
      <LayoutPicker
        {page}
        {section}
        layouts={definition.layouts}
        value={layout}
        styleDefault={styleLayout}
        {scheme}
        {context}
        {brandOverrides}
        {theme}
        onChoose={(next) => pageBuilder.setSectionLayout(section.id, next)}
      />
      {#if repeatsInside}
        <p class="section-inspector__hint" data-note="repeat">{m.studio_page_editor_layout_repeat()}</p>
      {/if}
    </section>
  {/if}

  <section class="section-inspector__group" aria-labelledby="{id}-colour">
    <h3 class="section-inspector__group-title" id="{id}-colour">
      {m.studio_page_editor_colour_title()}
    </h3>
    {#if section.type === 'break'}
      <p class="section-inspector__hint">{m.studio_page_editor_break_colour()}</p>
    {:else}
      <SchemeSwatches
        {style}
        {theme}
        {brandOverrides}
        value={scheme}
        styleDefault={styleScheme}
        chosen={section.design?.scheme !== undefined}
        onChoose={(next) => pageBuilder.setSectionStyle(section.id, { scheme: next })}
        onReset={() => pageBuilder.setSectionStyle(section.id, { scheme: undefined })}
        orgShader={drawn.orgShader}
        {canEditBrand}
      />
      {#if joinNote}
        <p class="section-inspector__hint" data-note="join">{joinNote}</p>
      {:else if simple && section.design?.scheme !== undefined}
        <p class="section-inspector__hint" data-note="own">{m.studio_page_editor_colour_own()}</p>
      {/if}
      {#if headingFallback}
        <p class="section-inspector__hint" data-note="heading">{m.studio_page_editor_heading_fallback()}</p>
      {/if}
    {/if}
  </section>

  {#if takesBackground}
    <div class="section-inspector__group" data-control="background">
      <h3 class="section-inspector__group-title" id="{id}-background">
        {BACKGROUND.label}
      </h3>
      <ImageField
        field={BACKGROUND}
        value={valueOf(BACKGROUND.key)}
        onChange={(next) => writeProp(BACKGROUND.key, next)}
        mediaBaseUrl={context.mediaBaseUrl}
        decorative
        labelledby="{id}-background"
      />
      {#if isImageRef(background)}
        {@const image = background}
        <FocalPointField
          {image}
          mediaBaseUrl={context.mediaBaseUrl}
          crops={BACKGROUND_CROPS}
          onChange={(next) => writeProp(BACKGROUND.key, withFocus(image, next))}
        />
      {/if}
    </div>
  {/if}

  <section class="section-inspector__group" aria-labelledby="{id}-spacing">
    <h3 class="section-inspector__group-title" id="{id}-spacing">
      {m.studio_page_editor_spacing_title()}
    </h3>
    <SpacingControl
      value={spacing}
      chosen={section.design?.spacing !== undefined}
      fromPage={spacingSource(section.design, layout, page.design.dials?.spacing) === 'page'}
      onChoose={(next) => pageBuilder.setSectionStyle(section.id, { spacing: next })}
      onReset={() => pageBuilder.setSectionStyle(section.id, { spacing: undefined })}
    />
    {#each breakNotes as note (note)}
      <p class="section-inspector__hint" data-note="break">{note}</p>
    {/each}
  </section>

  {#if fields.length > 0}
    <section class="section-inspector__group" aria-labelledby="{id}-content">
      <h3 class="section-inspector__group-title" id="{id}-content">
        {m.studio_page_editor_content_title()}
      </h3>
      <div class="section-inspector__fields">
        {#each fields as field (field.key)}
          <FieldControl
            {field}
            value={valueOf(field.key)}
            onChange={(next) => writeProp(field.key, next)}
            mediaBaseUrl={context.mediaBaseUrl}
            {layout}
            {sectionId}
            leading={field.key === 'items' ? leading : null}
            {offerPaths}
          />
          {#if stillFocus && field.key === stillFocus.under}
            {@render stillControl(stillFocus)}
          {/if}
        {/each}
        {#if included}
          <IncludedField
            value={valueOf('included')}
            facts={included.facts}
            shown={included.shown}
            onChange={(next) => writeProp('included', next)}
          />
        {/if}
      </div>
    </section>
  {/if}

  {#if stillFocus && !stillFocus.under}
    <section class="section-inspector__group" aria-labelledby="{id}-still" data-control="still-focus">
      <h3 class="section-inspector__group-title" id="{id}-still">
        {m.studio_page_editor_focus_still_title()}
      </h3>
      {@render stillControl(stillFocus)}
    </section>
  {/if}

  <footer class="section-inspector__actions">
    <button type="button" class="section-inspector__action" onclick={() => onDuplicate(section.id)}>
      <CopyIcon size={16} />
      {m.studio_builder_inspector_duplicate()}
    </button>
    <button
      type="button"
      class="section-inspector__action"
      aria-pressed={hidden}
      onclick={() => onToggle(section.id)}
    >
      {#if hidden}<EyeIcon size={16} />{:else}<EyeOffIcon size={16} />{/if}
      {hidden ? m.studio_page_editor_section_show() : m.studio_page_editor_section_hide()}
    </button>
    <button
      type="button"
      class="section-inspector__action"
      data-kind="danger"
      onclick={() => onDelete(section.id)}
    >
      <TrashIcon size={16} />
      {m.studio_builder_inspector_delete()}
    </button>
  </footer>

  <!-- At the foot, and pinned there: a note above the boxes would go as the
       creator types, and take the box they type in with it. -->
  {#if drawnNote && !hidden}
    <p class="section-inspector__drawn" data-note="drawn">{drawnNote}</p>
  {/if}
</div>

<style>
  .section-inspector {
    display: grid;
    gap: var(--space-5);
    padding: var(--space-4);
    color: var(--color-text);
  }

  .section-inspector__head {
    display: flex;
    align-items: flex-start;
    gap: var(--space-3);
  }

  .section-inspector__icon {
    display: grid;
    place-items: center;
    flex: none;
    inline-size: var(--space-8);
    block-size: var(--space-8);
    border-radius: var(--radius-sm);
    background: color-mix(in oklab, var(--color-text) 7%, transparent);
    color: var(--color-text-secondary);
  }

  .section-inspector__heading {
    display: grid;
    gap: var(--space-0-5);
    min-inline-size: 0;
  }

  .section-inspector__title {
    margin: 0;
    font-family: var(--font-sans);
    font-size: var(--text-lg);
    font-weight: var(--font-semibold);
    line-height: var(--leading-tight);
  }

  .section-inspector__description,
  .section-inspector__hint {
    margin: 0;
    font-size: var(--text-xs);
    line-height: var(--leading-normal);
    color: var(--color-text-secondary);
  }

  .section-inspector__name,
  .section-inspector__group {
    display: grid;
    gap: var(--space-2);
  }

  .section-inspector__label {
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
  }

  .section-inspector__input {
    inline-size: 100%;
    min-block-size: var(--space-10);
    padding: var(--space-2) var(--space-3);
    border: var(--border-width) var(--border-style) var(--color-border-strong);
    border-radius: var(--radius-md);
    background: var(--color-background);
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
  }

  .section-inspector__input:focus-visible {
    outline: var(--border-width-thick) solid var(--color-text);
    outline-offset: var(--border-width);
  }

  .section-inspector__notice {
    margin: 0;
    padding: var(--space-2) var(--space-3);
    border-radius: var(--radius-md);
    background: color-mix(in oklab, var(--color-text) 7%, transparent);
    font-size: var(--text-sm);
  }

  /* Later in the tree than the controls, so it paints over them as they pass. */
  .section-inspector__drawn {
    position: sticky;
    inset-block-end: 0;
    margin: 0 calc(-1 * var(--space-4)) calc(-1 * var(--space-4));
    padding: var(--space-3) var(--space-4);
    border-block-start: var(--border-width) var(--border-style) var(--color-border);
    background: var(--color-surface);
    font-size: var(--text-sm);
    line-height: var(--leading-normal);
  }

  .section-inspector__group {
    padding-block-start: var(--space-4);
    border-block-start: var(--border-width) var(--border-style) var(--color-border);
  }

  .section-inspector__group-title {
    margin: 0;
    font-family: var(--font-sans);
    font-size: var(--text-sm);
    font-weight: var(--font-semibold);
  }

  .section-inspector__fields {
    display: grid;
    gap: var(--space-4);
  }

  .section-inspector__actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    padding-block-start: var(--space-4);
    border-block-start: var(--border-width) var(--border-style) var(--color-border);
  }

  .section-inspector__action {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    min-block-size: var(--space-8);
    padding: 0 var(--space-3);
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-md);
    background: transparent;
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
    cursor: pointer;
  }

  .section-inspector__action:hover {
    background: color-mix(in oklab, var(--color-text) 6%, transparent);
  }

  .section-inspector__action[data-kind='danger']:hover {
    border-color: var(--color-error);
  }

  .section-inspector__action:focus-visible {
    outline: var(--border-width-thick) solid var(--color-text);
    outline-offset: var(--focus-offset);
  }
</style>
