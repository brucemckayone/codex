import { describe, expect, it } from 'vitest';
import { drawnPlaces, placeAt } from './places';

const at = (pathname: string) => {
  const places = drawnPlaces();
  return places[placeAt(places, pathname)]?.href ?? null;
};

describe('the drawn frame’s places', () => {
  it('are the app’s four, with Explore where Browse was', () => {
    expect(drawnPlaces().map((place) => place.href)).toEqual([
      '/',
      '/explore',
      '/portals',
      '/library',
    ]);
  });

  it('mark every page under the place it belongs to', () => {
    expect(at('/')).toBe('/');
    expect(at('/new')).toBe('/');
    for (const path of [
      '/explore',
      '/watch',
      '/listen',
      '/read',
      '/browse',
      '/topics/ritual',
    ]) {
      expect(at(path)).toBe('/explore');
    }
    expect(at('/portals')).toBe('/portals');
    expect(at('/journeys/bone-deep/dashboard')).toBe('/portals');
    expect(at('/library')).toBe('/library');
  });

  it('mark none on a page that is no place', () => {
    for (const path of [
      '/you',
      '/membership',
      '/content/a-piece',
      '/newsletter',
    ]) {
      expect(at(path)).toBeNull();
    }
  });
});
