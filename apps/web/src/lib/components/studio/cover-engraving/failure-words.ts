/** Why a cover isn't drawn, as the creator reads it. */
import * as m from '$paraglide/messages';
import type { DrawingFailure } from './cover-drawings.svelte';

export function failureWords(failure: DrawingFailure): string {
  switch (failure.why) {
    case 'unreadable':
      return m.studio_builder_media_cover_drawings_unreadable();
    case 'undrawn':
      return m.studio_builder_media_cover_drawings_undrawn();
    case 'busy':
      return m.studio_builder_media_cover_drawings_busy();
    case 'unsent':
      return m.studio_builder_media_cover_drawings_unsent();
    case 'refused':
      return m.studio_builder_media_cover_drawings_refused({
        reason: failure.message,
      });
  }
}
