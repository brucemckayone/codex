/**
 * A page can ask for a dozen photographs, and be left before they come. None
 * may go on loading, and none may keep its memory.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fileFor, withBitmap } from './bitmap';

const close = vi.fn();
const fetched = vi.fn();

beforeEach(() => {
  vi.stubGlobal('fetch', fetched);
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => ({ width: 3, height: 2, close }))
  );
  fetched.mockResolvedValue(new Response('a picture'));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it('hands the picture over, and lets it go only when it has been used', async () => {
  const { signal } = new AbortController();
  const used = await withBitmap('/a.webp', signal, async (image) => {
    await Promise.resolve();
    expect(close).not.toHaveBeenCalled();
    return image.width;
  });
  expect(used).toBe(3);
  expect(close).toHaveBeenCalledOnce();
  // The page's own signal: leaving it stops what is still loading.
  expect(fetched).toHaveBeenCalledWith('/a.webp', { signal });
});

it('lets it go when it could not be used', async () => {
  const { signal } = new AbortController();
  const use = () => Promise.reject(new Error('the card is gone'));
  await expect(withBitmap('/a.webp', signal, use)).rejects.toThrow('gone');
  expect(close).toHaveBeenCalledOnce();
});

it('lets it go unused when the page was left while it was read', async () => {
  const page = new AbortController();
  fetched.mockImplementation(async () => {
    page.abort();
    return new Response('a picture');
  });
  const use = vi.fn();
  await expect(withBitmap('/a.webp', page.signal, use)).rejects.toThrow();
  expect(use).not.toHaveBeenCalled();
  expect(close).toHaveBeenCalledOnce();
});

it('takes no error page for a picture', async () => {
  fetched.mockResolvedValue(new Response('not here', { status: 404 }));
  const use = vi.fn();
  const { signal } = new AbortController();
  await expect(withBitmap('/a.webp', signal, use)).rejects.toThrow('404');
  expect(use).not.toHaveBeenCalled();
});

describe('which of its files is asked for', () => {
  const kept = 'http://cdn/a/2400x1600-0a1b2c3d/lg.webp';

  it('is the large one only where it is drawn large', () => {
    expect(fileFor(kept, 780)).toBe(kept);
    expect(fileFor(kept, 1440)).toBe(kept.replace('/lg.', '/xl.'));
  });

  it('is the one there is, of an older picture or somebody else’s', () => {
    expect(fileFor('http://cdn/a/old/lg.webp', 2880)).toBe(
      'http://cdn/a/old/lg.webp'
    );
    expect(fileFor('/a/photo.jpg', 2880)).toBe('/a/photo.jpg');
  });
});
