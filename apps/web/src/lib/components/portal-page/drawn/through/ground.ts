/** Paints the rooms with WebGL (`shader.ts`). */
import { coded, type Rgb } from '../colour';
import { programOf, readyOf } from '../gl';
import { FRAG, MAX, VERT } from './shader';
import { planesOf } from './shape';
import type { RoomsView, World } from './view';
import { smooth } from './walk';

const WORLDS: Record<World, number> = {
  mist: 0,
  depths: 1,
  water: 2,
  night: 3,
};

/** Null where there is no WebGL. Throws when its shaders do not compile. */
export function makeGround(
  canvas: HTMLCanvasElement,
  world: World
): RoomsView | null {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    powerPreference: 'low-power',
  });
  if (!gl) return null;
  const { use, at } = readyOf(gl, programOf(gl, VERT, FRAG));
  use();
  gl.uniform1i(at('u_world'), WORLDS[world]);
  const rows = new Float32Array((MAX + 1) * 3);
  const upload = (name: string, colours: readonly Rgb[], from: number) => {
    colours.slice(from, from + MAX + 1).forEach((colour, i) => {
      rows.set(coded(colour), i * 3);
    });
    gl.uniform3fv(at(name), rows);
  };
  let cutFor = '';
  return {
    size(width, high, sharp) {
      canvas.width = Math.max(1, Math.round(width * sharp));
      canvas.height = Math.max(1, Math.round(high * sharp));
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    draw({ sight, cam, time, dim, sway, drop, rooms }) {
      const n = rooms.wall.length;
      // The shader is handed the rooms from the one behind you on.
      const base = Math.max(0, Math.floor(cam) - 1);
      const share = sight.H / sight.full;
      const door = [
        sight.door[0] * share,
        sight.door[1] * share,
        sight.door[2] * share,
      ] as const;
      if (cutFor !== door.join()) {
        cutFor = door.join();
        gl.uniform3fv(at('u_cut'), planesOf(door));
      }
      gl.uniform1i(at('u_n'), Math.min(n - base, MAX));
      upload('u_wall', rooms.wall, base);
      upload('u_glow', rooms.glow, base);
      gl.uniform3fv(at('u_day'), coded(rooms.day));
      gl.uniform2f(at('u_res'), canvas.width, canvas.height);
      gl.uniform2f(at('u_vp'), sight.x, 1 - sight.y * share);
      gl.uniform3fv(at('u_door'), door);
      gl.uniform1f(at('u_time'), time);
      gl.uniform1f(at('u_cam'), cam - base);
      gl.uniform1f(at('u_base'), base);
      gl.uniform1f(at('u_dim'), dim);
      gl.uniform1f(at('u_out'), smooth(n - 0.5, n - 0.16, cam));
      gl.uniform2fv(at('u_sway'), sway);
      gl.uniform1f(at('u_drop'), drop * share);
      gl.uniform1f(at('u_quiet'), sight.phone ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    destroy() {},
  };
}
