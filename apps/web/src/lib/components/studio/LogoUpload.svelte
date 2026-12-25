<!--
  @component LogoUpload

  Form-based logo upload with drag-and-drop, preview, and delete.
  Uses native FormData submission via form() remote functions so File
  objects are sent correctly (command()/devalue cannot serialize Files).

  Supports PNG, JPEG, WebP, and SVG files up to 5MB.

  @prop {string | null} [logoUrl] - Current logo URL for preview
  @prop {boolean} [loading] - Whether an upload/delete is in progress
  @prop {string} orgId - Organization ID (sent as hidden field)
  @prop {uploadLogoForm} uploadLogoForm - The uploadLogoForm remote form object (spread onto <form>)
  @prop {function} ondelete - Called when the user clicks delete
  @prop {function} [onupload] - Called with the new logo URL after a successful upload
-->
<script lang="ts">
  import { UploadIcon } from '$lib/components/ui/Icon';
  import { Button } from '$lib/components/ui';
  import { keepPage, sayLost } from '$lib/utils/remote-form';
  import { useDropZone } from '$lib/utils/use-drop-zone.svelte';
  import * as m from '$paraglide/messages';

  // The remote form() object — spreading it onto a <form> provides the
  // `action`/`method`/enhanced-`onsubmit` that actually sends the request.
  type UploadLogoForm = typeof import('$lib/remote/branding.remote').uploadLogoForm;

  interface Props {
    logoUrl?: string | null;
    orgId: string;
    uploadLogoForm: UploadLogoForm;
    ondelete: () => void;
    onupload?: (url: string | null) => void;
  }

  const {
    logoUrl = null,
    orgId,
    uploadLogoForm,
    ondelete,
    onupload,
  }: Props = $props();

  let validationError = $state<string | null>(null);
  let fileInput: HTMLInputElement | undefined = $state();
  let uploadFormEl: HTMLFormElement | undefined = $state();

  // The form is uploading while there are pending submissions.
  const loading = $derived(uploadLogoForm.pending > 0);
  const uploadAttrs = $derived(
    keepPage(uploadLogoForm, (thrown) => {
      if (fileInput) fileInput.value = '';
      sayLost(thrown);
    })
  );

  // Surface a server-side error returned by the upload, if any.
  const uploadError = $derived(
    uploadLogoForm.result && !uploadLogoForm.result.success
      ? uploadLogoForm.result.error
      : null
  );

  // On successful upload, notify the parent with the new URL and reset the
  // file input so the same file can be re-selected.
  $effect(() => {
    if (uploadLogoForm.result?.success && uploadLogoForm.pending === 0) {
      onupload?.(uploadLogoForm.result.data?.logoUrl ?? null);
      validationError = null;
      if (fileInput) fileInput.value = '';
    }
  });

  const dropZone = useDropZone({
    onDrop: (files) => {
      const file = files[0];
      if (file) handleFile(file);
    },
  });

  const ALLOWED_TYPES = [
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/svg+xml',
  ];

  const MAX_SIZE_BYTES = 5 * 1024 * 1024;

  const hasLogo = $derived(!!logoUrl);

  function validateFile(file: File): string | null {
    if (!ALLOWED_TYPES.includes(file.type)) {
      return 'Logo must be PNG, JPEG, WebP, or SVG';
    }
    if (file.size > MAX_SIZE_BYTES) {
      return 'File must be less than 5MB';
    }
    return null;
  }

  function handleFile(file: File) {
    const error = validateFile(file);
    if (error) {
      validationError = error;
      return;
    }
    validationError = null;

    // Set the file on the hidden input and submit the form
    if (fileInput && uploadFormEl) {
      const dt = new DataTransfer();
      dt.items.add(file);
      fileInput.files = dt.files;
      uploadFormEl.requestSubmit();
    }
  }

  // ─── Event Handlers ──────────────────────────────────────────────────────

  function handleFileSelect(e: Event) {
    const target = e.target as HTMLInputElement;
    const file = target.files?.[0];
    if (file) {
      handleFile(file);
    }
  }

  function handleBrowseClick() {
    fileInput?.click();
  }
</script>

<div class="logo-upload">
  {#if hasLogo}
    <!-- Logo Preview -->
    <div class="logo-preview">
      <img
        src={logoUrl}
        alt={m.branding_logo_title()}
        class="logo-image"
      />
    </div>

    <div class="logo-actions">
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onclick={handleBrowseClick}
        disabled={loading}
      >
        {m.branding_logo_upload()}
      </Button>
      <Button
        type="button"
        variant="destructive"
        size="sm"
        onclick={ondelete}
        disabled={loading}
      >
        {m.branding_logo_delete()}
      </Button>
    </div>
  {:else}
    <!-- Upload Zone -->
    <div
      class="drop-zone"
      class:dragging={dropZone.isDragging}
      class:disabled={loading}
      role="button"
      tabindex="0"
      aria-label={m.branding_logo_upload()}
      ondragover={dropZone.handlers.dragover}
      ondragleave={dropZone.handlers.dragleave}
      ondrop={dropZone.handlers.drop}
      onclick={handleBrowseClick}
      onkeydown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleBrowseClick();
        }
      }}
    >
      <UploadIcon size={32} stroke-width="1.5" class="upload-icon" />

      <p class="drop-text">
        {m.branding_logo_upload()}
      </p>
      <p class="drop-hint">PNG, JPEG, WebP, or SVG. Max 5MB.</p>
    </div>
  {/if}

  <!-- Hidden upload form (native FormData for File serialization) -->
  <form
    bind:this={uploadFormEl}
    {...uploadAttrs}
    enctype="multipart/form-data"
    class="hidden-form"
  >
    <input type="hidden" name="orgId" value={orgId} />
    <input
      bind:this={fileInput}
      {...uploadLogoForm.fields.logo.as('file')}
      accept={ALLOWED_TYPES.join(',')}
      onchange={handleFileSelect}
      tabindex="-1"
      aria-hidden="true"
    />
  </form>

  <!-- Loading indicator -->
  {#if loading}
    <p class="status-text">{m.common_loading()}</p>
  {/if}

  <!-- Validation / upload error -->
  {#if validationError || uploadError}
    <p class="error-text" role="alert">{validationError ?? uploadError}</p>
  {/if}
</div>

<style>
  .logo-upload {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .logo-preview {
    display: flex;
    align-items: center;
    justify-content: center;
    /* 10rem (160px) — fixed media preview frame; sits above --space-24 (6rem)
       and below --container-sm (40rem). No matching spacing/container token. */
    width: 10rem;
    height: 10rem;
    border: var(--border-width) var(--border-style) var(--color-border);
    border-radius: var(--radius-lg);
    background-color: var(--color-surface);
    overflow: hidden;
  }

  .logo-image {
    max-width: 100%;
    max-height: 100%;
    object-fit: contain;
  }

  .logo-actions {
    display: flex;
    gap: var(--space-2);
    align-items: center;
  }

  .drop-zone {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--space-2);
    padding: var(--space-6) var(--space-4);
    border: var(--border-width-thick) dashed var(--color-border);
    border-radius: var(--radius-lg);
    background-color: var(--color-surface);
    cursor: pointer;
    transition: var(--transition-colors);
    /* 20rem (320px) — drop-zone width sized to roughly twice the preview frame.
       Sits between --container-xs (no token) and --container-sm (40rem). */
    max-width: 20rem;
  }

  .drop-zone:hover,
  .drop-zone:focus-visible {
    border-color: var(--color-focus);
    background-color: var(--color-interactive-subtle, var(--color-surface-secondary));
  }

  .drop-zone.dragging {
    border-color: var(--color-interactive);
    background-color: var(--color-interactive-subtle, var(--color-surface-secondary));
  }

  .drop-zone.disabled {
    opacity: var(--opacity-60);
    pointer-events: none;
  }

  .drop-zone:focus-visible {
    outline: var(--border-width-thick) solid var(--color-focus);
    outline-offset: var(--space-0-5);
  }

  .upload-icon {
    color: var(--color-text-secondary);
  }

  .drop-text {
    font-size: var(--text-sm);
    font-weight: var(--font-medium);
    color: var(--color-link);
    margin: 0;
    text-align: center;
  }

  .drop-hint {
    font-size: var(--text-xs);
    color: var(--color-text-muted);
    margin: 0;
  }

  .hidden-form {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  .hidden-form input[type="file"] {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  .status-text {
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
    margin: 0;
  }

  .error-text {
    font-size: var(--text-sm);
    color: var(--color-error-700);
    margin: 0;
  }


</style>
