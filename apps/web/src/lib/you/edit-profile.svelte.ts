/**
 * Editing your name and picture on You (Codex-4mxee.10.7), for either look:
 * what opens and closes the form, what a picked or a removed picture does,
 * what Save sends and what is said of a refusal. The markup is the look's.
 *
 * One form, one Save (`saveYourProfile`: the picture first, then the name).
 * After a save the layout is read again, so the frame's name and picture
 * follow. A failure keeps what was typed.
 */
import { invalidateAll } from '$app/navigation';
import { toast } from '$lib/components/ui/Toast';
import { saveYourProfile } from '$lib/remote/you-profile.remote';
import type { LayoutUser } from '$lib/types';
import { getThumbnailUrl } from '$lib/utils/image';
import { sent } from '$lib/utils/remote-form';
import * as m from '$paraglide/messages';

/** What was not taken: an empty name, a save that failed, or a picture the look refused. */
export type ProfileRefusal = '' | 'empty' | 'save' | 'picture';

export interface ProfileEditDeps {
  user: () => LayoutUser;
  /** The form's file input, while it stands. */
  file: () => HTMLInputElement | null;
  /** Where the focus goes: the name as it opens or is refused, Edit as it closes. */
  toName: () => void;
  toEdit: () => void;
  /** What stands in the picture's place once it is removed, said in the toast. */
  removed: () => string;
  /** Looks at a picked picture before it is shown: false, and it is not taken. */
  takes?: (file: File) => Promise<boolean>;
}

export function createProfileEdit(deps: ProfileEditDeps) {
  let editing = $state(false);
  let failed = $state<ProfileRefusal>('');
  /** The picture shown while editing: the saved one, a new one, or none. */
  let preview = $state<string | null>(null);
  let removed = $state(false);
  /** Each pick and each closing: a picture still being read then is let go. */
  let turn = 0;

  const saved = $derived.by(() => {
    const { image } = deps.user();
    return image ? getThumbnailUrl(image, 'md') : null;
  });
  const shown = $derived(
    editing ? (removed ? null : (preview ?? saved)) : saved
  );
  /**
   * It is on its way. Ours, and not the form's `pending`: Kit counts a press
   * of Save before this is asked, and takes it back only once it was sent, so
   * a name that was refused here said "Saving" for ever.
   */
  let busy = $state(false);

  function forget() {
    turn += 1;
    if (preview) URL.revokeObjectURL(preview);
    preview = null;
  }

  function start() {
    editing = true;
    failed = '';
    removed = false;
    forget();
    requestAnimationFrame(deps.toName);
  }

  function stop() {
    editing = false;
    failed = '';
    removed = false;
    forget();
    requestAnimationFrame(deps.toEdit);
  }

  // Shrunk as it is picked, as every still upload is (Codex-kk9nv.12): the
  // save then sends the redrawn photo, within what the server takes. Read
  // when a picture is picked, so You's first load does not carry it.
  async function picked(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const had = shown !== null;
    turn += 1;
    const mine = turn;
    const { shrinkPhotoInput } = await import('$lib/utils/shrink-photo');
    const file = await shrinkPhotoInput(input);
    if (!file) return;
    const taken = deps.takes ? await deps.takes(file) : true;
    if (mine !== turn) return;
    forget();
    if (!taken) {
      // The input holds nothing now, so what is shown is what is saved.
      input.value = '';
      failed = 'picture';
      return;
    }
    if (failed === 'picture') failed = '';
    preview = URL.createObjectURL(file);
    removed = false;
    toast.info(had ? m.you_pic_changed() : m.you_pic_added());
  }

  function remove() {
    const hadFile = preview;
    turn += 1;
    removed = true;
    const input = deps.file();
    if (input) input.value = '';
    preview = null;
    toast.add({
      title: deps.removed(),
      variant: 'neutral',
      action: {
        label: m.you_undo(),
        onPress: () => {
          removed = false;
          if (hadFile) URL.revokeObjectURL(hadFile);
        },
      },
    });
  }

  const form = saveYourProfile.enhance(async ({ data, submit }) => {
    const name = (data.name ?? '').trim();
    if (!name) {
      failed = 'empty';
      deps.toName();
      return;
    }
    failed = '';
    busy = true;
    // Not sent: there is no result, which the form says below.
    await sent(submit, () => {});
    busy = false;
    if (saveYourProfile.result?.ok) {
      stop();
      toast.success(m.you_saved());
      await invalidateAll();
      return;
    }
    failed = 'save';
    deps.toName();
  });

  return {
    /** Spread on the `<form>`. */
    form,
    get editing() {
      return editing;
    },
    get failed() {
      return failed;
    },
    /** The picture to draw now, or null for none. */
    get shown() {
      return shown;
    },
    get removed() {
      return removed;
    },
    get busy() {
      return busy;
    },
    start,
    stop,
    picked,
    remove,
  };
}
