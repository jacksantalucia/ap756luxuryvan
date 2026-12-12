import type * as T from 'three';

/**
 * Bangkok at night for the hero road scene: a hazy far row and a detailed near row, each painted once
 * on a canvas and shown on a plane at the horizon, plus a soft reflection on the road, flickering
 * windows and blinking roof beacons. The towers are stylised, not a survey of the real skyline;
 * the carved glass tower, the crowned tower and the domed tower are nods to
 * King Power Mahanakhon, Baiyoke II and State Tower.
 */

const H = 84; // painted height in world units
const S = 6; // canvas pixels per unit

type Lights = { pos: number[]; seed: number[]; kind: number[] };

export function buildSkyline(THREE: typeof T, opts: { z: number; time: { value: number }; px: number }) {
  const W = 660; // wide enough for any screen, also after a phone is turned sideways
  let s = 20;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const lights: Lights = { pos: [], seed: [], kind: [] };
  const light = (x: number, y: number, kind: number) => { lights.pos.push(x, y, opts.z + 0.5); lights.seed.push(rnd()); lights.kind.push(kind); };

  /** A canvas in world units: x from -W/2 to W/2, y up from the ground. */
  const canvas = () => {
    const c = document.createElement('canvas');
    c.width = W * S;
    c.height = H * S;
    const g = c.getContext('2d')!;
    g.setTransform(S, 0, 0, -S, (W / 2) * S, H * S);
    return { c, g };
  };
  const shade = (g: CanvasRenderingContext2D, top: number, a: string, b: string) => {
    const f = g.createLinearGradient(0, top, 0, 0);
    f.addColorStop(0, a);
    f.addColorStop(1, b);
    return f;
  };
  const poly = (g: CanvasRenderingContext2D, pts: number[][]) => {
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.fill();
  };

  // ---- far row: flat silhouettes in red haze ----
  const far = canvas();
  for (let x = -W / 2; x < W / 2; x += 3 + rnd() * 5) {
    const w = 4 + rnd() * 7;
    const h = 12 + rnd() * rnd() * 40;
    far.g.fillStyle = shade(far.g, h, '#2a0d17', '#571426');
    far.g.fillRect(x, 0, w, h);
    if (rnd() < 0.35) far.g.fillRect(x + w * 0.25, h, w * 0.5, 2 + rnd() * 2);
    if (rnd() < 0.2) far.g.fillRect(x + w / 2 - 0.12, h, 0.24, 5 + rnd() * 5);
    far.g.fillStyle = 'rgba(255,186,150,.2)';
    for (let y = 3; y < h - 1; y += 1.7) for (let k = x + 0.7; k < x + w - 0.8; k += 1.2) if (rnd() < 0.12) far.g.fillRect(k, y, 0.55, 0.6);
  }

  // ---- near row ----
  const near = canvas();
  const g = near.g;
  const WARM = ['#ffdcae', '#ffc98f', '#ffe9cf', '#ffb27c'];
  /** Windows on a rectangle. Offices light whole floors, homes light single rooms, fins run upwards. */
  const windows = (x: number, y0: number, w: number, y1: number, style: number, glow = 1) => {
    const pitch = style === 2 ? 1.35 : 1.15;
    const cols = Math.max(2, Math.floor((w - 0.8) / pitch));
    const step = (w - 0.8) / cols;
    for (let y = y0 + 1.1; y < y1 - 1; y += 1.55) {
      const busy = rnd() < (style === 1 ? 0.3 : 0.1);
      const tint = WARM[Math.floor(rnd() * 4)];
      for (let i = 0; i < cols; i++) {
        const lit = rnd() < (busy ? 0.85 : style === 2 ? 0.3 : 0.17);
        const wx = x + 0.4 + i * step;
        g.globalAlpha = lit ? (0.35 + rnd() * 0.55) * glow : 0.05;
        g.fillStyle = lit ? (busy ? tint : WARM[Math.floor(rnd() * 4)]) : '#ffd0c0';
        g.fillRect(wx, y, style === 1 ? step * 0.92 : step * 0.6, style === 2 ? 0.95 : 0.7);
        if (lit && rnd() < 0.05) light(wx + step * 0.3, y + 0.4, 0);
      }
    }
    g.globalAlpha = 1;
  };
  /** A block with a lit front and a darker side, which gives the row some depth. */
  const block = (x: number, y: number, w: number, h: number, style: number, side = 0.2) => {
    const sw = w * side;
    g.fillStyle = shade(g, y + h, '#231820', '#3a1721');
    g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(4,3,6,.6)';
    if (x < 0) g.fillRect(x, y, sw, h);
    else g.fillRect(x + w - sw, y, sw, h);
    windows(x < 0 ? x + sw : x, y, w - sw, y + h, style);
    // Edge catching the red glow of the road, and the parapet line.
    g.fillStyle = 'rgba(255,92,104,.34)';
    g.fillRect(x < 0 ? x + w - 0.16 : x, y, 0.16, h);
    g.fillStyle = 'rgba(255,196,170,.26)';
    g.fillRect(x, y + h - 0.16, w, 0.16);
  };
  const mast = (x: number, y: number, h: number) => {
    g.fillStyle = '#2b1a20';
    g.fillRect(x - 0.14, y, 0.28, h);
    light(x, y + h, 1);
  };
  const crownLight = (x: number, y: number, w: number) => {
    const f = g.createLinearGradient(0, y, 0, y + 2.2);
    f.addColorStop(0, 'rgba(255,120,110,.75)');
    f.addColorStop(1, 'rgba(255,120,110,0)');
    g.fillStyle = f;
    g.fillRect(x, y, w, 2.2);
  };

  const tower = (x: number, w: number, h: number) => {
    const style = Math.floor(rnd() * 3);
    const kind = rnd();
    if (kind < 0.34) { // setbacks
      block(x, 0, w, h * 0.62, style);
      block(x + w * 0.12, h * 0.62, w * 0.76, h * 0.25, style);
      block(x + w * 0.27, h * 0.87, w * 0.46, h * 0.13, style);
      if (h > 30) mast(x + w / 2, h, 4 + rnd() * 4);
    } else if (kind < 0.56) { // slanted glass top
      block(x, 0, w, h * 0.88, 1);
      g.fillStyle = '#21141b';
      const up = rnd() < 0.5;
      poly(g, [[x, h * 0.88], [x + w, h * 0.88], [up ? x + w : x, h]]);
      g.strokeStyle = 'rgba(255,130,120,.75)';
      g.lineWidth = 0.22;
      g.beginPath();
      g.moveTo(up ? x : x + w, h * 0.88);
      g.lineTo(up ? x + w : x, h);
      g.stroke();
    } else if (kind < 0.74) { // rounded top
      block(x, 0, w, h - w * 0.35, style);
      g.fillStyle = '#21141b';
      g.beginPath();
      g.ellipse(x + w / 2, h - w * 0.35, w / 2, w * 0.35, 0, 0, Math.PI);
      g.fill();
      crownLight(x + w * 0.08, h - w * 0.35, w * 0.84);
    } else { // plain slab with roof plant
      block(x, 0, w, h, style);
      g.fillStyle = '#1b1218';
      g.fillRect(x + w * 0.2, h, w * 0.35, 1.6);
      g.fillRect(x + w * 0.62, h, w * 0.18, 1);
      if (h > 34 && rnd() < 0.6) mast(x + w * 0.35, h + 1.6, 4);
    }
  };

  // Rows of ordinary towers, lower towards the road so its vanishing point stays open.
  for (let x = -W / 2; x < W / 2; ) {
    const w = 5.5 + rnd() * 6;
    const mid = Math.abs(x + w / 2);
    if (mid > 11) tower(x, w, Math.min(50, 10 + rnd() * 12 + rnd() * rnd() * 34) * (mid < 30 ? 0.6 : 1));
    x += w * (0.82 + rnd() * 0.45);
  }

  // Domed tower with a lit colonnade.
  const dome = (x: number, h: number) => {
    block(x - 6, 0, 12, h * 0.72, 2, 0.24);
    block(x - 4.6, h * 0.72, 9.2, h * 0.1, 2);
    g.fillStyle = '#3a1c22';
    g.fillRect(x - 3.4, h * 0.82, 6.8, h * 0.07);
    g.fillStyle = 'rgba(255,205,140,.9)';
    for (let i = 0; i < 6; i++) g.fillRect(x - 3 + i * 1.08, h * 0.825, 0.5, h * 0.055);
    const f = g.createLinearGradient(x - 3.4, 0, x + 3.4, 0);
    f.addColorStop(0, '#f0b565');
    f.addColorStop(1, '#6a3420');
    g.fillStyle = f;
    g.beginPath();
    g.ellipse(x, h * 0.89, 3.3, h * 0.075, 0, 0, Math.PI);
    g.fill();
    mast(x, h * 0.96, 3);
  };
  // Crowned hotel tower: shaft, stepped shoulders, round crown and a tall mast.
  const crown = (x: number, h: number) => {
    block(x - 5.6, 0, 11.2, h * 0.7, 2, 0.26);
    block(x - 4.4, h * 0.7, 8.8, h * 0.1, 2);
    block(x - 3.2, h * 0.8, 6.4, h * 0.07, 1);
    g.fillStyle = '#e2a45c';
    g.fillRect(x - 3.8, h * 0.865, 7.6, 0.5);
    g.fillStyle = '#3a1d20';
    g.fillRect(x - 2.5, h * 0.873, 5, h * 0.05);
    crownLight(x - 2.5, h * 0.873, 5);
    mast(x, h * 0.92, h * 0.16);
  };
  // Mahanakhon-style glass tower: a smooth shaft with one ribbon of cubes carved out of it, winding
  // from the top corner down across the front. The ribbon follows a curve (nothing random), so the
  // steps read as terraces rather than damage.
  const pixel = (x: number, height: number) => {
    const u = 1.7;
    const cols = 7;
    const rows = Math.round(height / u);
    const w = cols * u;
    const h = rows * u;
    const x0 = x - w / 2;
    g.fillStyle = shade(g, h, '#2b1d27', '#3a1721');
    g.fillRect(x0, 0, w, h);
    // Curtain wall: even floor lines, a few of them lit along part of the floor.
    for (let y = 0.85; y < h - 0.4; y += 0.85) {
      g.fillStyle = 'rgba(255,205,185,.09)';
      g.fillRect(x0, y, w, 0.14);
      if (rnd() < 0.5) {
        const a = Math.floor(rnd() * cols);
        g.globalAlpha = 0.4 + rnd() * 0.5;
        g.fillStyle = WARM[Math.floor(rnd() * 4)];
        g.fillRect(x0 + a * u + 0.2, y + 0.22, Math.min(cols - a, 1 + Math.floor(rnd() * 3)) * u - 0.4, 0.42);
        g.globalAlpha = 1;
      }
    }
    const carved = (c: number, row: number) => {
      const d = 1 - (row + 0.5) / rows; // 0 at the roof, 1 on the ground
      if (c < 0 || c >= cols || d < 0.05 || d > 0.82) return false;
      const centre = cols / 2 + (cols / 2 + 0.3) * Math.cos((d - 0.05) * 7.6);
      const half = 1.05 + (row % 3 === 0 ? 0.5 : 0);
      return Math.abs(c + 0.5 - centre) < half;
    };
    for (let row = 0; row < rows; row++) for (let c = 0; c < cols; c++) {
      if (!carved(c, row)) continue;
      const cx = x0 + c * u;
      const y = row * u;
      // Only the outermost cube is cut away, so the tower always keeps its full body.
      if (c === 0) g.clearRect(cx - 0.1, y, u + 0.1, u + 0.02);
      else if (c === cols - 1) g.clearRect(cx, y, u + 0.1, u + 0.02);
      else {
        const f = g.createLinearGradient(0, y, 0, y + u); // terrace on the front, lit from its floor
        f.addColorStop(0, '#c9774f');
        f.addColorStop(1, '#2a1016');
        g.fillStyle = f;
        g.fillRect(cx, y, u + 0.02, u + 0.02);
        g.fillStyle = 'rgba(16,6,10,.55)'; // joint between two cubes
        g.fillRect(cx, y, 0.12, u);
      }
      // Warm light on the terrace floor and on the wall behind the cut.
      if (!carved(c, row - 1)) { g.fillStyle = 'rgba(255,208,150,.95)'; g.fillRect(cx, y - 0.02, u, 0.24); }
      g.fillStyle = 'rgba(255,150,100,.45)';
      if (!carved(c - 1, row) && c > 0) g.fillRect(cx - 0.2, y, 0.2, u);
      if (!carved(c + 1, row) && c < cols - 1) g.fillRect(cx + u, y, 0.2, u);
    }
    // Roof line and the edges that are still whole.
    g.fillStyle = 'rgba(255,214,170,.9)';
    g.fillRect(x0, h - 0.25, w, 0.25);
    g.fillStyle = 'rgba(255,130,120,.5)';
    for (let row = 0; row < rows; row++) {
      if (!carved(0, row)) g.fillRect(x0, row * u, 0.18, u);
      if (!carved(cols - 1, row)) g.fillRect(x0 + w - 0.18, row * u, 0.18, u);
    }
    light(x, h + 0.5, 1);
  };
  /** Clear a slot so a landmark stands free of the ordinary towers. */
  const slot = (x: number, w: number) => g.clearRect(x - w / 2, 0, w, H);
  slot(-39, 13); pixel(-39, 64);
  slot(34, 15); dome(34, 47);
  slot(92, 14); crown(92, 62);
  slot(-128, 14); crown(-128, 56);

  // City haze: the streets light the lower floors.
  g.globalCompositeOperation = 'source-atop';
  const haze = g.createLinearGradient(0, 0, 0, 30);
  haze.addColorStop(0, 'rgba(196,36,58,.55)');
  haze.addColorStop(0.35, 'rgba(150,24,44,.24)');
  haze.addColorStop(1, 'rgba(150,24,44,0)');
  g.fillStyle = haze;
  g.fillRect(-W / 2, 0, W, 30);

  // ---- meshes ----
  const group = new THREE.Group();
  const tex = (c: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  const farTex = tex(far.c);
  const nearTex = tex(near.c);
  const geo = new THREE.PlaneGeometry(W, H);
  geo.translate(0, H / 2, 0);
  const farMat = new THREE.MeshBasicMaterial({ map: farTex, transparent: true, depthWrite: false, opacity: 0.8 });
  const nearMat = new THREE.MeshBasicMaterial({ map: nearTex, transparent: true, depthWrite: false });
  const farMesh = new THREE.Mesh(geo, farMat);
  farMesh.position.set(5, 0, opts.z - 40); // further back, so the rows slide apart with the pointer
  farMesh.scale.setScalar(1.15);
  farMesh.renderOrder = -3;
  const nearMesh = new THREE.Mesh(geo, nearMat);
  nearMesh.position.z = opts.z;
  nearMesh.renderOrder = -2;
  // The near row mirrored on the wet road, fading towards the viewer.
  const wetMat = new THREE.ShaderMaterial({
    uniforms: { uTime: opts.time, map: { value: nearTex } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform sampler2D map;
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float y = vUv.y;
        float dx = sin(y * 190.0 - uTime * 1.6) * 0.0007 * (0.3 + y * 3.0);
        vec4 c = vec4(0.0);
        for (int i = -2; i <= 2; i++) c += texture2D(map, vec2(vUv.x + dx, y + float(i) * 0.012)); // blurred upwards, like wet asphalt
        c /= 5.0;
        gl_FragColor = vec4(c.rgb, c.a * 0.5 * pow(1.0 - y, 3.0));
        #include <colorspace_fragment>
      }`,
  });
  const wet = new THREE.Mesh(geo, wetMat);
  wet.position.z = opts.z;
  wet.scale.y = -1;
  wet.renderOrder = -1;

  const dotGeo = new THREE.BufferGeometry();
  dotGeo.setAttribute('position', new THREE.Float32BufferAttribute(lights.pos, 3));
  dotGeo.setAttribute('aSeed', new THREE.Float32BufferAttribute(lights.seed, 1));
  dotGeo.setAttribute('aKind', new THREE.Float32BufferAttribute(lights.kind, 1));
  const dotMat = new THREE.ShaderMaterial({
    uniforms: { uTime: opts.time, uPx: { value: opts.px } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aSeed, aKind;
      uniform float uTime, uPx;
      varying float vA, vKind;
      void main() {
        float flick = step(0.35, fract(sin(aSeed * 91.7 + floor(uTime * 0.35 + aSeed * 7.0)) * 43758.5));
        float beat = smoothstep(0.55, 1.0, sin(uTime * 2.2 + aSeed * 6.28));
        vA = mix(flick * 0.6, 0.25 + 0.75 * beat, aKind);
        vKind = aKind;
        gl_PointSize = mix(3.0, 9.0, aKind) * uPx;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vA, vKind;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float core = mix(1.0 - smoothstep(0.5, 1.0, d), exp(-d * d * 7.0), vKind);
        gl_FragColor = vec4(mix(vec3(1.0, 0.86, 0.66), vec3(1.0, 0.16, 0.2), vKind), vA * core);
      }`,
  });
  group.add(farMesh, nearMesh, wet, new THREE.Points(dotGeo, dotMat));

  return {
    group,
    dispose: () => [geo, dotGeo, farMat, nearMat, wetMat, dotMat, farTex, nearTex].forEach((x) => x.dispose()),
  };
}
