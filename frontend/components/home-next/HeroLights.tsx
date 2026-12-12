'use client';

import { useEffect, useRef } from 'react';
import { buildSkyline } from './skyline';

/**
 * Hero background (WebGL): a night road in perspective. The grid floor flows towards the viewer,
 * car light trails run in their lanes (Thai traffic keeps left: oncoming white headlights on the
 * right, red tail lights pulling away on the left) and a city skyline with flickering windows
 * sits on the horizon. Every trail is placed on the GPU from a time uniform, so a frame costs
 * the CPU almost nothing.
 *  - Transparent canvas: the CSS gradient of .hero-bg stays the sky.
 *  - Pauses off-screen and in background tabs; one still frame with reduced motion;
 *    without WebGL nothing renders and the CSS grid of .hero-bg shows instead.
 *  - Follows the pointer a little (parallax).
 */

const ROAD_FAR = -230;
const ROAD_NEAR = 10;
const RANGE = ROAD_NEAR - ROAD_FAR;

/** `bangkok` swaps the plain box skyline for the detailed one in skyline.ts. */
export default function HeroLights({ bangkok = false }: { bangkok?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = ref.current;
    if (!host) return;
    let disposed = false;
    let cleanup = () => {};

    (async () => {
      const THREE = await import('three');
      if (disposed) return;
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'low-power' });
      } catch {
        return; // no WebGL: the CSS background stays
      }
      const small = matchMedia('(max-width: 700px)').matches;
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      renderer.setPixelRatio(Math.min(1.5, devicePixelRatio || 1));
      renderer.setClearColor(0x000000, 0);
      host.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(small ? 62 : 50, 1, 0.1, 500);
      const look = new THREE.Vector3(0, -2.6, -92);
      const camBase = new THREE.Vector3(0, 2.3, 8);
      camera.position.copy(camBase);
      camera.lookAt(look);

      const time = { value: 0 };

      // ---- grid floor flowing towards the viewer, glowing road edges ----
      const floorGeo = new THREE.PlaneGeometry(90, RANGE, 1, 1);
      floorGeo.rotateX(-Math.PI / 2);
      floorGeo.translate(0, 0, (ROAD_FAR + ROAD_NEAR) / 2);
      const floorMat = new THREE.ShaderMaterial({
        uniforms: { uTime: time },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          varying vec3 vPos;
          void main() {
            vPos = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          varying vec3 vPos;
          void main() {
            float z = vPos.z + uTime * 7.0;
            vec2 g = vec2(vPos.x / 2.6, z / 5.0);
            vec2 w = fwidth(g) * 1.2;
            vec2 d = abs(fract(g - 0.5) - 0.5) / max(w, vec2(1e-4));
            float line = 1.0 - min(min(d.x, d.y), 1.0);
            // Dashed lane markings between the four lanes.
            float lane = (1.0 - smoothstep(0.0, 0.09, abs(abs(vPos.x) - 2.8))) * step(0.45, fract(z / 6.0));
            float centre = (1.0 - smoothstep(0.0, 0.12, abs(vPos.x)));
            float edge = (1.0 - smoothstep(0.0, 0.35, abs(abs(vPos.x) - 5.6)));
            float dist = clamp(-vPos.z / ${(-ROAD_FAR).toFixed(1)}, 0.0, 1.0);
            float fade = pow(1.0 - dist, 1.6) * (1.0 - smoothstep(12.0, 40.0, abs(vPos.x))) * (1.0 - smoothstep(0.0, ${ROAD_NEAR.toFixed(1)}, vPos.z));
            vec3 col = vec3(1.0) * (line * 0.075 + lane * 0.16 + centre * 0.12) + vec3(0.88, 0.14, 0.22) * edge * 0.55;
            float a = max(max(col.r, col.g), col.b) * fade;
            gl_FragColor = vec4(col / max(a, 1e-4) * fade, a);
          }`,
      });
      scene.add(new THREE.Mesh(floorGeo, floorMat));

      // ---- light trails ----
      const perSide = small ? 22 : 44;
      const n = perSide * 2;
      const base = new THREE.PlaneGeometry(1, 1);
      base.rotateX(-Math.PI / 2); // lie flat: x across the lane, z along it
      const trails = new THREE.InstancedBufferGeometry();
      trails.index = base.index;
      trails.setAttribute('position', base.getAttribute('position'));
      trails.setAttribute('uv', base.getAttribute('uv'));
      trails.instanceCount = n;
      const lane = new Float32Array(n);
      const offset = new Float32Array(n);
      const speed = new Float32Array(n);
      const len = new Float32Array(n);
      const dir = new Float32Array(n);
      const color = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const oncoming = i < perSide; // towards the viewer, right-hand lanes
        const l = Math.random() < 0.5 ? 1.4 : 4.2;
        lane[i] = (oncoming ? 1 : -1) * (l + (Math.random() - 0.5) * 0.5);
        offset[i] = Math.random() * RANGE;
        speed[i] = oncoming ? 30 + Math.random() * 14 : 16 + Math.random() * 10;
        len[i] = 7 + Math.random() * 10;
        dir[i] = oncoming ? 1 : -1;
        const c = oncoming
          ? Math.random() < 0.2
            ? [1, 0.72, 0.38] // amber
            : [1, 0.93, 0.82] // warm white
          : Math.random() < 0.15
            ? [1, 0.45, 0.2]
            : [1, 0.1, 0.16]; // red
        color.set(c, i * 3);
      }
      trails.setAttribute('aLane', new THREE.InstancedBufferAttribute(lane, 1));
      trails.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offset, 1));
      trails.setAttribute('aSpeed', new THREE.InstancedBufferAttribute(speed, 1));
      trails.setAttribute('aLen', new THREE.InstancedBufferAttribute(len, 1));
      trails.setAttribute('aDir', new THREE.InstancedBufferAttribute(dir, 1));
      trails.setAttribute('aColor', new THREE.InstancedBufferAttribute(color, 3));
      const trailMat = new THREE.ShaderMaterial({
        uniforms: { uTime: time },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          attribute float aLane, aOffset, aSpeed, aLen, aDir;
          attribute vec3 aColor;
          uniform float uTime;
          varying vec2 vUv;
          varying vec3 vColor;
          varying float vFade, vDir;
          void main() {
            float travel = mod(aOffset + uTime * aSpeed, ${RANGE.toFixed(1)});
            float zc = aDir > 0.0 ? ${ROAD_FAR.toFixed(1)} + travel : ${ROAD_NEAR.toFixed(1)} - travel;
            vec3 p = vec3(aLane + position.x * 0.7, 0.32, zc + position.z * aLen);
            vFade = smoothstep(${ROAD_FAR.toFixed(1)}, ${(ROAD_FAR + 70).toFixed(1)}, zc) * (1.0 - smoothstep(2.0, ${ROAD_NEAR.toFixed(1)}, zc));
            vUv = uv;
            vColor = aColor;
            vDir = aDir;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vUv;
          varying vec3 vColor;
          varying float vFade, vDir;
          void main() {
            float x = (vUv.x - 0.5) * 2.0;
            float across = exp(-x * x * 40.0) + 0.22 * exp(-x * x * 4.0);
            // The car is at the head of its trail: the near end for oncoming cars, the far end otherwise.
            float along = vDir > 0.0 ? 1.0 - vUv.y : vUv.y;
            float body = pow(along, 1.7) + 1.4 * smoothstep(0.93, 1.0, along);
            float a = across * body * vFade * 0.9;
            gl_FragColor = vec4(vColor, a);
          }`,
      });
      scene.add(new THREE.Mesh(trails, trailMat));

      // ---- skyline on the horizon with flickering windows ----
      const skyline = bangkok ? buildSkyline(THREE, { z: ROAD_FAR - 6, time, px: renderer.getPixelRatio() }) : null;
      if (skyline) scene.add(skyline.group);
      const towers = skyline ? 0 : small ? 46 : 130;
      const boxGeo = new THREE.BoxGeometry(1, 1, 1);
      boxGeo.translate(0, 0.5, 0);
      const boxMat = new THREE.MeshBasicMaterial({ color: 0x0b0a0f });
      const city = new THREE.InstancedMesh(boxGeo, boxMat, towers);
      const m = new THREE.Matrix4();
      let built = 0;
      const winPos: number[] = [];
      const winSeed: number[] = [];
      for (let i = 0; i < towers; i++) {
        const x = (i / towers - 0.5) * (small ? 300 : 520) + (Math.random() - 0.5) * 4;
        if (Math.abs(x) < 9) continue; // keep the road's vanishing point clear
        const h = 6 + Math.pow(Math.random(), 1.6) * (Math.abs(x) < 70 ? 34 : 22);
        const w = 4 + Math.random() * 7;
        const z = ROAD_FAR - 4 - Math.random() * 14;
        m.makeScale(w, h, 4).setPosition(x, 0, z);
        city.setMatrixAt(built++, m);
        for (let k = 0; k < Math.floor(h / 3); k++) {
          if (Math.random() < 0.45) continue;
          winPos.push(x + (Math.random() - 0.5) * w * 0.8, 1.5 + Math.random() * (h - 2), z + 2.05);
          winSeed.push(Math.random());
        }
      }
      city.count = built; // skipped towers would otherwise draw as a box at the origin
      city.instanceMatrix.needsUpdate = true;
      scene.add(city);
      const winGeo = new THREE.BufferGeometry();
      winGeo.setAttribute('position', new THREE.Float32BufferAttribute(winPos, 3));
      winGeo.setAttribute('aSeed', new THREE.Float32BufferAttribute(winSeed, 1));
      const winMat = new THREE.ShaderMaterial({
        uniforms: { uTime: time, uPx: { value: renderer.getPixelRatio() } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          attribute float aSeed;
          uniform float uTime, uPx;
          varying float vA;
          varying vec3 vC;
          void main() {
            vA = 0.35 + 0.65 * step(0.25, fract(sin(aSeed * 91.7 + floor(uTime * 0.4 + aSeed * 7.0)) * 43758.5));
            vC = mix(vec3(1.0, 0.78, 0.5), vec3(0.75, 0.85, 1.0), step(0.7, aSeed));
            gl_PointSize = 2.2 * uPx;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          varying float vA;
          varying vec3 vC;
          void main() { gl_FragColor = vec4(vC, vA * 0.55); }`,
      });
      scene.add(new THREE.Points(winGeo, winMat));

      // ---- size, parallax, loop ----
      const resize = () => {
        const w = host.clientWidth;
        const h = host.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };
      const ro = new ResizeObserver(resize);
      ro.observe(host);
      resize();

      const aim = { x: 0, y: 0 };
      const onPointer = (e: PointerEvent) => {
        aim.x = (e.clientX / innerWidth - 0.5) * 2;
        aim.y = (e.clientY / innerHeight - 0.5) * 2;
      };
      addEventListener('pointermove', onPointer, { passive: true });

      let raf = 0;
      let visible = true;
      let prev = performance.now();
      const frame = (now: number) => {
        const dt = Math.min(0.05, (now - prev) / 1000);
        prev = now;
        time.value += dt;
        camera.position.x += (camBase.x + aim.x * 1.1 - camera.position.x) * Math.min(1, dt * 2.5);
        camera.position.y += (camBase.y - aim.y * 0.35 - camera.position.y) * Math.min(1, dt * 2.5);
        camera.lookAt(look);
        renderer.render(scene, camera);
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
      io.observe(host);
      const onVis = () => (document.hidden ? stop() : start());
      document.addEventListener('visibilitychange', onVis);

      if (reduce) {
        time.value = 9.5; // one still frame
        renderer.render(scene, camera);
      } else {
        start();
      }
      host.classList.add('on');

      cleanup = () => {
        stop();
        io.disconnect();
        ro.disconnect();
        removeEventListener('pointermove', onPointer);
        document.removeEventListener('visibilitychange', onVis);
        [floorGeo, base, trails, boxGeo, winGeo].forEach((g) => g.dispose());
        [floorMat, trailMat, boxMat, winMat].forEach((mm) => mm.dispose());
        city.dispose();
        skyline?.dispose();
        renderer.dispose();
        renderer.domElement.remove();
        host.classList.remove('on');
      };
    })();

    return () => {
      disposed = true;
      cleanup();
    };
  }, [bangkok]);

  return <div ref={ref} className="hn-lights" aria-hidden="true" />;
}
