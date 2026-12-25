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
