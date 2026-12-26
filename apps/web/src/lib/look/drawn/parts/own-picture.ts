/**
 * Every picture is its own, whatever the server drew first.
 *
 * When Svelte takes over a page the server drew, it puts the words right and
 * leaves `src` and `srcset` as they were written, to save a request. The
 * server does not know what somebody has begun, and the browser does: a list
 * whose order that changes would have each title over another piece's picture.
 *
 * Put on every <img> of the look: `{@attach ownPicture(src, srcset)}`.
 */
import type { Attachment } from 'svelte/attachments';

export function ownPicture(
  src: string,
  srcset?: string
): Attachment<HTMLImageElement> {
  return (img) => {
    // The set first: with one, it is what decides the picture that is asked for.
    if ((img.getAttribute('srcset') ?? '') !== (srcset ?? '')) {
      if (srcset) img.setAttribute('srcset', srcset);
      else img.removeAttribute('srcset');
    }
    if (img.getAttribute('src') !== src) img.setAttribute('src', src);
  };
}
