import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import * as THREE from 'three';
import { Box, Layers } from 'lucide-react';
import type { StackFrameSnapshot } from '@shared/types';

interface Props {
  stack: StackFrameSnapshot[];
  reducedMotion?: boolean;
}

const EASE_CALM = [0.22, 1, 0.36, 1] as const;

const ThreeStackView: React.FC<{ stack: StackFrameSnapshot[]; reducedMotion?: boolean }> = ({
  stack,
  reducedMotion = false,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    setWebglUnavailable(false);

    const width = Math.max(240, container.clientWidth || 360);
    const height = 220;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#16161B');

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(3.4, 2.3 + stack.length * 0.35, 5.4);
    camera.lookAt(0, stack.length * 0.3, 0);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      setWebglUnavailable(true);
      return;
    }
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const ambient = new THREE.AmbientLight(0xdbeafe, 0.7);
    scene.add(ambient);
    const dir = new THREE.DirectionalLight(0xffffff, 1.3);
    dir.position.set(4, 8, 5);
    scene.add(dir);
    const rim = new THREE.PointLight(0xdc415f, 2.6, 14);
    rim.position.set(-3, 2, -2);
    scene.add(rim);

    const grid = new THREE.GridHelper(10, 16, 0xdc415f, 0x1e293b);
    grid.position.y = -0.35;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.25;
    scene.add(grid);

    const meshes: THREE.Mesh[] = [];
    stack.forEach((frame, idx) => {
      const geo = new THREE.BoxGeometry(Math.max(1.2, 2.7 - idx * 0.16), 0.44, 1.45);
      const color = frame.isActive ? 0xdc415f : 0x1e293b;
      const mat = new THREE.MeshStandardMaterial({
        color,
        roughness: frame.isActive ? 0.2 : 0.35,
        metalness: 0.7,
        emissive: frame.isActive ? 0xdc415f : 0x000000,
        emissiveIntensity: frame.isActive ? 0.45 : 0,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(0, idx * 0.62, 0);
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(geo),
        new THREE.LineBasicMaterial({ color: frame.isActive ? 0xf5b0be : 0x64748b, transparent: true, opacity: 0.6 })
      );
      mesh.add(edges);
      scene.add(mesh);
      meshes.push(mesh);
    });

    let rafId = 0;
    let angle = 0;
    const renderFrame = () => {
      meshes.forEach((m, i) => {
        m.rotation.y = Math.sin(angle + i * 0.22) * 0.16;
      });
      renderer.render(scene, camera);
    };
    const animate = () => {
      rafId = 0;
      if (document.hidden) return;
      angle += 0.008;
      renderFrame();
      rafId = window.requestAnimationFrame(animate);
    };
    const start = () => {
      if (reducedMotion || document.hidden || rafId) return;
      rafId = window.requestAnimationFrame(animate);
    };

    renderFrame();
    start();

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId) window.cancelAnimationFrame(rafId);
        rafId = 0;
      } else {
        start();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      meshes.forEach((mesh) => {
        mesh.geometry.dispose();
        const material = mesh.material;
        if (Array.isArray(material)) material.forEach((m) => m.dispose());
        else material.dispose();
      });
      renderer.dispose();
      if (typeof renderer.forceContextLoss === 'function') renderer.forceContextLoss();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [stack, reducedMotion]);

  return (
    <div className="space-y-1.5">
      <div className="relative h-[220px] w-full overflow-hidden rounded-lg border border-white/15">
        <div ref={mountRef} className="h-full w-full" />
        {webglUnavailable && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#16161B] px-4 text-center text-xs text-slate-300">
            3D stack depth unavailable on this viewport. Switch back to 2D Frames View.
          </div>
        )}
      </div>
      <p className="font-mono text-[10px] text-[var(--ink-secondary)]">
        Top illuminated slab = active executing function frame.
      </p>
    </div>
  );
};

export const FunctionStackStage: React.FC<Props> = ({ stack, reducedMotion }) => {
  const [show3D, setShow3D] = useState(false);

  if (!stack || stack.length === 0) return null;

  return (
    <div className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-[#DC415F] dark:text-[#DC415F]" />
          <h4 className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--ink-primary)]">
            Call Stack &amp; Scope Chain (Depth: {stack.length})
          </h4>
        </div>

        <button
          type="button"
          onClick={() => setShow3D((s) => !s)}
          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 font-mono text-[11px] font-bold text-[var(--ink-primary)] hover:border-[#DC415F]"
        >
          <Box className="h-3.5 w-3.5" />
          {show3D ? '2D Frame Trace' : '3D Stack Depth'}
        </button>
      </div>

      {show3D ? (
        <ThreeStackView stack={stack} reducedMotion={reducedMotion} />
      ) : (
        <div className="flex flex-col-reverse gap-2.5">
          <AnimatePresence>
            {stack.map((frame) => (
              <motion.div
                key={frame.frameId}
                layout={!reducedMotion}
                initial={reducedMotion ? false : { opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.24, ease: EASE_CALM }}
                style={{ marginLeft: `${Math.min(frame.depth * 14, 56)}px` }}
                className={`rounded-xl border bg-[var(--bg-canvas)] p-3 transition-colors ${
                  frame.isActive
                    ? 'border-[#DC415F] ring-1 ring-[#DC415F]/30 dark:border-[#DC415F]'
                    : 'border-[var(--border-hairline)] opacity-80'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-[#DC415F]/12 px-2 py-0.5 font-mono text-xs font-bold text-[#DC415F] dark:text-[#DC415F]">
                      {frame.functionName === '<module>' ? 'main (global scope)' : `${frame.functionName}()`}
                    </span>
                    <span className="font-mono text-[11px] text-[var(--ink-secondary)]">line {frame.line}</span>
                  </div>
                  {frame.isActive && (
                    <span className="rounded bg-[#DC415F] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white">
                      ACTIVE FRAME
                    </span>
                  )}
                </div>

                {Object.keys(frame.args).length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                    <span className="font-mono text-[11px] text-[var(--ink-secondary)]">Args:</span>
                    {Object.entries(frame.args).map(([k, v]) => (
                      <span
                        key={k}
                        className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--ink-primary)]"
                      >
                        {k}={v}
                      </span>
                    ))}
                  </div>
                )}

                {frame.locals.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {frame.locals.map((loc) => (
                      <span
                        key={loc.name}
                        className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px] text-[var(--ink-primary)]"
                      >
                        {loc.name}: <strong>{loc.displayValue}</strong>
                      </span>
                    ))}
                  </div>
                )}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
};
