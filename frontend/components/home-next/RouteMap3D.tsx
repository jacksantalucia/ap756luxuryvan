'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type * as T from 'three';
import { IconNext } from '@/components/Icons';
import { baht } from '@/lib/pricing';
import { AIRPORTS, bookingHref, driveTime, type Destination } from '@/lib/routes';
import { THAILAND } from '@/lib/thailand-outline';
import { setRoute, useRoute, useRouteQuote } from './routeState';

/**
 * "Anywhere in Thailand" map (WebGL): Thailand raised from its real outline (Natural Earth),
 * dotted like a digital map with a glowing red edge, light arcs from the chosen airport to each
 * CMS destination with a pulse running along them, and light pillars on the pins.
 * Labels are HTML buttons laid over the pins (sharp Thai text, keyboard friendly); the chosen
 * route is shared with the hero trip bar. No drag or zoom, so the page scrolls through it.
 * Pauses off-screen; still with reduced motion; without WebGL only the list and card show.
 */

const LNG0 = 100.9;
const LAT0 = 13.2;
const KX = Math.cos((13.5 * Math.PI) / 180);
const TOP = 0.2; // land height
const toXZ = (lng: number, lat: number): [number, number] => [(lng - LNG0) * KX, -(lat - LAT0)];

function inside(lng: number, lat: number) {
  let hit = false;
  for (const ring of THAILAND) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) hit = !hit;
    }
  }
  return hit;
}

// Bangkok, Pattaya and Hua Hin sit close together: labels west of Bangkok go left,
// east of it go right, the rest above their pin.
const labelSide = (d: Destination) => (d.lat > 15 ? 'top' : d.lng < 100.3 ? 'left' : d.lng > 100.7 ? 'right' : 'top');

type MapApi = { select: (airport: string, dest: string | null) => void };

export default function RouteMap3D({ destinations, vehicleNames }: { destinations: Destination[]; vehicleNames: Record<string, string> }) {
  const { airport, dest } = useRoute();
  const stageRef = useRef<HTMLDivElement>(null);
  const labelRefs = useRef(new Map<string, HTMLElement>());
  const apiRef = useRef<MapApi | null>(null);
  const [gl, setGl] = useState<boolean | null>(null);

  const current = destinations.find((d) => d.key === dest) ?? null;
  const from = AIRPORTS.find((a) => a.key === airport)!;
  const { quote, loading } = useRouteQuote(airport, current);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !destinations.length) return;
    let disposed = false;
    let cleanup = () => {};

    (async () => {
      const THREE = await import('three');
      if (disposed) return;
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
      } catch {
        setGl(false);
        return;
      }
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      renderer.setPixelRatio(Math.min(1.5, devicePixelRatio || 1));
      renderer.setClearColor(0x000000, 0);
      renderer.domElement.className = 'hn-map-canvas';
      stage.prepend(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
      const target = new THREE.Vector3(0.3, 0, -0.6);
      const disposables: { dispose: () => void }[] = [];
      const keep = <T extends { dispose: () => void }>(x: T) => (disposables.push(x), x);

      // ---- land ----
      const shapes = THAILAND.map((ring) => new THREE.Shape(ring.map(([lng, lat]) => {
        const [x, z] = toXZ(lng, lat);
        return new THREE.Vector2(x, -z);
      })));
      const landGeo = keep(new THREE.ExtrudeGeometry(shapes, { depth: TOP, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2, steps: 1 }));
      landGeo.rotateX(-Math.PI / 2);
      const capMat = keep(new THREE.MeshStandardMaterial({ color: 0x18171d, roughness: 0.55, metalness: 0.35 }));
      const sideMat = keep(new THREE.MeshStandardMaterial({ color: 0x3a0c14, emissive: 0x5a0a14, emissiveIntensity: 0.6, roughness: 0.4 }));
      scene.add(new THREE.Mesh(landGeo, [capMat, sideMat]));
      scene.add(new THREE.AmbientLight(0xffffff, 0.9));
      const sun = new THREE.DirectionalLight(0xffd9de, 1.6);
      sun.position.set(-6, 10, 6);
      scene.add(sun);

      // Glowing coastline / border on top of the land.
      const edgeMat = keep(new THREE.LineBasicMaterial({ color: 0xff3b4d, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
      for (const ring of THAILAND) {
        const g = keep(new THREE.BufferGeometry().setFromPoints(ring.map(([lng, lat]) => {
          const [x, z] = toXZ(lng, lat);
          return new THREE.Vector3(x, TOP + 0.035, z);
        })));
        scene.add(new THREE.LineLoop(g, edgeMat));
      }

      // Dot grid inside the country.
      const dots: number[] = [];
      for (let lat = 5.6; lat < 20.5; lat += 0.2) {
        for (let lng = 97.3; lng < 105.7; lng += 0.2) {
          if (inside(lng, lat)) {
            const [x, z] = toXZ(lng, lat);
            dots.push(x, TOP + 0.04, z);
          }
        }
      }
      const dotGeo = keep(new THREE.BufferGeometry());
      dotGeo.setAttribute('position', new THREE.Float32BufferAttribute(dots, 3));
      const dotMat = keep(new THREE.PointsMaterial({ color: 0xffffff, size: 2 * renderer.getPixelRatio(), sizeAttenuation: false, transparent: true, opacity: 0.16, depthWrite: false }));
      scene.add(new THREE.Points(dotGeo, dotMat));

      // Soft red glow under the land.
      const glowCanvas = document.createElement('canvas');
      glowCanvas.width = glowCanvas.height = 128;
      const gctx = glowCanvas.getContext('2d')!;
      const grad = gctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.35, 'rgba(255,255,255,.35)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      gctx.fillStyle = grad;
      gctx.fillRect(0, 0, 128, 128);
      const glowTex = keep(new THREE.CanvasTexture(glowCanvas));
      const floorGlow = new THREE.Mesh(keep(new THREE.PlaneGeometry(14, 22)), keep(new THREE.MeshBasicMaterial({ map: glowTex, color: 0xe02438, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false })));
      floorGlow.rotation.x = -Math.PI / 2;
      floorGlow.position.set(0.4, -0.05, 0);
      scene.add(floorGlow);

      // ---- pins ----
      const spriteMat = (color: number, opacity: number) =>
        keep(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
      const pillarGeo = keep(new THREE.CylinderGeometry(0.025, 0.025, 1, 10, 1, true));
      pillarGeo.translate(0, 0.5, 0);
      const ringGeo = keep(new THREE.RingGeometry(0.13, 0.17, 40));
      ringGeo.rotateX(-Math.PI / 2);

      type Pin = { key: string; pos: T.Vector3; pillar: T.Mesh; halo: T.Sprite; ring: T.Mesh; ringMat: T.MeshBasicMaterial; phase: number };
      const pins: Pin[] = destinations.map((d, i) => {
        const [x, z] = toXZ(d.lng, d.lat);
        const pos = new THREE.Vector3(x, TOP + 0.04, z);
        const pillar = new THREE.Mesh(pillarGeo, keep(new THREE.MeshBasicMaterial({ color: 0xff4757, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })));
        pillar.position.copy(pos);
        const halo = new THREE.Sprite(spriteMat(0xff3b4d, 0.9));
        halo.position.copy(pos);
        halo.scale.setScalar(0.7);
        const ringMat = keep(new THREE.MeshBasicMaterial({ color: 0xff5a68, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.copy(pos);
        scene.add(pillar, halo, ring);
        return { key: d.key, pos, pillar, halo, ring, ringMat, phase: i * 0.37 };
      });
      const airportPins = AIRPORTS.map((a) => {
        const [x, z] = toXZ(a.lng, a.lat);
        const pos = new THREE.Vector3(x, TOP + 0.05, z);
        const halo = new THREE.Sprite(spriteMat(0xffffff, 0.9));
        halo.position.copy(pos);
        scene.add(halo);
        return { key: a.key, pos, halo };
      });

      // ---- arcs from the chosen airport ----
      const time = { value: 0 };
      let arcs: { key: string; mesh: T.Mesh; mat: T.ShaderMaterial }[] = [];
      const arcVS = /* glsl */ `
        varying float vT;
        void main() { vT = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
      const arcFS = /* glsl */ `
        uniform float uTime, uActive, uPhase;
        varying float vT;
        void main() {
          float head = fract(uTime * 0.28 + uPhase);
          float d = vT - head;
          float pulse = exp(-d * d * 260.0) + 0.5 * exp(-d * d * 30.0) * step(d, 0.0);
          float base = mix(0.16, 0.5, uActive);
          vec3 col = mix(vec3(1.0, 0.25, 0.32), vec3(1.0, 0.85, 0.88), pulse * 0.6);
          gl_FragColor = vec4(col, (base + pulse * mix(0.45, 1.0, uActive)) * smoothstep(0.0, 0.04, vT));
        }`;
      const buildArcs = (airportKey: string) => {
        arcs.forEach((a) => {
          scene.remove(a.mesh);
          a.mesh.geometry.dispose();
          a.mat.dispose();
        });
        const start = airportPins.find((p) => p.key === airportKey)!.pos;
        arcs = pins.map((p, i) => {
          const dist = start.distanceTo(p.pos);
          const mid = start.clone().lerp(p.pos, 0.5);
          mid.y += 0.35 + dist * 0.32;
          const curve = new THREE.QuadraticBezierCurve3(start.clone(), mid, p.pos.clone());
          const geo = new THREE.TubeGeometry(curve, 72, 0.022, 6, false);
          const mat = new THREE.ShaderMaterial({
            uniforms: { uTime: time, uActive: { value: 0 }, uPhase: { value: i * 0.29 } },
            vertexShader: arcVS,
            fragmentShader: arcFS,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          });
          const mesh = new THREE.Mesh(geo, mat);
          scene.add(mesh);
          return { key: p.key, mesh, mat };
        });
      };

      let selAirport = '';
      let selDest: string | null = null;
      const applySelection = () => {
        arcs.forEach((a) => {
          const on = a.key === selDest;
          a.mat.uniforms.uActive.value = on ? 1 : 0;
          a.mesh.scale.setScalar(1);
        });
        pins.forEach((p) => {
          const on = p.key === selDest;
          p.pillar.scale.set(on ? 1.6 : 1, on ? 1.25 : 0.55, on ? 1.6 : 1);
          p.halo.scale.setScalar(on ? 1.05 : 0.6);
        });
        airportPins.forEach((p) => p.halo.scale.setScalar(p.key === selAirport ? 0.85 : 0.35));
      };

      // ---- camera fit: the whole country in view, seen from the south-east, tilted ----
      const corners = [[97.4, 5.6], [105.6, 5.6], [97.4, 20.45], [105.6, 20.45], [98.5, 20.45], [99.2, 5.7]].map(([lng, lat]) => {
        const [x, z] = toXZ(lng, lat);
        return new THREE.Vector3(x, 0, z);
      });
      const dir = new THREE.Vector3(0.18, 1.05, 0.95).normalize();
      let dist = 20;
      let sway = 0;
      const fit = () => {
        const v = new THREE.Vector3();
        for (dist = 8; dist < 60; dist += 0.5) {
          camera.position.copy(target).addScaledVector(dir, dist);
          camera.lookAt(target);
          camera.updateMatrixWorld();
          if (corners.every((c) => {
            v.copy(c).project(camera);
            return Math.abs(v.x) < 0.94 && Math.abs(v.y) < 0.9;
          })) break;
        }
      };
      const place = () => {
        const a = Math.sin(sway) * 0.12;
        const d = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
        camera.position.copy(target).addScaledVector(d, dist);
        camera.lookAt(target);
      };

      const v = new THREE.Vector3();
      const placeLabels = () => {
        const w = stage.clientWidth;
        const h = stage.clientHeight;
        const put = (key: string, pos: T.Vector3, lift: number) => {
          const el = labelRefs.current.get(key);
          if (!el) return;
          v.copy(pos);
          v.y += lift;
          v.project(camera);
          el.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px)`;
        };
        pins.forEach((p) => put(p.key, p.pos, p.key === selDest ? 0.5 : 0.28));
        airportPins.forEach((p) => put(`ap-${p.key}`, p.pos, 0));
      };

      const resize = () => {
        const w = stage.clientWidth;
        const h = stage.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        fit();
        place();
        render();
      };
      const render = () => {
        renderer.render(scene, camera);
        placeLabels();
      };

      let raf = 0;
      let visible = false;
      let prev = performance.now();
      const frame = (now: number) => {
        const dt = Math.min(0.05, (now - prev) / 1000);
        prev = now;
        time.value += dt;
        sway += dt * 0.35;
        pins.forEach((p) => {
          const k = (time.value * 0.55 + p.phase) % 1;
          p.ring.scale.setScalar(1 + k * (p.key === selDest ? 3.2 : 2));
          p.ringMat.opacity = (1 - k) * (p.key === selDest ? 0.9 : 0.45);
        });
        place();
        render();
        raf = requestAnimationFrame(frame);
      };
      const start = () => {
        if (raf || reduce || !visible || document.hidden) return;
        prev = performance.now();
        raf = requestAnimationFrame(frame);
      };
      const stop = () => {
        cancelAnimationFrame(raf);
        raf = 0;
      };
      const io = new IntersectionObserver(([e]) => {
        visible = e.isIntersecting;
        if (visible) start();
        else stop();
      });
      io.observe(stage);
      const onVis = () => (document.hidden ? stop() : start());
      document.addEventListener('visibilitychange', onVis);
      const ro = new ResizeObserver(resize);
      ro.observe(stage);

      apiRef.current = {
        select(airportKey, destKey) {
          if (airportKey !== selAirport) {
            selAirport = airportKey;
            buildArcs(airportKey);
          }
          selDest = destKey;
          applySelection();
          if (!raf) render();
        },
      };
      setGl(true);

      cleanup = () => {
        stop();
        io.disconnect();
        ro.disconnect();
        document.removeEventListener('visibilitychange', onVis);
        arcs.forEach((a) => {
          a.mesh.geometry.dispose();
          a.mat.dispose();
        });
        disposables.forEach((d) => d.dispose());
        renderer.dispose();
        renderer.domElement.remove();
        apiRef.current = null;
      };
    })();

    return () => {
      disposed = true;
      cleanup();
    };
  }, [destinations]);

  useEffect(() => {
    apiRef.current?.select(airport, dest);
  }, [airport, dest, gl]);

  if (!destinations.length) return null;
  const setLabel = (key: string) => (el: HTMLElement | null) => {
    if (el) labelRefs.current.set(key, el);
    else labelRefs.current.delete(key);
  };

  return (
    <div className="hn-map">
      <div ref={stageRef} className={`hn-map-stage ${gl === false ? 'no-gl' : ''}`}>
        {gl !== false && (
          <div className="hn-map-labels">
            {destinations.map((d) => (
              <button key={d.key} ref={setLabel(d.key)} type="button" data-side={labelSide(d)} className={`hn-map-lbl ${d.key === dest ? 'on' : ''}`} onClick={() => setRoute({ dest: d.key })}>
                {d.city}
              </button>
            ))}
            {AIRPORTS.map((a) => (
              <span key={a.key} ref={setLabel(`ap-${a.key}`)} className={`hn-map-ap ${a.key === airport ? 'on' : ''}`} aria-hidden="true">
                {a.code}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="hn-map-side">
        <div className="hn-pills" role="radiogroup" aria-label="สนามบินต้นทาง">
          {AIRPORTS.map((a) => (
            <button key={a.key} type="button" role="radio" aria-checked={a.key === airport} className={`hn-pill ${a.key === airport ? 'on' : ''}`} onClick={() => setRoute({ airport: a.key })}>
              <b>{a.code}</b>
              <small>{a.short}</small>
            </button>
          ))}
        </div>
        <div className="hn-pills" role="radiogroup" aria-label="ปลายทาง">
          {destinations.map((d) => (
            <button key={d.key} type="button" role="radio" aria-checked={d.key === dest} className={`hn-pill ${d.key === dest ? 'on' : ''}`} onClick={() => setRoute({ dest: d.key })}>
              {d.city}
            </button>
          ))}
        </div>

        {current && (
          <div className="hn-route-card glass" aria-live="polite">
            <div className="hn-route-path">
              <span>{from.short}</span>
              <i aria-hidden="true" />
              <span>{current.city}</span>
            </div>
            <div className="hn-route-stats">
              <div>
                <small>ระยะทาง</small>
                <b>{quote?.km ? `${Math.round(quote.km)} กม.` : '–'}</b>
              </div>
              <div>
                <small>เวลาโดยประมาณ</small>
                <b>{quote?.km ? driveTime(quote.km) : '–'}</b>
              </div>
              <div>
                <small>เริ่มต้น</small>
                <b className="hn-route-price">{loading ? <span className="hn-shimmer" /> : quote ? baht(quote.total) : '–'}</b>
              </div>
            </div>
            {current.desc && <p className="mut small">{current.desc}</p>}
            <div className="hn-route-foot">
              <span className="mut xs">{quote ? `${vehicleNames[quote.vehicle] ?? quote.vehicle} · 4 ท่าน · รวมค่าธรรมเนียมสนามบิน` : 'ราคาประเมินอัตโนมัติ'}</span>
              <Link href={bookingHref(airport, current.key)} className="btn btn-sm">
                จองเส้นทางนี้ <IconNext size={16} />
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
