import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { FastForward } from 'lucide-react';
import {
  selectEntryVariation,
  type SceneVariationId,
} from '../../services/sceneVariations';

export type StudioFocusMode = 'learn' | 'practice' | 'build';

interface Props {
  activeBay: StudioFocusMode;
  reducedMotion: boolean;
  onSelectBay: (bay: StudioFocusMode) => void;
  onEnterBay: (bay: StudioFocusMode) => void;
}

/** Subtle brushed anodized aluminum roughness/albedo micro-grain */
function makeBrushedMetalTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#d4d4d8';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y++) {
      const shade = 195 + ((y * 37) % 34);
      ctx.fillStyle = `rgb(${shade},${shade},${shade + 2})`;
      ctx.fillRect(0, y, 256, 1);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

/** Soft radial ground contact ambient-occlusion plane */
function makeContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
    grad.addColorStop(0, 'rgba(20, 20, 24, 0.42)');
    grad.addColorStop(0.55, 'rgba(20, 20, 24, 0.16)');
    grad.addColorStop(1, 'rgba(20, 20, 24, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  return new THREE.CanvasTexture(c);
}

/** Clean high-DPI OLED display texture seated inside recessed aluminum monitor bezel */
function makeRecessedDisplayTexture(mode: StudioFocusMode): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 460;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#18181B';
    ctx.fillRect(0, 0, 768, 460);

    // Subtle hairline drafting grid
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= 768; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 460);
      ctx.stroke();
    }
    for (let y = 0; y <= 460; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(768, y);
      ctx.stroke();
    }

    // Minimal editorial bar
    ctx.fillStyle = '#212126';
    ctx.fillRect(0, 0, 768, 42);
    ctx.fillStyle = '#DC415F';
    ctx.fillRect(0, 41, 768, 2);

    ctx.fillStyle = '#DC415F';
    ctx.beginPath();
    ctx.arc(24, 21, 5, 0, Math.PI * 2);
    ctx.fill();

    const headerMap: Record<StudioFocusMode, string> = {
      learn: '01 / LEARN STUDIO · PATHWAYS & TRACE',
      practice: '02 / PRACTICE SUITE · INTERVIEW CALIBRATION',
      build: '03 / BUILD WORKBENCH · PLAYGROUND & RAG',
    };
    const linesMap: Record<StudioFocusMode, string[]> = {
      learn: [
        'stage 02 -> functions, scope & comprehensions',
        'def trace_step(frame, vars):',
        '  return frame.inspect_bindings(vars)',
        'status: 3 stages mapped · ready to inspect',
      ],
      practice: [
        'room_check -> acoustic mic & optics calibrated',
        'evaluation = rubric.score(response, trace)',
        'if room.mode == "human": stream.attach(peer)',
        'status: assessment console ready',
      ],
      build: [
        'workbench -> 17 languages · sqlite · git · rag',
        'chunks = index_document(doc, dim=192)',
        'results = vector_search(query, top_k=4)',
        'status: isolated execution sandbox armed',
      ],
    };

    ctx.fillStyle = '#E4E4E7';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(headerMap[mode], 42, 25);

    linesMap[mode].forEach((ln, idx) => {
      const y = 104 + idx * 52;
      if (idx === 1 || idx === 2) {
        ctx.fillStyle = 'rgba(220, 65, 95, 0.09)';
        ctx.fillRect(28, y - 24, 460, 36);
      }
      ctx.fillStyle = idx === 1 ? '#F4F4F5' : '#A1A1AA';
      ctx.font = '15px monospace';
      ctx.fillText(`${String(idx + 1).padStart(2, '0')}   ${ln}`, 42, y);
    });

    // Right inspector panel inside the recessed screen
    ctx.strokeStyle = 'rgba(228,228,231,0.16)';
    ctx.strokeRect(512, 76, 224, 344);
    ctx.fillStyle = '#1E1E24';
    ctx.fillRect(512, 76, 224, 344);
    ctx.fillStyle = '#DC415F';
    ctx.fillRect(512, 76, 224, 3);

    ctx.fillStyle = '#D4D4D8';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('INSPECTOR SIGNAL', 532, 112);

    [0, 1, 2, 3].forEach((bar) => {
      ctx.fillStyle = bar === 1 ? '#DC415F' : '#3F3F46';
      ctx.fillRect(532, 140 + bar * 56, bar === 1 ? 156 : 112 + bar * 14, 16);
      ctx.fillStyle = '#71717A';
      ctx.fillRect(532, 162 + bar * 56, 86, 7);
    });
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * StudioHardwareScene:
 * Physically crafted architectural workstation replacing flat box monitors and glowing blocks.
 * Built with:
 * - Chamfered machined aluminum display housing with 4 real recessed bezel rails and smoked glass reflection
 * - Warm ceramic desk slab resting on brushed steel trestle legs + grounded radial AO contact shadows
 * - Swappable precision bay hardware beside the display (Drafting scale, Acoustic lens/mic, Compute blades)
 * - 3 subtle art-directed entry camera/light variations without moving UI controls
 */
export const StudioHardwareScene: React.FC<Props> = ({
  activeBay,
  reducedMotion,
  onSelectBay,
  onEnterBay,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const bayRef = useRef<StudioFocusMode>(activeBay);
  const entry = useMemo(() => selectEntryVariation('home_studio'), []);
  const [variation] = useState<SceneVariationId>(entry.variation);
  const [skipped, setSkipped] = useState(reducedMotion);
  const [settled, setSettled] = useState(reducedMotion);
  const [webglReady, setWebglReady] = useState(true);

  const screenTexRef = useRef<Record<StudioFocusMode, THREE.CanvasTexture> | null>(null);
  const displayMeshRef = useRef<THREE.Mesh | null>(null);

  useEffect(() => {
    bayRef.current = activeBay;
    if (screenTexRef.current && displayMeshRef.current) {
      const mat = displayMeshRef.current.material as THREE.MeshBasicMaterial;
      mat.map = screenTexRef.current[activeBay];
      mat.needsUpdate = true;
    }
  }, [activeBay]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglReady(false);
      return;
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf1efe9);
    scene.fog = new THREE.Fog(0xf1efe9, 9.5, 22);

    const w = host.clientWidth || 720;
    const h = host.clientHeight || 380;
    const camera = new THREE.PerspectiveCamera(35, w / h, 0.1, 45);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(w, h);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    // Calm neutral softbox studio daylight — zero yellow/orange tint, zero neon rim light
    scene.add(new THREE.HemisphereLight(0xfafaf8, 0x4b4b52, 1.12));

    const keySoftbox = new THREE.DirectionalLight(0xfefefe, 1.75);
    keySoftbox.position.set(2.8, 5.6, 4.2);
    keySoftbox.castShadow = true;
    keySoftbox.shadow.mapSize.set(512, 512);
    keySoftbox.shadow.camera.near = 1;
    keySoftbox.shadow.camera.far = 16;
    keySoftbox.shadow.camera.left = -3.8;
    keySoftbox.shadow.camera.right = 3.8;
    keySoftbox.shadow.camera.top = 3.5;
    keySoftbox.shadow.camera.bottom = -3.5;
    keySoftbox.shadow.bias = -0.0005;
    scene.add(keySoftbox);

    const fillBounce = new THREE.DirectionalLight(0xeef0f4, 0.55);
    fillBounce.position.set(-4.2, 2.5, 2.0);
    scene.add(fillBounce);

    const brushedTex = makeBrushedMetalTexture();
    const aoTex = makeContactShadowTexture();

    // Physical materials
    const ceramicWallMat = new THREE.MeshStandardMaterial({ color: 0xebe8e0, roughness: 0.92, metalness: 0.02 });
    const floorMat = new THREE.MeshStandardMaterial({ color: 0xe2dfd7, roughness: 0.88, metalness: 0.03 });
    const deskMat = new THREE.MeshStandardMaterial({ color: 0xf7f5f0, roughness: 0.72, metalness: 0.04 });
    const darkAnodizedMat = new THREE.MeshStandardMaterial({
      color: 0x202126,
      roughness: 0.36,
      metalness: 0.78,
      roughnessMap: brushedTex,
    });
    const rawAluMat = new THREE.MeshStandardMaterial({
      color: 0xd0cfd6,
      roughness: 0.28,
      metalness: 0.86,
      roughnessMap: brushedTex,
    });
    const glassCoverMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.12,
      metalness: 0.05,
      clearcoat: 0.92,
      clearcoatRoughness: 0.12,
      transparent: true,
      opacity: 0.11,
      depthWrite: false,
    });
    const raspberryDetentMat = new THREE.MeshStandardMaterial({ color: 0xdc415f, roughness: 0.42, metalness: 0.16 });

    // Architectural studio envelope (neutral daylight plaster wall + dado rail + matte floor)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 18), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.05;
    floor.receiveShadow = true;
    scene.add(floor);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(22, 7.5, 0.2), ceramicWallMat);
    backWall.position.set(0, 2.5, -2.1);
    backWall.receiveShadow = true;
    scene.add(backWall);

    const dadoRule = new THREE.Mesh(new THREE.BoxGeometry(16, 0.03, 0.06), darkAnodizedMat);
    dadoRule.position.set(0, -1.02, -1.98);
    scene.add(dadoRule);

    // Desk assembly with chamfered front lip & steel legs
    const studioGroup = new THREE.Group();
    scene.add(studioGroup);

    const deskSlab = new THREE.Mesh(new THREE.BoxGeometry(4.35, 0.11, 1.95), deskMat);
    deskSlab.position.set(0, -0.05, 0.05);
    deskSlab.castShadow = true;
    deskSlab.receiveShadow = true;
    studioGroup.add(deskSlab);

    const deskSubFrame = new THREE.Mesh(new THREE.BoxGeometry(4.18, 0.05, 1.78), darkAnodizedMat);
    deskSubFrame.position.set(0, -0.12, 0.05);
    studioGroup.add(deskSubFrame);

    [-1.85, 1.85].forEach((lx) => {
      [-0.72, 0.72].forEach((lz) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.03, 0.92, 16), darkAnodizedMat);
        leg.position.set(lx, -0.59, lz);
        leg.castShadow = true;
        studioGroup.add(leg);
      });
    });

    // Helper: grounded soft contact shadow plane directly atop desk surface
    const addDeskContactShadow = (x: number, z: number, sx: number, sz: number) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(sx, sz),
        new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, depthWrite: false })
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.008, z);
      studioGroup.add(m);
    };

    // PRECISION RECESSED MONITOR HOUSING (4-rail extruded cavity bezel + aluminum spine + glass reflection)
    const monitorRig = new THREE.Group();
    monitorRig.position.set(-0.28, 0, -0.34);
    studioGroup.add(monitorRig);
    addDeskContactShadow(-0.28, -0.34, 1.15, 0.65);

    const standFoot = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.028, 0.48), rawAluMat);
    standFoot.position.set(0, 0.02, 0.05);
    standFoot.castShadow = true;
    standFoot.receiveShadow = true;

    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.88, 0.07), rawAluMat);
    spine.position.set(0, 0.45, -0.14);
    spine.rotation.x = 0.08;
    spine.castShadow = true;

    // Machined display housing centered at (0, 0.86, 0)
    const housingGroup = new THREE.Group();
    housingGroup.position.set(0, 0.86, 0);
    housingGroup.rotation.x = -0.04;

    const dispW = 2.08;
    const dispH = 1.24;
    const bezelT = 0.075;
    const housingD = 0.11;

    const backChassis = new THREE.Mesh(new THREE.BoxGeometry(dispW + bezelT * 2, dispH + bezelT * 2, 0.055), darkAnodizedMat);
    backChassis.position.z = -housingD * 0.5;
    backChassis.castShadow = true;

    const topBezel = new THREE.Mesh(new THREE.BoxGeometry(dispW + bezelT * 2, bezelT, housingD), darkAnodizedMat);
    topBezel.position.set(0, dispH / 2 + bezelT / 2, 0);
    const botBezel = new THREE.Mesh(new THREE.BoxGeometry(dispW + bezelT * 2, bezelT + 0.025, housingD), darkAnodizedMat);
    botBezel.position.set(0, -(dispH / 2 + bezelT / 2 + 0.012), 0);
    const leftBezel = new THREE.Mesh(new THREE.BoxGeometry(bezelT, dispH, housingD), darkAnodizedMat);
    leftBezel.position.set(-(dispW / 2 + bezelT / 2), 0, 0);
    const rightBezel = new THREE.Mesh(new THREE.BoxGeometry(bezelT, dispH, housingD), darkAnodizedMat);
    rightBezel.position.set(dispW / 2 + bezelT / 2, 0, 0);

    // Subtle machined camera/sensor aperture centered in top bezel + tiny #DC415F indicator pip
    const lensRing = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 16), rawAluMat);
    lensRing.rotation.x = Math.PI / 2;
    lensRing.position.set(0, dispH / 2 + bezelT / 2, housingD / 2 + 0.004);
    const ledPip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.014, 0.014), raspberryDetentMat);
    ledPip.position.set(dispW / 2 - 0.12, -(dispH / 2 + bezelT / 2 + 0.012), housingD / 2 + 0.004);

    // Recessed Display Plane inside the bezel cavity + Physical Clearcoat Glass Pane slightly ahead
    const textures = {
      learn: makeRecessedDisplayTexture('learn'),
      practice: makeRecessedDisplayTexture('practice'),
      build: makeRecessedDisplayTexture('build'),
    };
    screenTexRef.current = textures;

    const screenPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(dispW - 0.02, dispH - 0.02),
      new THREE.MeshBasicMaterial({ map: textures[bayRef.current] })
    );
    screenPlane.position.z = -0.014;
    displayMeshRef.current = screenPlane;

    const glassCover = new THREE.Mesh(new THREE.PlaneGeometry(dispW, dispH), glassCoverMat);
    glassCover.position.z = 0.025;

    housingGroup.add(
      backChassis,
      topBezel,
      botBezel,
      leftBezel,
      rightBezel,
      lensRing,
      ledPip,
      screenPlane,
      glassCover
    );
    monitorRig.add(standFoot, spine, housingGroup);

    // FOREGROUND WORKSTATION INPUT DECK + TACTILE ACTUATOR PAD
    addDeskContactShadow(-0.28, 0.44, 1.38, 0.56);
    const keyDeck = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.036, 0.4), rawAluMat);
    keyDeck.position.set(-0.34, 0.024, 0.42);
    keyDeck.castShadow = true;
    const keyCavity = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.018, 0.31), darkAnodizedMat);
    keyCavity.position.set(-0.34, 0.044, 0.42);
    const accentKeycap = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.022, 0.065), raspberryDetentMat);
    accentKeycap.position.set(0.12, 0.052, 0.52);
    studioGroup.add(keyDeck, keyCavity, accentKeycap);

    // RIGHT BAY: PRECISION MODULAR COMPUTE CHASSIS & ROTARY DIAL (replaces generic blocks)
    const moduleGroup = new THREE.Group();
    moduleGroup.position.set(1.36, 0, -0.08);
    studioGroup.add(moduleGroup);
    addDeskContactShadow(1.36, -0.08, 1.05, 1.05);

    const chassisBase = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.72), darkAnodizedMat);
    chassisBase.position.y = 0.035;
    chassisBase.castShadow = true;
    moduleGroup.add(chassisBase);

    const fins: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.52, 0.56), i === 1 ? raspberryDetentMat : rawAluMat);
      blade.position.set(-0.24 + i * 0.16, 0.32, -0.04);
      blade.castShadow = true;
      moduleGroup.add(blade);
      fins.push(blade);
    }

    // Milled aluminum rotary dial beside chassis
    const dialBase = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.055, 28), darkAnodizedMat);
    dialBase.position.set(0.05, 0.035, 0.52);
    dialBase.castShadow = true;
    const dialNotch = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.02, 0.09), raspberryDetentMat);
    dialNotch.position.set(0.05, 0.068, 0.45);
    moduleGroup.add(dialBase, dialNotch);

    // Milled trace conduit linking compute chassis -> monitor spine
    const conduit = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.02, 0.045), raspberryDetentMat);
    conduit.position.set(0.72, 0.014, -0.22);
    studioGroup.add(conduit);

    // Camera choreography for 3 intentional art-directed variations + bay framing
    const bayOffset: Record<StudioFocusMode, number> = {
      learn: -0.35,
      practice: -0.05,
      build: 0.42,
    };

    const variationPos: Record<SceneVariationId, { startPos: THREE.Vector3; startLook: THREE.Vector3 }> = {
      overhead_arc: { startPos: new THREE.Vector3(0.45, 2.35, 4.9), startLook: new THREE.Vector3(0.15, 0.55, -0.25) },
      horizon_glide: { startPos: new THREE.Vector3(0.0, 0.38, 4.4), startLook: new THREE.Vector3(0.1, 0.48, -0.25) },
      lateral_inspect: { startPos: new THREE.Vector3(-1.85, 1.15, 4.3), startLook: new THREE.Vector3(0.15, 0.58, -0.25) },
    };

    const endLook = new THREE.Vector3(0.18 + bayOffset[bayRef.current] * 0.45, 0.62, -0.22);
    const startCam = variationPos[variation].startPos;
    const startLook = variationPos[variation].startLook;

    const animStart = performance.now();
    const animMs = entry.isRepeatVisit ? 580 : 1200;
    const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

    let pointerX = 0;
    let pointerY = 0;
    const onPointerMove = (ev: PointerEvent) => {
      const r = host.getBoundingClientRect();
      pointerX = ((ev.clientX - r.left) / Math.max(1, r.width) - 0.5) * 2;
      pointerY = ((ev.clientY - r.top) / Math.max(1, r.height) - 0.5) * 2;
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
      const nw = host.clientWidth || 720;
      const nh = host.clientHeight || 380;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer?.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);

    let curPanX = bayOffset[bayRef.current];
    let raf = 0;
    const tick = (now: number) => {
      if (!renderer) return;
      const forceEnd = reducedMotion || skipped;
      const p = forceEnd ? 1 : Math.min(1, (now - animStart) / animMs);
      const e = easeOut(p);

      const targetPan = bayOffset[bayRef.current];
      curPanX = THREE.MathUtils.lerp(curPanX, targetPan, forceEnd ? 1 : 0.1);

      const targetCam = new THREE.Vector3(
        0.16 + curPanX * 0.55 + pointerX * 0.14,
        0.96 - pointerY * 0.06,
        3.95
      );
      camera.position.lerpVectors(startCam, targetCam, e);

      endLook.set(0.16 + curPanX * 0.35, 0.58, -0.22);
      const lookNow = new THREE.Vector3().lerpVectors(startLook, endLook, e);
      camera.lookAt(lookNow);

      // Subtle light sweep during lateral/overhead arrival without jumpy highlights
      keySoftbox.position.x = 2.2 + (1 - e) * (variation === 'lateral_inspect' ? -3.0 : 1.4);

      if (p >= 1 && !settled) setSettled(true);
      if (visible && !document.hidden) renderer.render(scene, camera);

      if (!reducedMotion && !document.hidden) {
        raf = window.requestAnimationFrame(tick);
      }
    };

    if (reducedMotion) {
      tick(animStart + animMs);
    } else {
      raf = window.requestAnimationFrame(tick);
    }

    return () => {
      window.cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      Object.values(textures).forEach((t) => t.dispose());
      brushedTex.dispose();
      aoTex.dispose();
      renderer?.dispose();
    };
  }, [entry.isRepeatVisit, reducedMotion, settled, skipped, variation]);

  const bayMeta: Record<StudioFocusMode, { code: string; title: string; spec: string }> = {
    learn: {
      code: '01 / LEARN',
      title: 'Drafting & Code Time Machine',
      spec: 'Interactive paths & live memory trace',
    },
    practice: {
      code: '02 / PRACTICE',
      title: 'Calibrated Interview Rig',
      spec: 'AI panels & multi-user WebRTC rooms',
    },
    build: {
      code: '03 / BUILD',
      title: 'Modular Engineering Chassis',
      spec: '17-lang playground, SQLite & RAG',
    },
  };

  return (
    <div
      data-testid="studio-hardware-scene"
      data-variation={variation}
      className="relative overflow-hidden rounded-3xl border border-[#DFDDD6] bg-[#F1EFE9] shadow-[0_18px_48px_-24px_rgba(24,24,27,0.18)]"
    >
      {/* Top Precision Housing Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DEDBD2] bg-[#FAF9F6] px-4 py-2.5 font-mono text-[11px] text-[#5E5E66]">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[#DC415F]" />
          <span className="font-bold text-[#1D1D20]">STUDIO RIG · {bayMeta[activeBay].code}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden sm:inline">{bayMeta[activeBay].spec}</span>
          {!settled && !reducedMotion && (
            <button
              type="button"
              onClick={() => {
                setSkipped(true);
                setSettled(true);
              }}
              className="inline-flex items-center gap-1 rounded-full border border-[#DFDDD6] bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#1D1D20] hover:border-[#DC415F]"
            >
              <FastForward className="h-3 w-3 text-[#DC415F]" />
              Skip
            </button>
          )}
        </div>
      </div>

      {/* Main 3D Display Housing Viewport (or clean SVG elevation fallback) */}
      {webglReady ? (
        <div ref={hostRef} className="h-[235px] w-full sm:h-[315px]" />
      ) : (
        <svg viewBox="0 0 640 310" className="h-[235px] w-full bg-[#F1EFE9] sm:h-[315px]" aria-hidden="true">
          <rect x="60" y="232" width="520" height="16" rx="3" fill="#202126" />
          <rect x="145" y="48" width="280" height="168" rx="6" fill="#202126" />
          <rect x="157" y="60" width="256" height="144" rx="2" fill="#18181B" />
          <line x1="157" y1="88" x2="413" y2="88" stroke="#DC415F" strokeWidth="2" />
          <rect x="455" y="138" width="90" height="92" rx="4" fill="#D0CFD6" />
        </svg>
      )}

      {/* Grounded Destination Bay Dock directly beneath the Studio Housing */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DEDBD2] bg-[#FAF9F6] px-4 py-2.5">
        <div className="flex flex-wrap gap-1.5">
          {(['learn', 'practice', 'build'] as const).map((bay) => {
            const active = activeBay === bay;
            return (
              <button
                key={bay}
                type="button"
                data-testid={`studio-bay-btn-${bay}`}
                onMouseEnter={() => onSelectBay(bay)}
                onFocus={() => onSelectBay(bay)}
                onClick={() => {
                  onSelectBay(bay);
                  onEnterBay(bay);
                }}
                className={`rounded-xl px-3 py-1.5 font-mono text-[11px] font-bold transition-colors ${
                  active
                    ? 'bg-[#1D1D20] text-white'
                    : 'border border-[#DFDDD6] bg-white text-[#5E5E66] hover:border-[#DC415F] hover:text-[#1D1D20]'
                }`}
              >
                {bayMeta[bay].code}
              </button>
            );
          })}
        </div>
        <span className="font-mono text-[10px] uppercase tracking-wider text-[#7A7A82]">
          {bayMeta[activeBay].title}
        </span>
      </div>
    </div>
  );
};
