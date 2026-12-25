import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

export interface ArchitectureStageItem {
  code: string;
  title: string;
  summary: string;
  metric: string;
}

interface Props {
  items: ArchitectureStageItem[];
  reducedMotion: boolean;
}

function makeCarrierPcbTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1E1F25';
    ctx.fillRect(0, 0, 512, 384);

    // Subtle matte solder-mask micro-grid
    ctx.strokeStyle = 'rgba(255,255,255,0.035)';
    ctx.lineWidth = 1;
    for (let x = 0; x < 512; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 384);
      ctx.stroke();
    }
    for (let y = 0; y < 384; y += 24) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }

    // Fine copper/raspberry signal trace buses radiating from center die
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const y = 76 + i * 32;
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(220,65,95,0.55)' : 'rgba(194,162,102,0.38)';
      ctx.beginPath();
      ctx.moveTo(46, y);
      ctx.lineTo(155, y);
      ctx.lineTo(190, 192 + (i - 3.5) * 14);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(466, y);
      ctx.lineTo(356, y);
      ctx.lineTo(322, 192 + (i - 3.5) * 14);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * SystemArchitectureShowcase:
 * Editorial typographic list coupled with a tactile, grab/flick physics 3D
 * processor & execution bus assembly seamless against the charcoal surface:
 * - Page scroll velocity gently drives rotational cruise momentum
 * - Direct pointer grab/hold/flick applies smooth tangential inertia & pitch damping
 * - Selecting 01 / 02 / 03 focuses Sandbox Core, Vector Memory Matrix, or Live I/O Bridge
 * - Automatically pauses rendering outside viewport via IntersectionObserver
 */
export const SystemArchitectureShowcase: React.FC<Props> = ({ items, reducedMotion }) => {
  const [activeIdx, setActiveIdx] = useState(0);
  const [isGrabbing, setIsGrabbing] = useState(false);
  const [webglReady, setWebglReady] = useState(true);
  const [inView, setInView] = useState(true);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const activeIdxRef = useRef(0);
  activeIdxRef.current = activeIdx;

  const physRef = useRef({
    yaw: 0.42,
    pitch: 0.3,
    velYaw: 0.0024,
    velPitch: 0,
    dragging: false,
    lastX: 0,
    lastY: 0,
    lastMoveAt: 0,
  });

  useEffect(() => {
    const zoneTargets = [0.42, -0.58, 1.32];
    const target = zoneTargets[activeIdx % zoneTargets.length];
    physRef.current.velYaw += (target - physRef.current.yaw) * 0.055;
  }, [activeIdx]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => setInView(entries.some((e) => e.isIntersecting)),
      { rootMargin: '140px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (reducedMotion || typeof window === 'undefined') return;
    let lastScrollY = window.scrollY;
    const onScroll = () => {
      const nextY = window.scrollY;
      const dy = nextY - lastScrollY;
      lastScrollY = nextY;
      if (!physRef.current.dragging) {
        physRef.current.velYaw += THREE.MathUtils.clamp(dy * 0.00045, -0.05, 0.05);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [reducedMotion]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglReady(false);
      return;
    }

    const scene = new THREE.Scene();
    const w = host.clientWidth || 540;
    const h = host.clientHeight || 340;
    const camera = new THREE.PerspectiveCamera(33, w / h, 0.1, 40);
    camera.position.set(0, 1.62, 4.35);
    camera.lookAt(0, 0.04, 0);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(w, h);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xfcfbf7, 0x222127, 1.2));
    const softKey = new THREE.DirectionalLight(0xfff8ee, 2.35);
    softKey.position.set(2.5, 5.4, 3.6);
    softKey.castShadow = true;
    scene.add(softKey);

    const rimLight = new THREE.DirectionalLight(0xd9e2f0, 1.05);
    rimLight.position.set(-3.4, 2.8, -2.6);
    scene.add(rimLight);

    // Multi-tier grounded precision turntable platter (no floating void)
    const lowerPlinth = new THREE.Mesh(
      new THREE.CylinderGeometry(1.78, 1.86, 0.06, 56),
      new THREE.MeshStandardMaterial({ color: 0x1e1d22, roughness: 0.82, metalness: 0.22 })
    );
    lowerPlinth.position.y = -0.62;
    lowerPlinth.receiveShadow = true;

    const rimBevel = new THREE.Mesh(
      new THREE.TorusGeometry(1.76, 0.014, 12, 64),
      new THREE.MeshStandardMaterial({ color: 0x45454e, roughness: 0.35, metalness: 0.78 })
    );
    rimBevel.rotation.x = Math.PI / 2;
    rimBevel.position.y = -0.59;
    scene.add(lowerPlinth, rimBevel);

    const assembly = new THREE.Group();
    scene.add(assembly);

    const pcbTex = makeCarrierPcbTexture();
    const obsidianMat = new THREE.MeshStandardMaterial({ color: 0x22232a, roughness: 0.44, metalness: 0.56 });
    const pcbTopMat = new THREE.MeshStandardMaterial({ map: pcbTex, roughness: 0.5, metalness: 0.35 });
    const slateMat = new THREE.MeshStandardMaterial({ color: 0x2f313a, roughness: 0.5, metalness: 0.45 });
    const brushedAluMat = new THREE.MeshStandardMaterial({ color: 0xd6d6de, roughness: 0.22, metalness: 0.9 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xc5a468, roughness: 0.28, metalness: 0.86 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc415f, roughness: 0.36, metalness: 0.18 });
    const dimRedMat = new THREE.MeshStandardMaterial({ color: 0x5c2734, roughness: 0.5, metalness: 0.2 });

    // Carrier PCB slab with chamfered brass standoffs resting on turntable
    const pcbMaterials = [obsidianMat, obsidianMat, pcbTopMat, obsidianMat, obsidianMat, obsidianMat];
    const substrate = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.09, 1.72), pcbMaterials);
    substrate.position.y = -0.22;
    substrate.castShadow = true;
    assembly.add(substrate);

    [
      [-1.06, -0.75],
      [1.06, -0.75],
      [-1.06, 0.75],
      [1.06, 0.75],
    ].forEach(([px, pz]) => {
      const standoff = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.38, 16), obsidianMat);
      standoff.position.set(px, -0.4, pz);
      const hexCap = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.035, 6), brassMat);
      hexCap.position.set(px, -0.16, pz);
      assembly.add(standoff, hexCap);
    });

    // Zone 01 (Center): Machined Aluminum Socket Frame, Copper Core Shim, Optical Glass Lens
    const socketCollar = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.1, 1.16), slateMat);
    socketCollar.position.set(0, -0.125, 0);
    const dieHeatsink = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.12, 0.86), brushedAluMat);
    dieHeatsink.position.set(0, -0.02, 0);
    dieHeatsink.castShadow = true;

    const dieFrameGlass = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.08, 0.56),
      new THREE.MeshPhysicalMaterial({
        color: 0x26262c,
        roughness: 0.1,
        metalness: 0.08,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
      })
    );
    dieFrameGlass.position.set(0, 0.08, 0);
    const zone01Beacon = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.022, 0.08), redMat);
    zone01Beacon.position.set(0, 0.125, 0);
    assembly.add(socketCollar, dieHeatsink, dieFrameGlass, zone01Beacon);

    // Cylindrical solid-state power capacitors & chokes
    [-0.45, -0.15, 0.15, 0.45].forEach((cz) => {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.16, 18), brushedAluMat);
      cap.position.set(-0.68, -0.1, cz);
      const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.015, 18), redMat);
      capTop.position.set(-0.68, -0.015, cz);
      assembly.add(cap, capTop);
    });

    // Machined cooling fin deck
    for (let i = -4; i <= 4; i++) {
      if (Math.abs(i) <= 1) continue;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.2, 1.18), brushedAluMat);
      fin.position.set(i * 0.18, -0.04, 0);
      fin.castShadow = true;
      assembly.add(fin);
    }

    // Zone 02 (Left Vector Cache Matrix): Twin DIMM-style blades & gold contact edge
    [-0.98, -0.84].forEach((bx, idx) => {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.28, 0.96), idx === 0 ? slateMat : obsidianMat);
      blade.position.set(bx, -0.03, -0.04);
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.025, 0.94), brushedAluMat);
      crest.position.set(bx, 0.12, -0.04);
      assembly.add(blade, crest);
    });
    const zone02Bus = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, 0.88), dimRedMat);
    zone02Bus.position.set(-0.76, -0.05, -0.04);
    assembly.add(zone02Bus);
    for (let p = -3; p <= 3; p++) {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.016, 0.08), brassMat);
      pad.position.set(-0.88, -0.17, p * 0.16);
      assembly.add(pad);
    }

    // Zone 03 (Right Live I/O Bridge): Brushed Rear I/O Shield + Port Collars
    const ioShield = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 1.02), obsidianMat);
    ioShield.position.set(0.95, -0.05, 0.04);
    const ioFacePlate = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.24, 0.98), brushedAluMat);
    ioFacePlate.position.set(1.07, -0.05, 0.04);
    const zone03Rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.88), dimRedMat);
    zone03Rail.position.set(0.8, -0.05, 0.04);
    assembly.add(ioShield, ioFacePlate, zone03Rail);
    [-0.28, 0, 0.28].forEach((pz) => {
      const portBezel = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.09, 0.17), slateMat);
      portBezel.position.set(1.09, -0.05, pz + 0.04);
      const portPin = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.03, 0.1), brassMat);
      portPin.position.set(1.105, -0.05, pz + 0.04);
      assembly.add(portBezel, portPin);
    });

    const onResize = () => {
      const nw = host.clientWidth || 540;
      const nh = host.clientHeight || 340;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer?.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);

    let raf = 0;
    const renderLoop = () => {
      if (!renderer) return;
      const st = physRef.current;
      const active = activeIdxRef.current;

      zone01Beacon.material = active === 0 ? redMat : dimRedMat;
      zone02Bus.material = active === 1 ? redMat : dimRedMat;
      zone03Rail.material = active === 2 ? redMat : dimRedMat;

      if (!st.dragging && !reducedMotion) {
        st.yaw += st.velYaw;
        st.pitch += st.velPitch;
        st.velYaw *= 0.945;
        st.velPitch *= 0.9;
        if (Math.abs(st.velYaw) < 0.0014) {
          st.velYaw += 0.00018;
        }
        st.pitch += (0.3 - st.pitch) * 0.035;
      }

      st.pitch = THREE.MathUtils.clamp(st.pitch, -0.32, 0.72);
      assembly.rotation.y = st.yaw;
      assembly.rotation.x = st.pitch;

      if (inView || st.dragging) {
        renderer.render(scene, camera);
      }
      if (!reducedMotion) {
        raf = window.requestAnimationFrame(renderLoop);
      } else {
        renderer.render(scene, camera);
      }
    };

    raf = window.requestAnimationFrame(renderLoop);

    return () => {
      window.removeEventListener('resize', onResize);
      window.cancelAnimationFrame(raf);
      pcbTex.dispose();
      renderer?.dispose();
    };
  }, [reducedMotion, inView]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    physRef.current.dragging = true;
    physRef.current.lastX = e.clientX;
    physRef.current.lastY = e.clientY;
    physRef.current.lastMoveAt = performance.now();
    physRef.current.velYaw = 0;
    physRef.current.velPitch = 0;
    setIsGrabbing(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!physRef.current.dragging) return;
    const now = performance.now();
    const dt = Math.max(8, now - physRef.current.lastMoveAt);
    const dx = e.clientX - physRef.current.lastX;
    const dy = e.clientY - physRef.current.lastY;
    physRef.current.yaw += dx * 0.011;
    physRef.current.pitch = THREE.MathUtils.clamp(physRef.current.pitch + dy * 0.008, -0.32, 0.72);
    physRef.current.velYaw = THREE.MathUtils.clamp((dx / dt) * 0.16, -0.18, 0.18);
    physRef.current.velPitch = THREE.MathUtils.clamp((dy / dt) * 0.08, -0.06, 0.06);
    physRef.current.lastX = e.clientX;
    physRef.current.lastY = e.clientY;
    physRef.current.lastMoveAt = now;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!physRef.current.dragging) return;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    physRef.current.dragging = false;
    setIsGrabbing(false);
  };

  return (
    <div ref={containerRef} className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
      {/* Editorial Progressive Architecture Sequence (01 / 02 / 03 — zero generic boxes) */}
      <div className="divide-y divide-white/10 border-y border-white/10 lg:col-span-6">
        {items.map((item, idx) => {
          const active = idx === activeIdx;
          return (
            <button
              key={item.code}
              type="button"
              data-testid={`arch-stage-${item.code}`}
              onMouseEnter={() => setActiveIdx(idx)}
              onFocus={() => setActiveIdx(idx)}
              onClick={() => setActiveIdx(idx)}
              className={`block w-full py-4 text-left transition-opacity duration-200 ${
                active ? 'opacity-100' : 'opacity-45 hover:opacity-80'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-baseline gap-3">
                  <span className="font-mono text-xs font-extrabold text-[#DC415F]">{item.code}</span>
                  <span className="font-mono text-xs font-bold uppercase tracking-[0.12em] text-white sm:text-sm">
                    {item.title}
                  </span>
                </div>
                <span className="font-mono text-[10px] font-bold text-zinc-400">
                  {active ? 'FOCUSED' : 'SELECT'}
                </span>
              </div>
              {active && (
                <div className="mt-2.5 space-y-2 pl-7">
                  <p className="text-xs leading-relaxed text-zinc-300 sm:text-sm">{item.summary}</p>
                  <div className="font-mono text-[10px] font-bold tracking-[0.12em] text-[#F5B0BE]">
                    {item.metric}
                  </div>
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Borderless Seamless Tactile 3D Stage (matches reference studio depth, zero card box edge) */}
      <div className="space-y-2 lg:col-span-6">
        <div
          data-testid="arch-hardware-stage"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`relative select-none ${
            isGrabbing ? 'cursor-grabbing' : 'cursor-grab'
          } touch-none`}
        >
          {webglReady ? (
            <div ref={hostRef} className="h-[260px] w-full sm:h-[315px]" />
          ) : (
            <div className="flex h-[260px] items-center justify-center p-6 text-center font-mono text-xs text-zinc-400 sm:h-[315px]">
              {items[activeIdx]?.code} · {items[activeIdx]?.title}
            </div>
          )}

          <div className="pointer-events-none absolute left-1 top-1 flex items-center gap-2 font-mono text-[10px] text-zinc-400">
            <span className="h-1.5 w-1.5 rounded-full bg-[#DC415F]" />
            <span>
              ZONE {items[activeIdx]?.code} · {items[activeIdx]?.title.toUpperCase()}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5 font-mono text-[10px] tracking-[0.08em] text-zinc-400">
          <span>SCROLL TO CRUISE · GRAB MODULE: HOLD, FLICK, ROTATE</span>
          <span className="font-bold text-[#F5B0BE]">{items[activeIdx]?.code} / 03</span>
        </div>
      </div>
    </div>
  );
};
