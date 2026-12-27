<!--
  @component What a piece's page says of itself to a search engine, to a chat
  it is shared in and to the browser's tab: its title, its picture, its kind
  and length, and which picture to fetch first. The same words in either look.
  The creator's own preview says only its title, and asks not to be listed.
-->
<script lang="ts">
  import { extractPlainText } from '@codex/validation/pure';
  import { StructuredData } from '$lib/components/seo';
  import { headPicture, type SharePicture } from '$lib/utils/image';
  import { getDisplayThumbnail } from '$lib/utils/thumbnail';

  interface Props {
    content: Parameters<typeof getDisplayThumbnail>[0] & {
      title: string;
      contentType: string;
      description?: string | null;
      publishedAt?: string | Date | null;
      createdAt?: string | Date | null;
      mediaItem?: { durationSeconds?: number | null } | null;
      share?: SharePicture | null;
    };
    /** The page's own address, with nothing after a `?`. */
    url: string;
    /** What stands after the piece's name in the tab. */
    titleSuffix: string;
    creatorName?: string | null;
    /** The one picture the page will certainly draw, if there is one. */
    preload?: { href: string | undefined; srcset?: string; sizes?: string } | null;
    /** The creator looking at their own piece. */
    preview?: boolean;
  }

  const { content, url, titleSuffix, creatorName = null, preload = null, preview = false }: Props = $props();

  const description = $derived(extractPlainText(content.description));
  const thumbnailUrl = $derived(getDisplayThumbnail(content) ?? undefined);
  /** og:image: the JPEG made for links, else the largest file of the picture. */
  const shareImage = $derived(headPicture(content.share, thumbnailUrl));
  const duration = $derived(content.mediaItem?.durationSeconds ?? 0);

  // og:type varies by content type: Facebook's spec distinguishes
  // video.other, music.song, and article. Better signal for social
  // shares than the generic 'website' default.
  const ogType = $derived(
    content.contentType === 'video'
      ? 'video.other'
      : content.contentType === 'audio'
        ? 'music.song'
        : 'article'
  );

  // Duration in ISO 8601 format for VideoObject/AudioObject. Schema.org
  // expects e.g. "PT1H30M45S"; we format from raw seconds. Drop zero
  // components except when everything is zero (unlikely but safe).
  const iso8601Duration = $derived.by(() => {
    if (!duration || duration <= 0) return undefined;
    const total = Math.floor(duration);
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    const parts =
      (hours ? `${hours}H` : '') +
      (minutes ? `${minutes}M` : '') +
      (seconds || (!hours && !minutes) ? `${seconds}S` : '');
    return `PT${parts}`;
  });

  // Content publication date — prefer publishedAt, fall back to createdAt.
  // Values may arrive as ISO strings (post-JSON-serialization over the
  // network) or Date objects (in-process). Normalise to an ISO string.
  const publishedDate = $derived.by<string | undefined>(() => {
    const raw = content.publishedAt ?? content.createdAt;
    if (!raw) return undefined;
    if (typeof raw === 'string') return raw;
    if (raw instanceof Date) return raw.toISOString();
    return undefined;
  });

  // Schema.org JSON-LD — picks the right type per content kind for
  // richer SERP rendering (video thumbnails, article snippets, etc).
  const contentSchema = $derived.by<Record<string, unknown>>(() => {
    const base: Record<string, unknown> = {
      '@context': 'https://schema.org',
      name: content.title,
      url,
      ...(description && { description }),
      // The same file og:image names.
      ...(shareImage && {
        thumbnailUrl: shareImage.url,
        image: shareImage.url,
      }),
      ...(publishedDate && { uploadDate: publishedDate, datePublished: publishedDate }),
      ...(creatorName && {
        author: { '@type': 'Person', name: creatorName },
      }),
      ...(iso8601Duration && { duration: iso8601Duration }),
    };

    if (content.contentType === 'video') {
      return { ...base, '@type': 'VideoObject' };
    }
    if (content.contentType === 'audio') {
      return { ...base, '@type': 'AudioObject' };
    }
    // 'written' → Article
    return { ...base, '@type': 'Article', headline: content.title };
  });
</script>

<svelte:head>
  <title>{content.title} | {titleSuffix}</title>
  {#if preview}
    <meta name="robots" content="noindex" />
  {:else}
    <link rel="canonical" href={url} />
    <meta property="og:title" content={content.title} />
    {#if description}
      <meta name="description" content={description} />
      <meta property="og:description" content={description} />
    {/if}
    <meta property="og:type" content={ogType} />
    <meta property="og:url" content={url} />
    {#if shareImage}
      <meta property="og:image" content={shareImage.url} />
      {#if shareImage.width && shareImage.height}
        <meta property="og:image:width" content={String(shareImage.width)} />
        <meta property="og:image:height" content={String(shareImage.height)} />
      {/if}
    {/if}
    {#if preload}
      <!-- LCP: the video poster or the audio picture, preloaded so the
           above-fold paint is faster (the page says which file). -->
      <link
        rel="preload"
        as="image"
        href={preload.href}
        imagesrcset={preload.srcset}
        imagesizes={preload.sizes}
        fetchpriority="high"
      />
    {/if}
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content={content.title} />
    {#if description}
      <meta name="twitter:description" content={description} />
    {/if}
  {/if}
</svelte:head>

{#if !preview}
  <StructuredData data={contentSchema} />
{/if}
