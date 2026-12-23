import { FRAG, VERT } from './shader';
import { poseAt, REF_W, type FilmCar, type Pose } from './scenes';

/** What the page needs to place its labels on top of the picture. */
export interface StageFrame {
  s: number;
  pose: Pose;
  yaw: number;
  /** the car stands on a real photo and nothing is changing */
  resting: boolean;
  /** a point of the photo frame (0–1) in CSS pixels */
  at: (u: number, v: number) => [number, number];
}

interface Tex { tex: WebGLTexture; w: number; used: number }
interface CarData { hull: number[][]; flow: WebGLTexture | null }

const STEP = 360 / 32;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mod = (v: number, n: number) => ((v % n) + n) % n;

const UNIFORMS = ['uA', 'uB', 'uWord', 'uFlow', 'uRes', 'uCar', 'uRef', 'uBase', 'uTurn', 'uLod', 'uHull', 'uKey', 'uSweep', 'uRim', 'uMix4',
  'uCursor', 'uWordBox', 'uWordFx', 'uLamps', 'uLampFx', 'uTime', 'uMaster'] as const;

/**
 * Draws the car film on one canvas. It only draws while something changes (scroll, drag, pointer, a new model),
 * so a page left alone costs nothing.
 */
export class Stage {
  onFrame: (f: StageFrame) => void = () => {};
  onReady: () => void = () => {};
  onFail: () => void = () => {};

  private gl: WebGL2RenderingContext;
  private u = {} as Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;
  private small = new Map<string, Tex>();
  private sharp = new Map<string, Tex>();
  private fade = new Map<string, number>();
  private asked = new Set<string>();
  private queue: { url: string; sharp: boolean }[] = [];
  private busy = 0;
  private data = new Map<string, CarData>();
  private words = new Map<string, WebGLTexture>();
  private blankFlow: WebGLTexture;
  private blank: WebGLTexture;

  private car: FilmCar | null = null;
  private next: FilmCar | null = null;
  private swap = -1; // seconds since the new model came on stage; negative: none
  private lights = 1;
  private born = -1;

  private goalS = 0;
  private s = 0;
  private drag = 0;
  private spin = 0;
  private land: number | null = null; // where a released turn will stop, as a value of drag
  private held = false;
  private yaw = NaN;
  private lastRaw = 0;
  private stillFor = 0;

  private cur = { x: 0, y: 0, gx: 0, gy: 0, p: 0, gp: 0 };
  private W = 1;
  private H = 1;
  private dpr = 1;
  private quality = 1;
  private slow = 0;

  private raf = 0;
  private last = 0;
  private wakeUntil = 0;
  private visible = true;
  private dead = false;
  private time = 0;

  constructor(private canvas: HTMLCanvasElement, private wordFont: string, private calm: boolean) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no webgl2');
    this.gl = gl;
    const prog = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? 'shader');
      gl.attachShader(prog, sh);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? 'link');
    gl.useProgram(prog);
    for (const n of UNIFORMS) this.u[n] = gl.getUniformLocation(prog, n);
    gl.uniform1i(this.u.uA, 0);
    gl.uniform1i(this.u.uB, 1);
    gl.uniform1i(this.u.uWord, 2);
    gl.uniform1i(this.u.uFlow, 3);
    gl.bindVertexArray(gl.createVertexArray());

    this.blank = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.blank);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    this.blankFlow = this.flowTexture(1, 1, 1, new Float32Array(2));

    canvas.addEventListener('webglcontextlost', this.lost);
    document.addEventListener('visibilitychange', this.shown);
  }

  // ── What the page tells the stage ─────────────────────────────

  /** Scroll position in scenes. jump: no easing (first call, reduced motion). */
  scrollTo(s: number, jump = false) {
    this.goalS = s;
    if (jump || this.calm) this.s = s;
    this.wake();
  }

  show(car: FilmCar) {
    if (!this.car) {
      this.car = car;
      this.load(car);
    } else if (car.slug !== (this.next ?? this.car).slug) {
      this.next = car;
      this.swap = -1;
      this.load(car);
    }
    this.wake();
  }

  get canTurn() {
    return !!this.car && this.car.views.length > 1 && !(this.s > 1.95 && this.s < 3.02);
  }

  /** Pointer pulling the car round, in CSS pixels. */
  pull(dx: number, dt: number) {
    if (!this.canTurn) return;
    const deg = (-dx * 150) / Math.max(320, this.unit() * 0.8);
    this.drag += deg;
    this.spin = this.spin * 0.6 + (dt > 0 ? (deg / dt) * 0.4 : 0);
    this.held = true;
    this.land = null;
    this.wake();
  }
  release(still = false) {
    this.held = false;
    // It glides on with the speed of the hand and stops exactly on a real photo.
    const on = still || this.calm ? 0 : clamp(this.spin, -420, 420) * 0.24;
    const base = this.pose().yaw;
    this.land = Math.round((base + this.drag + on) / STEP) * STEP - base;
    this.spin = 0;
    this.wake();
  }
  /** Turns to an exact angle (the angle ruler, arrow keys). */
  turnTo(deg: number) {
    if (!this.car) return;
    const base = this.pose().yaw;
    const to = deg - base;
    this.land = to + Math.round((this.drag - to) / 360) * 360;
    this.wake();
  }

  /** The pointer's lamp. */
  light(x: number, y: number, on: boolean) {
    if (this.cur.p < 0.01 && on) { this.cur.x = x; this.cur.y = y; }
    this.cur.gx = x;
    this.cur.gy = y;
    this.cur.gp = on ? 1 : 0;
    this.wake();
  }

  setVisible(v: boolean) {
    this.visible = v;
    if (v) this.wake();
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    this.W = r.width;
    this.H = r.height;
    const most = r.width < 760 ? 1.5e6 : 2.6e6;
    const want = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = Math.min(want, Math.sqrt(most / (r.width * r.height))) * this.quality;
    const w = Math.round(r.width * this.dpr);
    const h = Math.round(r.height * this.dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.gl.viewport(0, 0, w, h);
    }
    this.wake();
  }

  destroy() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.canvas.removeEventListener('webglcontextlost', this.lost);
    document.removeEventListener('visibilitychange', this.shown);
    const gl = this.gl;
    [...this.small.values(), ...this.sharp.values()].forEach((t) => gl.deleteTexture(t.tex));
    this.words.forEach((t) => gl.deleteTexture(t));
    this.data.forEach((d) => d.flow && gl.deleteTexture(d.flow));
  }

  // ── Loading ───────────────────────────────────────────────────

  private lost = (e: Event) => { e.preventDefault(); this.dead = true; cancelAnimationFrame(this.raf); this.onFail(); };
  private shown = () => { if (!document.hidden) this.wake(); };

  private flowTexture(w: number, h: number, n: number, d: Float32Array) {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
    gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RG16F, w, h, n, 0, gl.RG, gl.FLOAT, d);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) {
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v);
    }
    gl.activeTexture(gl.TEXTURE0);
    return t;
  }

  private picture(src: TexImageSource) {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  private load(car: FilmCar) {
    const n = car.views.length;
    // The view on screen first, then outwards from it; the other cars' waiting photos step back.
    const here = n > 1 ? Math.round(mod(this.pose().yaw + this.drag, 360) / STEP) % n : 0;
    const order = car.views.map((v, i) => ({ url: v.small, sharp: false, d: Math.min(mod(i - here, n), mod(here - i, n)) }))
      .sort((a, b) => a.d - b.d)
      .filter((v) => !this.small.has(v.url));
    this.queue.forEach((v) => this.asked.delete(v.url));
    order.forEach((v) => this.asked.delete(v.url));
    const now = performance.now();
    car.views.forEach((v) => { const t = this.small.get(v.small); if (t) t.used = now; });
    this.queue = order;
    order.forEach((v) => this.asked.add(v.url));
    this.pump();

    if (!this.data.has(car.slug)) {
      this.data.set(car.slug, { hull: [], flow: null });
      fetch(`${car.film}/meta.json`).then((r) => r.json()).then((m: { hull: number[][]; grid?: [number, number] }) => {
        const d = this.data.get(car.slug)!;
        d.hull = m.hull;
        this.wake();
        if (n < 2 || !m.grid) return undefined;
        const [gw, gh] = m.grid;
        return fetch(`${car.film}/flow.bin`).then((r) => r.arrayBuffer()).then((b) => {
          if (this.dead) return;
          d.flow = this.flowTexture(gw, gh, n, Float32Array.from(new Int16Array(b), (v) => v / 60000));
          this.wake();
        });
      }).catch(() => {});
    }
    if (!this.words.has(car.word)) this.words.set(car.word, this.lettering(car.word));
  }

  private lettering(word: string) {
    const c = document.createElement('canvas');
    c.width = 2048;
    c.height = 512;
    const x = c.getContext('2d')!;
    x.fillStyle = '#fff';
    x.textAlign = 'center';
    x.textBaseline = 'alphabetic';
    x.font = `400 300px ${this.wordFont}`;
    const m = x.measureText(word);
    const cap = m.actualBoundingBoxAscent;
    const k = 2000 / m.width;
    // Every name fills the same width; shorter ones simply stand taller.
    x.setTransform(k, 0, 0, Math.min(k * 1.12, 470 / cap), 1024, 500);
    x.fillText(word, 0, 0);
    return this.picture(c);
  }

  private want(url: string) {
    if (this.asked.has(url)) return;
    this.asked.add(url);
    this.queue.unshift({ url, sharp: true });
    this.pump();
  }

  private pump() {
    while (this.busy < 6 && this.queue.length && !this.dead) {
      const job = this.queue.shift()!;
      this.busy++;
      fetch(job.url)
        .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
        .then((b) => createImageBitmap(b, { premultiplyAlpha: 'premultiply', ...(this.W < 760 && !job.sharp ? { resizeWidth: 960, resizeQuality: 'high' as const } : {}) }))
        .then((img) => {
          if (this.dead) return;
          const t = { tex: this.picture(img), w: img.width, used: performance.now() };
          img.close();
          (job.sharp ? this.sharp : this.small).set(job.url, t);
          this.trim();
          this.wake();
        })
        .catch(() => { this.asked.delete(job.url); })
        .finally(() => { this.busy--; this.pump(); });
    }
  }

  /** Keeps the graphics memory in check: the photos not looked at for longest go first. */
  private trim() {
    const phone = this.W < 760;
    for (const [map, most] of [[this.small, phone ? 36 : 68], [this.sharp, phone ? 3 : 7]] as const) {
      while (map.size > most) {
        const [url, t] = [...map.entries()].sort((a, b) => a[1].used - b[1].used)[0];
        this.gl.deleteTexture(t.tex);
        map.delete(url);
        this.asked.delete(url);
        this.fade.delete(url);
      }
    }
  }

  // ── Drawing ───────────────────────────────────────────────────

  private get tall() { return this.W < this.H * 0.95; }
  private unit() { return this.tall ? this.W : Math.min(this.W * 0.8, this.H * 1.32); }

  private pose(): Pose {
    const p = poseAt(this.s, this.tall);
    if (this.car?.small && this.s > 1.9 && this.s < 3.2) {
      // One small photo: a calmer move past the car instead of the close-up.
      const k = smooth(1.92, 2.2, this.s) * (1 - smooth(2.85, 3.15, this.s));
      const t = clamp((this.s - 2.2) / 0.62);
      p.z += ((this.tall ? 1.85 : 1.12) - p.z) * k;
      p.x += ((this.tall ? 0.9 - 0.8 * t : 0.56 - 0.12 * t) - p.x) * k;
      p.y += ((this.tall ? 0.6 : 0.82) - p.y) * k;
    }
    // Short screens: keep room over the roof for the labels, and under the wheels for the model list.
    if (this.car && this.s > 1.95 && this.s < 3.15) {
      const roof = p.y * this.H - (this.car.base - 0.07) * (this.car.h / REF_W) * this.unit() * p.z;
      p.y += (Math.max(0, (this.tall ? 192 : 178) - roof) / this.H) * smooth(1.95, 2.2, this.s) * (1 - smooth(2.85, 3.15, this.s));
    }
    if (this.tall && this.s > 3.8) {
      p.y -= Math.max(0, p.y - (this.H - 372) / this.H) * smooth(3.85, 4.15, this.s) * (1 - smooth(5, 5.6, this.s));
    }
    return p;
  }

  wake(ms = 400) {
    this.wakeUntil = Math.max(this.wakeUntil, performance.now() + ms);
    if (!this.raf && !this.dead && this.visible) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
    }
  }

  private tick = (now: number) => {
    this.raf = 0;
    if (this.dead || !this.visible) return;
    const real = now - this.last;
    const dt = clamp(real / 1000, 0, 0.05);
    this.last = now;
    this.time += dt;
    if (this.car) this.draw(dt);
    // A machine that cannot keep up gets a slightly smaller picture rather than a jerky one.
    if (real > 26 && real < 120) this.slow++;
    else this.slow = Math.max(0, this.slow - 0.5);
    if (this.slow > 24 && this.quality > 0.5) {
      this.slow = 0;
      this.quality *= 0.82;
      this.resize();
    }
    if (now < this.wakeUntil && !this.raf) this.raf = requestAnimationFrame(this.tick);
  };

  private bind(unit: number, t: WebGLTexture) {
    this.gl.activeTexture(this.gl.TEXTURE0 + unit);
    this.gl.bindTexture(this.gl.TEXTURE_2D, t);
  }

  private draw(dt: number) {
    const { gl, u } = this;
    const follow = (v: number, goal: number, rate: number) => (this.calm ? goal : v + (goal - v) * (1 - Math.exp(-dt * rate)));

    // Scroll, softened.
    const before = this.s;
    this.s = follow(this.s, this.goalS, 8);
    if (Math.abs(this.goalS - this.s) < 0.0004) this.s = this.goalS;
    const moved = Math.abs(this.s - before);
    if (moved > 0) this.wake();

    // Change of model: lights down, new car in the dark, lights sweep back over it.
    if (this.next) {
      this.lights = this.calm ? 0 : Math.max(0, this.lights - dt / 0.24);
      const first = this.next.views.length > 1 ? this.next.views[this.index(this.pose().yaw + this.drag)] : this.next.views[0];
      if (this.lights <= 0 && this.small.has(first.small)) {
        this.car = this.next;
        this.next = null;
        this.swap = 0;
        this.yaw = NaN;
        if (this.car.views.length < 2) { this.drag = 0; this.land = null; }
      }
      this.wake();
    } else if (this.swap >= 0) {
      this.swap += dt;
      this.lights = this.calm ? 1 : smooth(0.05, 0.95, this.swap);
      if (this.swap > 1.9 || this.calm) this.swap = -1;
      this.wake();
    }
    const car = this.car!;
    const p = this.pose();
    const n = car.views.length;

    // Angle: the script's, plus what the pointer added. It comes back to the script as the film moves on.
    if (!this.held) {
      if (moved > 0.0002) {
        this.land = null;
        this.drag = mod(this.drag + 180, 360) - 180;
        this.drag *= Math.exp(-moved * 9);
      } else if (this.land !== null) {
        this.drag = follow(this.drag, this.land, 5);
        if (Math.abs(this.land - this.drag) < 0.4) { this.drag = this.land; this.land = null; }
        this.wake();
      }
    }
    const raw = p.yaw + this.drag;
    if (Math.abs(raw - this.lastRaw) > 0.02) this.stillFor = 0;
    else this.stillFor += dt;
    this.lastRaw = raw;
    // It only ever stops on a real photo.
    const goal = this.stillFor > 0.12 || this.calm ? Math.round(raw / STEP) * STEP : raw;
    if (Number.isNaN(this.yaw)) this.yaw = goal;
    if (Math.abs(goal - this.yaw) > 200) this.yaw += Math.round((goal - this.yaw) / 360) * 360;
    this.yaw = follow(this.yaw, goal, this.held ? 22 : 10);
    if (Math.abs(goal - this.yaw) < 0.06) this.yaw = goal;
    const resting = this.yaw === goal && this.stillFor > 0.12;
    if (!resting) this.wake();

    // Frame on the page, in device pixels.
    const R = this.unit() * p.z * this.dpr;
    const cw = (car.w / REF_W) * R;
    const ch = (car.h / REF_W) * R;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const cx = p.x * W;
    const fy = p.y * H;

    // Photos for this angle.
    const f = n > 1 ? mod(this.yaw / STEP, n) : 0;
    let i = Math.floor(f + 1e-4) % n;
    let t = n > 1 ? Math.max(0, f - Math.floor(f + 1e-4)) : 0;
    // The in-between pictures pass quickly: most of the way is spent close to a real photo.
    t = t < 0.5 ? 0.5 * (2 * t) ** 2.2 : 1 - 0.5 * (2 - 2 * t) ** 2.2;
    const j = (i + 1) % n;
    let a = this.small.get(car.views[i].small);
    let b = this.small.get(car.views[j].small);
    const info = this.data.get(car.slug);
    let move = info?.flow ? 1 : 0;
    if (!a || !b || (t > 0 && !move)) {
      // Not all photos are here yet: the nearest one stands in, unblended.
      let best = -1;
      let bd = 99;
      car.views.forEach((v, k) => {
        const d = Math.min(mod(k - f, n), mod(f - k, n));
        if (this.small.has(v.small) && d < bd) { bd = d; best = k; }
      });
      if (best < 0) { this.paintNothing(); return; }
      i = best;
      a = this.small.get(car.views[i].small)!;
      b = undefined;
      t = 0;
    }
    if (this.born < 0) { this.born = this.time; this.onReady(); }
    const now = performance.now();
    a.used = now;
    if (b) b.used = now;
    let blend = smooth(0.15, 0.85, t);
    let la = 0;
    let lb = 0;
    const smallW = a.w;
    const url = car.views[i].sharp;
    if (url) {
      const hi = this.sharp.get(url);
      if (resting && !hi && cw > smallW * 1.12) this.want(url);
      if (hi) {
        const v = this.fade.get(url) ?? 0;
        hi.used = now;
        if (v >= 1) {
          a = hi;
          la = Math.log2(hi.w / smallW);
        } else if (resting) {
          const nv = Math.min(1, v + (this.calm ? 1 : dt / 0.28));
          this.fade.set(url, nv);
          b = hi;
          lb = Math.log2(hi.w / smallW);
          blend = nv;
          t = 0;
          move = 0;
          this.wake();
        }
      }
    }
    if (t === 0 && lb === 0) { blend = 0; move = 0; }
    this.bind(0, a.tex);
    this.bind(1, b?.tex ?? a.tex);
    this.bind(2, this.words.get(car.word) ?? this.blank);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, move ? info!.flow! : this.blankFlow);

    const hulls = info?.hull ?? [];
    const ha = hulls[i];
    const hb = hulls[j] ?? ha;
    const hull = new Float32Array(24).fill(car.base);
    if (ha) for (let k = 0; k < 24; k++) hull[k] = t > 0 ? ha[k] + (hb[k] - ha[k]) * t : ha[k];

    // Lights: the script's, the change of model, the opening of the film, the pointer.
    const L = 0.12 + 0.88 * this.lights;
    const dark = this.lights;
    let { sx, sp } = p;
    let lamp = p.lamp;
    if (this.swap >= 0) {
      const k = clamp(this.swap / 1.35);
      const amount = Math.sin(Math.PI * k);
      sx = sx * (1 - amount) + (-0.75 + 1.6 * k) * amount;
      sp = Math.max(sp * dark, amount * 1.15);
      const flash = this.swap - 0.18;
      if (flash > 0) lamp = Math.max(lamp, flash < 0.09 ? flash / 0.09 : Math.exp(-(flash - 0.09) * 3.2));
    } else sp *= dark;
    const near45 = 1 - smooth(3, 9, Math.abs(mod(this.yaw - 45 + 180, 360) - 180));
    lamp *= n > 1 ? near45 : 1;
    const age = this.time - this.born;
    let ignite = 1;
    let master = 1;
    if (!this.calm && age < 2.2) {
      ignite = age < 0.35 ? 0 : age < 0.45 ? 0.6 : age < 0.62 ? 0.12 : smooth(0.62, 1.5, age) * 0.88 + 0.12;
      master = smooth(0.1, 1.9, age);
      this.wake();
    }

    const c = this.cur;
    const px = c.x;
    c.x = follow(c.x, c.gx, 9);
    c.y = follow(c.y, c.gy, 9);
    c.p = follow(c.p, c.gp, 5);
    if (Math.abs(px - c.x) > 0.05 || Math.abs(c.p - c.gp) > 0.01) this.wake();

    gl.uniform2f(u.uRes, W, H);
    gl.uniform4f(u.uCar, cx, fy, cw, ch);
    gl.uniform1f(u.uRef, R);
    gl.uniform1f(u.uBase, car.base);
    gl.uniform4f(u.uTurn, i, t, blend, move);
    gl.uniform3f(u.uLod, Math.log2(smallW / cw) - 0.3, la, lb);
    gl.uniform1fv(u.uHull, hull);
    gl.uniform4f(u.uKey, p.kx, p.ky, p.ks, p.kp * L * master);
    gl.uniform4f(u.uSweep, sx, 0.15, sp, 0.55);
    gl.uniform4f(u.uRim, p.rr * (0.4 + 0.6 * dark), p.rw * L * (0.3 + 0.7 * master), 1, p.back * L * master);
    gl.uniform4f(u.uMix4, p.amb * L * (0.2 + 0.8 * master), p.tail * ignite, p.floor * L * master, p.bar * L);
    gl.uniform4f(u.uCursor, c.x * this.dpr, c.y * this.dpr, 0.17 / Math.sqrt(p.z), 0.62 * c.p * dark);
    const ww = Math.min(R * 1.12, W * 0.93);
    gl.uniform4f(u.uWordBox, cx, fy - R * 0.31, ww, ww * 0.25);
    gl.uniform2f(u.uWordFx, p.word, L);
    const lp = car.lamps ?? [0, 0, 0, 0];
    gl.uniform4f(u.uLamps, lp[0], lp[1], lp[2], lp[3]);
    gl.uniform2f(u.uLampFx, car.lamps ? lamp : 0, 1);
    gl.uniform1f(u.uTime, this.time % 1000);
    gl.uniform1f(u.uMaster, 1.25);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    const k = 1 / this.dpr;
    this.onFrame({
      s: this.s, pose: p, yaw: mod(this.yaw, 360), resting: resting && !this.next && this.swap < 0,
      at: (x, y) => [(cx + (x - 0.5) * cw) * k, (fy + (y - car.base) * ch) * k],
    });
  }

  private index(yaw: number) { return Math.round(mod(yaw, 360) / STEP) % 32; }

  private paintNothing() {
    this.gl.clearColor(0.02, 0.018, 0.02, 1);
    this.gl.clear(this.gl.COLOR_BUFFER_BIT);
  }
}
