<!--
  @component BrandEditorFront

  "Your selling page", the brand studio rail's last Page control
  (Org Home epic 12, Codex-4mxee.12.3; prototype H `home/kit/settings.js`
  groups 3 to 5): what the org mainly makes, what its selling page opens
  with, and the page itself: its look, its words, the button, what stands
  behind the words (with the org's own picture), each block's layout and
  whether it shows, and up to three quotes.

  Every choice that would break is greyed with its reason (`front-editor`),
  read from what the framed Front reports it has (`previewFrontFacts`).
  Until the preview reports, nothing is greyed by what the org has; the
  page still falls back.

  Writes go to the store's pending brand: the settings as `front`, focus and
  lead as two token keys through `updateField('tokenOverrides', …)` (never
  the per-theme writer: they are one choice for both themes). The route
  saves them with the brand. The picture is an upload of its own, stored at
  once, and the preview reloads to show it (`onsaved`).
-->
<script lang="ts">
  import { FRONT_LIMITS, FRONT_LOOK_DEFAULTS } from '@codex/validation/pure';
  import type { FrontSettings } from '@codex/validation';
  import { brandEditor, previewFrontFacts } from '$lib/brand-editor';
  import {
    blockRows,
    CTA_CHOICES,
    FOCUS_CHOICES,
    FRONT_PICTURE_TYPES,
    type FrontFacts,
    LAYOUT_LABELS,
    LEAD_CHOICES,
    LOOK_CHOICES,
    leadNa,
    MEDIA_SAYS,
    mediaNa,
    pairNote,
    shownMedia,
    shownTop,
    withCta,
    withFocus,
    withLayout,
    withLead,
    withLook,
    withQuote,
    withShown,
    withWords,
  } from '$lib/front/front-editor';
  import { focusAndLead, frames, lookOf, type MediaKind } from '$lib/front/front-model';
  import { deleteFrontPicture, uploadFrontPictureForm } from '$lib/remote/branding.remote';
  import { keepPage, sayLost } from '$lib/utils/remote-form';
  import { shrinkPhotoInput } from '$lib/utils/shrink-photo';

  interface Props {
    /** The picture was stored or taken away: the route reloads the preview. */
    onsaved?: () => void;
  }

  const { onsaved }: Props = $props();

  const uid = $props.id();

  /** Before the preview reports, nothing is greyed by what the org has. */
  const ASSUMED: FrontFacts = {
    film: true,
    filmFrame: true,
    picture: true,
    pictures: { work: true, portal: true, person: true },
    free: true,
    portal: true,
    subjects: true,
    person: true,
    several: true,
  };
  const facts = $derived(previewFrontFacts.current ?? ASSUMED);
  const reported = $derived(previewFrontFacts.current !== null);

  const settings = $derived<FrontSettings>(brandEditor.pending?.front ?? {});
  const overrides = $derived(brandEditor.pending?.tokenOverrides ?? {});
  const chosen = $derived(focusAndLead(overrides));
  const look = $derived(lookOf(settings));
  const asked = $derived<MediaKind>(settings.layouts?.media ?? FRONT_LOOK_DEFAULTS[look].media);
  const media = $derived(shownMedia(settings, chosen.lead, facts));
  const mediaReasons = $derived(mediaNa(look, chosen.lead, facts));
  const leadReasons = $derived(leadNa(facts));
  const rows = $derived(blockRows(settings, chosen.lead, facts));
  const fell = $derived(
    (settings.layouts?.top ?? FRONT_LOOK_DEFAULTS[look].top) === 'side' &&
      shownTop(settings, chosen.lead, facts) !== 'side'
  );
  const cta = $derived(settings.cta ?? 'join');
  const quotes = $derived(settings.quotes ?? []);
  const note = $derived(settings.note ?? []);

  /** The block row left open, so it stays open as the controls draw again. */
  let open = $state<string | null>(null);

  function write(next: FrontSettings): void {
    brandEditor.updateField('front', next);
  }
  function writeOverrides(next: Record<string, string | null>): void {
    brandEditor.updateField('tokenOverrides', next);
  }

  /**
   * The first choice in a row greyed for this reason: the reason is said once,
   * under it, and every choice it greys points there (one person greys both of
   * Who's layouts with the same words).
   */
  function saidBy(choices: readonly { value: string; na?: string }[], na: string): string | undefined {
    return choices.find((c) => c.na === na)?.value;
  }

  const MEDIA_ORDER: MediaKind[] = ['world', 'picture', 'film', 'none'];

  // ── A quote being written: kept here until it is whole ──
  let quoteText = $state('');
  let quoteBy = $state('');
  let quotePermission = $state(false);
  const quoteWhole = $derived(
    quoteText.trim() !== '' && quoteBy.trim() !== '' && quotePermission
  );
  function addQuote(): void {
    if (!quoteWhole) return;
    write(
      withQuote(settings, quotes.length, {
        text: quoteText.trim(),
        by: quoteBy.trim(),
        permission: true,
      })
    );
    quoteText = '';
    quoteBy = '';
    quotePermission = false;
  }

  function setNote(i: number, value: string): void {
    const next = [note[0] ?? '', note[1] ?? ''];
    next[i] = value;
    const kept = next.filter((p) => p.trim() !== '');
    write({ ...settings, note: kept.length > 0 ? kept : undefined });
  }

  // ── The picture: stored at once, as the logo is ──
  const orgId = $derived(brandEditor.orgId ?? '');
  let fileInput: HTMLInputElement | undefined = $state();
  let pictureForm: HTMLFormElement | undefined = $state();
  let pictureError = $state<string | null>(null);
  let removing = $state(false);
  const uploading = $derived(uploadFrontPictureForm.pending > 0);
  const pictureAttrs = keepPage(uploadFrontPictureForm, (thrown) => {
    if (fileInput) fileInput.value = '';
    sayLost(thrown);
  });
  let sent = false;
  $effect(() => {
    const result = uploadFrontPictureForm.result;
    if (!sent || uploadFrontPictureForm.pending > 0 || !result) return;
    sent = false;
    if (result.success) {
      pictureError = null;
      if (fileInput) fileInput.value = '';
      onsaved?.();
    } else {
      pictureError = result.error;
    }
  });

  async function choosePicture(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const picked = input.files?.[0];
    if (!picked) return;
    if (!FRONT_PICTURE_TYPES.includes(picked.type)) {
      pictureError = 'A picture must be PNG, JPEG or WebP.';
      return;
    }
    // Shrunk first, as every still upload is (Codex-kk9nv.12): a phone photo
    // is over the size and the pixels the server takes until it is redrawn.
    const file = (await shrinkPhotoInput(input)) ?? picked;
    if (file.size > 5 * 1024 * 1024) {
      pictureError = 'A picture must be less than 5MB.';
      return;
    }
    pictureError = null;
    sent = true;
    pictureForm?.requestSubmit();
  }

  async function removePicture(): Promise<void> {
    if (!orgId || removing) return;
    removing = true;
    pictureError = null;
    try {
      await deleteFrontPicture(orgId);
      onsaved?.();
    } catch (error) {
      pictureError = error instanceof Error ? error.message : 'Could not take the picture away.';
    } finally {
      removing = false;
    }
  }
</script>

<div class="fe" data-front-editor>
  <p class="fe__help">
    What someone sees before they join. Every change here shows it to a visitor in the
    preview.
  </p>

  <fieldset class="fe__group" data-fe="focus">
    <legend class="fe__legend">What you mainly make</legend>
    <p class="fe__help">
      Shapes the Home for the people inside: the order of the rows and the shape of the
      covers.
    </p>
    <div class="fe__opts">
      {#each FOCUS_CHOICES as c (c.value)}
        <label class="fe__opt">
          <input
            type="radio"
            name="{uid}-focus"
            value={c.value}
            checked={chosen.focus === c.value}
            onchange={() => writeOverrides(withFocus(overrides, c.value))}
          />
          <span><b>{c.label}</b><i>{c.says}</i></span>
        </label>
      {/each}
    </div>
  </fieldset>

  <fieldset class="fe__group" data-fe="lead">
    <legend class="fe__legend">Your selling page opens with</legend>
    <p class="fe__help">What a visitor sees first.</p>
    <div class="fe__opts">
      {#each LEAD_CHOICES as c (c.value)}
        {@const why = leadReasons[c.value]}
        <label class="fe__opt" data-na={why ? '' : undefined}>
          <input
            type="radio"
            name="{uid}-lead"
            value={c.value}
            checked={chosen.lead === c.value}
            disabled={!!why}
            aria-describedby={why ? `${uid}-lead-${c.value}` : undefined}
            onchange={() => writeOverrides(withLead(overrides, chosen.focus, c.value))}
          />
          <span>
            <b>{c.label}</b><i>{c.says}</i>
            {#if why}<em id="{uid}-lead-{c.value}">{why}</em>{/if}
          </span>
        </label>
      {/each}
    </div>
    <p class="fe__note" aria-live="polite">{pairNote(chosen.focus, chosen.lead, facts)}</p>
  </fieldset>

  <fieldset class="fe__group" data-fe="look">
    <legend class="fe__legend">Its look</legend>
    <div class="fe__opts">
      {#each LOOK_CHOICES as c (c.value)}
        <label class="fe__opt">
          <input
            type="radio"
            name="{uid}-look"
            value={c.value}
            checked={look === c.value}
            onchange={() => write(withLook(settings, c.value))}
          />
          <span><b>{c.label}</b><i>{c.says}</i></span>
        </label>
      {/each}
    </div>
  </fieldset>

  <fieldset class="fe__group" data-fe="words">
    <legend class="fe__legend">Your words</legend>
    <label class="fe__field">
      <span class="fe__label">
        Headline <small>{(settings.say ?? '').length} of {FRONT_LIMITS.say}</small>
      </span>
      <input
        name="say"
        maxlength={FRONT_LIMITS.say}
        value={settings.say ?? ''}
        placeholder="The body is the portal."
        autocomplete="off"
        oninput={(e) => write(withWords(settings, 'say', e.currentTarget.value))}
      />
    </label>
    <label class="fe__field">
      <span class="fe__label">
        The line under it <small>{(settings.line ?? '').length} of {FRONT_LIMITS.line}</small>
      </span>
      <textarea
        name="line"
        maxlength={FRONT_LIMITS.line}
        rows="3"
        value={settings.line ?? ''}
        placeholder="What you make, in a line."
        oninput={(e) => write(withWords(settings, 'line', e.currentTarget.value))}
      ></textarea>
    </label>
    <span class="fe__label" id="{uid}-cta">The button</span>
    <div class="fe__chips" role="radiogroup" aria-labelledby="{uid}-cta">
      {#each CTA_CHOICES as c (c.value)}
        <label class="fe__chip">
          <input
            type="radio"
            name="{uid}-cta"
            value={c.value}
            checked={cta === c.value}
            onchange={() => write(withCta(settings, c.value))}
          />
          <span>{c.label}</span>
        </label>
      {/each}
    </div>
    {#if cta === 'own'}
      <label class="fe__field">
        <span class="fe__label">
          Your words for the button
          <small>{(settings.ctaWords ?? '').length} of {FRONT_LIMITS.ctaWords}</small>
        </span>
        <input
          name="ctaWords"
          maxlength={FRONT_LIMITS.ctaWords}
          value={settings.ctaWords ?? ''}
          placeholder="Come inside"
          autocomplete="off"
          oninput={(e) => write(withWords(settings, 'ctaWords', e.currentTarget.value))}
        />
      </label>
      <p class="fe__help">
        The line under the button always says it is free, and that there is no card.
      </p>
    {/if}
  </fieldset>

  <fieldset class="fe__group" data-fe="media">
    <legend class="fe__legend">Behind your words</legend>
    <div class="fe__opts">
      {#each MEDIA_ORDER as kind (kind)}
        {@const why = mediaReasons[kind]}
        <label class="fe__opt" data-na={why ? '' : undefined}>
          <input
            type="radio"
            name="{uid}-media"
            value={kind}
            checked={media === kind}
            disabled={!!why}
            aria-describedby={why ? `${uid}-media-${kind}` : undefined}
            onchange={() => write(withLayout(settings, 'media', kind))}
          />
          <span>
            <b>{LAYOUT_LABELS.media[kind]}</b><i>{MEDIA_SAYS[kind]}</i>
            {#if why}<em id="{uid}-media-{kind}">{why}</em>{/if}
          </span>
        </label>
      {/each}
    </div>
    {#if asked !== media && !(look === 'letter' && asked === 'world')}
      <p class="fe__note" data-fe-fell="media">
        The page draws {LAYOUT_LABELS.media[media].toLowerCase()} until it has what
        {LAYOUT_LABELS.media[asked].toLowerCase()} needs.
      </p>
    {/if}
    {#if fell}
      <p class="fe__note" data-fe-fell="top">
        With nothing to frame, your first screen is
        {LAYOUT_LABELS.top[shownTop(settings, chosen.lead, facts)].toLowerCase()} instead of
        beside a framed picture.
      </p>
    {/if}

    <div class="fe__picture" data-fe="picture">
      <span class="fe__label">Your picture</span>
      <p class="fe__help">
        {#if reported && facts.picture}
          Your own picture is in the preview. It stands behind your words when you pick A
          picture, and frames your film.
        {:else}
          Add a picture of your own: a landscape or an object reads best behind words.
        {/if}
      </p>
      {#if orgId}
        <form
          bind:this={pictureForm}
          {...pictureAttrs}
          enctype="multipart/form-data"
          class="fe__upload"
        >
          <input type="hidden" name="orgId" value={orgId} />
          <label class="fe__button">
            <input
              bind:this={fileInput}
              {...uploadFrontPictureForm.fields.picture.as('file')}
              accept={FRONT_PICTURE_TYPES.join(',')}
              onchange={choosePicture}
              disabled={uploading}
            />
            <span>
              {uploading ? 'Adding…' : reported && facts.picture ? 'Replace it' : 'Add a picture'}
            </span>
          </label>
          {#if reported && facts.picture}
            <button
              type="button"
              class="fe__button"
              onclick={removePicture}
              disabled={removing || uploading}
            >
              {removing ? 'Taking it away…' : 'Take it away'}
            </button>
          {/if}
        </form>
      {/if}
      {#if pictureError}
        <p class="fe__error" role="alert">{pictureError}</p>
      {/if}
      {#if frames(media) || (reported && facts.picture)}
        <label class="fe__field">
          <span class="fe__label">
            Describe it, for people who cannot see it
            <small>{(settings.pictureAlt ?? '').length} of {FRONT_LIMITS.pictureAlt}</small>
          </span>
          <input
            name="pictureAlt"
            maxlength={FRONT_LIMITS.pictureAlt}
            value={settings.pictureAlt ?? ''}
            autocomplete="off"
            oninput={(e) => write(withWords(settings, 'pictureAlt', e.currentTarget.value))}
          />
        </label>
      {/if}
    </div>
  </fieldset>

  <fieldset class="fe__group" data-fe="blocks">
    <legend class="fe__legend">The blocks, in their order</legend>
    <p class="fe__help">
      The order never changes (if you mainly make portals, your portal comes before the
      taste). The first and the last are always there; the two with a switch are yours to
      show.
    </p>
    <ol class="fe__blocks">
      {#each rows as row (row.key)}
        <li data-fe-block={row.key} data-off={row.off ? '' : undefined}>
          <details
            open={open === row.key}
            ontoggle={(e) => {
              if (e.currentTarget.open) open = row.key;
              else if (open === row.key) open = null;
            }}
          >
            <summary>
              <b>{row.job}</b>
              <span class="fe__tag">{row.rule}</span>
              <span class="fe__pick">{row.picked}</span>
            </summary>
            <div class="fe__body">
              {#if row.switchable}
                <label class="fe__switch">
                  <input
                    type="checkbox"
                    checked={!row.off}
                    onchange={(e) =>
                      write(
                        withShown(settings, row.key === 'who' ? 'who' : 'proof', e.currentTarget.checked)
                      )}
                  />
                  <span>Show it</span>
                </label>
              {/if}
              {#if row.needs}<p class="fe__help">{row.needs}</p>{/if}
              {#if !row.off}
                <div class="fe__chips" role="radiogroup" aria-label="{row.job}: its layout">
                  {#each row.choices as c (c.value)}
                    <label class="fe__chip" data-na={c.na ? '' : undefined}>
                      <input
                        type="radio"
                        name="{uid}-fl-{row.key}"
                        value={c.value}
                        checked={row.now === c.value}
                        disabled={!!c.na}
                        aria-describedby={c.na ? `${uid}-na-${row.key}-${saidBy(row.choices, c.na)}` : undefined}
                        onchange={() => write(withLayout(settings, row.key, c.value))}
                      />
                      <span>{c.label}</span>
                    </label>
                  {/each}
                </div>
                {#each row.choices.filter((c) => c.na && saidBy(row.choices, c.na) === c.value) as c (c.value)}
                  <p class="fe__na" id="{uid}-na-{row.key}-{c.value}">{c.na}</p>
                {/each}
                {#if row.key === 'who' && row.now === 'letter'}
                  {#each [0, 1] as i (i)}
                    <label class="fe__field">
                      <span class="fe__label">
                        {i === 0 ? 'Your note' : 'And a second paragraph'}
                        <small>{(note[i] ?? '').length} of {FRONT_LIMITS.notePara}</small>
                      </span>
                      <textarea
                        maxlength={FRONT_LIMITS.notePara}
                        rows="3"
                        value={note[i] ?? ''}
                        oninput={(e) => setNote(i, e.currentTarget.value)}
                      ></textarea>
                    </label>
                  {/each}
                  <p class="fe__help">With no note, the letter is your bio.</p>
                {/if}
                {#if row.key === 'proof'}
                  <ul class="fe__quotes">
                    {#each quotes as q, i (i)}
                      <li>
                        <blockquote>{q.text}</blockquote>
                        <span>{q.by}</span>
                        <button
                          type="button"
                          class="fe__button"
                          onclick={() => write(withQuote(settings, i, null))}
                        >
                          Take it away
                        </button>
                      </li>
                    {/each}
                  </ul>
                  {#if quotes.length === 0}
                    <p class="fe__help">Shows once you add a quote.</p>
                  {/if}
                  {#if quotes.length < FRONT_LIMITS.quotes}
                    <div class="fe__quote" data-fe="quote">
                      <label class="fe__field">
                        <span class="fe__label">
                          What they said
                          <small>{quoteText.length} of {FRONT_LIMITS.quote}</small>
                        </span>
                        <textarea maxlength={FRONT_LIMITS.quote} rows="3" bind:value={quoteText}
                        ></textarea>
                      </label>
                      <label class="fe__field">
                        <span class="fe__label">
                          Who said it <small>{quoteBy.length} of {FRONT_LIMITS.quoteBy}</small>
                        </span>
                        <input maxlength={FRONT_LIMITS.quoteBy} autocomplete="off" bind:value={quoteBy} />
                      </label>
                      <label class="fe__switch">
                        <input type="checkbox" bind:checked={quotePermission} />
                        <span>I have their permission to show this</span>
                      </label>
                      <button
                        type="button"
                        class="fe__button"
                        disabled={!quoteWhole}
                        onclick={addQuote}
                      >
                        Add the quote
                      </button>
                    </div>
                  {/if}
                {/if}
              {/if}
            </div>
          </details>
        </li>
      {/each}
    </ol>
  </fieldset>

  <p class="fe__default">
    Default: each look's own layouts, shown as the ones picked. Your words, when empty, are
    the page's own.
  </p>
</div>

<style>
  .fe {
    display: flex;
    flex-direction: column;
    gap: var(--space-5);
  }

  .fe__group {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;
    margin: 0;
    padding: 0;
    border: none;
  }

  .fe__legend {
    padding: 0;
    margin-block-end: var(--space-1);
    font-size: var(--text-xs);
    font-weight: var(--font-semibold);
    color: var(--color-text-muted);
    text-transform: uppercase;
    letter-spacing: var(--tracking-wider);
  }

  .fe__help,
  .fe__note,
  .fe__default,
  .fe__na,
  .fe__error {
    margin: 0;
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
  }

  .fe__note {
    color: var(--color-text);
  }

  .fe__error {
    color: var(--color-status-error-text);
  }

  .fe__opts {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .fe__opt {
    position: relative;
    display: flex;
    gap: var(--space-2);
    padding: var(--space-2);
    border: var(--border-width) var(--border-style) var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    cursor: pointer;
    transition: var(--transition-colors);
  }

  .fe__opt:has(input:checked) {
    border-color: var(--color-interactive);
    background: var(--color-interactive-subtle);
  }

  .fe__opt:has(input:focus-visible) {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--focus-offset);
  }

  .fe__opt span {
    display: flex;
    flex-direction: column;
    gap: var(--space-0-5);
    min-width: 0;
  }

  .fe__opt b {
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    color: var(--color-text);
  }

  .fe__opt i,
  .fe__opt em {
    font-size: var(--text-xs);
    font-style: normal;
    color: var(--color-text-secondary);
  }

  .fe__opt em {
    color: var(--color-text);
    font-weight: var(--font-medium);
  }

  [data-na] {
    cursor: not-allowed;
  }

  [data-na] b,
  [data-na] i,
  .fe__chip[data-na] span {
    color: var(--color-text-muted);
  }

  .fe__field {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .fe__label {
    display: flex;
    justify-content: space-between;
    gap: var(--space-2);
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    color: var(--color-text);
  }

  .fe__label small {
    font-size: var(--text-xs);
    font-weight: var(--font-normal);
    color: var(--color-text-muted);
  }

  .fe__field input,
  .fe__field textarea {
    width: 100%;
    padding: var(--space-2);
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
  }

  .fe__field textarea {
    resize: vertical;
  }

  .fe__field input:focus-visible,
  .fe__field textarea:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--focus-offset);
  }

  .fe__chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1);
  }

  .fe__chip {
    position: relative;
    display: inline-flex;
  }

  .fe__chip input,
  .fe__button input {
    position: absolute;
    inset: 0;
    margin: 0;
    opacity: 0;
    cursor: inherit;
  }

  .fe__chip span {
    padding: var(--space-1) var(--space-2);
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    color: var(--color-text);
    font-size: var(--text-xs);
    transition: var(--transition-colors);
  }

  .fe__chip input:checked + span {
    border-color: var(--color-interactive);
    background: var(--color-interactive-subtle);
    font-weight: var(--font-semibold);
  }

  .fe__chip input:focus-visible + span {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--focus-offset);
  }

  .fe__picture,
  .fe__quote {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .fe__upload {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .fe__button {
    position: relative;
    display: inline-flex;
    align-items: center;
    padding: var(--space-1) var(--space-3);
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-xs);
    cursor: pointer;
    transition: var(--transition-colors);
  }

  .fe__button:hover {
    background: var(--color-surface-secondary);
  }

  .fe__button:disabled,
  .fe__button:has(input:disabled) {
    cursor: default;
    color: var(--color-text-muted);
  }

  .fe__button:focus-visible,
  .fe__button:has(input:focus-visible) {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--focus-offset);
  }

  .fe__blocks {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .fe__blocks > li {
    border: var(--border-width) var(--border-style) var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface);
  }

  .fe__blocks summary {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--space-1) var(--space-2);
    padding: var(--space-2);
    cursor: pointer;
    font-size: var(--text-sm);
    color: var(--color-text);
  }

  .fe__blocks summary:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--focus-offset);
  }

  .fe__blocks summary b {
    font-weight: var(--font-medium);
  }

  .fe__tag {
    font-size: var(--text-xs);
    color: var(--color-text-muted);
  }

  .fe__pick {
    margin-inline-start: auto;
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
  }

  [data-off] .fe__pick {
    color: var(--color-text-muted);
  }

  .fe__body {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: 0 var(--space-2) var(--space-2);
  }

  .fe__switch {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    font-size: var(--text-sm);
    color: var(--color-text);
  }

  .fe__quotes {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .fe__quotes li {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-1);
  }

  .fe__quotes blockquote {
    margin: 0;
    font-size: var(--text-sm);
    color: var(--color-text);
  }

  .fe__quotes span {
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
  }

  .fe__default {
    color: var(--color-text-muted);
  }
</style>
