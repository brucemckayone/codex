/**
 * The same layers where there is no WebGL: each one a shape with a shade under
 * it, in the same colours. Nothing is lost but the finer light.
 */
import { withBitmap } from '../bitmap';
import { hex } from '../colour';
import type { AroundColours } from './colours';
import { course, N, type Point, type Ring, TURN } from './light';
import { type AroundView, lie } from './view';

const WAYS = Array.from({ length: N }, (_, i): Point => {
  const a = (i / N) * TURN;
  return [Math.cos(a), Math.sin(a)];
});

export function makePlain(
  canvas: HTMLCanvasElement,
  colours: AroundColours
): AroundView | null {
  const g = canvas.getContext('2d');
  if (!g) return null;
  const life = new AbortController();
  const pictures = new Map<string, HTMLCanvasElement | null>();
  let W = 1;
  let H = 1;
  let full = 1;

  const trace = (r: Ring, [x, y]: Point) => {
    WAYS.forEach(([a, b], i) => {
      if (i) g.lineTo(x + a * r[i], y + b * r[i]);
      else g.moveTo(x + a * r[i], y + b * r[i]);
    });
    g.closePath();
  };
  const everywhere = () => g.rect(-W, -H, W * 2, full + H);

  return {
    size(width, tall, screen, sharp) {
      W = width;
      H = screen;
      full = tall;
      canvas.width = Math.round(width * sharp);
      canvas.height = Math.round(tall * sharp);
      g.setTransform(
        sharp,
        0,
        0,
        sharp,
        (width / 2) * sharp,
        (screen / 2) * sharp
      );
    },
    picture(src, come) {
      if (pictures.has(src)) return;
      pictures.set(src, null);
      withBitmap(src, life.signal, (image) => {
        const own = document.createElement('canvas');
        own.width = image.width;
        own.height = image.height;
        own.getContext('2d')?.drawImage(image, 0, 0);
        pictures.set(src, own);
      }).then(come, () => {});
    },
    draw({ c, layers, steps }, sun, photograph) {
      const lit = sun.dusk < 0.5;
      const light = sun.I + sun.A;
      const colour = (much: number, warm = 0) =>
        hex(colours.of(much, warm, sun.dusk));
      g.fillStyle = colour(light);
      g.beginPath();
      everywhere();
      g.fill();
      steps.forEach((step, j) => {
        const before = steps[j - 1];
        if (!before || step.y > 9000 || Math.abs(step.H - before.H) <= 0.5)
          return;
        g.beginPath();
        for (let x = -W / 2; x <= W / 2 + 12; x += 12)
          g.lineTo(x, step.y + course(x, step.seed));
        g.lineWidth = 2;
        g.strokeStyle = colour(light * 0.45);
        g.stroke();
      });
      for (const one of [...layers].sort((a, b) => a.H - b.H)) {
        g.beginPath();
        if (one.out)
          trace(
            one.out.map((v, i) => Math.max(v, one.r[i])),
            c
          );
        else everywhere();
        trace(one.r, c);
        g.save();
        g.shadowColor = `${hex(colours.night)}${lit ? '99' : 'dd'}`;
        g.shadowBlur = 34;
        g.shadowOffsetX = -sun.x * 14;
        g.shadowOffsetY = -sun.y * 14;
        g.fillStyle =
          one.kind === 3 ? hex(colours.last) : colour(light * one.k, one.warm);
        g.fill('evenodd');
        g.restore();
        const image =
          one.kind === 2 && photograph && pictures.get(photograph.src);
        if (!image) continue;
        const { x, y, scale } = lie(image.width, image.height, photograph.box);
        const [w, h] = [image.width * scale, image.height * scale];
        g.save();
        g.clip('evenodd');
        g.drawImage(image, x - w / 2, y - h / 2, w, h);
        if (!lit) {
          // In the dark it is a dark picture.
          g.globalCompositeOperation = 'multiply';
          g.fillStyle = '#8d7a70';
          g.beginPath();
          everywhere();
          g.fill();
        }
        g.restore();
      }
    },
    destroy() {
      life.abort();
    },
  };
}
