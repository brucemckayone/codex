import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  flushSync,
  mount,
  unmount,
} from '$tests/utils/component-test-utils.svelte';

/** The upload as the test drives it: held open, then answered by hand. */
const remote = vi.hoisted(() => ({
  forms: new Map<string, unknown>(),
  sent: [] as Record<string, string>[],
  answer: null as null | ((result: unknown) => void),
  refuse: null as null | ((error: unknown) => void),
  remove: vi.fn(),
  toast: vi.fn(),
}));

vi.mock('$lib/remote/journeys.remote', () => {
  function create() {
    let pending = $state(0);
    let result = $state.raw<unknown>(undefined);
    const field = (name: string) => ({
      as: (type: string, value?: string) => ({ type, name, value }),
      issues: () => undefined,
    });
    return {
      get pending() {
        return pending;
      },
      get result() {
        return result;
      },
      fields: {
        pageId: field('pageId'),
        for: field('for'),
        stageId: field('stageId'),
        picture: field('picture'),
      },
      enhance: (
        callback: (opts: {
          form: HTMLFormElement;
          submit: () => Promise<void>;
        }) => Promise<void>
      ) => ({
        method: 'POST',
        onsubmit: (event: SubmitEvent) => {
          event.preventDefault();
          const form = event.currentTarget as HTMLFormElement;
          const data: Record<string, string> = {};
          for (const [key, value] of new FormData(form))
            if (typeof value === 'string') data[key] = value;
          remote.sent.push(data);
          void callback({
            form,
            submit: () => {
              pending += 1;
              return new Promise<void>((resolve, reject) => {
                remote.answer = (next) => {
                  result = next;
                  pending -= 1;
                  resolve();
                };
                remote.refuse = (error) => {
                  pending -= 1;
                  reject(error);
                };
              });
            },
          });
        },
      }),
    };
  }
  return {
    uploadPortalPictureForm: {
      for: (key: string) => {
        if (!remote.forms.has(key)) remote.forms.set(key, create());
        return remote.forms.get(key);
      },
    },
    removePortalPicture: remote.remove,
  };
});
vi.mock('$lib/components/ui/Toast/toast-store', () => ({
  toast: { error: remote.toast, success: vi.fn() },
}));
vi.mock('$lib/utils/shrink-photo', () => ({ shrinkPhotoAndSubmit: vi.fn() }));

import PictureBox from './PictureBox.svelte';

const PAGE = '00000000-0000-4000-8000-000000000001';
const STAGE = '00000000-0000-4000-8000-000000000401';
const OLD = 'https://cdn.test/stages/old/md.webp';
const NEW = 'https://cdn.test/stages/new/md.webp';
const PRACTICE = 'https://cdn.test/media/first/md.webp';

let app: ReturnType<typeof mount> | null = null;

beforeEach(() => {
  remote.forms.clear();
  remote.sent = [];
  remote.answer = null;
  remote.refuse = null;
  remote.remove.mockReset();
  remote.toast.mockReset();
});
afterEach(() => {
  if (app) unmount(app);
  app = null;
  document.body.innerHTML = '';
});

function show(over: Record<string, unknown> = {}) {
  const onChange = vi.fn();
  const props = $state({
    pageId: PAGE,
    stageId: STAGE as string | undefined,
    title: 'A picture of this stage',
    empty: 'No picture yet.',
    choose: 'Choose a picture',
    url: null as string | null | undefined,
    onChange: (url: string | null, from: unknown) => {
      props.url = url;
      onChange(url, from);
    },
    ...over,
  });
  app = mount(PictureBox, { target: document.body, props });
  flushSync();
  return { props, onChange };
}

const button = (words: string) =>
  [...document.querySelectorAll('button')].find(
    (b) => b.textContent?.trim() === words
  );
const said = () => document.body.textContent?.replace(/\s+/g, ' ') ?? '';
const picture = () => document.querySelector('img')?.getAttribute('src');
const alert = () => document.querySelector('[role="alert"]')?.textContent;
const status = () => document.querySelector('[role="status"]')?.textContent;

/** What the file input does once a photo is picked and made smaller. */
function send(): void {
  document.querySelector('form')?.requestSubmit();
  flushSync();
}
async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
  flushSync();
}

describe('PictureBox', () => {
  it('with none: says what the page shows, and shows what stands in', () => {
    show({ standIn: PRACTICE });
    expect(said()).toContain('No picture yet.');
    expect(picture()).toBe(PRACTICE);
    expect(button('Choose a picture')?.disabled).toBe(false);
    expect(button('Remove')).toBeUndefined();
  });

  it('with one: shows it before anything standing in, and offers both', () => {
    show({ url: OLD, standIn: PRACTICE });
    expect(picture()).toBe(OLD);
    expect(said()).not.toContain('No picture yet.');
    expect(button('Replace')).toBeDefined();
    expect(button('Remove')).toBeDefined();
  });

  it('with none and nothing standing in: no empty frame', () => {
    show();
    expect(document.querySelector('.picture__frame')).toBeNull();
  });

  it('not known: claims nothing, stands nothing in, and cannot be pressed', () => {
    show({ url: undefined, standIn: PRACTICE });
    expect(said()).not.toContain('No picture yet.');
    expect(picture()).toBeUndefined();
    expect(button('Choose a picture')?.disabled).toBe(true);
  });

  it('a stage not saved yet: says why, with nothing to press', () => {
    show({ stageId: undefined, blocked: 'Save first.' });
    expect(said()).toContain('Save first.');
    expect(document.querySelectorAll('button, form')).toHaveLength(0);
  });

  it('sends what it is for, and shows the answer', async () => {
    const { onChange } = show();
    send();
    expect(remote.sent).toEqual([
      { pageId: PAGE, for: 'stage', stageId: STAGE },
    ]);
    expect(button('Uploading…')?.disabled).toBe(true);
    remote.answer?.({ outcome: 'uploaded', pictureUrl: NEW });
    await settle();
    expect(onChange).toHaveBeenCalledWith(NEW, {
      pageId: PAGE,
      stageId: STAGE,
    });
    expect(picture()).toBe(NEW);
    expect(status()).toBe('Saved.');
  });

  it('the guide’s is sent as the guide’s, with no stage', () => {
    show({ stageId: undefined });
    send();
    expect(remote.sent).toEqual([{ pageId: PAGE, for: 'guide' }]);
  });

  it('refused: the old picture stays, in the server’s own words', async () => {
    const { onChange } = show({ url: OLD });
    send();
    remote.answer?.({ outcome: 'failed', message: 'That stage has gone.' });
    await settle();
    expect(alert()).toBe('That stage has gone.');
    expect(picture()).toBe(OLD);
    expect(status()).toBe('');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('no answer: says it was not saved, and goes on the next try', async () => {
    show({ url: OLD });
    send();
    remote.refuse?.(new Error('fetch failed'));
    await settle();
    expect(alert()).toContain('could not be saved');
    expect(alert()).not.toContain('fetch failed');
    expect(picture()).toBe(OLD);
    send();
    expect(alert()).toBeUndefined();
  });

  it('removed: what stood in is back, and the keyboard is not lost', async () => {
    remote.remove.mockResolvedValue({ outcome: 'removed' });
    const { onChange } = show({ url: OLD, standIn: PRACTICE });
    button('Remove')?.focus();
    button('Remove')?.click();
    await settle();
    await settle();
    expect(remote.remove).toHaveBeenCalledWith({
      pageId: PAGE,
      stageId: STAGE,
      for: 'stage',
    });
    expect(onChange).toHaveBeenCalledWith(null, {
      pageId: PAGE,
      stageId: STAGE,
    });
    expect(picture()).toBe(PRACTICE);
    expect(status()).toBe('Removed.');
    expect(document.activeElement).toBe(button('Choose a picture'));
  });

  it('not removed: it is still there, and says so', async () => {
    remote.remove.mockResolvedValueOnce({ outcome: 'failed', message: 'No.' });
    remote.remove.mockRejectedValueOnce(new Error('fetch failed'));
    show({ url: OLD });
    button('Remove')?.click();
    await settle();
    expect(alert()).toBe('No.');
    button('Remove')?.click();
    await settle();
    expect(alert()).toContain('could not be removed');
    expect(alert()).not.toContain('fetch failed');
    expect(picture()).toBe(OLD);
  });

  it('answered after the creator moved on: goes to the place it was sent from', async () => {
    const { props, onChange } = show();
    send();
    props.stageId = 'another';
    flushSync();
    if (app) unmount(app);
    app = null;
    remote.answer?.({ outcome: 'uploaded', pictureUrl: NEW });
    await settle();
    expect(onChange).toHaveBeenCalledWith(NEW, {
      pageId: PAGE,
      stageId: STAGE,
    });
  });

  it('failed after the creator moved on: is said in a toast', async () => {
    show();
    send();
    if (app) unmount(app);
    app = null;
    remote.answer?.({ outcome: 'failed', message: 'Too big.' });
    await settle();
    expect(remote.toast).toHaveBeenCalledWith('Too big.');
  });

  it('a picture that will not load says so, and a new one is tried afresh', () => {
    const { props } = show({ url: OLD });
    document.querySelector('img')?.dispatchEvent(new Event('error'));
    flushSync();
    expect(said()).toContain('could not be shown');
    props.url = NEW;
    flushSync();
    expect(picture()).toBe(NEW);
  });
});
