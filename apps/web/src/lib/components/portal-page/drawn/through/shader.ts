/**
 * The rooms, as the eye walks through them. A camera goes along a line of
 * walls. Each has one opening, hewn (`shape.ts`), and each opening leads to a
 * stage's room. Everything is worked out for each point by where a straight
 * line of sight meets a flat wall or the floor, so the edges are exact at any
 * size and nothing is loaded. The portal's world (mist, depths, water, night)
 * is how light behaves in the rooms.
 *
 * Units: the screen is 1 high, y up, measured from the point the walls recede
 * to. A wall at distance d shows a point q of its own plane at q / d.
 */

/** This many rooms at a time are handed to the shader, and the light past the last. */
export const MAX = 15;

export const VERT = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

export const FRAG = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 u_res, u_vp;           // pixels; the receding point, 0..1 from the bottom left
uniform float u_time, u_cam, u_dim, u_out;
uniform vec3 u_door;                // half width, floor below the eye, top above the eye
uniform vec2 u_sway;
uniform int u_n, u_world;           // how many walls; the world
uniform vec3 u_wall[${MAX + 1}];    // each room's wall, dark enough for words
uniform vec3 u_glow[${MAX + 1}];    // each room's light
uniform vec3 u_day;                 // what is past the last wall
const float T = 0.17;               // how thick a wall is
uniform float u_base;               // the first room the shader was handed, counted from the start
uniform vec3 u_cut[32];             // four openings of eight cuts, each facing xy at distance z
uniform float u_quiet;              // 1 on a phone, where the words stand on the floor
uniform float u_drop;               // Depths: how far each room lies below the one before it
float sunk(int w){ return u_drop * (float(w-1) - u_cam); }   // how far wall w stands below the eye's own floor

float hash(vec2 p){ vec3 a = fract(vec3(p.xyx) * .1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p), u = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y); }
const mat2 R = mat2(.8,.6,-.6,.8);
float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 4; i++){ v += a*noise(p); p = R*p*2.03 + vec2(1.7,9.2); a *= .5; } return v; }
float caustic(vec2 p, float t){ float c = 0., f = 1.;
  for (int i = 0; i < 3; i++){ p += vec2(sin(p.y*f+t), cos(p.x*f+t))/f; c += 1./(1.+pow(length(sin(p*3.14159)),2.)*5.); f *= 2.; p = R*p; } return c/3.; }

int cuts(int w){ return ((w + int(u_base + .5)) & 3) * 8; }
// Which cut the eye meets inside the wall's thickness, and how it is turned to the light: 0 away, 1 full on.
float turned(int w, vec2 q, vec2 back){
  int o = cuts(w); float best = 9.; vec2 n = vec2(0., 1.);
  for (int i = 0; i < 8; i++) { vec3 c = u_cut[o+i]; float a = dot(q, c.xy) - c.z, b = dot(back, c.xy) - c.z; if (b > 0.) { float k = a/(a-b); if (k < best) { best = k; n = c.xy; } } }
  return .5 + .5*dot(n, vec2(-.51, .86)); }
// Below 0 inside the opening of wall w, above 0 on the wall.
float opening(vec2 q, int w){ float s = -9.; int o = cuts(w); for (int i = 0; i < 8; i++) s = max(s, dot(q, u_cut[o+i].xy) - u_cut[o+i].z); return s; }
float lum(vec3 c){ return dot(pow(max(c, 0.), vec3(2.2)), vec3(.2126, .7152, .0722)); }
vec3 hush(vec3 c, float top){ float L = lum(c); return L > top ? c*pow(top/L, 1./2.2) : c; }
vec3 wallAt(int w){ return u_wall[clamp(w, 0, u_n)]; }
vec3 glowAt(int w){ return u_glow[clamp(w, 0, u_n)]; }

// A wall's face: its room's flat colour, and what spills round the opening from the room beyond.
vec3 face(int w, vec2 q, float s, float d){
  vec3 c = wallAt(w-1); vec3 g = glowAt(w);
  float near = exp(-max(s,0.) * 9.0), wide = exp(-max(s,0.) * 2.2);
  return c + g * (near*.16 + wide*.035);
}
// The thickness of the wall, lit from beyond: the bright, hard edge of the doorway.
vec3 jamb(int w, float sf, float d, float cut){   // cut: how its face is turned to the light
  float k = clamp(-sf*d/(T*.16), 0., 1.);
  return glowAt(w) * mix(.62, 1.05, k) * mix(.46, 1.12, cut*cut*(3.-2.*cut)); }
// The floor of room r, in front of wall r+1: the light the doorway throws on it, and the doorway's own reflection.
vec3 ground(int r, vec2 p, float df, float dw){
  float x = p.x*df, back = max(dw - df, 0.);
  vec3 c = wallAt(r), g = glowAt(r+1);
  float spread = u_door.x*(1. + back*.55);
  float soft = .004 + back*.10;
  float patchy = (1. - smoothstep(-soft, soft, abs(x) - spread)) * exp(-back*2.1);
  // What a wet floor shows: the line of sight, turned up at the floor, meeting the wall.
  float rough = u_world == 2 ? .030 : .010;
  vec2 w = vec2(noise(vec2(x*34., df*90. - u_time*.5)), noise(vec2(x*29.+7., df*70. + u_time*.4))) - .5;
  vec2 q = vec2(p.x*dw, -u_door.y - p.y*(dw - df)) + w*rough*(1.+back*5.);
  float seen = 1. - smoothstep(-.006, .012 + back*.05, opening(q, r+1));
  float shine = (u_world == 2 ? .55 : u_world == 3 ? .22 : .32) * exp(-back*.9);
  return c*.62 + g*(patchy*.40 + seen*shine*.42);
}
// Past the last wall.
vec3 beyond(vec2 p){
  float up = smoothstep(-.25, .5, p.y);
  vec3 g = u_glow[u_n];
  if (u_world == 3) {
    float near = clamp(1. - (float(u_n) - u_cam - 1.)/float(max(u_n-1, 1)), 0., 1.), r = mix(.030, .115, near*near);
    vec2 m = (p - vec2(0., .03 + .07*near)) / r; float lit = smoothstep(1., .94, dot(m,m)), halo = exp(-max(length(m)-1., 0.)*1.5);
    vec3 low = vec3(.10,.13,.26), high = vec3(.022,.030,.085);
    vec3 sky = mix(low, high, up) + vec3(.55,.60,.75)*halo*.26; vec2 c = floor(gl_FragCoord.xy/2.);
    sky += step(.993, hash(c + 11.))*.5*up;
    return mix(mix(sky, vec3(1.,.985,.94)*(.93 + .07*noise(m*2.2)), lit), u_day, u_out);
  }
  float heart = exp(-dot(p*vec2(1., .8), p*vec2(1., .8))*60.); return mix(mix(g*mix(vec3(.93,.80,.66), vec3(.86,.70,.58), up), mix(g, vec3(1.), .5), heart), u_day, u_out);
}

struct Hit { float d; int room; bool ground; vec2 q; };
// What a line of sight meets. mirror: the same, turned up at the water.
vec3 trace(vec2 p, bool mirror, int from, out Hit hit){
  float px = 1./u_res.y; vec3 col = vec3(0.); float left = 1.; bool got = false;
  hit = Hit(20., u_n, false, p);
  int first = max(int(floor(u_cam)) + 1, from);
  for (int i = 0; i < ${MAX + 1}; i++) {
    int w = first + i; if (w > u_n || left < .01) break;
    float d = float(w) - u_cam; if (d < .002) continue;
    float lower = max(sunk(w), 0.), here = u_door.y + lower;
    float dfl = !mirror && p.y < 0. ? here/-p.y : 1e6;
    if (dfl < d) { if (!got) { got = true; hit = Hit(dfl, w-1, true, vec2(p.x*dfl, dfl)); }
      col += left*ground(w-1, p, dfl, d); left = 0.; break; }
    vec2 at = mirror ? vec2(p.x*d, -p.y*d - 2.*here + lower) : vec2(p.x*d, p.y*d + lower);
    vec2 q = at + u_sway*(1. - d); float s = opening(q, w), cov = smoothstep(-.75, .75, s/(px*d));
    if (cov > 0.) { if (!got && cov > .5) { got = true; hit = Hit(d, w-1, false, q); }
      col += left*cov*face(w, q, s, d); left *= 1.-cov; }
    if (left < .01) break;
    float db = d + T;
    if (!mirror && p.y < 0. && here/-p.y < db) { // the step through the wall is floor, in the full light of the room beyond
      float df = here/-p.y; if (!got) { got = true; hit = Hit(df, w, true, vec2(p.x*df, df)); }
      vec3 g = glowAt(w); float in_ = clamp((df-d)/T, 0., 1.), edge = smoothstep(0., .03, -s);
      col += left*g*mix(.40, .62, in_)*mix(.6, 1., edge); left = 0.; break; }
    vec2 atb = mirror ? vec2(p.x*db, -p.y*db - 2.*here + lower) : vec2(p.x*db, p.y*db + lower);
    vec2 qb = atb + u_sway*(1. - db); float sb = opening(qb, w), cb = smoothstep(-.75, .75, sb/(px*db));
    if (cb > 0.) { if (!got && cb > .5) { got = true; hit = Hit(d, w, false, q); }
      col += left*cb*jamb(w, s, d, turned(w, q, qb)); left *= 1.-cb; }
  }
  if (left > 0.) col += left*beyond(mirror ? vec2(p.x, -p.y) : p);
  return col;
}
// A disc of moonlight on a wall. phase 0..1, full at one half.
float moonAt(vec2 m, float phase){ float r = dot(m,m), k = cos(6.2832*phase);
  return smoothstep(1., .93, r) * smoothstep(-.06, .06, (phase < .5 ? m.x : -m.x) - k*sqrt(max(0., 1. - m.y*m.y))); }

void main(){
  vec2 p = (gl_FragCoord.xy - u_vp*u_res) / u_res.y; float t = u_time;
  Hit hit; vec3 col = trace(p, false, 0, hit);
  float hitD = hit.d; int room = hit.room; bool floorHit = hit.ground; vec2 hq = hit.q;
  float moon = 0.; bool out_ = hitD > 19.;             // the light past the last wall: no weather touches it

  // How light behaves in this portal's world: over everything the eye meets, never a patch behind the words.
  vec3 g = glowAt(min(room+1, u_n)), own = glowAt(room); float far = 1. - exp(-hitD*.42);
  if (u_world == 0) {        // MIST: a bank of fog lies along the floor, and the far doors sink into it
    vec3 fog = hush(mix(wallAt(room), own, .46)*.90, .046);
    float a = fbm(vec2(p.x*1.7 + t*.022, p.y*3.2 - t*.008) + fbm(p*2.1 - t*.015)*1.3 + u_cam*.4);
    float bank = smoothstep(-u_door.y + .20, -u_door.y - .10, p.y - (a - .5)*.34);
    float lost = smoothstep(1.25, 4.6, hitD)*.80;
    if (out_) { fog = mix(col, fog, .22); lost *= .5; }
    col = mix(col, fog, clamp(max(out_ ? 0. : bank*(.52 + .5*a), lost*(.75 + .4*a)), 0., .93));
    if (!out_) col += .10*own*smoothstep(.52, .80, a)*smoothstep(.55, -.2, p.y);
  } else if (u_world == 1 && out_) { col *= 1.;
  } else if (u_world == 1) { // DEPTHS: each room a step down, and light only from far above
    float above = smoothstep(-.42, .52, p.y);
    float smoke = fbm(vec2(p.x*2.1, p.y*1.2 + t*.03 + u_cam*.5) + fbm(p*2. + t*.02));
    col *= mix(.38, 1.10, above); col += g*above*above*smoothstep(.40, .85, smoke)*.09;
  } else if (u_world == 2) { // WATER: the floor is water, and holds every doorway upside down
    if (floorHit) {
      float z = hq.y; vec2 w = vec2(noise(vec2(p.x*z*9., z*46. - t*.55)) - .5, noise(vec2(p.x*z*7. + 9., z*60. + t*.45)) - .5);
      float calm = smoothstep(.98, .45, z); Hit under; vec3 m = trace(p + w*vec2(.030, .020)*(.35 + calm*1.4), true, room + 1, under);
      float skin = smoothstep(.56, .74, noise(vec2(p.x*z*5. + t*.12, z*74. - t*.5)));
      col = m*.74 + g*skin*.07;
      float deep = u_quiet*smoothstep(.93, .80, z); // under the words the water goes dark, right across
      col = hush(mix(col, wallAt(room)*.55, deep*.58), mix(1., .030, deep));
    }
    float k = pow(smoothstep(.36, .60, caustic(hq*vec2(3.0, 2.6) + vec2(0., u_cam), t*.35)), 1.7);
    if (!floorHit && !out_) col += g*k*.17*smoothstep(.40, -.26, p.y);
  } else {                   // NIGHT: a moon on every wall, waxing with the stages, over a floor of moonlight
    vec3 pale = mix(g, vec3(.93, .95, 1.), .82);
    if (!floorHit && !out_) {
      float side = min(u_door.x + .135, (1. - u_vp.x)*u_res.x/u_res.y - .070);
      vec2 m = (hq - vec2(side, u_door.z - .055)) / .052; float near = smoothstep(1.85, 1.35, hitD), disc = smoothstep(1., .93, dot(m,m)) * near;   // the next room's moon waits, or its edge shows past the opening like a chip
      float along = (float(room) + u_base) / max(float(u_n) + u_base - 1., 1.), lit = moonAt(m, mix(.10, .5, along)) * near;
      col = col*.80 + pale*.055*exp(-length(m)*.42);
      col += pale*.045*disc;
      col = mix(col, pale*(.91 + .09*noise(m*2.4)), lit); moon = lit;
      vec2 c = floor(gl_FragCoord.xy/2.); float star = step(.9976, hash(c + 3.))*smoothstep(.27, .42, p.y)*(1. - disc)*smoothstep(.02, .09, opening(hq, room+1));
      { col += star*(.30 + .22*sin(t*.8 + hash(c)*6.28)); moon = max(moon, star); }
    }
    if (floorHit) col = mix(col, pale*dot(col, vec3(.45,.35,.2))*1.5, .55);
  }
  // Whatever the weather, a wall stays dark enough for the quietest words, and so does the floor on a phone.
  // Only the light close round a doorway, and a moon, may pass it.
  if (!out_) {
    if (floorHit) { if (u_quiet > 0.) col = hush(col, mix(1., .040, smoothstep(.93, .80, hq.y))); }
    else { float s = opening(hq, room+1); if (s > 0.) col = mix(hush(col, .042 + .40*exp(-s*11.)), col, moon); }
  }
  // One even veil over the whole picture when a long list covers the doorway.
  col = mix(col, wallAt(int(floor(u_cam + .5))) * .72, u_dim);
  col = mix(col, u_day, smoothstep(.45, 1., u_out));
  col += (hash(gl_FragCoord.xy + fract(t*7.13)) - .5) * (1. - u_out) * .018;
  o = vec4(clamp(col, 0., 1.), 1.);
}`;
