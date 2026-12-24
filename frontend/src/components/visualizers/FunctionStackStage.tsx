import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import * as THREE from 'three';
import { Box, Layers } from 'lucide-react';
import type { StackFrameSnapshot } from '@shared/types';
import { SPRING_SNAPPY } from '@engine/themeTokens';

interface Props {
  stack: StackFrameSnapshot[];
  reducedMotion?: boolean;
}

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
    const height = 210;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#FAF8F5');

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.set(3.2, 2.4 + stack.length * 0.35, 5.2);
    camera.lookAt(0, stack.length * 0.35, 0);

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

    const ambient = new THREE.AmbientLight(0xffffff, 0.85);
    scene.add(ambient);
    const dir = new THREE.DirectionalLight(0xffffff, 0.7);
    dir.position.set(4, 8, 5);
    scene.add(dir);

    const meshes: THREE.Mesh[] = [];
    stack.forEach((frame, idx) => {
      const geo = new THREE.BoxGeometry(2.6 - idx * 0.12, 0.48, 1.4);
      const color = frame.isActive ? 0xea580c : 0x2563eb;
      const mat = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.35,
        metalness: 0.08,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(0, idx * 0.65, 0);
      scene.add(mesh);
      meshes.push(mesh);
    });

    let rafId = 0;
    let angle = 0;
    const renderFrame = () => {
      meshes.forEach((m, i) => {
        m.rotation.y = Math.sin(angle + i * 0.2) * 0.25;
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

    // Always draw one static frame; only loop when motion is allowed and the tab is visible.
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
      <div className="relative h-[210px] w-full overflow-hidden rounded-lg border border-[#FDBA74]">
        <div ref={mountRef} className="h-full w-full" />
        {webglUnavailable && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#FAF8F5] px-4 text-center text-xs text-[#7C2D12]">
            3D stack preview is unavailable on this device. Switch back to 2D Cards View to inspect the call stack.
          </div>
        )}
      </div>
      <p className="text-[11px] text-[#7C2D12]">
        3D Call Stack Depth: Each stacked block is an active function frame (orange = currently executing top frame).
        {reducedMotion ? ' Static preview (reduced motion is on).' : ''}
      </p>
    </div>
  );
};

export const FunctionStackStage: React.FC<Props> = ({ stack, reducedMotion }) => {
  const [show3D, setShow3D] = useState(false);

  if (!stack || stack.length === 0) return null;

  return (
    <div className="space-y-3 rounded-xl border border-[#FDBA74] bg-[#FFF7ED] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#FFEDD5] text-[#EA580C]">
            <Layers className="h-3.5 w-3.5" />
          </span>
          <h4 className="text-sm font-semibold text-[#7C2D12]">
            Call Stack & Function Frames (Depth: {stack.length})
          </h4>
        </div>

        <button
          type="button"
          onClick={() => setShow3D((s) => !s)}
          className="inline-flex items-center gap-1 rounded-lg border border-[#FDBA74] bg-white px-2.5 py-1 text-xs font-medium text-[#9A3412] hover:bg-[#FFEDD5] transition-colors"
        >
          <Box className="h-3.5 w-3.5" />
          {show3D ? '2D Cards View' : '3D Stack Depth'}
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
                initial={reducedMotion ? false : { opacity: 0, y: -14, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -12, scale: 0.95 }}
                transition={SPRING_SNAPPY}
                style={{ marginLeft: `${Math.min(frame.depth * 14, 56)}px` }}
                className={`rounded-xl border bg-white p-3 shadow-xs ${
                  frame.isActive
                    ? 'border-[#EA580C] ring-2 ring-[#FED7AA]'
                    : 'border-[#E5DFD5] opacity-85'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-[#FFEDD5] px-2 py-0.5 font-mono text-xs font-bold text-[#9A3412]">
                      {frame.functionName === '<module>' ? 'main (global)' : `${frame.functionName}()`}
                    </span>
                    <span className="text-xs text-[#78716C]">line {frame.line}</span>
                  </div>
                  {frame.isActive && (
                    <span className="rounded-full bg-[#EA580C] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                      Active Frame
                    </span>
                  )}
                </div>

                {Object.keys(frame.args).length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                    <span className="text-[#78716C]">Inputs:</span>
                    {Object.entries(frame.args).map(([k, v]) => (
                      <span key={k} className="rounded bg-[#FAF8F5] px-1.5 py-0.5 font-mono text-[#1C1917] border border-[#E5DFD5]">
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
                        className="rounded-md bg-[#FAF8F5] px-2 py-0.5 font-mono text-[11px] text-[#44403C] border border-[#E5DFD5]"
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
