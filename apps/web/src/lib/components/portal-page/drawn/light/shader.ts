/**
 * The dark is something you pass through. The day's light is on one side of it
 * and the morning's on the other, and where they meet it there are two long
 * worn edges. There is no shape to any of it: it is always larger than the
 * screen. The edges change their course and their weight all along, as a
 * hand's do. And there is one small warmth, which is yours: it lies where the
 * words are.
 *
 * A photograph is never laid on top. It is what the light falls on: its
 * brightness is used, so it is seen as far as the light reaches, and its edge
 * is the edge of the light. Its colours are its own.
 */
export const VERT = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0, 1); }`;

export const FRAG = `#version 300 es
precision highp float;
uniform float uDay, uMorn, uFall, uSize;       // where the day's edge and the morning's meet the left side, how steep they are, how large they are seen: in pixels
uniform vec4 uTime;                            // the day: how late (0 is gone), and how deep its colours go. The morning: how far it has come (1 is white), and how deep
uniform float uRed, uChill, uFull, uReach;     // how red the morning makes the dark, how cold the dark is, how much there is nothing but light, how far light falls on a picture
uniform vec3 uBone[6], uRedden[6], uCold[6], uOwn[6], uDusk[8], uDawn[8];
uniform vec2 uView, uPaper;                      // how large the screen is; how sharp, and how far down the page its paper is
uniform mediump sampler2D uPic0, uPic1;
uniform vec2 uLit;                             // whether the day, and the morning, are on the screen at all: no light, no picture
uniform float uIn[2];                          // how far each picture still has to come before it is in its place
uniform vec4 uAt[2], uCut[2], uTone[2];        // two pictures at most: where each lies, which part of it, and its darkest, its range, its strength, how much of it is there
uniform vec4 uMine[2]; uniform float uWarm[2]; // the warmth: from where to where, how high, how far it reaches; and how much of it there is
out vec4 o;
// Whole-number noise: the same edges on every graphics card, so the words can be set clear of them.
float hash(ivec2 p){ uint h = uint(p.x) * 374761393u + uint(p.y) * 668265263u; h = (h ^ (h >> 13)) * 1274126177u; return float(h ^ (h >> 16)) / 4294967295.; }
float n1(float x, int k){ float i = floor(x), f = x - i; f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(hash(ivec2(int(i), k)), hash(ivec2(int(i) + 1, k)), f) - .5; }
float noise(vec2 p){ vec2 q = floor(p), f = p - q; ivec2 i = ivec2(q); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + ivec2(1, 0)), f.x), mix(hash(i + ivec2(0, 1)), hash(i + ivec2(1, 1)), f.x), f.y); }
vec3 enc(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, vec3(0)), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
vec3 six(vec3 r[6], float t){ t = clamp(t, 0., 1.) * 5.; int i = int(min(4., floor(t))); return mix(r[i], r[i + 1], t - float(i)); }
vec3 eight(vec3 r[8], float t){ t = clamp(t, 0., 1.) * 7.; int i = int(min(6., floor(t))); return mix(r[i], r[i + 1], t - float(i)); }
float wear(float u, int k){ return .06 * n1(u * 1.15 + .4, k) + .034 * n1(u * 3.7, k + 2) + .0105 * n1(u * 13., k + 4) + .0028 * n1(u * 52., k + 6) + .0008 * n1(u * 170., k + 8); }
vec3 tap(int i, vec2 q, float soft){ q = uCut[i].xy + clamp(q, 0., 1.) * uCut[i].zw; float l = max(0., log2(1024. * uCut[i].w / uAt[i].w)) + soft; return i == 0 ? textureLod(uPic0, q, l).rgb : textureLod(uPic1, q, l).rgb; }
float shine(int i, vec3 c){ return pow(clamp((dot(c, vec3(.299, .587, .114)) - uTone[i].x) * uTone[i].y, 0., 1.), 2.2); }
float look(int i, vec2 q, float soft){ return shine(i, tap(i, q, soft)); }
// A picture's own colour, with its brightness taken out: how bright it is, the light decides. A very dark or very strong colour gives way a little, so no speck of it shines.
vec3 hue(vec3 c){ c = c * c + .008; return c / dot(c, vec3(.2126, .7152, .0722)); }
float ease(float t){ t = clamp(t, 0., 1.); return t * t * (3. - 2. * t); }
float worn(float u, float d){ return .62 + .8 * noise(vec2(u * 2.3 + 4., d * 21. + .6 * n1(u * 5., 13))) * (.7 + .6 * noise(vec2(u * 9., d * 70.))); }
float rim(float s, float k, float w){ return .46 * exp(-s / (.011 * k)) + .13 * w * exp(-s / (.07 * (.6 + k))) + .055 * (.55 + .45 * w) * exp(-s / .3); }
float falls(float s){ s *= uSize / uReach; return exp(-.3 * s * s - .4 * s); }
void main(){
  vec2 p = vec2(gl_FragCoord.x, uView.y - gl_FragCoord.y), n = vec2(uFall, 1.) / length(vec2(uFall, 1.)), a = vec2(-n.y, n.x);
  float u = dot(p + vec2(0, .1 * uView.y), a) / uSize + 1., d1 = dot(p - vec2(0, uDay), n) / uSize + wear(u, 3), d2 = dot(p - vec2(0, uMorn), n) / uSize + wear(u + 7.3, 4);
  float day = clamp(.5 - d1 * uSize, 0., 1.), morn = clamp(.5 + d2 * uSize, 0., 1.), drift = .07 * (noise(p / (uView.x * vec2(.3, .45)) + 9.) - .5), warm = 0.;
  for (int i = 0; i < 2; i++) if (uWarm[i] > 0.) { vec2 q = vec2(max(max(uMine[i].x - p.x, p.x - uMine[i].y), 0.), (p.y - uMine[i].z) * 1.5); warm += uWarm[i] * exp(-1.7 * (sqrt(dot(q, q) / (uMine[i].w * uMine[i].w) + .16) - .4)); }
  float lies = min(1., warm); warm = lies * (.72 + .56 * noise(p / (uView.x * vec2(.05, .022))));
  vec3 c = vec3(0);
  if (day < 1. && morn < 1.) {
    float s1 = max(0., d1), s2 = max(0., -d2), k = clamp(n1(u * 3.1 + 20., 11) + .5, 0., 1.); k = .25 + 2.1 * k * k + .35 * (n1(u * 11. + 5., 12) + .5);
    float e1 = rim(s1, k, worn(u, d1)) * uLit.x, e2 = rim(s2, k, worn(u, d2 + 5.)) * uLit.y, e3 = .085 * warm, own = 0.; vec3 dye = vec3(0);
    for (int i = 0; i < 2; i++) {
      if (uTone[i].w <= 0.) continue; vec2 q = (p - uAt[i].xy) / uAt[i].zw; if (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1.) continue;
      vec2 g = n * .004 * uView.x / uAt[i].zw; float bend = look(i, q - g, 2.2) - look(i, q + g, 2.2), l; vec3 seen = tap(i, q, .4); l = pow(shine(i, seen), .85);
      float hi = clamp(uIn[i], 0., 1.);
      float there = ease((1. - q.y) / .32) * ease((1. - q.x) / .3 + step(uView.x - 1., uAt[i].x + uAt[i].z)) * ease(q.x / .3 + step(uAt[i].x, 0.)) * mix(1., ease(q.y / .2), clamp(uAt[i].y / (.12 * uView.y), 0., 1.))
        * mix(1., ease(((p.y - uAt[i].y) / uView.y - hi * (.25 + .6 * mix(1. - q.x, q.x, uLit.x)) + .2 * (noise(p / (uView.x * .11) + 3.) - .5)) / (.3 + .4 * hi)), ease(hi / .16)) * uTone[i].w;
      float x = .36 * l * there * uTone[i].z, x1 = x * clamp(1. - .5 * bend, .6, 1.4) * falls(s1) * uLit.x, x2 = x * clamp(1. + .5 * bend, .6, 1.4) * falls(s2) * uLit.y;
      e1 += x1 / (1. + 1.3 * x1); e2 += x2 / (1. + 1.3 * x2); e3 *= mix(1., .3 + 2.2 * l, there);
      { vec3 h = hue(seen), a = h * uOwn[4]; float y = x1 / (1. + 1.3 * x1) + x2 / (1. + 1.3 * x2), z = .85 * there * e3; dye += y * h + z * a / dot(a, vec3(.2126, .7152, .0722)); own += y + z; }   // your own warmth is a warm light, on a picture as on anything
    }
    float e = max(1e-5, e1 + e2 + e3), t = sqrt(e / .62) * (.96 + .08 * noise(vec2(u * 30., d1 * 60.)));
    c = mix(mix(mix(six(uBone, t), six(uCold, t), uChill), six(uRedden, t), e2 / e * uRed), six(uOwn, t), e3 / e);
    // In its own colours: as bright as the light makes it, and no brighter. The light keeps a little of its own colour on it.
    if (own > 0.) { vec3 k = dye / own * dot(c, vec3(.2126, .7152, .0722)); c = mix(c, k, .9 * clamp(own / e, 0., 1.)); }
  }
  // The light falls on paper. Its tone is a little uneven, and it goes with the page.
  float skin = 1.; if (day > 0. || morn > 0.) { vec2 w = vec2(p.x, p.y + uPaper.y) / (uPaper.x * 1000.); skin += .062 * (noise(w * vec2(2.3, 3.1) + 7.) - .5) + .034 * (noise(w * vec2(8., 11.)) - .5) + .016 * (noise(w * vec2(24., 260.)) - .5); }
  // Where the warmth lies on the light, the light is a little rosier for it, and never darker.
  if (day > 0.) { float up = -d1 * uSize / uTime.y * .72 + uTime.x * 1.15 - .1 + drift; up = mix(up, .98 + drift, uFull); vec3 q = eight(uDusk, up) * skin; c = mix(c, mix(q, q * vec3(1.05, .74, .6), .62 * lies), day); }
  if (morn > 0.) { float up = min(1., d2 * uSize / uTime.w * .72 + uTime.z * 1.15 - .1 + drift) - .2 * lies; c = mix(c, mix(eight(uDawn, up), eight(uDusk, .98 + drift), uFull) * skin, morn); }
  o = vec4(enc(c) + (hash(ivec2(gl_FragCoord.xy)) - .5) * .008, 1);
}`;
