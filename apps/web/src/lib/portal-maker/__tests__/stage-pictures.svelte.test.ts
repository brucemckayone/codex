/** A stage's picture on its way: named only once it is kept, and never by an older choice. */
import type { PortalDoc } from '@codex/shared-types';
import { describe, expect, it, vi } from 'vitest';
import { blankPortal } from '../blank';
import { createDesk } from '../desk.svelte';
import { freshStage } from '../path';
import { createStagePictures } from '../stage-pictures.svelte';

const OLD = { key: 'old', w: 3, h: 2 };
const kept = (key: string) => ({
  ok: true as const,
  picture: { key, w: 1200, h: 800, address: `http://cdn/${key}` },
});
const file = (name: string) => new File(['x'], name);

function open() {
  const desk = createDesk<PortalDoc>({
    doc: {
      ...blankPortal('Ash'),
      stages: ['1', '2'].map((id) => ({
        ...freshStage(id),
        id,
        picture: OLD,
      })),
    },
    rev: 1,
    send: async (rev) => ({ ok: true, rev: rev + 1 }),
  });
  const answers: ((answer: unknown) => void)[] = [];
  const keepPicture = vi.fn(
    () => new Promise<never>((yes) => answers.push(yes as never))
  );
  const onaddress = vi.fn();
  const pictures = createStagePictures({
    desk,
    server: { keepPicture },
    onaddress,
    shrink: async (f) => f,
  });
  const keys = () => desk.doc.stages.map((s) => s.picture?.key ?? null);
  return { desk, pictures, keepPicture, onaddress, answers, keys };
}

describe('a stage’s picture', () => {
  it('is named once it is kept, and its address is known by then', async () => {
    const { pictures, keepPicture, onaddress, answers, keys } = open();
    const picked = file('a.jpg');
    const done = pictures.choose('1', picked);
    await vi.waitFor(() => expect(answers).toHaveLength(1));
    expect(keepPicture).toHaveBeenCalledWith(picked, 'stage', '1');
    expect([pictures.isSending('1'), pictures.isSending('2')]).toEqual([
      true,
      false,
    ]);
    expect(keys()).toEqual(['old', 'old']);
    onaddress.mockImplementation(() => expect(keys()).toEqual(['old', 'old']));
    answers[0]?.(kept('new'));
    await done;
    expect(onaddress).toHaveBeenCalledWith('new', 'http://cdn/new');
    expect(keys()).toEqual(['new', 'old']);
    expect(pictures.isSending('1')).toBe(false);
  });

  it('that was chosen before the last one is let go, whenever it comes', async () => {
    const { pictures, answers, keys } = open();
    const first = pictures.choose('1', file('a.jpg'));
    const second = pictures.choose('1', file('b.jpg'));
    await vi.waitFor(() => expect(answers).toHaveLength(2));
    answers[1]?.(kept('b'));
    await second;
    answers[0]?.(kept('a'));
    await first;
    expect(keys()).toEqual(['b', 'old']);
  });

  it('that was taken off while one was on its way stays off', async () => {
    const { desk, pictures, answers, keys } = open();
    const done = pictures.choose('1', file('a.jpg'));
    await vi.waitFor(() => expect(answers).toHaveLength(1));
    pictures.takeOff('1');
    answers[0]?.(kept('a'));
    await done;
    expect(keys()).toEqual([null, 'old']);
    desk.undo();
    expect(keys()).toEqual(['old', 'old']);
  });

  it('that was not kept leaves the old one, says why, and can be tried again', async () => {
    const { pictures, answers, keys } = open();
    let done = pictures.choose('1', file('a.jpg'));
    await vi.waitFor(() => expect(answers).toHaveLength(1));
    answers[0]?.({ ok: false, message: 'It is larger than 5 MB.' });
    await done;
    expect(keys()).toEqual(['old', 'old']);
    expect(pictures.troubleOf('1')).toBe('It is larger than 5 MB.');
    expect(pictures.troubleOf('2')).toBeUndefined();
    done = pictures.choose('1', file('a.jpg'));
    expect(pictures.troubleOf('1')).toBeUndefined();
    await vi.waitFor(() => expect(answers).toHaveLength(2));
    answers[1]?.(kept('a'));
    await done;
    expect(keys()).toEqual(['a', 'old']);
  });
});
