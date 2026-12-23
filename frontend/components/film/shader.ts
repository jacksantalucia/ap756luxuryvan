/**
 * The studio, drawn in one pass: real photos of the car lit again by lights that can be moved (key light, a long softbox
 * sweeping over the paint, rim lights, the pointer's lamp), its reflection on a polished floor, the model name standing
 * behind it, and the light bar in the haze above. The photos keep their own detail; only the light changes.
 */
export const VERT = /* glsl */ `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export const FRAG = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2DArray;
out vec4 outColor;

uniform sampler2D uA, uB, uWord;
uniform sampler2DArray uFlow;
uniform vec2 uRes;
uniform vec4 uCar;      // centre x, floor y, width, height of the photo frame (px)
uniform float uRef;     // the unit of every light: the width of the largest photo frame (px)
uniform float uBase;    // where the floor is inside the photo frame
uniform vec4 uTurn;     // flow layer, position between the photos, blend, motion on/off
uniform vec3 uLod;      // sharpness of a plain look-up, and each photo's size relative to the small set
uniform float uHull[24];// where the tyres touch the floor, left to right
uniform vec4 uKey;      // x, y, size, power
uniform vec4 uSweep;    // x, half width, power, lean
uniform vec4 uRim;      // red power, white power, side of the red light, light behind the car
uniform vec4 uMix4;     // ambient, tail lamps, light on the floor, light bar
uniform vec4 uCursor;   // x, y (px), size, power
uniform vec4 uWordBox;  // centre x, bottom y, width, height (px)
uniform vec2 uWordFx;   // opacity, light
uniform vec4 uLamps;    // two head lamps inside the photo frame
uniform vec2 uLampFx;   // power, size
uniform float uTime, uMaster;

const vec3 WARM = vec3(1.0, 0.95, 0.88);
const vec3 COOL = vec3(0.86, 0.93, 1.0);
const vec3 RED = vec3(1.0, 0.035, 0.03);

float hash(vec2 p) { vec3 a = fract(vec3(p.xyx) * 0.1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 7.3) * 0.3 + noise(p * 4.3 + 1.7) * 0.15; }

/** The photo for the current angle. Between two photos both are bent towards each other, so nothing doubles. */
vec4 car(vec2 uv, float lod) {
  vec2 m = uTurn.w > 0.0 ? texture(uFlow, vec3(uv, uTurn.x)).xy * uTurn.w : vec2(0.0);
  vec4 a = textureLod(uA, uv - 2.0 * uTurn.y * m, lod + uLod.y);
  if (uTurn.z <= 0.0) return a;
  return mix(a, textureLod(uB, uv + 2.0 * (1.0 - uTurn.y) * m, lod + uLod.z), uTurn.z);
}
float hull(float u) {
  float f = clamp(u, 0.0, 1.0) * 23.0;
  int i = int(min(floor(f), 22.0));
  return mix(uHull[i], uHull[i + 1], f - float(i));
}
float redOf(vec4 s) { return max(0.0, s.r - max(s.g, s.b) * 1.12 - 0.012 * s.a); }

float softbox(float t, float feather) { return smoothstep(1.0 + feather, 1.0 - feather, abs(t)); }

/** Lights one photo pixel again. s is premultiplied; the result is linear light, premultiplied. */
vec3 relight(vec4 s, vec2 uv, vec2 q, vec2 p, bool full) {
  if (s.a < 0.004) return vec3(0.0);
  vec3 g = s.rgb / s.a;
  float y = dot(g, vec3(0.3, 0.59, 0.11));
  vec3 c = pow(g, vec3(2.2));
  float gloss = pow(y, 1.35);

  vec2 k = (q - uKey.xy) / vec2(uKey.z, uKey.z * 0.8);
  float key = uKey.w * exp(-dot(k, k));
  vec2 cu = (p - uCursor.xy) / (uRef * uCursor.z);
  float cd = dot(cu, cu);
  float cur = uCursor.w * exp(-cd);

  // The softbox bends over the bodywork: the photo's own soft shading says how the panel is turned.
  float soft = full ? dot(car(uv, 5.0).rgb, vec3(0.33)) : y;
  float t = (q.x + q.y * uSweep.w + (soft - 0.18) * 0.42 - uSweep.x) / uSweep.y;
  float box = uSweep.z * (softbox(t, 0.55) * 0.75 + softbox(t * 1.9, 0.35) * 0.35);

  // Large pale areas (white paint, glass against the studio) take the light more calmly than dark paint and chrome.
  float pale = smoothstep(0.2, 0.68, soft);
  c *= 1.0 - 0.62 * pale;
  gloss *= 1.0 - 0.75 * pale;

  vec3 l = c * (uMix4.x + 1.9 * key * WARM + 1.5 * cur * WARM + 2.1 * box * COOL);
  l += (0.012 + 0.34 * gloss) * box * COOL * 0.55;
  l += gloss * 0.34 * (key * 0.45 + cur * 0.9) * WARM;

  if (full) {
    // Rim light: near the outline the body turns away from the camera and catches the lights behind it.
    vec2 e = vec2(0.012, 0.012 * uCar.z / uCar.w);
    float ax = car(uv + vec2(e.x, 0), 4.0).a - car(uv - vec2(e.x, 0), 4.0).a;
    float ay = car(uv + vec2(0, e.y), 4.0).a - car(uv - vec2(0, e.y), 4.0).a;
    vec2 n = -vec2(ax, ay);
    float edge = clamp(length(n) * 1.25, 0.0, 1.0);
    n = n / max(length(n), 1e-3);
    edge *= edge * smoothstep(0.02, 0.2, hull(uv.x) - uv.y); // not under the car
    float red = edge * pow(max(0.0, dot(n, normalize(vec2(uRim.z, -0.35)))), 1.5);
    float white = edge * (pow(max(0.0, -n.y), 2.0) + 0.35 * pow(max(0.0, -n.x * uRim.z), 2.0));
    l += RED * vec3(0.9, 1.0, 1.0) * red * uRim.x * (0.22 + 1.6 * y);
    l += COOL * white * uRim.y * (0.1 + 1.5 * y);
  }
  // Tail lamps glow from inside: whatever is red in the photo.
  float lamp = smoothstep(0.05, 0.3, redOf(vec4(g, 1.0)));
  l += (RED * 1.5 + vec3(0.35, 0.05, 0.03) * y) * lamp * uMix4.y * (0.45 + 1.6 * g.r);
  return l * s.a;
}

vec3 lampGlow(vec2 uv) {
  float a = redOf(car(uv, 3.6)) * 0.9 + redOf(car(uv, 5.2)) * 1.6 + redOf(car(uv, 6.6)) * 2.2;
  return RED * a * uMix4.y * 0.62;
}

float headlamp(vec2 p, vec2 at) {
  vec2 d = (p - (uCar.xy + vec2((at.x - 0.5) * uCar.z, (at.y - uBase) * uCar.w))) / uRef;
  float r = dot(d, d);
  return 0.00016 / (r + 0.00012) + 0.55 * exp(-abs(d.y) * 260.0) * exp(-abs(d.x) * 7.0) + 0.05 * exp(-r * 55.0);
}

vec3 wordAt(vec2 p, vec2 q, out float a) {
  vec2 w = vec2((p.x - uWordBox.x) / uWordBox.z + 0.5, (p.y - uWordBox.y) / uWordBox.w + 1.0);
  a = 0.0;
  if (w.x < 0.0 || w.x > 1.0 || w.y < 0.0 || w.y > 1.0) return vec3(0.0);
  a = texture(uWord, w).a * uWordFx.x;
  vec2 cu = (p - uCursor.xy) / (uRef * uCursor.z * 1.5);
  float t = (q.x + q.y * uSweep.w - uSweep.x) / (uSweep.y * 1.5);
  float brushed = 0.94 + 0.06 * noise(vec2(p.x * 0.05, p.y * 1.7));
  float grad = mix(0.62, 0.3, smoothstep(0.1, 0.95, w.y));
  float lit = uWordFx.y * (0.055 + 0.13 * exp(-q.x * q.x * 3.0)) + 0.4 * uSweep.z * softbox(t, 0.7) + 0.32 * uCursor.w * exp(-dot(cu, cu));
  return vec3(0.93, 0.95, 1.0) * grad * brushed * lit * 1.7;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 q = (p - uCar.xy) / uRef;
  vec2 uv = vec2((p.x - uCar.x) / uCar.z + 0.5, (p.y - uCar.y) / uCar.w + uBase);

  vec3 col = vec3(0.0019, 0.0016, 0.0018);
  vec2 bk = (q - vec2(0.12, -0.16)) / vec2(0.52, 0.22);
  col += vec3(0.021, 0.0007, 0.0012) * uRim.w * exp(-dot(bk, bk));

  // Light bar and the haze under it.
  float hz = fbm(q * vec2(3.0, 5.0) + vec2(uTime * 0.02, uTime * 0.008));
  vec2 b = q - vec2(uSweep.x * 0.3, -0.585);
  float along = exp(-pow(b.x / 0.4, 4.0));
  float ay = abs(b.y);
  col += COOL * uMix4.w * along * (0.5 * smoothstep(0.0022, 0.0004, ay) + 0.00001 / (ay * ay + 0.00016) + 0.011 * exp(-ay * 14.0));
  float cone = exp(-pow(b.x / (0.4 + max(0.0, b.y) * 0.45), 4.0)) * exp(-max(0.0, b.y) * 4.2) * smoothstep(-0.01, 0.03, b.y);
  col += COOL * cone * uMix4.w * 0.0085 * (0.4 + 1.2 * hz);

  // Model name, standing behind the car.
  float wa;
  vec3 word = wordAt(p, q, wa);
  col = mix(col, word, wa);

  // Floor.
  float ground = hull(uv.x);
  float below = (uv.y - ground) * uCar.w / uRef;
  float grit = fbm(vec2(q.x * 9.0, q.y * 46.0));
  vec2 pl = (q - vec2(uKey.x * 0.35, 0.03)) / vec2(0.62, 0.115);
  float pool = uMix4.z * exp(-dot(pl, pl)) * (0.75 + 0.5 * grit);
  float inX = step(0.0, uv.x) * step(uv.x, 1.0);
  // Shadow under the body: full beneath it, fading out in front.
  float shade = inX * car(vec2(uv.x, ground - 0.24), 4.6).a * exp(-max(0.0, below) * 17.0);
  float onFloor = smoothstep(-0.14, 0.02, q.y);
  col += WARM * pool * 0.05 * onFloor * (1.0 - 0.93 * shade);
  if (below > 0.0) {
    float blurry = 0.8 + 26.0 * below * (0.6 + 0.7 * grit);
    vec2 m = vec2(uv.x + (grit - 0.5) * 0.012 * min(1.0, below * 14.0), 2.0 * ground - uv.y);
    if (m.y > 0.0 && inX > 0.0) {
      vec4 r = car(m, max(uLod.x, min(6.0, blurry)));
      vec2 rp = vec2(p.x, uCar.y + (m.y - uBase) * uCar.w);
      vec3 refl = relight(r, m, (rp - uCar.xy) / uRef, rp, false) + lampGlow(m) * 0.9;
      float fade = exp(-below * 7.5) * (0.5 + 0.22 * grit);
      col = col * (1.0 - r.a * fade * 0.75) + refl * fade;
    }
  }
  // The name mirrored in the floor.
  float far = uCar.y - 0.045 * uRef; // the name stands further back, so its floor line is higher
  if (p.y > far && uWordFx.x > 0.0) {
    float ma;
    vec2 mp = vec2(p.x, 2.0 * far - p.y);
    vec3 mw = wordAt(mp, (mp - uCar.xy) / uRef, ma);
    col += mw * ma * 0.12 * exp(-(p.y - far) / uRef * 8.0) * (0.6 + 0.7 * grit);
  }

  // The car itself.
  vec4 s = (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) ? car(uv, uLod.x) : vec4(0.0);
  vec3 lit = relight(s, uv, q, p, true);
  col = col * (1.0 - s.a) + lit;
  float off = max(max(-uv.x, uv.x - 1.0), max(-uv.y, uv.y - 1.0));
  if (uMix4.y > 0.01 && off < 0.07) col += lampGlow(clamp(uv, 0.0, 1.0)) * smoothstep(0.07, 0.0, max(off, -0.0)) * (off > 0.0 ? 0.6 : 1.0 - 0.4 * smoothstep(-0.07, 0.0, off));

  // Head lamps greet the viewer when a model is chosen.
  if (uLampFx.x > 0.001) {
    col += COOL * uLampFx.x * (headlamp(p, uLamps.xy) * 0.75 + headlamp(p, uLamps.zw));
  }

  col *= uMaster;
  vec2 v = p / uRes - 0.5;
  col *= 1.0 - 0.55 * dot(v, v);
  col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14); // film-like shoulder
  col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
  col += (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.016;
  outColor = vec4(col, 1.0);
}`;
