'use client';

import { useEffect, useRef, useState } from 'react';
import type * as THREE from 'three';
import './van3d.css';
import './vanmodel3d.css';

/**
 * Real-time 3D vehicle viewer (prototype).
 *  - Renders a glTF/GLB model when `src` is given; otherwise a stand-in MPV built in code
 *    (roughly Alphard-sized) so the viewer can be tried before a real model exists.
 *  - Drag to turn, Ctrl + wheel / pinch to zoom (a plain wheel scrolls the page); turns by itself when idle only with autoRotate (off by default).
 *  - Studio reflections come from three.js' RoomEnvironment, so no HDR file is needed.
 *  - Draws only while on screen. three.js is loaded on demand, only on pages using this viewer.
 */

export const PAINTS = [
  { key: 'black', label: 'ดำ', color: '#0b0b0e', metalness: 0.55, roughness: 0.3 },
  { key: 'pearl', label: 'ขาวมุก', color: '#e9e7e1', metalness: 0.15, roughness: 0.28 },
  { key: 'silver', label: 'เงิน', color: '#9da1a8', metalness: 0.85, roughness: 0.32 },
] as const;
type PaintKey = (typeof PAINTS)[number]['key'];

const CAR_LENGTH = 5.0; // metres; a loaded model is scaled to this length
const PAINT_NAME = /paint|body|carpaint|exterior/i;

export default function VanModel3D({
  src,
  height = 380,
  autoRotate = false,
  showFps = false,
}: {
  src?: string;
  height?: number;
  autoRotate?: boolean;
  showFps?: boolean;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const setPaintRef = useRef<(k: PaintKey) => void>(() => {});
  const [paint, setPaint] = useState<PaintKey>('black');
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [fps, setFps] = useState(0);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    let disposed = false;
    let cleanup = () => {};

    (async () => {
      const T = await import('three');
      const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js');
      const { RoomEnvironment } = await import('three/examples/jsm/environments/RoomEnvironment.js');
      if (disposed) return;

      const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.outputColorSpace = T.SRGBColorSpace;
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.domElement.className = 'm3d-canvas';
      wrap.prepend(renderer.domElement);

      const scene = new T.Scene();
      const pmrem = new T.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      scene.add(new T.HemisphereLight(0xffffff, 0x220508, 0.35));
      const key = new T.DirectionalLight(0xffffff, 1.2);
      key.position.set(4, 7, 5);
      scene.add(key);

      const camera = new T.PerspectiveCamera(30, 1, 0.1, 100);
      const target = new T.Vector3(0, 0.9, 0);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.copy(target);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.enablePan = false;
      controls.minPolarAngle = Math.PI * 0.28;
      controls.maxPolarAngle = Math.PI * 0.49;
      controls.autoRotate = autoRotate;
      controls.autoRotateSpeed = 2.4; // one turn in 25 s
      controls.rotateSpeed = 0.7;
      // Let the page scroll vertically on phones; sideways drags still turn the car.
      renderer.domElement.style.touchAction = 'pan-y';
      // The mouse wheel scrolls the page; Ctrl/Cmd + wheel (and trackpad pinch, which sends ctrlKey) zooms.
      const onWheel = (e: WheelEvent) => {
        if (!e.ctrlKey && !e.metaKey) e.stopPropagation();
      };
      wrap.addEventListener('wheel', onWheel, { capture: true });
      let resumeAt = 0;
      controls.addEventListener('start', () => {
        controls.autoRotate = false;
        resumeAt = Infinity;
      });
      controls.addEventListener('end', () => {
        resumeAt = performance.now() + 3000;
      });

      // Paint: one shared material for the stand-in body, or every paint-like material of a loaded model.
      const paintMats: THREE.MeshPhysicalMaterial[] = [];
      const applyPaint = (k: PaintKey) => {
        const p = PAINTS.find((x) => x.key === k) ?? PAINTS[0];
        for (const m of paintMats) {
          m.color.set(p.color);
          m.metalness = p.metalness;
          m.roughness = p.roughness;
        }
      };
      setPaintRef.current = applyPaint;

      const car = new T.Group();
      scene.add(car);
      scene.add(contactShadow(T));

      if (src) {
        try {
          const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
          const gltf = await new GLTFLoader().loadAsync(src);
          if (disposed) return;
          const model = gltf.scene;
          const box = new T.Box3().setFromObject(model);
          const size = box.getSize(new T.Vector3());
          // Lay the long side along x, scale to a real car length, stand it on the ground at the centre.
          if (size.z > size.x) model.rotation.y = Math.PI / 2;
          box.setFromObject(model);
          const s = CAR_LENGTH / Math.max(size.x, size.z);
          model.scale.setScalar(s);
          box.setFromObject(model);
          const c = box.getCenter(new T.Vector3());
          model.position.set(-c.x, -box.min.y, -c.z);
          model.traverse((o) => {
            const mesh = o as THREE.Mesh;
            if (!mesh.isMesh) return;
            for (const m of ([] as THREE.Material[]).concat(mesh.material)) {
              if ((m as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial && PAINT_NAME.test(m.name)) paintMats.push(m as THREE.MeshPhysicalMaterial);
            }
          });
          car.add(model);
        } catch {
          if (!disposed) setStatus('error');
          car.add(buildStandIn(T, paintMats));
        }
      } else {
        car.add(buildStandIn(T, paintMats));
      }
      applyPaint(paint);

      // Frame the car for the box size: it must fit while turning, on wide and narrow screens.
      let placed = false;
      const fit = () => {
        const w = wrap.clientWidth;
        const h = wrap.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        // Keep a sphere around the car (radius 3 m, covers every turn angle) inside both the
        // horizontal and vertical field of view.
        const halfV = T.MathUtils.degToRad(camera.fov / 2);
        const halfH = Math.atan(Math.tan(halfV) * camera.aspect);
        const dist = Math.max(3.0 / Math.sin(halfH), 1.6 / Math.sin(halfV)) * 1.08;
        // First view: front three-quarter, slightly from above. Later resizes keep the user's angle.
        const dir = placed ? camera.position.clone().sub(target) : new T.Vector3(0.75, 0.22, 0.62);
        placed = true;
        camera.position.copy(target).add(dir.setLength(dist));
        controls.minDistance = dist * 0.55;
        controls.maxDistance = dist * 1.25;
        camera.updateProjectionMatrix();
      };
      fit();
      const ro = new ResizeObserver(fit);
      ro.observe(wrap);

      let visible = true;
      const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
      io.observe(wrap);

      let last = performance.now();
      let frames = 0;
      let fpsT = performance.now();
      let raf = 0;
      const loop = () => {
        raf = requestAnimationFrame(loop);
        const now0 = performance.now();
        const dt = Math.min((now0 - last) / 1000, 0.1);
        last = now0;
        if (!visible) return;
        if (autoRotate && !controls.autoRotate && performance.now() > resumeAt) controls.autoRotate = true;
        controls.update(dt);
        renderer.render(scene, camera);
        if (showFps) {
          frames++;
          const now = performance.now();
          if (now - fpsT > 1000) {
            setFps(Math.round((frames * 1000) / (now - fpsT)));
            frames = 0;
            fpsT = now;
          }
        }
      };
      loop();
      setStatus((s) => (s === 'error' ? s : 'ready'));

      cleanup = () => {
        cancelAnimationFrame(raf);
        wrap.removeEventListener('wheel', onWheel, { capture: true });
        ro.disconnect();
        io.disconnect();
        controls.dispose();
        scene.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh) return;
          mesh.geometry.dispose();
          for (const m of ([] as THREE.Material[]).concat(mesh.material)) {
            (m as THREE.MeshBasicMaterial).map?.dispose();
            m.dispose();
          }
        });
        envTex.dispose();
        pmrem.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
    })().catch(() => {
      if (!disposed) setStatus('error');
    });

    return () => {
      disposed = true;
      cleanup();
    };
    // Paint changes go through setPaintRef, not a rebuild.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, autoRotate, showFps]);

  return (
    <div ref={wrapRef} className="m3d-wrap" style={{ height }} role="img" aria-label="โมเดล 3D ของรถ ลากเพื่อหมุน">
      <div className="v3-glow" />
      {status === 'loading' && <div className="m3d-msg">กำลังโหลดโมเดล 3D…</div>}
      {status === 'error' && <div className="m3d-msg">โหลดไฟล์โมเดลไม่สำเร็จ แสดงรถตัวอย่างแทน</div>}
      <div className="m3d-paints" role="group" aria-label="สีรถ">
        {PAINTS.map((p) => (
          <button
            key={p.key}
            type="button"
            className={`chip ${paint === p.key ? 'on' : ''}`}
            onClick={() => {
              setPaint(p.key);
              setPaintRef.current(p.key);
            }}
          >
            <i style={{ background: p.color }} />
            {p.label}
          </button>
        ))}
      </div>
      {showFps && fps > 0 && <div className="m3d-fps">{fps} fps</div>}
      <div className="v3-hint">ลากเพื่อหมุน · Ctrl + ลูกกลิ้ง หรือถ่างนิ้วเพื่อซูม</div>
    </div>
  );
}

/** Soft dark ellipse under the car (cheaper and softer than real-time shadows). */
function contactShadow(T: typeof THREE) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, 'rgba(0,0,0,0.85)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.45)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  const plane = new T.Mesh(new T.PlaneGeometry(6.4, 2.9), new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = 0.002;
  plane.renderOrder = -1;
  return plane;
}

/**
 * Stand-in luxury MPV (about 5.0 x 1.85 x 1.95 m): an extruded side profile with rounded edges,
 * glass band with blacked-out pillars, chrome grille, slim lights and five-spoke wheels.
 * x = forward, y = up, z = across.
 */
function buildStandIn(T: typeof THREE, paintMats: THREE.MeshPhysicalMaterial[]) {
  const g = new T.Group();
  const W = 1.85; // overall width
  const BEVEL = 0.1;
  const SIDE = W / 2; // outer face of the body sides

  const paint = new T.MeshPhysicalMaterial({ name: 'paint', clearcoat: 1, clearcoatRoughness: 0.04 });
  paintMats.push(paint);
  const glass = new T.MeshPhysicalMaterial({ color: 0x07080b, metalness: 0.2, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02 });
  const chrome = new T.MeshStandardMaterial({ color: 0xc9cbcf, metalness: 1, roughness: 0.2 });
  const darkChrome = new T.MeshStandardMaterial({ color: 0x55585e, metalness: 1, roughness: 0.25 });
  const black = new T.MeshStandardMaterial({ color: 0x050506, roughness: 0.6 });
  const trim = new T.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.35, metalness: 0.2 });
  const lamp = new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xdfe9ff, emissiveIntensity: 2.2 });
  const tail = new T.MeshStandardMaterial({ color: 0x400008, emissive: 0xd0101f, emissiveIntensity: 0.9, roughness: 0.3 });

  // Body: side profile (CCW, y up), extruded across the width with a rounded bevel.
  const s = new T.Shape();
  const AX = 1.5; // wheel centres at x = ±1.5 (3.0 m wheelbase)
  const AR = 0.47;
  const AY = 0.37;
  s.moveTo(-2.4, 0.33);
  s.lineTo(-AX - AR, 0.31);
  s.absarc(-AX, AY, AR, Math.PI, 0, true);
  s.lineTo(AX - AR, 0.31);
  s.absarc(AX, AY, AR, Math.PI, 0, true);
  s.lineTo(2.32, 0.33);
  s.quadraticCurveTo(2.46, 0.36, 2.47, 0.5);
  s.lineTo(2.48, 0.98);
  s.quadraticCurveTo(2.46, 1.08, 2.3, 1.12);
  s.lineTo(1.72, 1.24);
  s.lineTo(0.98, 1.84);
  s.quadraticCurveTo(0.86, 1.92, 0.6, 1.92);
  s.lineTo(-2.18, 1.93);
  s.quadraticCurveTo(-2.4, 1.92, -2.44, 1.78);
  s.lineTo(-2.5, 1.0);
  s.lineTo(-2.47, 0.5);
  s.quadraticCurveTo(-2.46, 0.36, -2.4, 0.33);
  const depth = W - 2 * BEVEL;
  const bodyGeo = new T.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: BEVEL, bevelSize: 0.06, bevelSegments: 6, curveSegments: 24 });
  bodyGeo.translate(0, 0, -depth / 2);
  bodyGeo.computeVertexNormals();
  g.add(new T.Mesh(bodyGeo, paint));

  // Underbody fills the wheel arches so you can't see through to the other side.
  const chassis = new T.Mesh(new T.BoxGeometry(4.7, 0.5, W - 0.5), black);
  chassis.position.set(0, 0.45, 0);
  g.add(chassis);

  // A flat polygon on one side of the car, mirrored to the other side.
  const sidePiece = (pts: [number, number][], mat: THREE.Material, out = 0.004) => {
    const sh = new T.Shape(pts.map(([x, y]) => new T.Vector2(x, y)));
    const geo = new T.ShapeGeometry(sh, 12);
    const right = new T.Mesh(geo, mat);
    right.position.z = SIDE + out;
    const left = new T.Mesh(geo, mat);
    left.position.z = -SIDE - out;
    left.rotation.y = Math.PI;
    left.scale.x = -1;
    g.add(right, left);
  };
  // Glass band with blacked-out pillars, as on the Alphard.
  sidePiece([[1.55, 1.26], [-2.3, 1.26], [-2.3, 1.79], [0.86, 1.8], [0.96, 1.76]], glass);
  // Door shut lines and the sliding-door rail.
  for (const x of [0.62, -0.95]) sidePiece([[x, 0.42], [x + 0.008, 0.42], [x + 0.008, 1.24], [x, 1.24]], trim, 0.006);
  sidePiece([[-0.95, 1.255], [-2.3, 1.255], [-2.3, 1.262], [-0.95, 1.262]], chrome, 0.007);
  // Lower chrome strip and door handles.
  sidePiece([[1.86, 0.43], [-1.9, 0.43], [-1.9, 0.455], [1.86, 0.455]], chrome, 0.006);
  for (const x of [0.42, -1.15]) sidePiece([[x, 1.07], [x - 0.2, 1.07], [x - 0.2, 1.1], [x, 1.1]], chrome, 0.012);

  // A quad lying on one edge of the profile (windscreen, rear window), pushed out to the bevelled surface.
  const onEdge = (p1: [number, number], p2: [number, number], half: number, out: number, mat: THREE.Material) => {
    const dx = p2[0] - p1[0];
    const dy = p2[1] - p1[1];
    const len = Math.hypot(dx, dy);
    const nx = (dy / len) * out;
    const ny = (-dx / len) * out;
    const v = [
      [p1[0] + nx, p1[1] + ny, -half], [p2[0] + nx, p2[1] + ny, -half],
      [p2[0] + nx, p2[1] + ny, half], [p1[0] + nx, p1[1] + ny, half],
    ];
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(v.flat(), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.computeVertexNormals();
    const m = new T.Mesh(geo, mat);
    m.material.side = T.DoubleSide;
    g.add(m);
  };
  onEdge([1.66, 1.29], [1.02, 1.8], 0.8, 0.066, glass); // windscreen
  onEdge([-2.44, 1.76], [-2.49, 1.2], 0.76, 0.066, glass); // rear window

  // Grille: dark base with staggered chrome fins (the Alphard's signature front).
  const FRONT = 2.548;
  const grilleBase = new T.Mesh(new T.PlaneGeometry(1.25, 0.56), trim);
  grilleBase.position.set(FRONT, 0.68, 0);
  grilleBase.rotation.y = Math.PI / 2;
  g.add(grilleBase);
  const fin = new T.BoxGeometry(0.02, 0.022, 0.11);
  for (let r = 0; r < 7; r++) {
    for (let c = 0; c < 9; c++) {
      const z = -0.56 + c * 0.14 + (r % 2 ? 0.07 : 0);
      if (Math.abs(z) > 0.6) continue;
      const m = new T.Mesh(fin, chrome);
      m.position.set(FRONT + 0.012, 0.44 + r * 0.075, z);
      g.add(m);
    }
  }
  const badge = new T.Mesh(new T.TorusGeometry(0.07, 0.012, 10, 32), chrome);
  badge.scale.set(1, 0.7, 1);
  badge.position.set(FRONT + 0.03, 0.83, 0);
  badge.rotation.y = Math.PI / 2;
  g.add(badge);
  // Slim headlights, corner chrome blades, lower intake.
  for (const z of [-1, 1]) {
    const hl = new T.Mesh(new T.BoxGeometry(0.03, 0.045, 0.34), lamp);
    hl.position.set(FRONT - 0.01, 1.0, z * 0.68);
    g.add(hl);
    const blade = new T.Mesh(new T.BoxGeometry(0.02, 0.34, 0.03), chrome);
    blade.position.set(FRONT - 0.02, 0.56, z * 0.8);
    blade.rotation.x = z * 0.25;
    g.add(blade);
  }
  const intake = new T.Mesh(new T.BoxGeometry(0.02, 0.06, 1.1), darkChrome);
  intake.position.set(FRONT - 0.01, 0.38, 0);
  g.add(intake);

  // Rear: full-width light bar, corner lamps, chrome garnish, spoiler.
  const REAR = -2.57;
  const bar = new T.Mesh(new T.BoxGeometry(0.03, 0.05, 1.6), tail);
  bar.position.set(REAR, 1.16, 0);
  g.add(bar);
  for (const z of [-1, 1]) {
    const cl = new T.Mesh(new T.BoxGeometry(0.04, 0.24, 0.16), tail);
    cl.position.set(REAR + 0.01, 1.04, z * 0.82);
    g.add(cl);
  }
  const garnish = new T.Mesh(new T.BoxGeometry(0.02, 0.03, 0.9), chrome);
  garnish.position.set(REAR - 0.005, 1.05, 0);
  g.add(garnish);
  const spoiler = new T.Mesh(new T.BoxGeometry(0.26, 0.03, 1.5), trim);
  spoiler.position.set(-2.38, 1.965, 0);
  g.add(spoiler);

  // Mirrors.
  for (const z of [-1, 1]) {
    const mirror = new T.Mesh(new T.BoxGeometry(0.2, 0.13, 0.16), paint);
    mirror.position.set(1.48, 1.33, z * (SIDE + 0.08));
    g.add(mirror);
  }

  // Wheels: rounded tyre (lathe), dark rim with five twin spokes, chrome centre.
  const tyreProfile = [
    [0.25, -0.12], [0.33, -0.12], [0.355, -0.1], [0.365, -0.05], [0.365, 0.05], [0.355, 0.1], [0.33, 0.12], [0.25, 0.12],
  ].map(([x, y]) => new T.Vector2(x, y));
  const tyreGeo = new T.LatheGeometry(tyreProfile, 48);
  const rubber = new T.MeshStandardMaterial({ color: 0x0e0e10, roughness: 0.85, side: T.DoubleSide });
  const rimGeo = new T.CylinderGeometry(0.255, 0.255, 0.04, 48);
  const spokeGeo = new T.BoxGeometry(0.035, 0.22, 0.02);
  for (const x of [-AX, AX]) {
    for (const side of [-1, 1]) {
      const wheel = new T.Group();
      const tyre = new T.Mesh(tyreGeo, rubber);
      tyre.rotation.x = Math.PI / 2;
      wheel.add(tyre);
      const rim = new T.Mesh(rimGeo, darkChrome);
      rim.rotation.x = Math.PI / 2;
      rim.position.z = side * 0.09;
      wheel.add(rim);
      for (let i = 0; i < 10; i++) {
        const sp = new T.Mesh(spokeGeo, darkChrome);
        const a = (i / 10) * Math.PI * 2 + (i % 2 ? 0.12 : 0);
        sp.position.set(Math.sin(a) * 0.13, Math.cos(a) * 0.13, side * 0.115);
        sp.rotation.z = -a;
        wheel.add(sp);
      }
      const cap = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.03, 24), chrome);
      cap.rotation.x = Math.PI / 2;
      cap.position.z = side * 0.12;
      wheel.add(cap);
      wheel.position.set(x, 0.365, side * (SIDE - 0.13));
      g.add(wheel);
    }
  }
  return g;
}
