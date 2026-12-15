/**
 * The portals' worlds (Codex-4mxee.10.1; prototype H rounds P2, P3, P6, P6c:
 * `kit/portalworld.js`). GLSL ES 3.0, one fragment shader per world, all
 * sharing one head.
 *
 * Each world is the technique of one of the app's own presets, coloured by
 * the portal's cover and moved by its stages (`world-model.ts` stageArc):
 *   - mist   round P1's warped light, the default world;
 *   - depths smoke falling through still water, a shaft of light from above
 *            (ink / nebula);
 *   - water  light folded by a moving surface (`ShaderHero/shaders/caustic`);
 *   - night  a moon whose phase is the path's, clouds lit by it, a few stars.
 *
 * NO LAYER LIES BETWEEN THE WORDS AND THE WORLD (round P3). The world makes
 * room for them itself, in the shared head:
 *   - grade(): every world is graded low, as footage is under a film's
 *     titles: its ground keeps under the words' level everywhere with a soft
 *     knee (unchanged below a relative luminance of 0.02, never above 0.072).
 *     On a light ground it keeps above the words' level instead.
 *   - hold(): a world's lights (Night's moon and stars, Water's crests),
 *     added after the grade, are held back near the words. Up to four boxes
 *     (`u_q`), in units of the canvas's height, y up; inside a box light is
 *     held to 0.07, fading over 28% of the height beyond it, so no edge is
 *     ever drawn.
 *   - finish(): the app's post chain, lightly (shader-preset-pipeline §4.4):
 *     no light above 0.75 over a dark ground, the hold, the floor, and a
 *     little grain.
 *   - The darkest stage keeps its world in sight (owner, part 10 rounds 3
 *     and 4, "Keep a little light"). Depth darkens each world as H's does up
 *     to DEEP (0.5) and no further, so the surface and the middle stages are
 *     H's and the darkest still shapes its world (a narrower shaft, fewer
 *     lights) without putting it out; past DEEP, floorLight() lifts the blacks
 *     over a dark ground toward the world's own colour, screen-wise, up to
 *     FLOOR (0.1, sRGB luma) at depth 1. Your portal at its darkest (Bone Deep in
 *     Depths, stage II of 3, depth 1), 1440: mean 5,7,4 (luma 0-24) with
 *     neither; 15,37,20 (16-47) with the floor; 40,66,43 (48-72, mean luma
 *     59) with both, against H's The Descent at its own stage, 68,44,75
 *     (24-100, mean luma 51).
 *
 * Uniforms beyond the page's (each 0, unset, where it is not used):
 *   - u_dim   how far the world is faded toward its ground: a card's or Your
 *             portal's lift (`world-lift.ts`); below 0 it is drawn stronger
 *             than its own colours.
 *   - u_hold  how firmly the words' boxes keep its light away (0 to 1).
 *   - u_qdim, u_qt  Your portal: round its title in the brand's colour and
 *             its cover's words its dim is kept to u_qdim (round P6c §6).
 *   - u_drift, u_low  Night on a card: its clouds' drift, and how much low
 *             cloud below the cover (round P6c §5).
 *
 * Hash noise without sin, fbm turned by a rotation between octaves
 * (shader-preset-pipeline §4.12).
 */

const HEAD = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 u_res; uniform float u_time; uniform float u_travel; uniform float u_depth; uniform float u_dawn; uniform float u_phase;
uniform vec3 u_c1; uniform vec3 u_c2; uniform vec3 u_c3; uniform vec3 u_bg;
uniform float u_dim; uniform float u_hold;
uniform float u_qdim; uniform vec4 u_qt[2];
uniform vec4 u_q[4];
float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y); }
const mat2 R = mat2(0.8, 0.6, -0.6, 0.8);
const float DEEP = 0.5;
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = R * p * 2.02 + vec2(1.7, 9.2); a *= 0.5; } return v; }
float lumOf(vec3 c) { return dot(pow(max(c, 0.0), vec3(2.2)), vec3(0.2126, 0.7152, 0.0722)); }
bool lightGround() { return lumOf(u_bg) > 0.4; }
vec3 lift(vec3 c, float L, float to) {
  float a = pow(L, 1.0 / 2.2); float b = pow(to, 1.0 / 2.2); float g = pow(lumOf(u_bg), 1.0 / 2.2);
  return mix(c, u_bg, clamp((b - a) / max(g - a, 1e-3), 0.0, 1.0));
}
vec3 grade(vec3 c) {
  float L = lumOf(c);
  if (lightGround()) return L >= 0.5 ? c : lift(c, L, 0.5 - (0.5 - L) / (1.0 + (0.5 - L) / 0.14));
  if (L <= 0.02) return c;
  float g = 0.02 + (L - 0.02) / (1.0 + (L - 0.02) / 0.052);
  return c * pow(g / L, 1.0 / 2.2);
}
float quietAt(vec2 p) {
  float q = 0.0;
  for (int i = 0; i < 4; i++) {
    vec4 b = u_q[i];
    if (b.z <= 0.0) continue;
    q = max(q, 1.0 - smoothstep(0.0, 0.28, length(max(abs(p - b.xy) - b.zw, 0.0))));
  }
  return q;
}
vec3 hold(vec3 c, float q) {
  if (q <= 0.0) return c;
  float L = lumOf(c);
  if (lightGround()) return mix(c, lift(c, L, max(L, mix(0.4, 0.7, u_hold))), q);
  return c * mix(1.0, pow(min(1.0, mix(0.07, 0.02, u_hold) / max(L, 1e-4)), 1.0 / 2.2), q);
}
vec3 story(vec3 col) {
  vec2 uv = gl_FragCoord.xy / u_res;
  col *= mix(1.0, 0.42, min(u_depth, DEEP));
  return mix(col, mix(u_c3, u_c1, 0.2), u_dawn * smoothstep(0.95, 0.0, uv.y) * 0.7);
}
const float FLOOR = 0.1;
vec3 floorLight(vec3 c) {
  if (u_depth <= DEEP || lightGround()) return c;
  vec3 tone = mix(u_c2, u_c1, 0.5);
  vec3 lift = min(tone * (FLOOR * smoothstep(DEEP, 1.0, u_depth) / max(dot(tone, vec3(0.2126, 0.7152, 0.0722)), 1e-3)), vec3(1.0));
  return c + lift - c * lift;
}
vec3 finish(vec3 c) { float top = lightGround() ? 1.0 : 0.75;
  vec2 at = gl_FragCoord.xy / u_res.y; float q = quietAt(at); float qt = 0.0;
  if (u_qdim > 0.0) for (int i = 0; i < 2; i++) { vec4 b = u_qt[i]; if (b.z > 0.0) qt = max(qt, 1.0 - smoothstep(0.0, 0.1, length(max(abs(at - b.xy) - b.zw, 0.0)))); }
  c = hold(min(c, vec3(top)), q); c = floorLight(mix(c, u_bg, mix(u_dim, max(u_dim, u_qdim), qt)));
  c += (hash(gl_FragCoord.xy + fract(u_time * 7.13)) - 0.5) * 0.03 * (1.0 - u_hold * q); return clamp(c, 0.0, top); }
`;

const MIST = `${HEAD}
void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * u_res) / min(u_res.x, u_res.y);
  float t = u_time * 0.035;
  p.y += u_travel * 0.42; p.x += sin(u_travel * 0.9) * 0.12;
  vec2 q = vec2(fbm(p * 1.15 + t), fbm(p * 1.15 - t + 3.1));
  vec2 r = vec2(fbm(p * 1.5 + 2.0 * q + vec2(1.7, 9.2) + t * 0.6), fbm(p * 1.5 + 2.0 * q + vec2(8.3, 2.8) - t * 0.5));
  float f = fbm(p * 1.35 + 2.1 * r);
  vec3 col = mix(u_bg, u_c1, smoothstep(0.2, 0.9, f));
  col = mix(col, u_c2, smoothstep(0.45, 1.05, length(q)) * 0.7);
  col = mix(col, u_c3, smoothstep(0.6, 1.0, r.x) * 0.55);
  vec2 src = vec2(0.22 - sin(u_travel * 0.7) * 0.28, 0.3 + u_travel * 0.36);
  col = mix(u_bg, col, 0.35 + 0.65 * smoothstep(1.5, 0.05, length(p - src)));
  o = vec4(finish(grade(story(col))), 1.0);
}`;

const DEPTHS = `${HEAD}
void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  vec2 p = (gl_FragCoord.xy - 0.5 * u_res) / min(u_res.x, u_res.y);
  float t = u_time * 0.03;
  float d = u_depth;
  p.y += u_travel * 0.5;
  vec2 q = vec2(fbm(p * 1.1 + vec2(0.0, t * 1.3)), fbm(p * 1.1 + vec2(4.1, 1.7) + vec2(0.0, t)));
  float f = fbm(p * 1.5 + 1.9 * q + vec2(t * 0.2, t * 1.1));
  float w = mix(0.95, 0.16, d);
  float x = uv.x - 0.5 - 0.12 * sin(t * 1.7 + u_travel * 0.6);
  float shaft = exp(-x * x / (w * w)) * smoothstep(-0.1, 1.0, uv.y);
  float above = mix(1.0, 0.22, min(d, DEEP)) * (0.3 + 0.7 * smoothstep(0.0, 1.0, uv.y));
  vec3 col = u_bg;
  col = mix(col, u_c1, smoothstep(0.3, 0.95, f) * above);
  col = mix(col, u_c2, smoothstep(0.5, 1.0, length(q)) * 0.55 * above);
  col += u_c3 * shaft * 0.3 * (1.0 - 0.5 * d);
  col *= mix(1.0, 0.4, min(d, DEEP));
  float rise = smoothstep(0.9, 0.0, uv.y) * (0.55 + 0.45 * f);
  col = mix(col, mix(u_c3, u_c1, 0.2), u_dawn * rise * 0.8);
  o = vec4(finish(grade(col)), 1.0);
}`;

const WATER = `${HEAD}
float caustic(vec2 p, float t) {
  float c = 0.0; float fr = 1.0;
  for (int i = 0; i < 4; i++) {
    p += vec2(sin(p.y * fr + t), cos(p.x * fr + t)) / fr;
    c += 1.0 / (1.0 + pow(length(sin(p * 3.14159)), 2.0) * 5.0);
    fr *= 2.0; p = R * p;
  }
  return c * 0.25;
}
void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  vec2 p = (gl_FragCoord.xy - 0.5 * u_res) / min(u_res.x, u_res.y);
  float d = u_depth;
  float t = u_time * mix(0.2, 0.07, d);
  p.y += u_travel * 0.4;
  float c = 0.5 * (caustic(p * 1.6, t) + caustic(p * 1.6 + vec2(0.37, 0.11), t + 0.6));
  float k = pow(smoothstep(0.2, 0.32, c), 1.5);
  vec3 deep = mix(u_bg, u_c2 * 0.55, 0.55);
  vec3 col = mix(u_bg, deep, smoothstep(-0.2, 1.1, uv.y));
  col = mix(col, u_c1, k * mix(0.8, 0.16, d));
  float dim = mix(1.0, 0.5, min(d, DEEP));
  col *= dim;
  col = mix(col, u_c3, u_dawn * 0.35 * smoothstep(0.2, 1.0, uv.y) * (0.5 + 0.5 * k));
  col = grade(col);
  col = mix(col, mix(u_c1, u_c3, 0.35) * dim, smoothstep(0.27, 0.36, c) * 0.45 * (1.0 - d));
  o = vec4(finish(col), 1.0);
}`;

const NIGHT = `${HEAD}
uniform vec2 u_drift;
uniform float u_low;
void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  float m = min(u_res.x, u_res.y);
  vec2 p = (gl_FragCoord.xy - 0.5 * u_res) / m;
  float d = u_depth;
  float t = u_time * 0.02;
  vec3 col = mix(u_bg, mix(u_bg, u_c2, 0.45), smoothstep(-1.2, 1.0, p.y));
  float ytop = 0.5 * u_res.y / m;
  vec2 mc = vec2(0.17 + 0.05 * sin(u_travel * 0.6), ytop - 0.3 + 0.02 * sin(u_travel * 0.4));
  float r = 0.1;
  vec2 mq = (p - mc) / r;
  float rr = dot(mq, mq);
  float disk = smoothstep(1.0, 0.94, rr);
  float k = cos(6.28318 * u_phase);
  float side = u_phase < 0.5 ? mq.x : -mq.x;
  float lit = disk * smoothstep(-0.05, 0.05, side - k * sqrt(max(0.0, 1.0 - mq.y * mq.y)));
  float full = 0.5 - 0.5 * k;
  float glow = exp(-length(p - mc) * 5.0) * (0.3 + 0.7 * full);
  float cl = fbm(p * 1.4 + vec2(t * 1.5, 0.0) + vec2(0.0, u_travel * 0.25) + u_drift);
  float cloud = smoothstep(0.5, 0.85, cl) * (0.6 + 0.4 * smoothstep(-1.0, 0.6, p.y));
  col += u_c3 * glow * 0.32;
  col = mix(col, mix(u_c3 * 0.4, u_c3, clamp(glow * 2.5, 0.0, 1.0)), cloud * 0.75);
  float bank = 0.0;
  if (u_low > 0.0) {
    bank = smoothstep(0.45, 0.78, fbm(p * vec2(1.5, 2.4) + vec2(3.1, 7.7) + u_drift * vec2(1.0, 0.35))) * smoothstep(0.75, 0.35, uv.y) * u_low;
    float warm = clamp(smoothstep(-0.15, 0.45, uv.y) + (fbm(p * 0.8 + vec2(9.2, 1.3) + u_drift * 0.6) - 0.5) * 0.9, 0.0, 1.0);
    col = mix(col, mix(u_c2, u_c3, warm) * (0.7 + 0.35 * warm), bank);
  }
  float dim = mix(1.0, 0.55, min(d, DEEP));
  col *= dim;
  col = mix(col, u_c3, u_dawn * 0.4 * smoothstep(0.7, 0.0, uv.y));
  col = grade(col);
  col = mix(col, mix(u_c1, vec3(1.0), 0.6) * 0.9 * dim, lit * (1.0 - cloud * 0.7));
  col += u_c3 * 0.05 * disk * (1.0 - lit) * dim;
  vec2 g = floor(gl_FragCoord.xy / 2.0);
  float s = step(0.996, hash(g)) * (0.55 + 0.45 * sin(u_time * 0.9 + hash(g + 7.0) * 6.283));
  col += vec3(s) * 0.28 * (1.0 - max(cloud, bank)) * (1.0 - clamp(glow * 3.0, 0.0, 1.0)) * (1.0 - u_dawn) * dim;
  o = vec4(finish(col), 1.0);
}`;

/** The four worlds' fragment shaders, by world id. */
export const WORLD_FRAGMENTS = {
  mist: MIST,
  depths: DEPTHS,
  water: WATER,
  night: NIGHT,
} as const;

/**
 * Every uniform a world reads. Night alone reads `u_drift` and `u_low`; a
 * location the others lack is null, and a null location is a legal no-op.
 */
export const WORLD_UNIFORMS = [
  'u_res',
  'u_time',
  'u_travel',
  'u_depth',
  'u_dawn',
  'u_phase',
  'u_c1',
  'u_c2',
  'u_c3',
  'u_bg',
  'u_q',
  'u_dim',
  'u_hold',
  'u_qdim',
  'u_qt',
  'u_drift',
  'u_low',
] as const;

export type WorldUniform = (typeof WORLD_UNIFORMS)[number];
