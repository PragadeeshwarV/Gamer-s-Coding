import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { FastForward, Mic } from 'lucide-react';

function makeMonitorScreenTexture(
  accentHex: string,
  title: string,
  lines: string[],
  darkMode = true
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = darkMode ? '#141418' : '#FAF7F4';
    ctx.fillRect(0, 0, 512, 320);

    // Subtle hairline grid
    ctx.strokeStyle = darkMode ? 'rgba(255,255,255,0.06)' : 'rgba(24,24,27,0.06)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= 512; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 320);
      ctx.stroke();
    }
    for (let y = 0; y <= 320; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }

    // Header chrome strip
    ctx.fillStyle = darkMode ? '#1F1F26' : '#EFE9E1';
    ctx.fillRect(0, 0, 512, 38);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 36, 512, 2);

    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.arc(20, 19, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = darkMode ? '#F4F4F5' : '#18181B';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(title, 36, 23);

    // Content code / diagram lines
    lines.forEach((ln, idx) => {
      const y = 76 + idx * 34;
      ctx.fillStyle = idx === 1 ? accentHex : darkMode ? '#A1A1AA' : '#52525B';
      ctx.font = '14px monospace';
      ctx.fillText(`${String(idx + 1).padStart(2, '0')}  ${ln}`, 24, y);
      if (idx === 1) {
        ctx.fillStyle = 'rgba(220, 65, 95, 0.14)';
        ctx.fillRect(16, y - 18, 480, 26);
      }
    });

    // Right schematic box
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(328, 178, 160, 110);
    ctx.fillStyle = darkMode ? 'rgba(220, 65, 95, 0.16)' : 'rgba(220, 65, 95, 0.10)';
    ctx.fillRect(328, 178, 160, 110);
    ctx.fillStyle = darkMode ? '#FAF7F4' : '#18181B';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('EXECUTION TRACE', 342, 202);
    ctx.fillStyle = accentHex;
    ctx.fillRect(344, 220, 112, 10);
    ctx.fillStyle = darkMode ? '#71717A' : '#A1A1AA';
    ctx.fillRect(344, 240, 86, 8);
    ctx.fillRect(344, 256, 122, 8);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * AuthThresholdScene3D:
 * Warm 3D anime-inspired architectural coding study room.
 * Features sunlit plaster corner walls, mullioned window light casting real floor shadows,
 * solid oak desk, aluminum-arm widescreen studio monitor, mechanical keyboard, warm tungsten
 * desk lamp, stacked reference volumes, and minimalist swivel studio chair.
 */
export const AuthThresholdScene3D: React.FC<{
  reducedMotion: boolean;
  skipped: boolean;
  onSkip: () => void;
  compact?: boolean;
}> = ({ reducedMotion, skipped, onSkip, compact = false }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [webglReady, setWebglReady] = useState(true);
  const [settled, setSettled] = useState(reducedMotion || skipped);

  useEffect(() => {
    if (reducedMotion || skipped) setSettled(true);
  }, [reducedMotion, skipped]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch {
      setWebglReady(false);
      return;
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1b191d);
    scene.fog = new THREE.FogExp2(0x1b191d, 0.032);

    const w = host.clientWidth || 1280;
    const h = host.clientHeight || 800;
    const camera = new THREE.PerspectiveCamera(38, w / h, 0.1, 80);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    // Recognizable physical light sources: left window daylight + warm tungsten desk lamp + soft fill
    const hemi = new THREE.HemisphereLight(0xf6efe7, 0x262329, 1.15);
    scene.add(hemi);

    const windowSun = new THREE.DirectionalLight(0xfff1dc, 2.25);
    windowSun.position.set(-6.5, 5.8, 3.2);
    windowSun.castShadow = true;
    windowSun.shadow.mapSize.set(512, 512);
    windowSun.shadow.camera.near = 0.5;
    windowSun.shadow.camera.far = 22;
    windowSun.shadow.camera.left = -6;
    windowSun.shadow.camera.right = 6;
    windowSun.shadow.camera.top = 6;
    windowSun.shadow.camera.bottom = -6;
    scene.add(windowSun);

    const deskLampSpot = new THREE.PointLight(0xffcf99, 4.4, 9);
    deskLampSpot.position.set(-3.35, 0.95, -2.55);
    scene.add(deskLampSpot);

    const redAccentBounce = new THREE.PointLight(0xdc415f, 1.1, 6);
    redAccentBounce.position.set(-1.7, 0.65, -2.1);
    scene.add(redAccentBounce);

    // Architectural studio materials (matte plaster, oak timber, charcoal steel, cream paper, #DC415F focal accent)
    const wallPlasterMat = new THREE.MeshStandardMaterial({ color: 0xe6dfd6, roughness: 0.92, metalness: 0.03 });
    const floorTimberMat = new THREE.MeshStandardMaterial({ color: 0xcab9a4, roughness: 0.72, metalness: 0.06 });
    const oakDeskMat = new THREE.MeshStandardMaterial({ color: 0xb58d67, roughness: 0.58, metalness: 0.06 });
    const charcoalSteelMat = new THREE.MeshStandardMaterial({ color: 0x27272c, roughness: 0.36, metalness: 0.65 });
    const anodizedAluMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.28, metalness: 0.85 });
    const raspberryMat = new THREE.MeshStandardMaterial({ color: 0xdc415f, roughness: 0.42, metalness: 0.14 });
    const creamPaperMat = new THREE.MeshStandardMaterial({ color: 0xfaf7f4, roughness: 0.85, metalness: 0.02 });

    // Studio Room Shell (left wall with architectural window opening + back wall + hardwood floor)
    const room = new THREE.Group();
    room.position.set(-1.45, -1.25, -2.85);
    scene.add(room);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 14), floorTimberMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    room.add(floor);

    const floorGrid = new THREE.GridHelper(14, 28, 0xa89b8c, 0xd8cfc4);
    floorGrid.position.y = 0.005;
    (floorGrid.material as THREE.Material).transparent = true;
    (floorGrid.material as THREE.Material).opacity = 0.22;
    room.add(floorGrid);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(24, 7.2, 0.22), wallPlasterMat);
    backWall.position.set(0, 3.5, -3.2);
    backWall.receiveShadow = true;
    room.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.22, 7.2, 16), wallPlasterMat);
    leftWall.position.set(-6.2, 3.5, 2.0);
    leftWall.receiveShadow = true;
    room.add(leftWall);

    // Baseboard trim
    const baseboard = new THREE.Mesh(new THREE.BoxGeometry(14, 0.18, 0.26), charcoalSteelMat);
    baseboard.position.set(0, 0.09, -3.18);
    room.add(baseboard);

    // Architectural window sash & warm daylight pane on back-left wall
    const windowFrame = new THREE.Group();
    windowFrame.position.set(-3.1, 2.55, -3.05);
    const paneMat = new THREE.MeshBasicMaterial({ color: 0xfff5e8 });
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.5), paneMat);
    windowFrame.add(pane);
    const frameH1 = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.08, 0.12), charcoalSteelMat);
    frameH1.position.y = 1.25;
    const frameH2 = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.08, 0.12), charcoalSteelMat);
    frameH2.position.y = -1.25;
    const frameHMid = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.05, 0.1), charcoalSteelMat);
    const frameV1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.56, 0.12), charcoalSteelMat);
    frameV1.position.x = -1.19;
    const frameV2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.56, 0.12), charcoalSteelMat);
    frameV2.position.x = 1.19;
    const frameVMid = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.5, 0.1), charcoalSteelMat);
    windowFrame.add(frameH1, frameH2, frameHMid, frameV1, frameV2, frameVMid);
    room.add(windowFrame);

    // Framed wall architectural blueprint on back wall
    const wallPlaque = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.0, 0.05), charcoalSteelMat);
    wallPlaque.position.set(0.3, 2.45, -3.07);
    const plaqueInner = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.86, 0.06), creamPaperMat);
    plaqueInner.position.set(0.3, 2.45, -3.06);
    const plaqueBar = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.06, 0.07), raspberryMat);
    plaqueBar.position.set(0.15, 2.58, -3.05);
    room.add(wallPlaque, plaqueInner, plaqueBar);

    // Study Desk (trestle legs + solid oak slab)
    const deskGroup = new THREE.Group();
    deskGroup.position.set(-0.65, 0, -1.65);
    room.add(deskGroup);

    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.11, 1.55), oakDeskMat);
    deskTop.position.set(0, 1.12, 0);
    deskTop.castShadow = true;
    deskTop.receiveShadow = true;
    deskGroup.add(deskTop);

    [
      [-1.58, 0.54, -0.62],
      [-1.58, 0.54, 0.62],
      [1.58, 0.54, -0.62],
      [1.58, 0.54, 0.62],
    ].forEach(([lx, ly, lz]) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.08, 0.08), charcoalSteelMat);
      leg.position.set(lx, ly, lz);
      leg.castShadow = true;
      deskGroup.add(leg);
    });

    // Desk mat with crisp raspberry-red key strip
    const deskMat = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.015, 0.72), charcoalSteelMat);
    deskMat.position.set(0.05, 1.182, 0.25);
    deskMat.receiveShadow = true;
    const matTrim = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.018, 0.03), raspberryMat);
    matTrim.position.set(0.05, 1.183, 0.6);
    deskGroup.add(deskMat, matTrim);

    // Articulated Monitor + Studio Screen Texture
    const screenTex = makeMonitorScreenTexture(
      '#DC415F',
      'GAMER_STUDIO // AST_CORE.PY',
      [
        'def trace_frame(stack, pc):',
        '  return inspect_memory(stack[pc])',
        'assert verify_ownership(user_id)',
      ],
      true
    );
    const monitorStandBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.04, 24), anodizedAluMat);
    monitorStandBase.position.set(0.05, 1.195, -0.36);
    const monitorPole = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.55, 0.07), anodizedAluMat);
    monitorPole.position.set(0.05, 1.47, -0.38);
    const monitorBody = new THREE.Mesh(new THREE.BoxGeometry(1.92, 1.12, 0.06), charcoalSteelMat);
    monitorBody.position.set(0.05, 1.85, -0.28);
    monitorBody.castShadow = true;
    const monitorDisplay = new THREE.Mesh(
      new THREE.PlaneGeometry(1.82, 1.02),
      new THREE.MeshBasicMaterial({ map: screenTex })
    );
    monitorDisplay.position.set(0.05, 1.85, -0.248);
    deskGroup.add(monitorStandBase, monitorPole, monitorBody, monitorDisplay);

    // Keyboard + Mouse + Spiral Notebook
    const keyboard = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.035, 0.26), creamPaperMat);
    keyboard.position.set(-0.02, 1.205, 0.22);
    keyboard.castShadow = true;
    const escKey = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.042, 0.045), raspberryMat);
    escKey.position.set(-0.35, 1.21, 0.13);
    const mouse = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.035, 0.18), anodizedAluMat);
    mouse.position.set(0.56, 1.205, 0.25);

    const notebook = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 0.54), creamPaperMat);
    notebook.position.set(1.12, 1.19, 0.22);
    notebook.rotation.y = -0.14;
    const bookmark = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.034, 0.42), raspberryMat);
    bookmark.position.set(1.02, 1.193, 0.24);
    bookmark.rotation.y = -0.14;
    deskGroup.add(keyboard, escKey, mouse, notebook, bookmark);

    // Warm Articulated Studio Desk Lamp (Left of Desk)
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.04, 24), charcoalSteelMat);
    lampBase.position.set(-1.32, 1.195, -0.28);
    const lampArmLower = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.65, 12), anodizedAluMat);
    lampArmLower.position.set(-1.34, 1.48, -0.28);
    lampArmLower.rotation.z = 0.22;
    const lampArmUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.55, 12), anodizedAluMat);
    lampArmUpper.position.set(-1.22, 1.88, -0.16);
    lampArmUpper.rotation.z = -0.65;
    const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.26, 24), raspberryMat);
    lampShade.position.set(-1.02, 1.98, -0.1);
    lampShade.rotation.z = -0.55;
    lampShade.castShadow = true;
    deskGroup.add(lampBase, lampArmLower, lampArmUpper, lampShade);

    // Stack of Reference Books on Right Desk Edge
    [
      { w: 0.42, h: 0.08, c: 0x27272c, y: 1.215 },
      { w: 0.38, h: 0.075, c: 0xdc415f, y: 1.292 },
      { w: 0.35, h: 0.065, c: 0x52525b, y: 1.362 },
    ].forEach((b, i) => {
      const book = new THREE.Mesh(
        new THREE.BoxGeometry(b.w, b.h, 0.3),
        new THREE.MeshStandardMaterial({ color: b.c, roughness: 0.72, metalness: 0.05 })
      );
      book.position.set(1.32, b.y, -0.32);
      book.rotation.y = (i - 1) * 0.08;
      book.castShadow = true;
      deskGroup.add(book);
    });

    // Studio Swivel Chair in front of desk
    const chairGroup = new THREE.Group();
    chairGroup.position.set(-0.08, 0, 0.92);
    chairGroup.rotation.y = 0.28;
    const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.1, 0.64), charcoalSteelMat);
    chairSeat.position.y = 0.68;
    chairSeat.castShadow = true;
    const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.72, 0.09), charcoalSteelMat);
    chairBack.position.set(0, 1.1, 0.29);
    chairBack.rotation.x = 0.08;
    chairBack.castShadow = true;
    const chairStem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.56, 16), anodizedAluMat);
    chairStem.position.y = 0.38;
    const chairFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.05, 5), charcoalSteelMat);
    chairFoot.position.y = 0.08;
    chairGroup.add(chairSeat, chairBack, chairStem, chairFoot);
    deskGroup.add(chairGroup);

    const startTime = performance.now();
    const glideMs = 2100;
    const easeOutCubic = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

    let pointerX = 0;
    let pointerY = 0;
    const onPointerMove = (ev: PointerEvent) => {
      const rect = host.getBoundingClientRect();
      pointerX = ((ev.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      pointerY = ((ev.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    let visible = true;
    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.02 }
    );
    io.observe(host);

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
      const e = easeOutCubic(progress);

      // Architectural studio dolly-in from doorway angle toward desk focal framing
      const baseX = THREE.MathUtils.lerp(-3.9, -1.05, e) + pointerX * 0.14;
      const baseY = THREE.MathUtils.lerp(1.42, 0.72, e) - pointerY * 0.08;
      const baseZ = THREE.MathUtils.lerp(1.9, 0.45, e);
      camera.position.set(baseX, baseY, baseZ);
      camera.lookAt(THREE.MathUtils.lerp(-2.5, -1.85, e), 0.18, -4.45);

      if (progress >= 1 && !settled) {
        setSettled(true);
      }

      if (visible && !document.hidden) {
        renderer.render(scene, camera);
      }
      if (!reducedMotion && !forceEnd && progress < 1) {
        raf = window.requestAnimationFrame(renderLoop);
      }
    };

    const scheduleRenderOnce = () => {
      if (!reducedMotion && !document.hidden) {
        window.requestAnimationFrame(() => renderLoop(startTime + glideMs));
      }
    };
    const onPointerRefresh = () => {
      if (settled || skipped) scheduleRenderOnce();
    };
    window.addEventListener('pointermove', onPointerRefresh, { passive: true });

    if (reducedMotion || skipped) {
      renderLoop(startTime + glideMs);
    } else {
      raf = window.requestAnimationFrame(renderLoop);
    }

    return () => {
      window.cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointermove', onPointerRefresh);
      window.removeEventListener('resize', onResize);
      screenTex.dispose();
      renderer?.dispose();
    };
  }, [reducedMotion, skipped, settled]);

  return (
    <div
      className={
        compact
          ? 'relative h-[220px] w-full overflow-hidden rounded-2xl border border-white/15 bg-[#1B191D]'
          : 'pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#1B191D]'
      }
    >
      {webglReady ? (
        <div ref={hostRef} className="h-full w-full" />
      ) : (
        <svg viewBox="0 0 800 450" className="h-full w-full bg-[#1B191D]" aria-hidden="true">
          <rect width="800" height="450" fill="#1E1C22" />
          <polygon points="0,330 800,330 800,450 0,450" fill="#C9B7A2" opacity="0.22" />
          <rect x="90" y="90" width="160" height="190" fill="#FFF4E6" opacity="0.88" />
          <rect x="210" y="250" width="290" height="22" fill="#B58D67" />
          <rect x="285" y="145" width="150" height="92" rx="4" fill="#18181B" stroke="#DC415F" strokeWidth="3" />
        </svg>
      )}
      {!compact && (
        <div className="absolute inset-0 bg-gradient-to-r from-[#18161B]/72 via-[#18161B]/48 to-[#18161B]/82" />
      )}
      {!settled && !reducedMotion && !compact && (
        <button
          type="button"
          onClick={onSkip}
          className="pointer-events-auto absolute bottom-5 right-5 z-20 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-[#18181B]/85 px-3.5 py-1.5 font-mono text-[11px] font-bold text-white backdrop-blur-md hover:border-[#DC415F] hover:text-[#DC415F]"
        >
          <FastForward className="h-3.5 w-3.5 text-[#DC415F]" />
          Skip Motion
        </button>
      )}
    </div>
  );
};

export type StudioBayId = 'learn' | 'practice' | 'build';

/**
 * StudioWorkbenchScene3D:
 * Continuous 3-Bay Anime-Inspired Architectural Coding Studio for the Homepage:
 * - Bay 1 (Left): LEARN drafting easel & geometric data structure sculpture
 * - Bay 2 (Center): PRACTICE dual-monitor assessment & interview rig
 * - Bay 3 (Right): BUILD modular engineering workbench & server stack
 * Selecting or hovering a bay smoothly pans the studio camera to frame that exact station.
 */
export const StudioWorkbenchScene3D: React.FC<{
  activeBay: StudioBayId;
  reducedMotion: boolean;
  onSelectBay: (bay: StudioBayId) => void;
  onEnterBay: (bay: StudioBayId) => void;
}> = ({ activeBay, reducedMotion, onSelectBay, onEnterBay }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const targetBayRef = useRef<StudioBayId>(activeBay);
  const [webglReady, setWebglReady] = useState(true);

  useEffect(() => {
    targetBayRef.current = activeBay;
  }, [activeBay]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch {
      setWebglReady(false);
      return;
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x19181d);
    scene.fog = new THREE.FogExp2(0x19181d, 0.036);

    const w = host.clientWidth || 720;
    const h = host.clientHeight || 380;
    const camera = new THREE.PerspectiveCamera(38, w / h, 0.1, 60);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xfaf3eb, 0x26252c, 1.15));
    const studioKey = new THREE.DirectionalLight(0xfff3e4, 2.0);
    studioKey.position.set(2.5, 6.5, 4.5);
    studioKey.castShadow = true;
    scene.add(studioKey);

    const focusSpot = new THREE.PointLight(0xffd7ad, 4.2, 7.5);
    focusSpot.position.set(0, 2.2, 1.2);
    scene.add(focusSpot);

    const plasterMat = new THREE.MeshStandardMaterial({ color: 0xe9e2d9, roughness: 0.9, metalness: 0.03 });
    const floorMat = new THREE.MeshStandardMaterial({ color: 0xcab8a3, roughness: 0.72, metalness: 0.05 });
    const oakMat = new THREE.MeshStandardMaterial({ color: 0xb48a62, roughness: 0.56, metalness: 0.05 });
    const slateMat = new THREE.MeshStandardMaterial({ color: 0x232329, roughness: 0.38, metalness: 0.65 });
    const aluMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.25, metalness: 0.85 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc415f, roughness: 0.42, metalness: 0.14 });
    const paperMat = new THREE.MeshStandardMaterial({ color: 0xfaf7f4, roughness: 0.82, metalness: 0.02 });

    // Room floor & architectural drafting wall across 3 bays (-3.6, 0, +3.6)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 14), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.0;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(22, 44, 0x9f9284, 0xd8cfc4);
    grid.position.y = -0.995;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.26;
    scene.add(grid);

    // Architectural back + left/right walls enclosing the 3-bay room continuously (no void cutoff)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(30, 7, 0.2), plasterMat);
    backWall.position.set(0, 2.4, -2.4);
    backWall.receiveShadow = true;
    scene.add(backWall);

    const wallTrim = new THREE.Mesh(new THREE.BoxGeometry(30, 0.14, 0.24), slateMat);
    wallTrim.position.set(0, -0.93, -2.38);
    scene.add(wallTrim);

    [-7.2, 7.2].forEach((wx) => {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 7, 14), plasterMat);
      sideWall.position.set(wx, 2.4, 1.5);
      scene.add(sideWall);
    });

    // Bay divider architectural columns
    [-1.85, 1.85].forEach((bx) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.14, 5.8, 0.35), slateMat);
      col.position.set(bx, 1.9, -2.28);
      scene.add(col);
    });

    // Continuous raspberry datum rail tying all 3 bays together visually
    const datumRail = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.04, 0.06), redMat);
    datumRail.position.set(0, -0.96, -1.6);
    scene.add(datumRail);

    // BAY 1 (x = -3.4): LEARN — Drafting Easel + Algorithm Pyramid Blocks
    const learnBay = new THREE.Group();
    learnBay.position.set(-3.4, -1.0, -0.4);
    scene.add(learnBay);
    const lDesk = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.1, 1.15), oakMat);
    lDesk.position.y = 0.92;
    lDesk.castShadow = true;
    lDesk.receiveShadow = true;
    learnBay.add(lDesk);
    [-0.95, 0.95].forEach((lx) => {
      const lLeg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, 0.95), slateMat);
      lLeg.position.set(lx, 0.45, 0);
      learnBay.add(lLeg);
    });
    const easel = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.85, 0.05), paperMat);
    easel.position.set(-0.22, 1.44, -0.22);
    easel.rotation.x = -0.22;
    easel.castShadow = true;
    const easelTrim = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.06, 0.06), redMat);
    easelTrim.position.set(-0.22, 1.66, -0.26);
    easelTrim.rotation.x = -0.22;
    learnBay.add(easel, easelTrim);

    // Stepped physical DSA model (3 levels: root + 2 children)
    const nodeRoot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.24), redMat);
    nodeRoot.position.set(0.65, 1.48, 0.05);
    nodeRoot.castShadow = true;
    const nodeL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), slateMat);
    nodeL.position.set(0.45, 1.1, 0.12);
    const nodeR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), aluMat);
    nodeR.position.set(0.85, 1.1, 0.12);
    learnBay.add(nodeRoot, nodeL, nodeR);

    // BAY 2 (x = 0): PRACTICE — Calibrated Assessment & Interview Station
    const practiceBay = new THREE.Group();
    practiceBay.position.set(0, -1.0, -0.4);
    scene.add(practiceBay);
    const pDesk = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.1, 1.2), oakMat);
    pDesk.position.y = 0.92;
    pDesk.castShadow = true;
    pDesk.receiveShadow = true;
    practiceBay.add(pDesk);
    [-1.05, 1.05].forEach((px) => {
      const pLeg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, 1.0), slateMat);
      pLeg.position.set(px, 0.45, 0);
      practiceBay.add(pLeg);
    });
    const practiceTex = makeMonitorScreenTexture(
      '#DC415F',
      'PRACTICE // INTERVIEW STATION',
      ['round: technical_deep_dive', 'mic_vad: listening_clean', 'score_rubric: calibrated'],
      true
    );
    const pScreenFrame = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.92, 0.06), slateMat);
    pScreenFrame.position.set(0, 1.56, -0.26);
    pScreenFrame.castShadow = true;
    const pScreenFace = new THREE.Mesh(
      new THREE.PlaneGeometry(1.46, 0.82),
      new THREE.MeshBasicMaterial({ map: practiceTex })
    );
    pScreenFace.position.set(0, 1.56, -0.228);
    // Camera bezel + boom microphone
    const camLens = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.07, 18), redMat);
    camLens.rotation.x = Math.PI / 2;
    camLens.position.set(0, 2.06, -0.24);
    const micArm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.55, 0.04), aluMat);
    micArm.position.set(-0.82, 1.25, 0.15);
    micArm.rotation.z = -0.35;
    const micHead = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.14, 16), slateMat);
    micHead.position.set(-0.62, 1.52, 0.15);
    micHead.rotation.z = 0.4;
    practiceBay.add(pScreenFrame, pScreenFace, camLens, micArm, micHead);

    // BAY 3 (x = +3.4): BUILD — Modular Engineering Rack & Database Cylinder
    const buildBay = new THREE.Group();
    buildBay.position.set(3.4, -1.0, -0.4);
    scene.add(buildBay);
    const bBench = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.1, 1.2), slateMat);
    bBench.position.y = 0.92;
    bBench.castShadow = true;
    bBench.receiveShadow = true;
    buildBay.add(bBench);
    [-1.0, 1.0].forEach((bx) => {
      const bLeg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.9, 1.0), aluMat);
      bLeg.position.set(bx, 0.45, 0);
      buildBay.add(bLeg);
    });
    // Server & Database Cylinders + Patch Bar
    const dbBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.58, 24), aluMat);
    dbBase.position.set(-0.55, 1.26, -0.1);
    dbBase.castShadow = true;
    const dbRing = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.025, 12, 32), redMat);
    dbRing.rotation.x = Math.PI / 2;
    dbRing.position.set(-0.55, 1.38, -0.1);

    [0, 1, 2].forEach((row) => {
      const mod = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.18, 0.48), row === 1 ? redMat : slateMat);
      mod.position.set(0.45, 1.08 + row * 0.22, -0.12);
      mod.castShadow = true;
      buildBay.add(mod);
    });
    buildBay.add(dbBase, dbRing);

    const camTargets: Record<StudioBayId, { camX: number; lookX: number; spotX: number }> = {
      learn: { camX: -2.9, lookX: -3.35, spotX: -3.35 },
      practice: { camX: 0.0, lookX: 0.0, spotX: 0.0 },
      build: { camX: 2.9, lookX: 3.35, spotX: 3.35 },
    };

    let curCamX = camTargets[targetBayRef.current].camX;
    let curLookX = camTargets[targetBayRef.current].lookX;
    camera.position.set(curCamX, 1.18, 3.85);
    camera.lookAt(curLookX, 0.28, -0.5);

    let visible = true;
    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.02 }
    );
    io.observe(host);

    const onResize = () => {
      const nw = host.clientWidth || 720;
      const nh = host.clientHeight || 380;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer?.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);

    let raf = 0;
    const tick = (now: number) => {
      if (!renderer) return;
      const target = camTargets[targetBayRef.current];
      const lerpAlpha = reducedMotion ? 1 : 0.085;
      curCamX = THREE.MathUtils.lerp(curCamX, target.camX, lerpAlpha);
      curLookX = THREE.MathUtils.lerp(curLookX, target.lookX, lerpAlpha);
      focusSpot.position.x = THREE.MathUtils.lerp(focusSpot.position.x, target.spotX, lerpAlpha);

      camera.position.set(curCamX, 1.18, 3.85);
      camera.lookAt(curLookX, 0.28, -0.5);

      if (!reducedMotion) {
        nodeRoot.rotation.y = Math.sin(now * 0.0008) * 0.3;
      }

      if (visible && !document.hidden) {
        renderer.render(scene, camera);
      }
      if (!reducedMotion) {
        raf = window.requestAnimationFrame(tick);
      } else {
        renderer.render(scene, camera);
      }
    };
    raf = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener('resize', onResize);
      practiceTex.dispose();
      renderer?.dispose();
    };
  }, [reducedMotion]);

  const bayMeta: Record<StudioBayId, { code: string; label: string; caption: string }> = {
    learn: {
      code: '01 / LEARN',
      label: 'Architectural Drafting Bay',
      caption: '14+ roadmaps, code time-machine execution, and AI/ML gap analytics',
    },
    practice: {
      code: '02 / PRACTICE',
      label: 'Assessment & Interview Bay',
      caption: 'Interview room calibration, adaptive panels, and timed coding battles',
    },
    build: {
      code: '03 / BUILD',
      label: 'Systems & Pipeline Workbench',
      caption: '17-lang playground, SQLite studio, Git DAG, and vector RAG pipeline',
    },
  };

  return (
    <div className="overflow-hidden rounded-3xl border border-[var(--border-hairline)] bg-[#19181D] shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#141418] px-4 py-2.5 text-[11px] font-mono">
        <div className="flex items-center gap-2 text-zinc-300">
          <span className="h-2 w-2 rounded-full bg-[#DC415F]" />
          <span>STUDIO FLOOR · 3 CONNECTED WORKSTATIONS</span>
        </div>
        <span className="font-bold text-[#F5B0BE]">{bayMeta[activeBay].code} ACTIVE</span>
      </div>

      {webglReady ? (
        <div ref={hostRef} className="h-[240px] w-full sm:h-[340px]" />
      ) : (
        <div className="flex h-[240px] items-center justify-center bg-[#19181D] p-6 text-center text-xs text-zinc-300 sm:h-[340px]">
          Architectural 3-Bay Studio Blueprint ({bayMeta[activeBay].label})
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#141418] px-4 py-3 text-xs">
        <div className="flex flex-wrap gap-1.5">
          {(['learn', 'practice', 'build'] as const).map((bay) => {
            const active = activeBay === bay;
            return (
              <button
                key={bay}
                type="button"
                onMouseEnter={() => onSelectBay(bay)}
                onFocus={() => onSelectBay(bay)}
                onClick={() => {
                  onSelectBay(bay);
                  onEnterBay(bay);
                }}
                className={`rounded-lg px-3 py-1.5 font-mono text-[11px] font-bold transition-colors ${
                  active
                    ? 'bg-[#DC415F] text-white'
                    : 'bg-white/10 text-zinc-200 hover:bg-white/20'
                }`}
              >
                {bayMeta[bay].code}
              </button>
            );
          })}
        </div>
        <span className="text-[11px] text-zinc-300">{bayMeta[activeBay].caption}</span>
      </div>
    </div>
  );
};

/**
 * InterviewRoomScene3D:
 * Anime-inspired architectural 3D interview suite:
 * Warm slatted cedar acoustic wall, frosted room divider, two-person conference table,
 * centered broadcast camera + desk condenser mic, and crisp display screen clearly
 * labelled as AI Interview Simulation. Skippable anytime.
 */
export const InterviewRoomScene3D: React.FC<{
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
    scene.background = new THREE.Color(0x18171c);
    scene.fog = new THREE.FogExp2(0x18171c, 0.04);

    const w = host.clientWidth || 1000;
    const h = host.clientHeight || 360;
    const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 60);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xfcf6ef, 0x26252b, 1.15));
    const overheadSoftbox = new THREE.DirectionalLight(0xfff5ea, 2.0);
    overheadSoftbox.position.set(1.5, 6.2, 3.0);
    overheadSoftbox.castShadow = true;
    scene.add(overheadSoftbox);

    const panelLamp = new THREE.PointLight(0xffd7b5, 3.2, 10);
    panelLamp.position.set(0, 1.85, -0.6);
    scene.add(panelLamp);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0xe6dfd6, roughness: 0.92, metalness: 0.02 });
    const slatMat = new THREE.MeshStandardMaterial({ color: 0xa67c52, roughness: 0.65, metalness: 0.05 });
    const floorMat = new THREE.MeshStandardMaterial({ color: 0xcab9a4, roughness: 0.72, metalness: 0.05 });
    const tableMat = new THREE.MeshStandardMaterial({ color: 0x25252b, roughness: 0.35, metalness: 0.55 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc415f, roughness: 0.42, metalness: 0.14 });
    const aluMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.25, metalness: 0.85 });

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(28, 18), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.1;
    floor.receiveShadow = true;
    scene.add(floor);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(28, 7, 0.2), wallMat);
    backWall.position.set(0, 2.3, -2.9);
    backWall.receiveShadow = true;
    scene.add(backWall);

    const suiteTrim = new THREE.Mesh(new THREE.BoxGeometry(28, 0.14, 0.24), tableMat);
    suiteTrim.position.set(0, -1.03, -2.87);
    scene.add(suiteTrim);

    [-5.4, 5.4].forEach((wx) => {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 7, 16), wallMat);
      sideWall.position.set(wx, 2.3, 1.2);
      scene.add(sideWall);
    });

    // Architectural framing window/panel on left side of cedar wall & acoustic slats across suite
    for (let i = -14; i <= 14; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.1, 4.4, 0.06), slatMat);
      slat.position.set(i * 0.28, 1.25, -2.76);
      slat.castShadow = true;
      scene.add(slat);
    }

    // Two-person conference / interview desk
    const desk = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.1, 1.45), tableMat);
    desk.position.set(0, -0.15, -0.45);
    desk.castShadow = true;
    desk.receiveShadow = true;
    scene.add(desk);

    [-1.4, 1.4].forEach((tx) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.92, 1.15), aluMat);
      leg.position.set(tx, -0.62, -0.45);
      scene.add(leg);
    });

    // Studio monitor presenting labelled AI Interview Simulation room
    const ivTex = makeMonitorScreenTexture(
      '#DC415F',
      'AI INTERVIEW SIMULATION · SUITE 01',
      ['candidate_cam: waiting_consent', 'acoustic_mic: ready', 'panel_mode: adaptive_rubric'],
      false
    );
    const monBody = new THREE.Mesh(new THREE.BoxGeometry(1.78, 1.02, 0.06), tableMat);
    monBody.position.set(0, 0.56, -0.78);
    monBody.castShadow = true;
    const monFace = new THREE.Mesh(new THREE.PlaneGeometry(1.66, 0.92), new THREE.MeshBasicMaterial({ map: ivTex }));
    monFace.position.set(0, 0.56, -0.748);
    const monStand = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.28, 0.12), aluMat);
    monStand.position.set(0, 0.02, -0.78);
    scene.add(monBody, monFace, monStand);

    // Candidate chair + condenser mic + raspberry-red status strip
    const micPod = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.2, 20), tableMat);
    micPod.position.set(-0.55, 0.0, -0.18);
    const micRing = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.015, 10, 24), redMat);
    micRing.rotation.x = Math.PI / 2;
    micRing.position.set(-0.55, 0.02, -0.18);

    const statusBar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.035, 0.04), redMat);
    statusBar.position.set(0, 1.11, -0.77);
    scene.add(micPod, micRing, statusBar);

    const start = performance.now();
    const durationMs = 1750;
    const easeOutCubic = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

    const onResize = () => {
      const nw = host.clientWidth || 1000;
      const nh = host.clientHeight || 360;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer?.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);

    let raf = 0;
    const tick = (now: number) => {
      if (!renderer) return;
      const rawT = Math.min(1, (now - start) / durationMs);
      const e = easeOutCubic(rawT);

      // Smooth threshold entry into seated conference framing
      camera.position.set(
        THREE.MathUtils.lerp(1.4, 0, e),
        THREE.MathUtils.lerp(0.85, 0.52, e),
        THREE.MathUtils.lerp(4.2, 2.35, e)
      );
      camera.lookAt(0, 0.28, -0.75);

      renderer.render(scene, camera);
      if (rawT < 1) {
        raf = window.requestAnimationFrame(tick);
      } else if (!completedRef.current) {
        completedRef.current = true;
        window.setTimeout(onComplete, 180);
      }
    };
    raf = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      ivTex.dispose();
      renderer?.dispose();
    };
  }, [reducedMotion, onComplete]);

  return (
    <div className="relative overflow-hidden rounded-3xl border border-[var(--border-hairline)] bg-[#18171C] shadow-2xl">
      <div ref={hostRef} className="h-[240px] w-full sm:h-[340px]" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-[#141418]/90 via-[#141418]/50 to-transparent px-5 py-4">
        <div className="flex items-center gap-3 text-white">
          <div className="flex h-8 w-8 items-center justify-center rounded-full border border-[#DC415F]/50 bg-[#DC415F]/20">
            <Mic className="h-4 w-4 text-[#DC415F]" />
          </div>
          <div>
            <div className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#F5B0BE]">
              INTERVIEW SUITE 01 · CAMERA &amp; ACOUSTIC CALIBRATION
            </div>
            <div className="text-xs font-medium text-zinc-200">
              Entering room configuration and consent controls
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onComplete}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-[#18181B]/85 px-3.5 py-1.5 font-mono text-[11px] font-bold text-white hover:border-[#DC415F] hover:text-[#DC415F]"
        >
          <FastForward className="h-3.5 w-3.5 text-[#DC415F]" />
          Enter Studio
        </button>
      </div>
    </div>
  );
};


/**
 * LearnDraftingScene3D:
 * Purposeful 3D architectural drafting table for Learn Hub, Roadmaps, Learn Anything & DSA Academy.
 * Stepped architectural blocks represent structured learning modules and light up with #DC415F
 * as the learner progresses or selects different tracks.
 */
export const LearnDraftingScene3D: React.FC<{
  activeTopicLabel: string;
  stepProgress?: number;
  reducedMotion: boolean;
}> = ({ activeTopicLabel, stepProgress = 1, reducedMotion }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef(stepProgress);
  const [webglReady, setWebglReady] = useState(true);

  useEffect(() => {
    progressRef.current = stepProgress;
  }, [stepProgress]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch {
      setWebglReady(false);
      return;
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1b1a1f);
    const w = host.clientWidth || 440;
    const h = host.clientHeight || 200;
    const camera = new THREE.PerspectiveCamera(36, w / h, 0.1, 40);
    camera.position.set(1.6, 2.15, 4.15);
    camera.lookAt(0, 0.25, 0);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = true;
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xfaf3eb, 0x26242b, 1.15));
    const sun = new THREE.DirectionalLight(0xfff1dc, 1.9);
    sun.position.set(-3, 5, 4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(512, 512);
    scene.add(sun);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0xe6dfd6, roughness: 0.92 });
    const oakMat = new THREE.MeshStandardMaterial({ color: 0xb58d67, roughness: 0.56 });
    const paperMat = new THREE.MeshStandardMaterial({ color: 0xfaf7f4, roughness: 0.82 });
    const slateMat = new THREE.MeshStandardMaterial({ color: 0x27272c, roughness: 0.42, metalness: 0.4 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc415f, roughness: 0.38, metalness: 0.15 });

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(12, 5, 0.2), wallMat);
    backWall.position.set(0, 1.4, -1.8);
    scene.add(backWall);

    const desk = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.12, 2.4), oakMat);
    desk.position.set(0, -0.35, 0);
    desk.receiveShadow = true;
    scene.add(desk);

    const board = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.05, 1.5), paperMat);
    board.position.set(-0.2, -0.25, 0.1);
    board.rotation.x = 0.06;
    scene.add(board);

    // 5 ascending stepped curriculum blocks connected by a drafting rail
    const rail = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.03, 0.05), redMat);
    rail.position.set(-0.1, -0.18, 0.55);
    scene.add(rail);

    const blocks: THREE.Mesh[] = [];
    for (let i = 0; i < 5; i++) {
      const bh = 0.22 + i * 0.14;
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.32, bh, 0.32), i < stepProgress ? redMat : slateMat);
      box.position.set(-1.1 + i * 0.52, -0.22 + bh / 2, 0);
      box.castShadow = true;
      scene.add(box);
      blocks.push(box);
    }

    const loupe = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 12, 28), slateMat);
    loupe.rotation.x = Math.PI / 2;
    loupe.position.set(1.55, -0.2, 0.35);
    scene.add(loupe);

    let raf = 0;
    const render = (now: number) => {
      if (!renderer) return;
      blocks.forEach((b, idx) => {
        const active = idx <= Math.min(4, Math.max(0, progressRef.current));
        b.material = active ? redMat : slateMat;
        if (!reducedMotion && idx === Math.min(4, Math.max(0, progressRef.current))) {
          b.rotation.y = Math.sin(now * 0.0014) * 0.15;
        }
      });
      renderer.render(scene, camera);
      if (!reducedMotion && !document.hidden) {
        raf = window.requestAnimationFrame(render);
      }
    };
    render(performance.now());

    return () => {
      window.cancelAnimationFrame(raf);
      renderer?.dispose();
    };
  }, [reducedMotion, stepProgress]);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[#1B1A1F]">
      {webglReady ? (
        <div ref={hostRef} className="h-[155px] w-full sm:h-[180px]" />
      ) : (
        <div className="flex h-[155px] items-center justify-center text-xs text-zinc-300">
          Architectural Learning Path · {activeTopicLabel}
        </div>
      )}
      <div className="pointer-events-none absolute bottom-2.5 left-3 right-3 flex items-center justify-between rounded-lg bg-[#141418]/80 px-3 py-1 font-mono text-[10px] text-white backdrop-blur-xs">
        <span className="truncate text-[#F5B0BE]">DRAFTING MODULE · {activeTopicLabel.toUpperCase()}</span>
        <span className="shrink-0 text-zinc-300">STAGE {Math.min(5, Math.max(1, stepProgress + 1))}/5</span>
      </div>
    </div>
  );
};

/**
 * BuildRagPipeline3D:
 * Purposeful 4-stage RAG Vector Pipeline bench driven by REAL document/chunk/citation counts.
 */
export const BuildRagPipeline3D: React.FC<{
  docCount: number;
  chunkCount: number;
  retrievedCount: number;
  latencyMs?: number | null;
  reducedMotion: boolean;
}> = ({ docCount, chunkCount, retrievedCount, latencyMs, reducedMotion }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [webglReady, setWebglReady] = useState(true);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch {
      setWebglReady(false);
      return;
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x16161b);
    const w = host.clientWidth || 680;
    const h = host.clientHeight || 190;
    const camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 40);
    camera.position.set(0, 1.85, 5.2);
    camera.lookAt(0, 0.1, 0);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h);
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xf6efe7, 0x222228, 1.2));
    const key = new THREE.DirectionalLight(0xfff1dc, 1.85);
    key.position.set(2, 5, 4);
    scene.add(key);

    const bench = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 0.14, 2.2),
      new THREE.MeshStandardMaterial({ color: 0x25252c, roughness: 0.45, metalness: 0.4 })
    );
    bench.position.y = -0.5;
    scene.add(bench);

    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc415f, roughness: 0.38, metalness: 0.15 });
    const aluMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.3, metalness: 0.78 });
    const dimMat = new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.5, metalness: 0.4 });

    // Connecting architectural bus bar
    const bus = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 0.04, 0.08),
      retrievedCount > 0 ? redMat : dimMat
    );
    bus.position.set(0, -0.1, 0);
    scene.add(bus);

    // 4 physical modules: Docs -> Chunks -> 192D Vectors -> Grounded Citations
    const stageActive = [docCount > 0, chunkCount > 0, chunkCount > 0, retrievedCount > 0];
    const xs = [-2.1, -0.7, 0.7, 2.1];
    const stageMeshes: THREE.Mesh[] = xs.map((x, idx) => {
      const geo =
        idx === 2
          ? new THREE.CylinderGeometry(0.28, 0.28, 0.65, 20)
          : new THREE.BoxGeometry(0.62, 0.52, 0.62);
      const mesh = new THREE.Mesh(geo, stageActive[idx] ? redMat : idx === 0 ? aluMat : dimMat);
      mesh.position.set(x, -0.14, 0);
      scene.add(mesh);
      return mesh;
    });

    let raf = 0;
    const render = (now: number) => {
      if (!renderer) return;
      if (!reducedMotion && !document.hidden) {
        stageMeshes.forEach((m, idx) => {
          if (stageActive[idx]) m.rotation.y = Math.sin(now * 0.001 + idx) * 0.22;
        });
      }
      renderer.render(scene, camera);
      if (!reducedMotion) raf = window.requestAnimationFrame(render);
    };
    render(performance.now());
    return () => {
      window.cancelAnimationFrame(raf);
      renderer?.dispose();
    };
  }, [docCount, chunkCount, retrievedCount, reducedMotion]);

  return (
    <div className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[#16161B]">
      {webglReady ? (
        <div ref={hostRef} className="h-[150px] w-full sm:h-[175px]" />
      ) : (
        <div className="flex h-[150px] items-center justify-center text-xs text-zinc-300">
          4-Stage RAG Vector Pipeline
        </div>
      )}
      <div className="grid grid-cols-4 divide-x divide-white/10 border-t border-white/10 bg-[#141418] text-center font-mono text-[10px]">
        <div className="p-2">
          <div className="text-zinc-400">01 SOURCES</div>
          <div className="font-bold text-white">{docCount} Docs</div>
        </div>
        <div className="p-2">
          <div className="text-zinc-400">02 CHUNKS</div>
          <div className="font-bold text-white">{chunkCount} Chunks</div>
        </div>
        <div className="p-2">
          <div className="text-zinc-400">03 EMBEDDINGS</div>
          <div className="font-bold text-[#F5B0BE]">192D Cosine</div>
        </div>
        <div className="p-2">
          <div className="text-zinc-400">04 RETRIEVED</div>
          <div className="font-bold text-white">
            {retrievedCount > 0 ? `${retrievedCount} Cited${latencyMs ? ` · ${latencyMs}ms` : ''}` : 'Awaiting Query'}
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * TutorDiagramScene3D:
 * Contextual dimensional model for AI Mentor Chat & Tutor Drawer (replaces any mascot imagery).
 */
export const TutorDiagramScene3D: React.FC<{
  topicHint: string;
  language: string;
  reducedMotion: boolean;
}> = ({ topicHint, language, reducedMotion }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const hint = `${topicHint} ${language}`.toLowerCase();
  const mode = hint.includes('tree') || hint.includes('graph')
    ? 'tree'
    : hint.includes('sql') || hint.includes('db') || hint.includes('data')
    ? 'db'
    : 'ast';

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch {
      return;
    }
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x18171c);
    const w = host.clientWidth || 320;
    const h = host.clientHeight || 110;
    const camera = new THREE.PerspectiveCamera(36, w / h, 0.1, 30);
    camera.position.set(1.3, 1.35, 3.2);
    camera.lookAt(0, 0, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h);
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xf6efe7, 0x25242b, 1.3));
    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc415f, roughness: 0.4 });
    const aluMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.3, metalness: 0.7 });
    const grp = new THREE.Group();
    scene.add(grp);

    if (mode === 'tree') {
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), redMat);
      top.position.set(0, 0.35, 0);
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), aluMat);
      l.position.set(-0.45, -0.25, 0);
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), aluMat);
      r.position.set(0.45, -0.25, 0);
      grp.add(top, l, r);
    } else if (mode === 'db') {
      [0, 1, 2].forEach((i) => {
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.16, 20), i === 1 ? redMat : aluMat);
        disc.position.y = -0.28 + i * 0.26;
        grp.add(disc);
      });
    } else {
      [0, 1, 2].forEach((i) => {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(1.15 - i * 0.22, 0.16, 0.55), i === 1 ? redMat : aluMat);
        slab.position.set(0, -0.25 + i * 0.26, 0);
        grp.add(slab);
      });
    }

    let raf = 0;
    const render = (now: number) => {
      if (!renderer) return;
      if (!reducedMotion) grp.rotation.y = Math.sin(now * 0.0008) * 0.35;
      renderer.render(scene, camera);
      if (!reducedMotion && !document.hidden) raf = window.requestAnimationFrame(render);
    };
    render(performance.now());
    return () => {
      window.cancelAnimationFrame(raf);
      renderer?.dispose();
    };
  }, [mode, reducedMotion]);

  return (
    <div className="flex items-center gap-3 overflow-hidden rounded-2xl border border-white/15 bg-[#18171C] p-2.5 text-white">
      <div ref={hostRef} className="h-[74px] w-[132px] shrink-0 overflow-hidden rounded-xl border border-white/10" />
      <div className="min-w-0 text-xs">
        <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#F5B0BE]">
          CONTEXTUAL MODEL · {mode === 'tree' ? 'HIERARCHY DAG' : mode === 'db' ? 'STORAGE PAGES' : `${language.toUpperCase()} AST`}
        </div>
        <div className="mt-0.5 truncate font-display font-bold text-white">
          {topicHint || 'Active Engineering Context'}
        </div>
      </div>
    </div>
  );
};

export type MiniStudioKind = 'archive' | 'timeline' | 'vault' | 'control' | 'question' | 'battle' | 'notes';

/**
 * MiniStudioHeader3D:
 * Distinct lightweight 3D studio treatment per internal screen (Dashboard, Recordings Archive,
 * Question Studio Board, Coding Battle Console, Downloads Vault, Notes Desk).
 */
export const MiniStudioHeader3D: React.FC<{
  kind: MiniStudioKind;
  kicker: string;
  title: string;
  subtitle: string;
  reducedMotion: boolean;
}> = ({ kind, kicker, title, subtitle, reducedMotion }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch {
      return;
    }
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf2efe9);
    const w = host.clientWidth || 220;
    const h = host.clientHeight || 110;
    const camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 28);
    camera.position.set(1.25, 1.15, 3.15);
    camera.lookAt(0, 0.05, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h);
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xfcfcf9, 0x45454d, 1.15));
    const softDir = new THREE.DirectionalLight(0xfefefe, 1.55);
    softDir.position.set(2.2, 4.5, 3.2);
    scene.add(softDir);

    const floorPlinth = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.06, 1.3),
      new THREE.MeshStandardMaterial({ color: 0xe6e3da, roughness: 0.85, metalness: 0.04 })
    );
    floorPlinth.position.y = -0.38;
    scene.add(floorPlinth);

    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc415f, roughness: 0.42, metalness: 0.14 });
    const slateMat = new THREE.MeshStandardMaterial({ color: 0x222328, roughness: 0.36, metalness: 0.72 });
    const aluMat = new THREE.MeshStandardMaterial({ color: 0xd0cfd6, roughness: 0.28, metalness: 0.85 });

    const prop = new THREE.Group();
    scene.add(prop);

    if (kind === 'archive' || kind === 'vault') {
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.56, 0.46), slateMat);
      const bay = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.36, 0.48), aluMat);
      const latch = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.5), redMat);
      latch.position.y = -0.14;
      prop.add(chassis, bay, latch);
    } else if (kind === 'control') {
      const deck = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.12, 0.92), aluMat);
      const encoder = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.18, 28), slateMat);
      encoder.position.set(-0.28, 0.12, 0);
      const notch = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.12), redMat);
      notch.position.set(-0.28, 0.22, -0.07);
      const fader = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.48), redMat);
      fader.position.set(0.32, 0.09, 0);
      prop.add(deck, encoder, notch, fader);
    } else if (kind === 'question' || kind === 'notes') {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.84, 0.09), slateMat);
      frame.rotation.x = -0.22;
      const sheet = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.68, 0.1), aluMat);
      sheet.rotation.x = -0.22;
      const rule = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.055, 0.115), redMat);
      rule.position.set(0, 0.15, 0.02);
      rule.rotation.x = -0.22;
      prop.add(frame, sheet, rule);
    } else if (kind === 'battle') {
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.08, 0.64), slateMat);
      base.position.y = -0.28;
      const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.72, 0.34), aluMat);
      pillarL.position.set(-0.36, 0.08, 0);
      const pillarR = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.72, 0.34), redMat);
      pillarR.position.set(0.36, 0.08, 0);
      prop.add(base, pillarL, pillarR);
    } else {
      [0, 1, 2].forEach((i) => {
        const card = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.1, 0.72), i === 2 ? redMat : aluMat);
        card.position.set(i * 0.05 - 0.05, -0.2 + i * 0.2, 0);
        prop.add(card);
      });
    }

    let raf = 0;
    const render = (now: number) => {
      if (!renderer) return;
      if (!reducedMotion) prop.rotation.y = Math.sin(now * 0.0007) * 0.22;
      renderer.render(scene, camera);
      if (!reducedMotion && !document.hidden) raf = window.requestAnimationFrame(render);
    };
    render(performance.now());
    return () => {
      window.cancelAnimationFrame(raf);
      renderer?.dispose();
    };
  }, [kind, reducedMotion]);

  return (
    <section className="flex flex-wrap items-center justify-between gap-4 overflow-hidden rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-2xs">
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#DC415F]">{kicker}</div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">{title}</h1>
        <p className="max-w-2xl text-xs leading-relaxed text-[var(--ink-secondary)] sm:text-sm">{subtitle}</p>
      </div>
      <div
        ref={hostRef}
        className="h-[104px] w-full shrink-0 overflow-hidden rounded-2xl border border-[#DEDBD2] bg-[#F2EFE9] sm:w-[216px]"
      />
    </section>
  );
};
