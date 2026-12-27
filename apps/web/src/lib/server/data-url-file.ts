/**
 * A picture the browser drew, on its way to a worker. A command can't carry a
 * File, so the page sends each one as a data URL and it is made a File again
 * here, for the multipart body. What it says it is, is not believed: the
 * worker decodes it.
 */
import { z } from 'zod';

/** A drawn picture's data URL, in one of `types`, of at most `maxBytes`. */
export function drawnPicture(types: readonly string[], maxBytes: number) {
  // Base64 writes three bytes as four characters; the prefix is short.
  const longest = Math.ceil(maxBytes / 3) * 4 + 64;
  const kinds = types.map((type) => type.replace('image/', '')).join('|');
  return z
    .string()
    .max(longest, 'That picture is too large')
    .regex(
      new RegExp(`^data:image/(?:${kinds});base64,[A-Za-z0-9+/]+=*$`),
      'That is not a picture'
    );
}

/** The data URL as a File called `name`, with its own type's ending. */
export function fileFromDataUrl(dataUrl: string, name: string): File {
  const comma = dataUrl.indexOf(',');
  const type = dataUrl.slice('data:'.length, dataUrl.indexOf(';'));
  const bytes = Uint8Array.from(atob(dataUrl.slice(comma + 1)), (c) =>
    c.charCodeAt(0)
  );
  return new File([bytes], `${name}.${type.replace('image/', '')}`, { type });
}
