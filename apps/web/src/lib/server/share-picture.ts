import { sharePictureSize } from '@codex/validation';
import type { SharePicture } from '$lib/utils/image';

/** A row whose read says where its share picture is (`sharePath`, content-api). */
type Said = { sharePath?: string | null };
export type WithShare<T> = Omit<T, 'sharePath'> & {
  /** Absent where the read does not say: a list, or an older content-api. */
  share?: SharePicture | null;
};

/**
 * A row as the pages have it: the path content-api says becomes the whole
 * picture, at content-api's own address (`base`). It is asked for there and
 * not through the space's site, where the worker cannot tell who asks and its
 * limit would not hold.
 */
export function withShare<T extends Said>(
  row: T,
  base: string,
  alt: string
): WithShare<T> {
  const { sharePath, ...rest } = row;
  if (sharePath === undefined) return rest;
  if (sharePath === null) return { ...rest, share: null };
  const size = sharePictureSize(sharePath);
  return {
    ...rest,
    share: {
      url: `${base}${sharePath}`,
      width: size?.width ?? null,
      height: size?.height ?? null,
      alt,
    },
  };
}
