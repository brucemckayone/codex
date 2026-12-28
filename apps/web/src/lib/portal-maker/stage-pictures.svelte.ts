/**
 * The pictures of a portal's stages and of its guide, each from the file
 * somebody picked to the one that is kept. Like the cover, but there is nothing to draw, and there may
 * be several on their way at once.
 *
 * The draft names a picture only once the server has it, so one that was not
 * kept changes nothing: the old one is still there.
 */
import type { PortalDoc } from '@codex/shared-types';
import { shrinkPhoto } from '$lib/utils/shrink-photo';
import type { PictureServer } from './cover.svelte';
import type { Desk } from './desk.svelte';
import { stageAt } from './path';

export interface StagePicturesOptions {
  desk: Pick<Desk<PortalDoc>, 'edit'>;
  server: Pick<PictureServer, 'keepPicture'>;
  onaddress(key: string, address: string): void;
  /** For tests. */
  shrink?: (file: File) => Promise<File>;
}

/** Where the guide's photograph goes. A stage's id is a uuid, so it is none of them. */
export const GUIDE = 'guide';

export type StagePictures = ReturnType<typeof createStagePictures>;

export function createStagePictures(options: StagePicturesOptions) {
  const { desk, server, onaddress } = options;
  const shrink = options.shrink ?? shrinkPhoto;
  let sending = $state.raw<Readonly<Record<string, boolean>>>({});
  /** Null when no reason was given. */
  let troubles = $state.raw<Readonly<Record<string, string | null>>>({});
  /** The newest choice of each stage; an older one that arrives late is let go. */
  const turns = new Map<string, number>();

  const begin = (stage: string) => {
    const turn = (turns.get(stage) ?? 0) + 1;
    turns.set(stage, turn);
    const { [stage]: _, ...others } = troubles;
    troubles = others;
    return turn;
  };
  const set = (
    stage: string,
    picture: PortalDoc['stages'][number]['picture']
  ) =>
    desk.edit((doc) => {
      const at = stage === GUIDE ? doc.guide : doc.stages[stageAt(doc, stage)];
      if (at) at.picture = picture;
    });

  return {
    isSending: (stage: string) => !!sending[stage],
    troubleOf: (stage: string) => troubles[stage],
    async choose(stage: string, file: File): Promise<void> {
      const mine = begin(stage);
      sending = { ...sending, [stage]: true };
      const kept = await shrink(file)
        .then((small) =>
          stage === GUIDE
            ? server.keepPicture(small, 'guide')
            : server.keepPicture(small, 'stage', stage)
        )
        .catch(() => ({ ok: false as const, message: undefined }));
      if (turns.get(stage) !== mine) return;
      sending = { ...sending, [stage]: false };
      if (kept.ok === false) {
        troubles = { ...troubles, [stage]: kept.message ?? null };
        return;
      }
      const { address, ...picture } = kept.picture;
      onaddress(picture.key, address);
      set(stage, picture);
    },
    takeOff(stage: string): void {
      begin(stage);
      sending = { ...sending, [stage]: false };
      set(stage, null);
    },
  };
}
