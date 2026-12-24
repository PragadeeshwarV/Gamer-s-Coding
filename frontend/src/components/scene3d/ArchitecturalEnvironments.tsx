import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { FastForward, Mic } from 'lucide-react';

/**
 * AuthThresholdScene (HOLM + Alethia Inspired):
 * Brushed dark chrome studio plane with planar grid reflection, faceted optical glass prism,
 * orbital key-light sweep, and calm camera pullback — settling cleanly behind the Sign-In /
 * Registration surface. Immediately usable, skippable, and reduced-motion aware.
 */
export const AuthThresholdScene: React.FC<{
  reducedMotion: boolean;
  skipped: boolean;
  onSkip: () => void;
}> = ({ reducedMotion, skipped, onSkip }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [webglReady, setWebglReady] = useState(true);
  const [settled, setSettled] = useState(reducedMotion || skipped);

  useEffect(() => {
    if (reducedMotion || skipped) {
      setSettled(true);
    }
  }, [reducedMotion, skipped]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      setWebglReady(false);
      return;
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x080c0f);
    scene.fog = new THREE.FogExp2(0x080c0f, 0.055);

    const w = host.clientWidth || 1280;
    const h = host.clientHeight || 800;
    const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 80);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = roomTex;

    const keyLight = new THREE.DirectionalLight(0xf8fafc, 1.65);
    keyLight.position.set(4, 7, 5);
    keyLight.castShadow = true;
    scene.add(keyLight);

    const rimEmerald = new THREE.PointLight(0xdc415f, 5.2, 20);
    rimEmerald.position.set(-4.5, 2.4, -3.5);
    scene.add(rimEmerald);

    const warmLime = new THREE.PointLight(0xf5b0be, 2.2, 16);
    warmLime.position.set(2.8, 1.2, -5.0);
    scene.add(warmLime);

    // Reflective slate-chrome horizon floor + precision grid lines
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(42, 42),
      new THREE.MeshStandardMaterial({
        color: 0x0c1216,
        metalness: 0.78,
        roughness: 0.22,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.65;
    floor.receiveShadow = true;
    scene.add(floor);

    const floorGrid = new THREE.GridHelper(34, 42, 0x264839, 0x162027);
    floorGrid.position.y = -1.64;
    (floorGrid.material as THREE.Material).transparent = true;
    (floorGrid.material as THREE.Material).opacity = 0.34;
    scene.add(floorGrid);

    // Brushed metallic monolith composition anchored on the left focal third
    const rig = new THREE.Group();
    rig.position.set(-2.25, -0.35, -3.6);
    scene.add(rig);

    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.94,
      roughness: 0.14,
    });
    const obsidianMat = new THREE.MeshStandardMaterial({
      color: 0x131b22,
      metalness: 0.82,
      roughness: 0.26,
    });

    const baseSlab = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.2, 2.8), obsidianMat);
    baseSlab.position.y = -1.18;
    baseSlab.receiveShadow = true;
    rig.add(baseSlab);

    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.045, 24, 96), chromeMat);
    innerRing.rotation.x = Math.PI / 2;
    innerRing.position.y = -0.82;
    rig.add(innerRing);

    const facetCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.86, 0),
      new THREE.MeshPhysicalMaterial({
        color: 0xdc415f,
        metalness: 0.18,
        roughness: 0.1,
        transmission: 0.58,
        thickness: 0.9,
        transparent: true,
        opacity: 0.94,
      })
    );
    facetCore.position.y = 0.15;
    facetCore.castShadow = true;
    rig.add(facetCore);

    const facetWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.OctahedronGeometry(1.04, 0)),
      new THREE.LineBasicMaterial({ color: 0xf5b0be, transparent: true, opacity: 0.65 })
    );
    facetWire.position.y = 0.15;
    rig.add(facetWire);

    // Horizon hairline telemetry bars
    const railGroup = new THREE.Group();
    railGroup.position.set(-2.25, -1.62, -3.6);
    scene.add(railGroup);
    [-1.4, 0, 1.4].forEach((offsetX, idx) => {
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, 0.04, 6.5 + idx * 1.2),
        new THREE.MeshBasicMaterial({ color: idx === 1 ? 0xdc415f : 0x334155, transparent: true, opacity: 0.45 })
      );
      bar.position.set(offsetX, 0, -2.5);
      railGroup.add(bar);
    });

    const startTime = performance.now();
    const glideMs = 2400;
    const easeOutExpo = (x: number) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));

    const onResize = () => {
      const nw = host.clientWidth || 1280;
      const nh = host.clientHeight || 800;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer?.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);

    let raf = 0;
    const renderLoop = (now: number) => {
      if (!renderer) return;
      const forceEnd = reducedMotion || skipped;
      const progress = forceEnd ? 1 : Math.min(1, (now - startTime) / glideMs);
      const e = easeOutExpo(progress);

      // Smooth dolly pull-back + subtle arc so Sign-In sheet feels integrated in the room
      camera.position.set(
        THREE.MathUtils.lerp(-1.95, -0.35, e),
        THREE.MathUtils.lerp(0.65, 0.48, e),
        THREE.MathUtils.lerp(-1.3, 1.8, e)
      );
      camera.lookAt(THREE.MathUtils.lerp(-2.25, -1.1, e), -0.15, -3.8);

      if (!reducedMotion) {
        const t = now * 0.0004;
        facetCore.rotation.y = t;
        facetWire.rotation.y = -t * 0.65;
        keyLight.position.x = Math.sin(t * 0.9) * 5.2;
      }

      if (progress >= 1 && !settled) {
        setSettled(true);
      }
      renderer.render(scene, camera);

      if (!reducedMotion) {
        raf = window.requestAnimationFrame(renderLoop);
      }
    };

    if (reducedMotion) {
      renderLoop(startTime + glideMs);
    } else {
      raf = window.requestAnimationFrame(renderLoop);
    }

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      roomTex.dispose();
      pmrem.dispose();
      renderer?.dispose();
    };
  }, [reducedMotion, skipped, settled]);

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#080C0F]">
      {webglReady ? (
        <div ref={hostRef} className="h-full w-full" />
      ) : (
        <div className="h-full w-full bg-[radial-gradient(ellipse_at_25%_30%,#102a1d_0%,#080c0f_72%)]" />
      )}
      <div className="absolute inset-0 bg-gradient-to-r from-[#080C0F]/30 via-[#080C0F]/55 to-[#080C0F]/88" />
      {!settled && !reducedMotion && (
        <button
          type="button"
          onClick={onSkip}
          className="pointer-events-auto absolute bottom-5 right-5 z-20 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/70 px-3.5 py-1.5 font-mono text-[11px] font-bold text-white backdrop-blur-md hover:border-[#DC415F] hover:text-[#DC415F]"
        >
          <FastForward className="h-3.5 w-3.5" />
          Skip Motion
        </button>
      )}
    </div>
  );
};

/**
 * StudioFocusScene (No literal doors — HOLM lens pull-back + Alethia acoustic wave calibration):
 * Used once when entering Interview Studio so the transition feels like focusing a physical
 * acoustic camera/console rig inside a calibrated practice room. Skippable anytime.
 */
export const StudioFocusScene: React.FC<{
  reducedMotion: boolean;
  onComplete: () => void;
}> = ({ reducedMotion, onComplete }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const completedRef = useRef(false);

  useEffect(() => {
    if (reducedMotion) {
      onComplete();
      return;
    }
    const host = hostRef.current;
    if (!host) {
      onComplete();
      return;
    }

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch {
      const t = window.setTimeout(onComplete, 350);
      return () => window.clearTimeout(t);
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x090d10);
    scene.fog = new THREE.FogExp2(0x090d10, 0.06);

    const w = host.clientWidth || 1000;
    const h = host.clientHeight || 380;
    const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 60);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = roomTex;

    const topLight = new THREE.DirectionalLight(0xf8fafc, 1.5);
    topLight.position.set(3, 6, 4);
    scene.add(topLight);

    const accentSpot = new THREE.PointLight(0xdc415f, 4.5, 18);
    accentSpot.position.set(-2.5, 2.2, -1.5);
    scene.add(accentSpot);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 26),
      new THREE.MeshStandardMaterial({ color: 0x0d1317, metalness: 0.76, roughness: 0.24 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.25;
    scene.add(floor);

    // Concentric optical aperture blades / anodized rings + glass studio monitor console
    const irisGroup = new THREE.Group();
    scene.add(irisGroup);

    const metalMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.92, roughness: 0.16 });
    const slateMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.28 });

    const outerHalo = new THREE.Mesh(new THREE.TorusGeometry(1.58, 0.055, 24, 96), slateMat);
    const innerHalo = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.032, 24, 96), metalMat);
    const lensDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.92, 0.92, 0.08, 48),
      new THREE.MeshPhysicalMaterial({
        color: 0x0f172a,
        metalness: 0.2,
        roughness: 0.08,
        transmission: 0.65,
        thickness: 0.6,
        transparent: true,
        opacity: 0.85,
      })
    );
    lensDisc.rotation.x = Math.PI / 2;
    const signalCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.36, 0),
      new THREE.MeshStandardMaterial({
        color: 0xdc415f,
        emissive: 0xdc415f,
        emissiveIntensity: 0.5,
        metalness: 0.55,
        roughness: 0.16,
      })
    );
    const signalWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.46, 0)),
      new THREE.LineBasicMaterial({ color: 0xf5b0be, transparent: true, opacity: 0.75 })
    );
    irisGroup.add(outerHalo, innerHalo, lensDisc, signalCore, signalWire);

    // Acoustic wave bar array under console
    const waveBars: THREE.Mesh[] = [];
    for (let i = -10; i <= 10; i++) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.35, 0.08),
        new THREE.MeshStandardMaterial({ color: Math.abs(i) < 4 ? 0xf5b0be : 0xdc415f, metalness: 0.4, roughness: 0.3 })
      );
      m.position.set(i * 0.22, -0.95, 0);
      scene.add(m);
      waveBars.push(m);
    }

    const start = performance.now();
    const durationMs = 1750;
    const easeOutExpo = (x: number) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));

    const onResize = () => {
      const nw = host.clientWidth || 1000;
      const nh = host.clientHeight || 380;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer?.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);

    let raf = 0;
    const tick = (now: number) => {
      if (!renderer) return;
      const rawT = Math.min(1, (now - start) / durationMs);
      const e = easeOutExpo(rawT);

      // Smooth focus pull-back from macro lens plane to wide calibrated console view
      camera.position.set(THREE.MathUtils.lerp(0.55, 0, e), THREE.MathUtils.lerp(0.25, 0.35, e), THREE.MathUtils.lerp(1.9, 4.9, e));
      camera.lookAt(0, -0.1, 0);

      outerHalo.rotation.y = (1 - e) * 0.85;
      innerHalo.rotation.x = e * 0.45;
      signalCore.rotation.y = now * 0.0012;
      signalWire.rotation.y = -now * 0.0008;

      waveBars.forEach((b, idx) => {
        const h = 0.2 + Math.abs(Math.sin(now * 0.005 + idx * 0.45)) * 0.55 * e;
        b.scale.y = h;
      });

      renderer.render(scene, camera);
      if (rawT < 1) {
        raf = window.requestAnimationFrame(tick);
      } else if (!completedRef.current) {
        completedRef.current = true;
        window.setTimeout(onComplete, 200);
      }
    };
    raf = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      roomTex.dispose();
      pmrem.dispose();
      renderer?.dispose();
    };
  }, [reducedMotion, onComplete]);

  return (
    <div className="relative overflow-hidden rounded-3xl border border-white/15 bg-[#16161B] shadow-2xl">
      <div ref={hostRef} className="h-[300px] w-full sm:h-[380px]" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/85 via-black/45 to-transparent px-5 py-4">
        <div className="flex items-center gap-3 text-white">
          <div className="flex h-8 w-8 items-center justify-center rounded-full border border-[#DC415F]/50 bg-[#DC415F]/30">
            <Mic className="h-4 w-4 text-[#DC415F]" />
          </div>
          <div>
            <div className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#DC415F]">
              PRACTICE STUDIO · OPTICS &amp; ACOUSTIC CALIBRATION
            </div>
            <div className="text-xs font-medium text-slate-200">
              Locking studio viewport and panel configuration
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onComplete}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/70 px-3.5 py-1.5 font-mono text-[11px] font-bold text-white hover:border-[#DC415F] hover:text-[#DC415F]"
        >
          <FastForward className="h-3.5 w-3.5" />
          Enter Studio
        </button>
      </div>
    </div>
  );
};
