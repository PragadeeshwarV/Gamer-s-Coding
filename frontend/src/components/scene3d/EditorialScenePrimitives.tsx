import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ChevronDown, Cpu, Layers, ShieldCheck, Sparkles } from 'lucide-react';

/**
 * Money-in-Check inspired scroll-scrubbed editorial paragraph:
 * Words smoothly illuminate from muted vellum gray to crisp ink as the
 * paragraph scrolls through the reading focal zone, with optional inline
 * technical diagrams embedded directly inside the editorial prose.
 */
export interface InkSegment {
  text: string;
  glyph?: 'cpu' | 'bus' | 'lock';
}

export const ScrollInkParagraph: React.FC<{
  segments: InkSegment[];
  reducedMotion: boolean;
  className?: string;
}> = ({ segments, reducedMotion, className = '' }) => {
  const containerRef = useRef<HTMLParagraphElement | null>(null);
  const [revealFraction, setRevealFraction] = useState(reducedMotion ? 1 : 0.35);

  useEffect(() => {
    if (reducedMotion) {
      setRevealFraction(1);
      return;
    }
    const update = () => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      // Reveal starts cleanly as top enters bottom 85%, hits 100% around upper-third
      const raw = (vh * 0.85 - rect.top) / Math.max(220, rect.height + vh * 0.35);
      setRevealFraction(Math.max(0.18, Math.min(1, raw)));
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [reducedMotion]);

  const flattened: Array<{ word: string; glyph?: 'cpu' | 'bus' | 'lock' }> = [];
  segments.forEach((seg) => {
    const words = seg.text.trim().split(/\s+/);
    words.forEach((w, idx) => {
      flattened.push({ word: w, glyph: idx === words.length - 1 ? seg.glyph : undefined });
    });
  });

  const activeWordCount = Math.ceil(flattened.length * revealFraction);

  return (
    <p
      ref={containerRef}
      className={`font-display text-xl font-medium leading-[1.38] tracking-[-0.02em] sm:text-3xl lg:text-[2.35rem] ${className}`}
    >
      {flattened.map((item, idx) => {
        const lit = idx < activeWordCount;
        return (
          <React.Fragment key={idx}>
            <span
              className="transition-colors duration-200"
              style={{
                color: lit ? 'var(--ink-primary)' : 'rgba(148, 163, 184, 0.42)',
              }}
            >
              {item.word}
            </span>{' '}
            {item.glyph && (
              <span
                className="mx-1 inline-flex -translate-y-0.5 items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 align-middle shadow-2xs transition-opacity duration-200"
                style={{ opacity: lit ? 1 : 0.45 }}
                aria-hidden="true"
              >
                {item.glyph === 'cpu' && <Cpu className="h-4 w-4 text-[#0F7E5C] dark:text-[#32D583]" />}
                {item.glyph === 'bus' && <Layers className="h-4 w-4 text-[#0F7E5C] dark:text-[#32D583]" />}
                {item.glyph === 'lock' && <ShieldCheck className="h-4 w-4 text-[#0F7E5C] dark:text-[#32D583]" />}
              </span>
            )}
          </React.Fragment>
        );
      })}
    </p>
  );
};

/**
 * Alethia-inspired Halftone LED Dot-Matrix Wave Canvas:
 * Smooth emerald wave topography in dark hardware bands with zero DOM node overhead.
 */
export const DotMatrixWaveCanvas: React.FC<{
  reducedMotion: boolean;
  height?: number;
  className?: string;
}> = ({ reducedMotion, height = 132, className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let phase = 0;

    const renderFrame = () => {
      const width = canvas.clientWidth || 640;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const cols = Math.max(28, Math.floor(width / 14));
      const rows = 8;
      const xStep = width / cols;
      const yStep = height / (rows + 1);

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = (c + 0.5) * xStep;
          const baseWave =
            Math.sin(c * 0.24 + phase + r * 0.4) * 0.5 +
            Math.cos(c * 0.13 - phase * 0.7 + r * 0.6) * 0.5;
          const intensity = Math.max(0.12, Math.min(1, (baseWave + 1) * 0.5));
          const y = (r + 1) * yStep + baseWave * 5;
          const radius = 1.2 + intensity * 2.2;

          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          ctx.fillStyle =
            intensity > 0.72
              ? `rgba(200, 243, 130, ${0.4 + intensity * 0.55})`
              : `rgba(50, 213, 131, ${0.18 + intensity * 0.55})`;
          ctx.fill();
        }
      }
    };

    renderFrame();
    if (reducedMotion) return;

    const tick = () => {
      if (!document.hidden) {
        phase += 0.025;
        renderFrame();
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(raf);
    };
  }, [reducedMotion, height]);

  return (
    <canvas
      ref={canvasRef}
      style={{ height: `${height}px` }}
      className={`block w-full ${className}`}
      aria-hidden="true"
    />
  );
};

/**
 * Alethia-inspired Stepped Technical Accordion (`01` / `02` / `03`)
 */
export interface SteppedAccordionItem {
  code: string;
  title: string;
  summary: string;
  metric: string;
}

export const SteppedTechnicalAccordion: React.FC<{
  items: SteppedAccordionItem[];
}> = ({ items }) => {
  const [openIdx, setOpenIdx] = useState(0);
  return (
    <div className="divide-y divide-white/10 rounded-2xl border border-white/15 bg-black/55 backdrop-blur-md">
      {items.map((item, idx) => {
        const isOpen = idx === openIdx;
        return (
          <div key={item.code} className="px-4 py-3.5 sm:px-5">
            <button
              type="button"
              onClick={() => setOpenIdx(idx)}
              className="flex w-full items-center justify-between gap-3 text-left"
            >
              <div className="flex items-center gap-3">
                <span className="font-mono text-[11px] font-bold text-[#32D583]">{item.code}</span>
                <span className="font-mono text-xs font-bold uppercase tracking-[0.12em] text-white sm:text-sm">
                  {item.title}
                </span>
              </div>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-white/60 transition-transform duration-200 ${
                  isOpen ? 'rotate-180 text-[#C8F382]' : ''
                }`}
              />
            </button>
            {isOpen && (
              <div className="mt-2.5 pl-7 text-xs leading-relaxed text-slate-300 sm:text-sm">
                <p>{item.summary}</p>
                <div className="mt-2 inline-flex items-center gap-2 rounded-lg border border-[#32D583]/30 bg-[#32D583]/10 px-2.5 py-1 font-mono text-[10px] font-bold text-[#C8F382]">
                  {item.metric}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

/**
 * HOLM + Alethia Real-Time WebGL 3D Processor & Architecture Diorama:
 * Features metallic chrome bevels, layered PCB/silicon stack, suspended orbital nodes,
 * pointer depth parallax, scroll zoom progression, and clean fallback if WebGL is unavailable.
 */
export const StudioHardwareHero3D: React.FC<{
  reducedMotion: boolean;
  onInspectMuseum?: () => void;
}> = ({ reducedMotion, onInspectMuseum }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [webglReady, setWebglReady] = useState(true);
  const [hoveredLayer, setHoveredLayer] = useState<'core' | 'memory' | 'bus'>('core');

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
    const w = host.clientWidth || 540;
    const h = host.clientHeight || 360;
    const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 100);
    camera.position.set(0, 1.4, 5.4);
    camera.lookAt(0, 0.1, 0);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    // Studio key + emerald rim + chrome fill lighting (matching HOLM + Alethia)
    scene.add(new THREE.AmbientLight(0xdbeafe, 0.65));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.75);
    keyLight.position.set(4, 6, 5);
    scene.add(keyLight);

    const emeraldRim = new THREE.PointLight(0x32d583, 4.2, 14);
    emeraldRim.position.set(-3.2, 2.2, -1.5);
    scene.add(emeraldRim);

    const warmFill = new THREE.PointLight(0xc8f382, 2.0, 10);
    warmFill.position.set(2.5, -1.2, 3.0);
    scene.add(warmFill);

    // Architectural studio wireframe grid horizon plane
    const grid = new THREE.GridHelper(14, 24, 0x32d583, 0x1e293b);
    grid.position.y = -1.25;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.35;
    scene.add(grid);

    const assembly = new THREE.Group();
    scene.add(assembly);

    // Layer 1: Obsidian Heatspreader Base
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.78,
      roughness: 0.28,
    });
    const basePlate = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.22, 2.5), baseMat);
    basePlate.position.y = -0.38;
    assembly.add(basePlate);

    // Layer 2: Chrome Silicon Carrier (HOLM reflective sheen)
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xcfd6e2,
      metalness: 0.92,
      roughness: 0.14,
    });
    const carrier = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.16, 1.78), chromeMat);
    carrier.position.y = -0.05;
    assembly.add(carrier);

    // Layer 3: Translucent Jade-Glass ALU/Core Prism
    const prismMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f7e5c,
      emissive: 0x064e3b,
      emissiveIntensity: 0.45,
      metalness: 0.15,
      roughness: 0.12,
      transmission: 0.42,
      transparent: true,
      opacity: 0.9,
    });
    const corePrism = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.34, 0.95), prismMat);
    corePrism.position.y = 0.32;
    assembly.add(corePrism);

    // Core Wireframe Cage
    const cageEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.06, 0.42, 1.06));
    const cage = new THREE.LineSegments(
      cageEdges,
      new THREE.LineBasicMaterial({ color: 0xc8f382, transparent: true, opacity: 0.8 })
    );
    cage.position.y = 0.32;
    assembly.add(cage);

    // Orbiting telemetry cache nodes (Alethia suspended rock fragments feel)
    const satGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    const satMat = new THREE.MeshStandardMaterial({ color: 0x32d583, metalness: 0.6, roughness: 0.25 });
    const satellites: Array<{ mesh: THREE.Mesh; radius: number; speed: number; offset: number; yBase: number }> = [];
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(satGeo, i % 2 === 0 ? satMat : chromeMat);
      assembly.add(m);
      satellites.push({
        mesh: m,
        radius: 1.55 + (i % 3) * 0.28,
        speed: 0.35 + (i % 4) * 0.1,
        offset: (i * Math.PI * 2) / 8,
        yBase: ((i % 3) - 1) * 0.32,
      });
    }

    let pointerX = 0;
    let pointerY = 0;
    const onPointerMove = (ev: PointerEvent) => {
      const rect = host.getBoundingClientRect();
      pointerX = ((ev.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      pointerY = ((ev.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
    };
    host.addEventListener('pointermove', onPointerMove, { passive: true });

    const onResize = () => {
      const nw = host.clientWidth || 540;
      const nh = host.clientHeight || 360;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer?.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);

    let raf = 0;
    let t = 0;
    const renderScene = () => {
      if (!renderer) return;
      assembly.rotation.y += reducedMotion ? 0 : 0.0045;
      assembly.rotation.y += (pointerX * 0.45 - (assembly.rotation.y % (Math.PI * 2))) * 0.02;
      assembly.rotation.x += (pointerY * 0.18 - assembly.rotation.x) * 0.05;
      corePrism.position.y = 0.32 + (reducedMotion ? 0 : Math.sin(t * 1.4) * 0.06);
      cage.position.y = corePrism.position.y;

      satellites.forEach((s) => {
        const angle = s.offset + (reducedMotion ? 0 : t * s.speed);
        s.mesh.position.set(
          Math.cos(angle) * s.radius,
          s.yBase + (reducedMotion ? 0 : Math.sin(t * 1.8 + s.offset) * 0.08),
          Math.sin(angle) * s.radius
        );
        s.mesh.rotation.x = angle;
        s.mesh.rotation.y = angle * 0.6;
      });

      renderer.render(scene, camera);
    };

    renderScene();
    if (!reducedMotion) {
      const loop = () => {
        if (!document.hidden) {
          t += 0.016;
          renderScene();
        }
        raf = window.requestAnimationFrame(loop);
      };
      raf = window.requestAnimationFrame(loop);
    }

    return () => {
      window.cancelAnimationFrame(raf);
      host.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      renderer?.dispose();
    };
  }, [reducedMotion]);

  return (
    <div className="relative overflow-hidden rounded-3xl border border-white/15 bg-[#090F0D] shadow-2xl">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5 text-[11px] font-mono text-slate-300">
        <span className="inline-flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[#32D583]" />
          ARCHITECTURE TELEMETRY · 3D VIEWPORT
        </span>
        <span className="text-[#C8F382]">{hoveredLayer.toUpperCase()} LAYER ACTIVE</span>
      </div>

      {webglReady ? (
        <div ref={hostRef} className="h-[290px] w-full sm:h-[360px]" />
      ) : (
        <div className="flex h-[290px] flex-col items-center justify-center gap-3 p-6 text-center text-slate-300 sm:h-[360px]">
          <Cpu className="h-10 w-10 text-[#32D583]" />
          <div className="text-sm font-bold text-white">Interactive Hardware Topology (2D Fallback)</div>
          <p className="max-w-xs text-xs text-slate-400">
            WebGL hardware acceleration is unavailable in this viewport; schematic inspection remains ready.
          </p>
        </div>
      )}

      {/* Telemetry Overlay Pills inspired by Alethia */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-black/50 px-4 py-3 text-xs">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'core', label: '01 Execution Core' },
              { id: 'memory', label: '02 Memory & Cache' },
              { id: 'bus', label: '03 Bus & Storage' },
            ] as const
          ).map((layer) => (
            <button
              key={layer.id}
              type="button"
              onClick={() => setHoveredLayer(layer.id)}
              className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-bold transition-colors ${
                hoveredLayer === layer.id
                  ? 'bg-[#C8F382] text-[#090F0D]'
                  : 'bg-white/10 text-slate-200 hover:bg-white/15'
              }`}
            >
              {layer.label}
            </button>
          ))}
        </div>
        {onInspectMuseum && (
          <button
            type="button"
            onClick={onInspectMuseum}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#32D583]/40 bg-[#32D583]/15 px-3 py-1 font-mono text-[11px] font-bold text-[#C8F382] hover:bg-[#32D583]/25"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Explore 17 Exhibits
          </button>
        )}
      </div>
    </div>
  );
};
