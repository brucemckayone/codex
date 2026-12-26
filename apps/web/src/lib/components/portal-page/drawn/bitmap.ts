import { getThumbnailUrl } from '$lib/utils/image';

/**
 * Which of a stored picture's files to ask for, where it is drawn this many of
 * the screen's own dots wide. The document names the 800 one, which is enough
 * for a phone; drawn wider than that its edges are seen to be rough. An older
 * picture has no larger one and answers with what it has.
 */
export const fileFor = (url: string, dots: number): string =>
  getThumbnailUrl(url, dots > 1000 ? 'xl' : 'lg');

/**
 * A picture by its address, decoded away from the page's own thread. Its bitmap
 * is let go when `use` is done with it, whatever happens: one that is only
 * dropped keeps its memory until the garbage is collected.
 */
export async function withBitmap<T>(
  url: string,
  signal: AbortSignal,
  use: (image: ImageBitmap, data: Blob) => T | Promise<T>
): Promise<T> {
  const answer = await fetch(url, { signal });
  if (!answer.ok) throw new Error(`${answer.status} for ${url}`);
  const data = await answer.blob();
  const image = await createImageBitmap(data);
  try {
    signal.throwIfAborted();
    return await use(image, data);
  } finally {
    image.close();
  }
}
