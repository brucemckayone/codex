/**
 * Whether a picked file is a picture the server will take, asked before it is
 * shown: one that does not open, or is still too large once it is shrunk, is
 * said so at once and never sent.
 */
import { MAX_IMAGE_SIZE_BYTES } from '@codex/validation/pure';

export async function opensAsPicture(file: File): Promise<boolean> {
  if (file.size > MAX_IMAGE_SIZE_BYTES) return false;
  try {
    (await createImageBitmap(file)).close();
    return true;
  } catch {
    return false;
  }
}
