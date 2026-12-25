import { describe, expect, test } from 'vitest';
import {
  nearestSpot,
  pipFit,
  pipMove,
  pipSpots,
  pipStart,
  project,
} from './pip';

/**
 * Where the small player sits (Codex-4mxee.8.2; prototype H, kit/morph.js,
 * moland=corner): the spots each frame has, where it starts, the arrow keys,
 * and where a throw comes to rest.
 */
const phone = { narrow: true, docks: true };
const desk = { narrow: false, docks: true };
const visitor = { narrow: false, docks: false };

describe('the spots', () => {
  test('a phone with its dock: the top corners, just above the dock, the dock', () => {
    expect(pipSpots(phone)).toEqual(['tl', 'tr', 'br', 'dock']);
  });
  test('a desktop with the action bar: the top corners and the bar', () => {
    expect(pipSpots(desk)).toEqual(['tl', 'tr', 'dock']);
  });
  test('no dock to join: the four corners', () => {
    expect(pipSpots(visitor)).toEqual(['tl', 'tr', 'bl', 'br']);
  });
});

describe('where it starts', () => {
  test('a video where you can see it, top right', () => {
    expect(pipStart('video', phone)).toBe('tr');
    expect(pipStart('video', desk)).toBe('tr');
  });
  test('a recording out of the way: in the dock, else bottom right', () => {
    expect(pipStart('audio', phone)).toBe('dock');
    expect(pipStart('audio', desk)).toBe('dock');
    expect(pipStart('audio', visitor)).toBe('br');
  });
});

describe('a kept spot on another screen', () => {
  test('just above the dock on a phone becomes the bar on a desktop', () => {
    expect(pipFit('br', desk)).toBe('dock');
  });
  test('the dock where there is none becomes bottom right', () => {
    expect(pipFit('dock', visitor)).toBe('br');
  });
  test('a spot there is stays; none starts afresh', () => {
    expect(pipFit('tl', phone)).toBe('tl');
    expect(pipFit(null, phone)).toBeNull();
  });
});

describe('the arrow keys', () => {
  const spots = pipSpots(phone);
  test('across and down between the corners', () => {
    expect(pipMove('tr', 'ArrowLeft', spots)).toBe('tl');
    expect(pipMove('tr', 'ArrowDown', spots)).toBe('br');
  });
  test('down from just above the dock goes into it; up comes back out', () => {
    expect(pipMove('br', 'ArrowDown', spots)).toBe('dock');
    expect(pipMove('dock', 'ArrowUp', spots)).toBe('br');
  });
  test('on a desktop, up from the bar is top right', () => {
    expect(pipMove('dock', 'ArrowUp', pipSpots(desk))).toBe('tr');
    expect(pipMove('tl', 'ArrowDown', pipSpots(desk))).toBe('dock');
  });
  test('a key that leads nowhere leaves it', () => {
    expect(pipMove('br', 'ArrowLeft', spots)).toBe('br');
    expect(pipMove('dock', 'ArrowLeft', spots)).toBe('dock');
  });
});

describe('a throw', () => {
  test('a flick carries it on, as iOS decelerates (0.998 a ms)', () => {
    expect(project(1000)).toBeCloseTo(499, 0);
    expect(project(0)).toBe(0);
  });
  test('it rests in the quarter it is heading for', () => {
    expect(nearestSpot(100, 100, 400, 800, pipSpots(phone))).toBe('tl');
    expect(nearestSpot(300, 700, 400, 800, pipSpots(phone))).toBe('br');
    expect(nearestSpot(100, 700, 400, 800, pipSpots(phone))).toBe('dock');
    expect(nearestSpot(100, 700, 400, 800, pipSpots(visitor))).toBe('bl');
  });
});

describe('a look with every corner', () => {
  const its = (narrow: boolean, docks = true) => ({
    narrow,
    docks,
    corners: true,
  });
  test('the four corners and the dock, on a phone and on a desktop', () => {
    const all = ['tl', 'tr', 'bl', 'br', 'dock'];
    expect(pipSpots(its(true))).toEqual(all);
    expect(pipSpots(its(false))).toEqual(all);
    // Where there is no dock, there is none to go to.
    expect(pipSpots(its(false, false))).toEqual(all.slice(0, 4));
  });
  test('a film begins top right on a phone, bottom right on a desktop', () => {
    expect(pipStart('video', its(true))).toBe('tr');
    expect(pipStart('video', its(false))).toBe('br');
    expect(pipStart('audio', its(false))).toBe('dock');
  });
  test('a throw is always to a corner, over the dock too', () => {
    const spots = pipSpots(its(true));
    expect(nearestSpot(100, 700, 400, 800, spots)).toBe('bl');
    expect(nearestSpot(300, 790, 400, 800, spots)).toBe('br');
  });
  test('the keys go down into the dock from either corner, and up to one', () => {
    const spots = pipSpots(its(false));
    expect(pipMove('tl', 'ArrowDown', spots)).toBe('bl');
    expect(pipMove('bl', 'ArrowDown', spots)).toBe('dock');
    expect(pipMove('dock', 'ArrowUp', spots)).toBe('br');
  });
});
