import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as THREE from 'three';
import { ArrowRight, FastForward } from 'lucide-react';
import { selectEntryVariation } from '../../services/sceneVariations';

interface Props {
  roadmapTitle: string;
  stageNumber: number;
  stageTitle: string;
  lessonCode?: string;
  destinationLabel: string;
  reducedMotion: boolean;
  onComplete: () => void;
}

/**
 * RoadmapToStudioSequence (Requirement #3):
 * Real spatial Three.js camera journey connecting a selected Roadmap stage into the Studio:
 * - Beginning: physical milled ceramic & steel guide path in foreground with active stage nodes
 * - Middle: camera travels along the path while staggered studio portal ribs create parallax occlusion
 * - Arrival: recessed studio display housing & hardware rig scale into daylight softbox lighting
 * Includes instant Skip & repeat-visit fast-path.
 */
export const RoadmapToStudioSequence: React.FC<Props> = ({
  roadmapTitle,
  stageNumber,
  stageTitle,
  lessonCode,
  destinationLabel,
  reducedMotion,
  onComplete,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const completedRef = useRef(false);
  const entry = useMemo(() => selectEntryVariation('roadmap_to_studio'), []);
  const [webglReady, setWebglReady] = useState(true);
  const [phaseLabel, setPhaseLabel] = useState('01 / LEAVING PATH STAGE');

  const finishOnce = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  };

  useEffect(() => {
    if (reducedMotion) {
      finishOnce();
      return;
    }

    const host = hostRef.current;
    if (!host) {
      finishOnce();
      return;
    }

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglReady(false);
      const t = window.setTimeout(finishOnce, 350);
      return () => window.clearTimeout(t);
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf2efe9);
    scene.fog = new THREE.Fog(0xf2efe9, 5.5, 16.5);

    const w = host.clientWidth || 1000;
    const h = host.clientHeight || 420;
    const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 40);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = true;
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xfcfcf9, 0x3b3b42, 1.15));
    const softbox = new THREE.DirectionalLight(0xfefefe, 1.7);
    softbox.position.set(2.5, 5.5, 3.5);
    softbox.castShadow = true;
    scene.add(softbox);

    const ceramicMat = new THREE.MeshStandardMaterial({ color: 0xe6e3da, roughness: 0.9, metalness: 0.02 });
    const floorMat = new THREE.MeshStandardMaterial({ color: 0xe1ded5, roughness: 0.88, metalness: 0.03 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x222328, roughness: 0.36, metalness: 0.72 });
    const aluMat = new THREE.MeshStandardMaterial({ color: 0xd0cfd5, roughness: 0.28, metalness: 0.84 });
    const raspberryMat = new THREE.MeshStandardMaterial({ color: 0xdc415f, roughness: 0.4, metalness: 0.14 });

    // Ground gallery runway
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 28), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, -1.05, 0);
    floor.receiveShadow = true;
    scene.add(floor);

    // Physical milled guide path extending from foreground (z = +7) into Studio (z = -2.2)
    const trackSlab = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.05, 11.5), aluMat);
    trackSlab.position.set(0, -1.02, 2.5);
    trackSlab.receiveShadow = true;
    const guideRail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, 11.2), raspberryMat);
    guideRail.position.set(0, -0.985, 2.5);
    scene.add(trackSlab, guideRail);

    // Path milestone pucks along the runway
    [6.0, 4.2, 2.4, 0.6].forEach((zPos, i) => {
      const puck = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.26, 0.08, 24),
        i === 0 ? raspberryMat : steelMat
      );
      puck.position.set(0, -0.97, zPos);
      scene.add(puck);
    });

    // Staggered architectural portal fins creating genuine parallax and occlusion as camera advances
    [4.8, 2.9, 1.1].forEach((zPos, idx) => {
      const gap = 2.05 - idx * 0.18;
      const finL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.6, 0.65), idx === 1 ? aluMat : ceramicMat);
      finL.position.set(-gap, 0.72, zPos);
      finL.castShadow = true;
      const finR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.6, 0.65), idx === 1 ? aluMat : ceramicMat);
      finR.position.set(gap, 0.72, zPos);
      finR.castShadow = true;
      scene.add(finL, finR);
    });

    // Destination Studio Arrival Structure (desk + recessed aluminum 4-rail display + 4 compute blades at z = -2.2)
    const arrivalGroup = new THREE.Group();
    arrivalGroup.position.set(0, -1.05, -2.2);
    scene.add(arrivalGroup);

    const cedarMat = new THREE.MeshStandardMaterial({ color: 0xa67e58, roughness: 0.72, metalness: 0.04 });

    const wall = new THREE.Mesh(new THREE.BoxGeometry(14, 6.2, 0.2), ceramicMat);
    wall.position.set(0, 2.8, -1.6);
    arrivalGroup.add(wall);

    // Subtle slatted cedar architectural studio rear wall (depth + daylight texture)
    for (let s = -12; s <= 12; s++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.11, 3.8, 0.05), cedarMat);
      slat.position.set(s * 0.34, 2.1, -1.46);
      slat.castShadow = true;
      arrivalGroup.add(slat);
    }

    const desk = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.1, 1.75), ceramicMat);
    desk.position.set(0, 0.92, 0);
    desk.castShadow = true;
    const deskTrim = new THREE.Mesh(new THREE.BoxGeometry(4.12, 0.024, 1.77), aluMat);
    deskTrim.position.set(0, 0.87, 0);
    // Grounded architectural steel desk leg frames & rear structural stretcher touching floor (y = 0)
    [-1.85, 1.85].forEach((lx) => {
      const legFront = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.88, 0.09), steelMat);
      legFront.position.set(lx, 0.44, 0.72);
      legFront.castShadow = true;
      const legBack = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.88, 0.09), steelMat);
      legBack.position.set(lx, 0.44, -0.72);
      legBack.castShadow = true;
      const runner = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.05, 1.56), aluMat);
      runner.position.set(lx, 0.025, 0);
      arrivalGroup.add(legFront, legBack, runner);
    });
    const modestyBeam = new THREE.Mesh(new THREE.BoxGeometry(3.65, 0.24, 0.05), steelMat);
    modestyBeam.position.set(0, 0.72, -0.68);
    arrivalGroup.add(desk, deskTrim, modestyBeam);

    // Aluminum U-stand + spine + 4-rail machined bezel cavity positioned so stand neck is clearly legible above keyboard
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.03, 0.44), aluMat);
    foot.position.set(-0.24, 0.985, -0.28);
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.78, 0.07), aluMat);
    spine.position.set(-0.24, 1.38, -0.44);
    arrivalGroup.add(foot, spine);

    const dw = 1.96;
    const dh = 1.16;
    const bt = 0.075;
    const hd = 0.1;
    const mon = new THREE.Group();
    mon.position.set(-0.24, 1.76, -0.32);

    const monBack = new THREE.Mesh(new THREE.BoxGeometry(dw + bt * 2, dh + bt * 2, 0.05), steelMat);
    monBack.position.z = -hd * 0.48;
    const bTop = new THREE.Mesh(new THREE.BoxGeometry(dw + bt * 2, bt, hd), steelMat);
    bTop.position.y = dh / 2 + bt / 2;
    const bBot = new THREE.Mesh(new THREE.BoxGeometry(dw + bt * 2, bt + 0.02, hd), steelMat);
    bBot.position.y = -(dh / 2 + bt / 2 + 0.01);
    const bL = new THREE.Mesh(new THREE.BoxGeometry(bt, dh, hd), steelMat);
    bL.position.x = -(dw / 2 + bt / 2);
    const bR = new THREE.Mesh(new THREE.BoxGeometry(bt, dh, hd), steelMat);
    bR.position.x = dw / 2 + bt / 2;

    // Crisp recessed editor screen canvas texture with real readable staged code lines
    const sc = document.createElement('canvas');
    sc.width = 512;
    sc.height = 304;
    const sctx = sc.getContext('2d');
    if (sctx) {
      sctx.fillStyle = '#18181B';
      sctx.fillRect(0, 0, 512, 304);
      sctx.fillStyle = '#222228';
      sctx.fillRect(0, 0, 512, 32);
      sctx.fillStyle = '#DC415F';
      sctx.fillRect(0, 31, 512, 2);
      sctx.fillStyle = '#E4E4E7';
      sctx.font = 'bold 12px monospace';
      sctx.fillText(`STUDIO // STAGE ${String(stageNumber).padStart(2, '0')} · ${stageTitle.slice(0, 26)}`, 16, 20);
      const previewLines = (lessonCode || 'def solve(items):\n    result = sorted(set(items))\n    return result')
        .split('\n')
        .slice(0, 5);
      sctx.font = '13px monospace';
      previewLines.forEach((rawLine, row) => {
        const y = 68 + row * 40;
        if (row === 1) {
          sctx.fillStyle = 'rgba(220,65,95,0.22)';
          sctx.fillRect(14, y - 18, 484, 28);
        }
        sctx.fillStyle = '#71717A';
        sctx.fillText(String(row + 1), 22, y);
        sctx.fillStyle = row === 1 ? '#F9B4C0' : '#E4E4E7';
        const trimmed = rawLine.length > 38 ? `${rawLine.slice(0, 35)}...` : rawLine;
        sctx.fillText(trimmed, 48, y);
      });
    }
    const screenTex = new THREE.CanvasTexture(sc);
    screenTex.colorSpace = THREE.SRGBColorSpace;
    const screenCavity = new THREE.Mesh(
      new THREE.PlaneGeometry(dw - 0.02, dh - 0.02),
      new THREE.MeshBasicMaterial({ map: screenTex })
    );
    screenCavity.position.z = -0.014;
    const glassReflect = new THREE.Mesh(
      new THREE.PlaneGeometry(dw - 0.02, dh - 0.02),
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.05,
        roughness: 0.08,
        clearcoat: 1.0,
      })
    );
    glassReflect.position.z = -0.008;
    mon.add(monBack, bTop, bBot, bL, bR, screenCavity, glassReflect);
    arrivalGroup.add(mon);

    // Grounded mechanical keyboard, curved mouse, and coherent SFF workstation chassis beside monitor
    const kbdDeck = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.026, 0.3), aluMat);
    kbdDeck.position.set(-0.3, 0.985, 0.24);
    for (let kr = 0; kr < 3; kr++) {
      for (let kc = 0; kc < 9; kc++) {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.014, 0.068), ceramicMat);
        cap.position.set(-0.66 + kc * 0.09, 1.004, 0.16 + kr * 0.082);
        arrivalGroup.add(cap);
      }
    }
    const mouseBody = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.032, 0.19), steelMat);
    mouseBody.position.set(0.32, 0.986, 0.25);
    const mouseWheel = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.016, 0.035), raspberryMat);
    mouseWheel.position.set(0.32, 1.004, 0.21);
    arrivalGroup.add(kbdDeck, mouseBody, mouseWheel);

    // SFF Workstation Case (seam, louvers, front USB I/O, status bar) instead of bare boxes
    const sffBody = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.7, 0.62), steelMat);
    sffBody.position.set(1.24, 1.32, -0.14);
    sffBody.castShadow = true;
    const sffTrim = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.68, 0.03), aluMat);
    sffTrim.position.set(1.07, 1.32, 0.17);
    const sffLed = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.022, 0.02), raspberryMat);
    sffLed.position.set(1.24, 1.56, 0.175);
    arrivalGroup.add(sffBody, sffTrim, sffLed);
    for (let lv = 0; lv < 4; lv++) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.018, 0.02), aluMat);
      vent.position.set(1.24, 1.12 + lv * 0.075, 0.172);
      arrivalGroup.add(vent);
    }

    const durationMs = entry.isRepeatVisit ? 750 : 1450;
    const startMs = performance.now();
    const easeInOutCubic = (x: number) =>
      x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;

    // Apply entry variation to initial camera elevation / lateral offset
    const lateralOffset =
      entry.variation === 'lateral_inspect' ? -0.65 : entry.variation === 'overhead_arc' ? 0.42 : 0;
    const elevStart = entry.variation === 'overhead_arc' ? 0.72 : 0.05;

    let raf = 0;
    const tick = (now: number) => {
      if (!renderer) return;
      const raw = Math.min(1, (now - startMs) / durationMs);
      const e = easeInOutCubic(raw);

      if (raw < 0.34) setPhaseLabel(`01 / TRACING STAGE ${String(stageNumber).padStart(2, '0')} PATH`);
      else if (raw < 0.75) setPhaseLabel('02 / APPROACHING ARCHITECTURAL PORTAL');
      else setPhaseLabel(`03 / ARRIVING AT ${destinationLabel.toUpperCase()}`);

      const camX = THREE.MathUtils.lerp(lateralOffset, 0.08, e);
      const camY = THREE.MathUtils.lerp(elevStart, 0.52, e);
      const camZ = THREE.MathUtils.lerp(7.6, 1.85, e);
      camera.position.set(camX, camY, camZ);
      camera.lookAt(0.05, THREE.MathUtils.lerp(-0.45, 0.45, e), THREE.MathUtils.lerp(2.2, -2.2, e));

      const s = THREE.MathUtils.lerp(0.94, 1.0, e);
      arrivalGroup.scale.setScalar(s);

      renderer.render(scene, camera);
      if (raw < 1) {
        raf = window.requestAnimationFrame(tick);
      } else {
        window.setTimeout(finishOnce, 120);
      }
    };

    raf = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(raf);
      screenTex.dispose();
      renderer?.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reducedMotion]);

  const overlay = (
    <div
      data-testid="roadmap-to-studio-sequence"
      role="dialog"
      aria-label="Transitioning from Roadmap into Studio"
      className="fixed inset-0 z-[100] flex flex-col justify-between bg-[#F2EFE9] text-[#1D1D20]"
    >
      {/* Top Path Telemetry Bar */}
      <div className="relative z-10 flex items-center justify-between border-b border-[#DEDBD2] bg-[#F8F7F4]/92 px-5 py-3.5 backdrop-blur-md sm:px-8">
        <div className="flex items-center gap-3">
          <span className="h-2.5 w-2.5 rounded-full bg-[#DC415F]" />
          <div className="font-mono text-xs">
            <span className="font-bold text-[#1D1D20]">{roadmapTitle.toUpperCase()}</span>
            <span className="mx-2 text-[#8C8C94]">-&gt;</span>
            <span className="font-bold text-[#DC415F]">{phaseLabel}</span>
          </div>
        </div>
        <button
          type="button"
          data-testid="skip-spatial-transition-btn"
          onClick={finishOnce}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFDDD6] bg-white px-3.5 py-1.5 font-mono text-xs font-bold text-[#1D1D20] hover:border-[#DC415F] hover:text-[#DC415F]"
        >
          <FastForward className="h-3.5 w-3.5 text-[#DC415F]" />
          Enter Immediately
        </button>
      </div>

      {/* Main Spatial Canvas */}
      <div className="relative flex-1 overflow-hidden">
        {webglReady ? (
          <div ref={hostRef} className="h-full w-full" />
        ) : (
          <div className="flex h-full items-center justify-center p-8 text-center">
            <div className="max-w-md space-y-2 rounded-2xl border border-[#E3E0D9] bg-white p-6">
              <div className="font-mono text-xs font-bold text-[#DC415F]">{phaseLabel}</div>
              <div className="font-display text-xl font-bold">{stageTitle}</div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Carried Context Strip */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-t border-[#DEDBD2] bg-[#F8F7F4]/95 px-5 py-3 font-mono text-xs text-[#5E5E66] sm:px-8">
        <span>
          CARRIED CONTEXT: <strong className="text-[#1D1D20]">Stage {String(stageNumber).padStart(2, '0')} · {stageTitle}</strong>
        </span>
        <span className="inline-flex items-center gap-1.5 font-bold text-[#B82E49]">
          ARRIVING AT {destinationLabel.toUpperCase()} <ArrowRight className="h-3.5 w-3.5" />
        </span>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(overlay, document.body) : overlay;
};
