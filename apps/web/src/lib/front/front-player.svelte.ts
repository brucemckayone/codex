/**
 * What plays on the front page: a free piece's thirty seconds, or the space's
 * own film. One for every look; the page draws the player with `playing`.
 */
import { flushSync, tick } from 'svelte';
import {
  type PressSource,
  pressRenewal,
  pressSource,
} from '$lib/components/player/press-source';
import { createOrgFilmRequester } from '$lib/page-builder/film-request';
import { requestFreePreview } from '$lib/remote/front.remote';
import { requestOrgFilm } from '$lib/remote/org.remote';
import type { FrontPiece } from './front-model';
import type { FrontPage } from './front-page';

export interface FrontPlaying {
  title: string;
  src: PressSource;
  renew?: ReturnType<typeof pressRenewal>;
  poster: string | null;
  from: HTMLElement | null;
}

export function createFrontPlayer(front: () => FrontPage) {
  let playing = $state<FrontPlaying | null>(null);

  // Opened in the press's own tick, so the player's play() keeps the sound.
  const open = (next: FrontPlaying) => {
    playing = next;
    flushSync();
  };

  return {
    get playing() {
      return playing;
    },
    preview(piece: FrontPiece, from: HTMLElement) {
      const src = requestFreePreview(piece.id).then((answer) => {
        if (!answer) throw new Error('This piece has no preview to play');
        return answer.previewUrl;
      });
      open({ title: piece.title, src, poster: piece.image?.src ?? null, from });
    },
    film(from: HTMLElement) {
      const { film, org } = front();
      if (!film) return;
      const ask = film.fullFilm
        ? createOrgFilmRequester(org.id, requestOrgFilm)
        : undefined;
      open({
        title: film.title,
        src: pressSource(film.previewUrl, ask),
        renew: pressRenewal(ask),
        poster: film.posterUrl,
        from,
      });
    },
    async close() {
      const back = playing?.from ?? null;
      playing = null;
      await tick();
      back?.focus({ preventScroll: true });
    },
  };
}
