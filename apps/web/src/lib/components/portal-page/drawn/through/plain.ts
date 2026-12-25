/** The same rooms as plain shapes, where there is no WebGL: nothing in them moves by itself. */
import { hex, mixed, type Rgb, scaled } from '../colour';
import { type Door, pathOf, THICK } from './shape';
import type { RoomsView, World } from './view';

/** How many doorways ahead are drawn. */
const AHEAD = 14;
const WHITE: Rgb = [1, 1, 1];
const MOON = '#fffbee';
const SKY = '#0d1128';

/** Null where nothing can be painted at all. */
export function makePlain(
  canvas: HTMLCanvasElement,
  world: World
): RoomsView | null {
  const g = canvas.getContext('2d', { alpha: false });
  if (!g) return null;
  let W = 1;
  let H = 1;
  return {
    size(width, high) {
      W = width;
      H = high;
      canvas.width = width;
      canvas.height = high;
    },
    draw({ sight, cam, drop, rooms: { wall, glow } }) {
      const n = wall.length;
      const share = sight.H / sight.full;
      const door = sight.door.map((v) => v * share) as unknown as Door;
      const [x, eye] = [sight.x * W, sight.y * sight.H];
      const at = Math.min(cam, n - 0.01);
      const first = Math.floor(at) + 1;
      const fill = (colour: Rgb | undefined) => {
        g.fillStyle = colour ? hex(colour) : '#000';
      };
      /** How low the eye's own line meets a wall so far away. */
      const down = (d: number) =>
        eye + (Math.max(d - 1, 0) * drop * share * H) / d;
      const floor = eye + (door[1] / (first - at)) * H;
      const room = (i: number, from: number) => {
        fill(wall[i]);
        g.fillRect(0, 0, W, H);
        fill(wall[i] && scaled(wall[i], 0.4));
        g.fillRect(0, from, W, H);
      };
      g.save();
      room(first - 1, floor);
      for (let i = first; i <= Math.min(n, first + AHEAD); i++) {
        const d = i - at;
        const y = down(d);
        fill(glow[i] && scaled(glow[i], 0.7));
        g.fill(new Path2D(pathOf(door, i, H / d, x, y)));
        g.clip(new Path2D(pathOf(door, i, H / (d + THICK), x, y)));
        if (i < n) {
          room(i, down(d + 1) + (door[1] / (d + 1)) * H);
          continue;
        }
        // Past the last door.
        if (world === 'night') {
          const r = ((door[1] + door[2]) * H * 0.17) / d;
          g.fillStyle = SKY;
          g.fillRect(0, 0, W, H);
          g.fillStyle = MOON;
          g.beginPath();
          g.arc(x, y - 0.6 * r, r, 0, 2 * Math.PI);
          g.fill();
        } else {
          fill(glow[n] && mixed(glow[n], WHITE, 0.28));
          g.fillRect(0, 0, W, H);
        }
      }
      g.restore();
      // The floor holds every doorway upside down.
      if (world === 'water' && floor < H) {
        g.save();
        g.beginPath();
        g.rect(0, floor, W, H - floor);
        g.clip();
        g.globalAlpha = sight.phone ? 0.4 : 0.6;
        g.setTransform(1, 0, 0, -1, 0, 2 * floor);
        g.drawImage(canvas, 0, 0);
        g.restore();
      }
    },
    destroy() {},
  };
}
