import { describe, expect, it } from 'vitest';
import {
  sharePictureName,
  sharePictureParamsSchema,
  sharePicturePath,
  sharePictureSize,
} from '../index';

const ID = '3c111111-1111-4111-8111-111111111111';
const SIZED = `courses/${ID}/cover/1600x900-0a1b2c3d`;

describe('the address of a shared link’s picture', () => {
  it('is named for the picture, so a new one is a new address', () => {
    expect(sharePicturePath('portal', ID, SIZED)).toBe(
      `/api/content/public/share/portal/${ID}/1600x900-0a1b2c3d.jpg`
    );
  });

  it.each([
    'user-1/media-thumbnails/film-1',
    `categories/${ID}/cover`,
    'a/1600x900-short',
  ])('of a folder that says no size (%s) is `picture`', (folder) => {
    expect(sharePictureName(folder)).toBe('picture');
  });

  it.each([
    'piece',
    'portal',
    'topic',
  ] as const)('of a %s is read back by the route as it was written', (kind) => {
    for (const folder of [SIZED, 'user-1/media-thumbnails/film-1']) {
      const [k, id, file] = sharePicturePath(kind, ID, folder)
        .split('/')
        .slice(-3);
      expect(sharePictureParamsSchema.parse({ kind: k, id, file })).toEqual({
        kind,
        id: ID,
        file: sharePictureName(folder),
      });
    }
  });

  it.each([
    ['a kind there is not', { kind: 'user', id: ID, file: 'picture.jpg' }],
    ['no id', { kind: 'piece', id: 'x', file: 'picture.jpg' }],
    ['another file of the folder', { kind: 'piece', id: ID, file: 'lg.jpg' }],
    ['another kind of file', { kind: 'piece', id: ID, file: 'picture.webp' }],
    ['a way out', { kind: 'piece', id: ID, file: '../../picture.jpg' }],
  ])('refuses %s', (_, params) => {
    expect(sharePictureParamsSchema.safeParse(params).success).toBe(false);
  });
});

describe('the size it says', () => {
  it.each([
    ['1600x900-0a1b2c3d', { width: 1200, height: 675 }],
    ['640x480-0a1b2c3d', { width: 640, height: 480 }],
    ['1200x1601-0a1b2c3d', { width: 1200, height: 1601 }],
  ])('%s', (name, size) => {
    expect(sharePictureSize(`/a/${name}.jpg`)).toEqual(size);
  });

  it('is none for `picture`', () => {
    expect(sharePictureSize('/a/picture.jpg')).toBeNull();
  });
});
