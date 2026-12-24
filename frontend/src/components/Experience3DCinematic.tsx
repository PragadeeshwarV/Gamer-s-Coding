import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { cinematicAudio } from '@engine/cinematicAudio';
import type { CinematicSequenceSpec } from '../services/cinematicCatalog';
import type { RotatedQuote } from '../services/quoteEngine';
import { GCLogo, GCWordmark, MayuraEmblem, SectionLogo } from './BrandSystem';
import { MayuraMascot } from './MayuraMascot';

const ANIMATED_FEATURE_PREVIEWS = [
  { label: 'Visual Programming', section: 'learn' as const, demo: 'a = 10 -> 20' },
  { label: 'Code Studio', section: 'code_studio' as const, demo: 'total += x' },
  { label: 'Step-by-Step Tracing', section: 'tutorials' as const, demo: 'Step 1 -> 2 -> 3' },
  { label: 'Mayura AI Tutor', section: 'chat' as const, demo: 'Guided Hints' },
  { label: 'Coding Challenges', section: 'challenges' as const, demo: 'Tests Pass' },
];

export type CinematicMode = 'opening' | 'closing';

interface Props {
  sequence: CinematicSequenceSpec;
  quote: RotatedQuote;
  dailyChallenge?: RotatedQuote | null;
  isFirstVisit?: boolean;
  reducedMotion: boolean;
  onClose: () => void;
}

const FADE_DURATION_MS = 650;

type CinematicViewportMode = 'desktop' | 'tablet' | 'mobile_portrait' | 'mobile_landscape';

function getCinematicViewportMode(w: number, h: number): CinematicViewportMode {
  const aspect = w / Math.max(1, h);
  if (w >= 1024 && aspect >= 1.15) return 'desktop';
  if (h < 520 && aspect >= 1.15) return 'mobile_landscape';
  if (w < 640 && aspect < 1.0) return 'mobile_portrait';
  return 'tablet';
}

function isWebGLSupported(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl2') || canvas.getContext('webgl')) as
      | WebGL2RenderingContext
      | WebGLRenderingContext
      | null;
    if (!gl) return false;
    // Release the probe context immediately so it never consumes a device context slot.
    try {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      // ignore missing extension
    }
    return true;
  } catch {
    return false;
  }
}

function easeOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - x, 3);
}

function easeInOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/** Generate procedural softbox reflections so brushed metal & plumage catch natural highlights. */
function createStudioEnvironment(renderer: THREE.WebGLRenderer, rimHex: number, accentHex: number): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x0b1220);

  const softboxMatA = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const softboxA = new THREE.Mesh(new THREE.PlaneGeometry(8, 4), softboxMatA);
  softboxA.position.set(0, 6, 4);
  softboxA.lookAt(0, 0, 0);
  envScene.add(softboxA);

  const softboxMatB = new THREE.MeshBasicMaterial({ color: rimHex });
  const softboxB = new THREE.Mesh(new THREE.PlaneGeometry(6, 5), softboxMatB);
  softboxB.position.set(-6, 2, -2);
  softboxB.lookAt(0, 0, 0);
  envScene.add(softboxB);

  const softboxMatC = new THREE.MeshBasicMaterial({ color: accentHex });
  const softboxC = new THREE.Mesh(new THREE.PlaneGeometry(5, 4), softboxMatC);
  softboxC.position.set(6, 1.5, -2);
  softboxC.lookAt(0, 0, 0);
  envScene.add(softboxC);

  const rt = pmrem.fromScene(envScene, 0.04);
  softboxMatA.dispose();
  softboxMatB.dispose();
  softboxMatC.dispose();
  pmrem.dispose();
  return rt.texture;
}

function buildFeatherShape(width: number, length: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(-width * 0.45, length * 0.35, -width * 0.62, length * 0.78, 0, length);
  s.bezierCurveTo(width * 0.62, length * 0.78, width * 0.45, length * 0.35, 0, 0);
  return s;
}

function shapeFromSVGCoords(coords: Array<[number, number]>, scale = 0.032): THREE.Shape {
  const s = new THREE.Shape();
  coords.forEach(([x, y], idx) => {
    const px = (x - 32) * scale;
    const py = (32 - y) * scale;
    if (idx === 0) s.moveTo(px, py);
    else s.lineTo(px, py);
  });
  s.closePath();
  return s;
}

/**
 * Architectural 3D Dual-Chamfer GC Monogram extruded directly from master vector coordinates.
 */
function buildArchitecturalGC(): {
  root: THREE.Group;
  monolith: THREE.Group;
  gMesh: THREE.Mesh;
  cMesh: THREE.Mesh;
  wedgeMesh: THREE.Mesh;
} {
  const root = new THREE.Group();

  const plinthMat = new THREE.MeshStandardMaterial({
    color: 0x131c2e,
    metalness: 0.78,
    roughness: 0.28,
  });
  const titaniumGMat = new THREE.MeshPhysicalMaterial({
    color: 0x475569,
    metalness: 0.88,
    roughness: 0.22,
    clearcoat: 0.4,
    clearcoatRoughness: 0.18,
  });
  const emeraldCMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f766e,
    metalness: 0.78,
    roughness: 0.2,
    clearcoat: 0.48,
    clearcoatRoughness: 0.16,
  });
  const bronzeWedgeMat = new THREE.MeshPhysicalMaterial({
    color: 0xd4943a,
    metalness: 0.86,
    roughness: 0.19,
    clearcoat: 0.38,
    clearcoatRoughness: 0.18,
  });

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.98, 0.11, 56), plinthMat);
  plinth.position.y = 0.055;
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  root.add(plinth);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.87, 0.87, 0.02, 56), emeraldCMat);
  collar.position.y = 0.105;
  root.add(collar);

  const monolith = new THREE.Group();
  monolith.position.y = 0.91;
  root.add(monolith);

  const gCoords: Array<[number, number]> = [
    [52, 15], [45, 8], [17, 8], [8, 17], [8, 47], [17, 56], [47, 56], [56, 47],
    [56, 28.5], [34, 28.5], [32, 30.5], [32, 33.5], [34, 35.5], [48, 35.5],
    [48, 44], [44.5, 47.5], [20, 47.5], [16.5, 44], [16.5, 20], [20, 16.5],
    [42.5, 16.5], [46.5, 20.5],
  ];
  const gGeom = new THREE.ExtrudeGeometry(shapeFromSVGCoords(gCoords), {
    depth: 0.34,
    bevelEnabled: true,
    bevelThickness: 0.036,
    bevelSize: 0.028,
    bevelSegments: 4,
  });
  gGeom.translate(0, 0, -0.17);
  const gMesh = new THREE.Mesh(gGeom, titaniumGMat);
  gMesh.castShadow = true;
  gMesh.receiveShadow = true;
  monolith.add(gMesh);

  const cCoords: Array<[number, number]> = [
    [42.5, 19.5], [44.5, 21.5], [44.5, 25], [27.5, 25], [25, 27.5],
    [25, 36.5], [27.5, 39], [44.5, 39], [44.5, 42.5], [42.5, 44.5],
    [23, 44.5], [19.5, 41], [19.5, 23], [23, 19.5],
  ];
  const cGeom = new THREE.ExtrudeGeometry(shapeFromSVGCoords(cCoords), {
    depth: 0.28,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.024,
    bevelSegments: 4,
  });
  cGeom.translate(0, 0, -0.14);
  const cMesh = new THREE.Mesh(cGeom, emeraldCMat);
  cMesh.position.z = 0.045;
  cMesh.castShadow = true;
  cMesh.receiveShadow = true;
  monolith.add(cMesh);

  const wedgeCoords: Array<[number, number]> = [
    [33.6, 29.2], [39.2, 29.2], [39.2, 34.8], [33.6, 34.8], [32, 33.2], [32, 30.8],
  ];
  const wedgeGeom = new THREE.ExtrudeGeometry(shapeFromSVGCoords(wedgeCoords), {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.016,
    bevelSegments: 3,
  });
  wedgeGeom.translate(0, 0, -0.11);
  const wedgeMesh = new THREE.Mesh(wedgeGeom, bronzeWedgeMat);
  wedgeMesh.position.z = 0.095;
  wedgeMesh.castShadow = true;
  monolith.add(wedgeMesh);

  return { root, monolith, gMesh, cMesh, wedgeMesh };
}

/** Anatomically proportioned, articulated 3D Mayura Peacock grounded on y = 0. */
function buildAnatomicalMayura() {
  const root = new THREE.Group();

  const cobaltPlumage = new THREE.MeshStandardMaterial({ color: 0x173a8f, metalness: 0.42, roughness: 0.26 });
  const peacockTeal = new THREE.MeshStandardMaterial({ color: 0x0b6b63, metalness: 0.48, roughness: 0.24 });
  const emeraldBlade = new THREE.MeshStandardMaterial({ color: 0x0f8a78, metalness: 0.36, roughness: 0.32, side: THREE.DoubleSide });
  const darkBronzeBlade = new THREE.MeshStandardMaterial({ color: 0x115e59, metalness: 0.4, roughness: 0.36, side: THREE.DoubleSide });
  const wingCovertMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, metalness: 0.28, roughness: 0.42, side: THREE.DoubleSide });
  const amberGold = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.68, roughness: 0.24 });
  const turquoiseEye = new THREE.MeshStandardMaterial({ color: 0x14b8a6, metalness: 0.45, roughness: 0.22 });
  const creamFace = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
  const pupilObsidian = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.12 });
  const tarsusBronze = new THREE.MeshStandardMaterial({ color: 0x78562a, roughness: 0.55, metalness: 0.15 });
  const beakHorn = new THREE.MeshStandardMaterial({ color: 0xb48a46, roughness: 0.38, metalness: 0.25 });

  const hipPivot = new THREE.Group();
  hipPivot.position.set(0, 0.56, 0);
  root.add(hipPivot);

  const torsoAxis = new THREE.Group();
  torsoAxis.rotation.x = 0.32;
  hipPivot.add(torsoAxis);

  const bodyProfile = [
    new THREE.Vector2(0.0, -0.44),
    new THREE.Vector2(0.16, -0.38),
    new THREE.Vector2(0.28, -0.18),
    new THREE.Vector2(0.32, 0.04),
    new THREE.Vector2(0.26, 0.28),
    new THREE.Vector2(0.14, 0.42),
    new THREE.Vector2(0.0, 0.46),
  ];
  const torsoGeom = new THREE.LatheGeometry(bodyProfile, 32);
  torsoGeom.scale(0.86, 1.0, 1.12);
  const torsoMesh = new THREE.Mesh(torsoGeom, cobaltPlumage);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torsoAxis.add(torsoMesh);

  const keelMesh = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 20), peacockTeal);
  keelMesh.scale.set(0.85, 1.18, 0.72);
  keelMesh.position.set(0, 0.08, 0.19);
  keelMesh.castShadow = true;
  torsoAxis.add(keelMesh);

  const buildLeg = (side: -1 | 1): THREE.Group => {
    const legRoot = new THREE.Group();
    legRoot.position.set(side * 0.115, 0.52, -0.02);

    const thigh = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.2, 16), cobaltPlumage);
    thigh.rotation.x = Math.PI;
    thigh.position.set(0, -0.08, 0.01);
    thigh.castShadow = true;
    legRoot.add(thigh);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.016, 0.34, 12), tarsusBronze);
    shin.position.set(0, -0.32, -0.01);
    shin.castShadow = true;
    legRoot.add(shin);

    const footGroup = new THREE.Group();
    footGroup.position.set(0, -0.505, 0.01);
    [-0.36, 0, 0.36].forEach((toeYaw) => {
      const toe = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.008, 0.13, 8), tarsusBronze);
      toe.rotation.x = Math.PI / 2;
      toe.rotation.z = -toeYaw;
      toe.position.set(Math.sin(toeYaw) * 0.055, 0.005, Math.cos(toeYaw) * 0.055);
      toe.castShadow = true;
      footGroup.add(toe);
    });
    const backToe = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.008, 0.08, 8), tarsusBronze);
    backToe.rotation.x = Math.PI / 2;
    backToe.position.set(0, 0.005, -0.04);
    footGroup.add(backToe);

    legRoot.add(footGroup);
    return legRoot;
  };

  const legL = buildLeg(-1);
  const legR = buildLeg(1);
  root.add(legL, legR);

  const buildWing = (side: -1 | 1): THREE.Group => {
    const wing = new THREE.Group();
    wing.position.set(side * 0.25, 0.24, 0.04);
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 14), cobaltPlumage);
    shoulder.scale.set(0.65, 1.3, 1.0);
    shoulder.position.set(side * 0.02, -0.08, -0.06);
    shoulder.castShadow = true;
    wing.add(shoulder);

    const bladeGeom = new THREE.ExtrudeGeometry(buildFeatherShape(0.12, 0.56), {
      depth: 0.012,
      bevelEnabled: false,
    });
    for (let f = 0; f < 5; f++) {
      const blade = new THREE.Mesh(bladeGeom, f % 2 === 0 ? wingCovertMat : peacockTeal);
      blade.rotation.x = Math.PI * 0.62;
      blade.rotation.z = side * (-0.06 - f * 0.065);
      blade.position.set(side * (0.03 + f * 0.008), -0.06 - f * 0.035, -0.04 - f * 0.03);
      blade.castShadow = true;
      wing.add(blade);
    }
    return wing;
  };

  const wingL = buildWing(-1);
  const wingR = buildWing(1);
  torsoAxis.add(wingL, wingR);

  const neckLower = new THREE.Group();
  neckLower.position.set(0, 0.36, 0.16);
  torsoAxis.add(neckLower);

  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.18, 0.08),
    new THREE.Vector3(0, 0.38, 0.02),
    new THREE.Vector3(0, 0.54, 0.08),
  ]);
  const neckMesh = new THREE.Mesh(new THREE.TubeGeometry(neckCurve, 24, 0.085, 16, false), cobaltPlumage);
  neckMesh.scale.set(0.88, 1, 0.92);
  neckMesh.castShadow = true;
  neckLower.add(neckMesh);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.56, 0.09);
  headGroup.rotation.x = -0.32;
  neckLower.add(headGroup);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.145, 22, 18), cobaltPlumage);
  cranium.scale.set(0.88, 0.92, 1.15);
  cranium.castShadow = true;
  headGroup.add(cranium);

  [-1, 1].forEach((side) => {
    const mask = new THREE.Mesh(new THREE.SphereGeometry(0.056, 14, 14), creamFace);
    mask.scale.set(0.45, 0.72, 1.25);
    mask.position.set(side * 0.095, 0.015, 0.065);
    headGroup.add(mask);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 12), pupilObsidian);
    eye.position.set(side * 0.115, 0.02, 0.08);
    headGroup.add(eye);
  });

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.17, 14), beakHorn);
  beak.rotation.x = Math.PI * 0.52;
  beak.position.set(0, -0.02, 0.21);
  beak.castShadow = true;
  headGroup.add(beak);

  [-0.36, -0.18, 0, 0.18, 0.36].forEach((tilt, idx) => {
    const pin = new THREE.Group();
    pin.position.set(0, 0.11, -0.02);
    pin.rotation.z = tilt;
    pin.rotation.x = -0.12;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.004, 0.18, 8), tarsusBronze);
    shaft.position.y = 0.09;
    const crestTip = new THREE.Mesh(
      new THREE.SphereGeometry(idx === 2 ? 0.022 : 0.018, 10, 10),
      idx % 2 === 0 ? turquoiseEye : amberGold
    );
    crestTip.scale.set(1, 1.35, 0.6);
    crestTip.position.y = 0.19;
    pin.add(shaft, crestTip);
    headGroup.add(pin);
  });

  const tailFanPivot = new THREE.Group();
  tailFanPivot.position.set(0, -0.12, -0.24);
  torsoAxis.add(tailFanPivot);

  const feathers: Array<{ pivot: THREE.Group; targetSpread: number; rowTilt: number; idx: number }> = [];
  const longBladeGeom = new THREE.ShapeGeometry(buildFeatherShape(0.24, 1.32), 14);
  const shortBladeGeom = new THREE.ShapeGeometry(buildFeatherShape(0.2, 0.96), 12);

  for (let i = 0; i < 9; i++) {
    const t = (i / 8) * 2 - 1;
    const pivot = new THREE.Group();
    pivot.position.set(0, 0, -0.02 - Math.abs(t) * 0.02);

    const blade = new THREE.Mesh(longBladeGeom, i % 2 === 0 ? emeraldBlade : darkBronzeBlade);
    blade.castShadow = true;
    pivot.add(blade);

    const ocellusY = 1.05;
    const bronzeHalo = new THREE.Mesh(new THREE.CircleGeometry(0.092, 22), amberGold);
    bronzeHalo.position.set(0, ocellusY, 0.004);
    bronzeHalo.scale.set(0.9, 1.15, 1);
    pivot.add(bronzeHalo);

    const tealHalo = new THREE.Mesh(new THREE.CircleGeometry(0.066, 20), turquoiseEye);
    tealHalo.position.set(0, ocellusY + 0.005, 0.008);
    tealHalo.scale.set(0.88, 1.12, 1);
    pivot.add(tealHalo);

    const sapphireCore = new THREE.Mesh(new THREE.CircleGeometry(0.038, 18), cobaltPlumage);
    sapphireCore.position.set(0, ocellusY + 0.01, 0.012);
    sapphireCore.scale.set(0.85, 1.1, 1);
    pivot.add(sapphireCore);

    tailFanPivot.add(pivot);
    feathers.push({ pivot, targetSpread: t * 1.18, rowTilt: -0.18, idx: i });
  }

  for (let j = 0; j < 6; j++) {
    const t = (j / 5) * 2 - 1;
    const pivot = new THREE.Group();
    pivot.position.set(0, 0.02, 0.015);

    const blade = new THREE.Mesh(shortBladeGeom, peacockTeal);
    blade.castShadow = true;
    pivot.add(blade);

    const ocellusY = 0.76;
    const bronzeHalo = new THREE.Mesh(new THREE.CircleGeometry(0.072, 18), amberGold);
    bronzeHalo.position.set(0, ocellusY, 0.004);
    bronzeHalo.scale.set(0.9, 1.15, 1);
    pivot.add(bronzeHalo);

    const sapphireCore = new THREE.Mesh(new THREE.CircleGeometry(0.034, 16), cobaltPlumage);
    sapphireCore.position.set(0, ocellusY + 0.005, 0.008);
    pivot.add(sapphireCore);

    tailFanPivot.add(pivot);
    feathers.push({ pivot, targetSpread: t * 0.85, rowTilt: -0.08, idx: j + 9 });
  }

  return { root, hipPivot, legL, legR, neckLower, headGroup, wingL, wingR, tailFanPivot, feathers };
}

export const Experience3DCinematic: React.FC<Props> = ({
  sequence,
  quote,
  dailyChallenge = null,
  isFirstVisit = false,
  reducedMotion,
  onClose,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [quoteVisible, setQuoteVisible] = useState(reducedMotion);
  const [previewStep, setPreviewStep] = useState<number>(-1);
  const [fadingOut, setFadingOut] = useState(false);
  const closingStartedRef = useRef(false);

  const webglReady = useMemo(() => isWebGLSupported(), []);
  const use2DFallback = !webglReady || reducedMotion || webglFailed;

  const triggerSmoothExit = (userSkipped = false) => {
    if (closingStartedRef.current) return;
    closingStartedRef.current = true;
    if (userSkipped || sequence.mode === 'opening') {
      cinematicAudio.cancelPendingIntro();
      cinematicAudio.clearUnlockListener();
    }
    cinematicAudio.fadeOutAll(FADE_DURATION_MS);
    setFadingOut(true);
    window.setTimeout(() => {
      onClose();
    }, FADE_DURATION_MS);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') triggerSmoothExit(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Safe audio lifecycle respecting browser autoplay restrictions
  useEffect(() => {
    if (reducedMotion) return;
    if (sequence.mode === 'opening') {
      cinematicAudio.beginOpeningSequence();
    }
    const firedCues = new Set<string>();
    const fireOnce = (cue: 'scene_start' | 'logo_lock' | 'mayura_display' | 'farewell_bow') => {
      if (firedCues.has(cue)) return;
      firedCues.add(cue);
      cinematicAudio.triggerStageCue(sequence.soundProfile, cue, sequence.mode);
    };

    const cleanupUnlock = cinematicAudio.prepareAutoplayUnlock(() => {
      fireOnce('scene_start');
    });

    fireOnce('scene_start');
    const t1 = window.setTimeout(
      () => fireOnce(sequence.mode === 'opening' ? 'logo_lock' : 'farewell_bow'),
      sequence.mode === 'opening' ? 950 : 750
    );
    const t2 =
      sequence.mode === 'opening'
        ? window.setTimeout(() => fireOnce('mayura_display'), 2350)
        : null;

    return () => {
      window.clearTimeout(t1);
      if (t2 !== null) window.clearTimeout(t2);
      if (sequence.mode === 'closing') {
        cleanupUnlock();
      }
    };
  }, [sequence, reducedMotion]);

  // Concise animated platform preview cycle inside opening
  useEffect(() => {
    if (sequence.mode !== 'opening') return;
    if (reducedMotion) {
      setPreviewStep(0);
      return;
    }
    const startDelay = isFirstVisit ? 2500 : 2800;
    const stepMs = isFirstVisit ? 780 : 560;
    const timers: number[] = [];
    ANIMATED_FEATURE_PREVIEWS.forEach((_, idx) => {
      timers.push(window.setTimeout(() => setPreviewStep(idx), startDelay + idx * stepMs));
    });
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [sequence.mode, sequence.id, isFirstVisit, reducedMotion]);

  // 2D Fallback guaranteed completion timer
  useEffect(() => {
    if (!use2DFallback) return;
    setQuoteVisible(true);
    const t = window.setTimeout(() => triggerSmoothExit(false), Math.min(4600, sequence.durationSec * 750));
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [use2DFallback, sequence.id]);

  useEffect(() => {
    if (use2DFallback || !containerRef.current) return;

    const host = containerRef.current;
    const width = host.clientWidth || window.innerWidth;
    const height = host.clientHeight || window.innerHeight;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(sequence.bgColorHex);
    scene.fog = new THREE.FogExp2(sequence.bgColorHex, 0.068);
    const envTex = createStudioEnvironment(renderer, sequence.rimColorHex, sequence.accentColorHex);
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 50);

    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x111a2b,
      metalness: 0.25,
      roughness: 0.62,
    });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 64), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const hemi = new THREE.HemisphereLight(0xe2e8f0, sequence.bgColorHex, 0.62);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(sequence.keyColorHex, 2.3);
    keyLight.position.set(sequence.keySweepFromX, 5.5, 4.6);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 16;
    keyLight.shadow.camera.left = -4;
    keyLight.shadow.camera.right = 4;
    keyLight.shadow.camera.top = 4;
    keyLight.shadow.camera.bottom = -2;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(sequence.rimColorHex, 1.45);
    rimLight.position.set(-4.2, 2.6, -3.0);
    scene.add(rimLight);

    const accentSpot = new THREE.SpotLight(
      sequence.accentColorHex,
      sequence.fullFeatherGala ? 28 : sequence.mode === 'closing' ? 24 : 15,
      15,
      Math.PI / 4,
      0.55
    );
    accentSpot.position.set(3.4, 3.2, -2.6);
    accentSpot.target.position.set(0, 0.85, 0);
    scene.add(accentSpot, accentSpot.target);

    const gc = buildArchitecturalGC();
    const isRareCenterGala = sequence.mayuraMotion === 'center_gala_fan';
    const gcBaseX = isRareCenterGala ? -1.15 : -1.02;
    const gcBaseZ = isRareCenterGala ? -0.35 : 0.05;
    gc.root.position.set(gcBaseX, 0, gcBaseZ);
    const gcStage = new THREE.Group();
    gcStage.add(gc.root);
    scene.add(gcStage);

    const mayura = buildAnatomicalMayura();
    mayura.root.position.set(1.05, 0, 0.15);
    const mayuraStage = new THREE.Group();
    mayuraStage.add(mayura.root);
    scene.add(mayuraStage);

    const viewportState = {
      width,
      height,
      aspect: width / Math.max(1, height),
      mode: getCinematicViewportMode(width, height),
    };

    const applyStageForViewport = () => {
      const { mode } = viewportState;
      if (mode === 'desktop') {
        camera.fov = 38;
        gcStage.position.set(0, 0, 0);
        gcStage.scale.setScalar(1);
        gc.root.position.x = gcBaseX;
        gc.root.position.z = gcBaseZ;
        mayuraStage.position.set(0, 0, 0);
        mayuraStage.scale.setScalar(1);
      } else if (mode === 'mobile_portrait') {
        camera.fov = 42;
        gcStage.position.set(0, isRareCenterGala ? 1.94 : 1.88, -0.25);
        gcStage.scale.setScalar(0.78);
        gc.root.position.x = 0;
        gc.root.position.z = 0;
        mayuraStage.position.set(0, 0, 0.3);
        mayuraStage.scale.setScalar(0.86);
      } else if (mode === 'mobile_landscape') {
        camera.fov = 40;
        gcStage.position.set(0, 0.2, 0);
        gcStage.scale.setScalar(0.84);
        gc.root.position.x = gcBaseX;
        gc.root.position.z = gcBaseZ;
        mayuraStage.position.set(0, 0.2, 0);
        mayuraStage.scale.setScalar(0.84);
      } else {
        // Tablet proportional composition
        camera.fov = 40;
        gcStage.position.set(isRareCenterGala ? 0.22 : 0.16, 0.14, 0);
        gcStage.scale.setScalar(0.86);
        gc.root.position.x = gcBaseX;
        gc.root.position.z = gcBaseZ;
        mayuraStage.position.set(isRareCenterGala ? -0.04 : -0.16, 0.08, 0);
        mayuraStage.scale.setScalar(0.88);
      }
      camera.aspect = viewportState.aspect;
      camera.updateProjectionMatrix();
    };

    applyStageForViewport();

    let elapsed = 0;
    let lastTs = performance.now();
    let rafId = 0;
    let quoteTriggered = false;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      elapsed += dt;
      const dur = sequence.durationSec;

      if (!quoteTriggered && elapsed >= (sequence.mode === 'opening' ? 2.0 : 0.45)) {
        quoteTriggered = true;
        setQuoteVisible(true);
      }

      if (elapsed >= dur) {
        triggerSmoothExit();
      }

      // 1. Dynamic Camera Choreography
      const norm = Math.min(1, elapsed / dur);
      const camEase = easeInOutCubic(norm);
      const vpMode = viewportState.mode;
      if (vpMode === 'mobile_portrait') {
        const baseDist = Math.max(6.0, 3.25 / Math.max(0.38, viewportState.aspect));
        switch (sequence.cameraPath) {
          case 'overhead_crane_descent':
            camera.position.set(-0.08 + camEase * 0.08, 2.35 - camEase * 0.9, baseDist * (0.94 + camEase * 0.08));
            camera.lookAt(0, 0.88 + camEase * 0.06, 0);
            break;
          case 'lateral_steadicam':
            camera.position.set(-0.42 + camEase * 0.46, 1.38, baseDist * (1.02 - camEase * 0.04));
            camera.lookAt(-0.08 + camEase * 0.08, 0.92, 0);
            break;
          case 'low_hero_ascent':
            camera.position.set(-0.1 + camEase * 0.1, 0.72 + camEase * 0.68, baseDist * (1.04 - camEase * 0.06));
            camera.lookAt(0, 0.82 + camEase * 0.1, 0);
            break;
          case 'orbital_studio_arc': {
            const theta = -0.24 + camEase * 0.34;
            camera.position.set(Math.sin(theta) * baseDist, 1.4 - camEase * 0.08, Math.cos(theta) * baseDist);
            camera.lookAt(0, 0.92, 0);
            break;
          }
          case 'macro_pullback':
            camera.position.set(-0.18 * (1 - camEase), 1.2 + camEase * 0.2, baseDist * (0.86 + camEase * 0.16));
            camera.lookAt(0, 0.92, 0);
            break;
          case 'twilight_retreat':
            camera.position.set(Math.sin(elapsed * 0.3) * 0.1, 1.36 + camEase * 0.22, baseDist * (0.96 + camEase * 0.14));
            camera.lookAt(0, 0.92, 0);
            break;
          case 'dolly_center_reveal':
          default:
            camera.position.set(-0.18 + camEase * 0.18, 1.48 - camEase * 0.14, baseDist * (1.1 - camEase * 0.12));
            camera.lookAt(0, 0.92, 0);
            break;
        }
      } else {
        switch (sequence.cameraPath) {
          case 'overhead_crane_descent':
            camera.position.set(-0.2 + camEase * 0.25, 3.85 - camEase * 2.55, 4.1 + camEase * 0.95);
            camera.lookAt(0, 0.82 + camEase * 0.12, 0);
            break;
          case 'lateral_steadicam':
            camera.position.set(-1.95 + camEase * 2.1, 1.32, 5.15 - camEase * 0.25);
            camera.lookAt(-0.35 + camEase * 0.4, 0.92, 0);
            break;
          case 'low_hero_ascent':
            camera.position.set(-0.35 + camEase * 0.35, 0.46 + camEase * 0.82, 5.45 - camEase * 0.55);
            camera.lookAt(0, 0.72 + camEase * 0.22, 0);
            break;
          case 'orbital_studio_arc': {
            const theta = -0.58 + camEase * 0.76;
            const r = 5.15;
            camera.position.set(Math.sin(theta) * r, 1.35 - camEase * 0.1, Math.cos(theta) * r);
            camera.lookAt(0, 0.9, 0);
            break;
          }
          case 'macro_pullback':
            camera.position.set(-0.95 * (1 - camEase), 1.05 + camEase * 0.26, 2.55 + camEase * 2.45);
            camera.lookAt(-0.75 * (1 - camEase), 0.92, 0);
            break;
          case 'twilight_retreat':
            camera.position.set(Math.sin(elapsed * 0.3) * 0.16, 1.28 + camEase * 0.3, 4.85 + camEase * 1.15);
            camera.lookAt(0, 0.9, 0);
            break;
          case 'dolly_center_reveal':
          default:
            camera.position.set(-0.65 + camEase * 0.7, 1.5 - camEase * 0.2, 6.1 - camEase * 1.15);
            camera.lookAt(0, 0.92, 0);
            break;
        }

        if (vpMode === 'tablet') {
          const distScale = Math.min(1.65, Math.max(1.22, 1.05 / Math.max(0.55, viewportState.aspect)));
          camera.position.x *= 0.55;
          camera.position.z = Math.max(camera.position.z * distScale, 4.8);
          camera.lookAt(0, 0.62, 0);
        } else if (vpMode === 'mobile_landscape') {
          camera.position.z *= 1.16;
          camera.lookAt(0, 0.56, 0);
        }
      }

      // 2. Dynamic Lighting Sweep
      const sweepEase = easeInOutCubic(Math.min(1, elapsed / (dur * 0.5)));
      keyLight.position.x = sequence.keySweepFromX + (sequence.keySweepToX - sequence.keySweepFromX) * sweepEase;

      // 3. Architectural GC Monogram Reveal
      if (sequence.gcReveal === 'x_converge') {
        const gIn = easeOutCubic(elapsed / 1.4);
        const cIn = easeOutCubic((elapsed - 0.18) / 1.4);
        const wIn = easeOutCubic((elapsed - 0.36) / 1.2);
        gc.root.position.y = 0;
        gc.root.rotation.y = 0.16;
        gc.gMesh.position.set(-0.85 * (1 - gIn), 0, 0);
        gc.cMesh.position.set(0.85 * (1 - cIn), 0, 0.045);
        gc.wedgeMesh.position.set(0, 0, 0.095 + 0.85 * (1 - wIn));
      } else if (sequence.gcReveal === 'pedestal_emergence') {
        const rise = easeOutCubic(elapsed / 1.7);
        gc.root.position.y = -0.55 * (1 - rise);
        gc.root.rotation.y = 0.16;
        gc.gMesh.position.set(0, 0, 0);
        gc.cMesh.position.set(0, 0, 0.045);
        gc.wedgeMesh.position.set(0, 0, 0.095);
      } else if (sequence.gcReveal === 'z_interlock') {
        const gIn = easeOutCubic(elapsed / 1.35);
        const cIn = easeOutCubic((elapsed - 0.18) / 1.4);
        const wIn = easeOutCubic((elapsed - 0.35) / 1.3);
        gc.root.position.y = 0;
        gc.root.rotation.y = 0.18 - 0.06 * gIn;
        gc.gMesh.position.set(0, 0, -0.65 * (1 - gIn));
        gc.cMesh.position.set(0, 0, 0.045 + 0.65 * (1 - cIn));
        gc.wedgeMesh.position.set(0, 0, 0.095 + 0.95 * (1 - wIn));
      } else {
        gc.root.position.y = 0;
        gc.root.rotation.y = 0.14 + Math.sin(elapsed * 0.45) * 0.04;
        gc.gMesh.position.set(0, 0, 0);
        gc.cMesh.position.set(0, 0, 0.045);
        gc.wedgeMesh.position.set(0, 0, 0.095);
      }

      // 4. Anatomical Mayura Choreography
      const galaBoost = sequence.fullFeatherGala ? 1.24 : 1.0;
      const isPortraitMobile = vpMode === 'mobile_portrait';
      const settleX = isPortraitMobile ? 0.04 : 1.05;

      if (sequence.mayuraMotion === 'graceful_bow_farewell') {
        const bow = Math.sin(Math.min(Math.PI, Math.max(0, elapsed - 0.45) * 1.35));
        const foldP = easeInOutCubic((elapsed - 1.5) / 2.6);
        mayura.root.position.set(settleX, 0, 0.15);
        mayura.root.rotation.y = -0.32 - foldP * 0.34;
        mayura.hipPivot.rotation.x = Math.max(0, bow) * 0.22;
        mayura.neckLower.rotation.x = Math.max(0, bow) * 0.24;
        mayura.headGroup.rotation.x = -0.32 + Math.max(0, bow) * 0.2;
        mayura.wingL.rotation.z = 0.08 + Math.max(0, bow) * 0.24;
        mayura.wingR.rotation.z = -0.08 - Math.max(0, bow) * 0.24;
        mayura.feathers.forEach(({ pivot, targetSpread, rowTilt, idx }) => {
          const localFold = easeInOutCubic((elapsed - (1.4 + idx * 0.03)) / 2.2);
          pivot.rotation.z = -targetSpread * (1.0 - 0.84 * localFold);
          pivot.rotation.x = rowTilt - localFold * 0.65;
        });
      } else if (sequence.mayuraMotion === 'crest_turn_farewell') {
        const turnP = easeInOutCubic(elapsed / 2.8);
        const bow = Math.sin(Math.min(Math.PI, Math.max(0, elapsed - 1.1) * 1.5));
        mayura.root.position.set(settleX, 0, 0.15);
        mayura.root.rotation.y = -0.25 - turnP * 0.72;
        mayura.hipPivot.rotation.x = bow * 0.16;
        mayura.neckLower.rotation.x = bow * 0.18;
        mayura.headGroup.rotation.x = -0.32 + bow * 0.12;
        mayura.wingL.rotation.z = 0.06;
        mayura.wingR.rotation.z = -0.06;
        mayura.feathers.forEach(({ pivot, targetSpread, rowTilt, idx }) => {
          const fold = easeInOutCubic((elapsed - (1.0 + idx * 0.03)) / 2.3);
          pivot.rotation.z = -targetSpread * (1.0 - 0.86 * fold);
          pivot.rotation.x = rowTilt - fold * 0.68;
        });
      } else if (sequence.mayuraMotion === 'center_gala_fan') {
        // Rare Full-Feather Peacock Gala Showcase
        const walkP = easeInOutCubic((elapsed - 0.5) / 1.9);
        const galaStartX = isPortraitMobile ? 1.25 : 2.4;
        const galaEndX = isPortraitMobile ? 0.02 : 0.25;
        mayura.root.position.set(galaStartX + (galaEndX - galaStartX) * walkP, 0, 0.55);
        const isWalking = elapsed > 0.5 && elapsed < 2.4;
        const wW = isWalking ? Math.sin(((elapsed - 0.5) / 1.9) * Math.PI) : 0;
        const stride = (elapsed - 0.5) * 6.8;
        mayura.legL.rotation.x = Math.sin(stride) * 0.34 * wW;
        mayura.legR.rotation.x = Math.sin(stride + Math.PI) * 0.34 * wW;
        mayura.hipPivot.position.y = 0.56 + Math.abs(Math.sin(stride)) * 0.03 * wW;

        const turnFront = easeInOutCubic((elapsed - 2.1) / 1.1);
        mayura.root.rotation.y = -0.9 + turnFront * 0.84;
        const wingDoubleLift =
          elapsed > 2.6 && elapsed < 5.0
            ? Math.sin(((elapsed - 2.6) / 2.4) * Math.PI) * 0.34
            : 0;
        mayura.wingL.rotation.z = 0.08 + wingDoubleLift;
        mayura.wingR.rotation.z = -0.08 - wingDoubleLift;
        mayura.headGroup.rotation.y = Math.sin(elapsed * 1.1) * 0.09 * turnFront;

        mayura.feathers.forEach(({ pivot, targetSpread, rowTilt, idx }) => {
          const fanP = easeOutCubic((elapsed - (2.35 + idx * 0.04)) / 1.65);
          const shimmer = Math.sin(elapsed * 2.5 + idx * 0.45) * 0.03 * fanP;
          pivot.rotation.z = -targetSpread * galaBoost * (0.14 + 0.86 * fanP) + shimmer;
          pivot.rotation.x = -0.78 + fanP * (0.84 + rowTilt);
        });
      } else if (sequence.mayuraMotion === 'turn_from_emblem') {
        mayura.root.position.set(settleX, 0, 0.15);
        const turnP = easeInOutCubic((elapsed - 0.8) / 2.1);
        mayura.root.rotation.y = 1.05 - turnP * 1.35;
        const wingGrace = elapsed > 2.2 && elapsed < 3.9 ? Math.sin(((elapsed - 2.2) / 1.7) * Math.PI) * 0.22 : 0;
        mayura.wingL.rotation.z = 0.05 + wingGrace;
        mayura.wingR.rotation.z = -0.05 - wingGrace;
        mayura.headGroup.rotation.y = Math.sin(elapsed * 1.1) * 0.07 * turnP;
        mayura.feathers.forEach(({ pivot, targetSpread, rowTilt, idx }) => {
          const fanP = easeOutCubic((elapsed - (1.85 + idx * 0.035)) / 1.5);
          pivot.rotation.z = -targetSpread * (0.15 + 0.85 * fanP);
          pivot.rotation.x = -0.72 + fanP * (0.72 + rowTilt);
        });
      } else if (sequence.mayuraMotion === 'wing_cadence_settle') {
        mayura.root.position.set(settleX, 0, 0.15);
        mayura.root.rotation.y = -0.28;
        const stretch = elapsed > 0.7 && elapsed < 3.2 ? Math.sin(((elapsed - 0.7) / 2.5) * Math.PI) * 0.42 : 0;
        mayura.wingL.rotation.z = 0.06 + stretch;
        mayura.wingR.rotation.z = -0.06 - stretch;
        mayura.neckLower.rotation.x = Math.sin(elapsed * 1.4) * 0.05;
        mayura.headGroup.rotation.x = -0.32 + Math.sin(elapsed * 1.4) * 0.04;
        mayura.feathers.forEach(({ pivot, targetSpread, rowTilt, idx }) => {
          const fanP = easeOutCubic((elapsed - (1.6 + idx * 0.038)) / 1.55);
          pivot.rotation.z = -targetSpread * (0.18 + 0.82 * fanP);
          pivot.rotation.x = -0.68 + fanP * (0.68 + rowTilt);
        });
      } else if (sequence.mayuraMotion === 'observer_strides') {
        const walkP = easeInOutCubic((elapsed - 0.5) / 2.4);
        const obsStartX = isPortraitMobile ? 0.78 : 1.75;
        mayura.root.position.set(obsStartX + (settleX - obsStartX) * walkP, 0, -1.75 + 1.9 * walkP);
        const wW = elapsed > 0.5 && elapsed < 2.9 ? Math.sin(((elapsed - 0.5) / 2.4) * Math.PI) : 0;
        const stride = (elapsed - 0.5) * 6.5;
        mayura.legL.rotation.x = Math.sin(stride) * 0.36 * wW;
        mayura.legR.rotation.x = Math.sin(stride + Math.PI) * 0.36 * wW;
        mayura.hipPivot.position.y = 0.56 + Math.abs(Math.sin(stride)) * 0.03 * wW;
        mayura.root.rotation.y = -0.15 - 0.14 * walkP;
        mayura.headGroup.rotation.y = Math.sin(elapsed * 1.8) * 0.14 * (1 - walkP * 0.5);
        mayura.feathers.forEach(({ pivot, targetSpread, rowTilt, idx }) => {
          const fanP = easeOutCubic((elapsed - (2.3 + idx * 0.035)) / 1.4);
          pivot.rotation.z = -targetSpread * (0.14 + 0.86 * fanP);
          pivot.rotation.x = -0.75 + fanP * (0.75 + rowTilt);
        });
      } else {
        // 'walk_diagonal_greet' & 'profile_silhouette_step'
        const walkP = easeInOutCubic((elapsed - 0.8) / 2.15);
        const startX = isPortraitMobile
          ? 1.32
          : sequence.mayuraMotion === 'profile_silhouette_step'
          ? 2.6
          : 3.15;
        mayura.root.position.set(startX + (settleX - startX) * walkP, 0, 0.38 - 0.22 * walkP);
        const wW = elapsed > 0.8 && elapsed < 2.95 ? Math.sin(((elapsed - 0.8) / 2.15) * Math.PI) : 0;
        const stride = (elapsed - 0.8) * 7.2;
        mayura.legL.rotation.x = Math.sin(stride) * 0.38 * wW;
        mayura.legR.rotation.x = Math.sin(stride + Math.PI) * 0.38 * wW;
        mayura.hipPivot.position.y = 0.56 + Math.abs(Math.sin(stride)) * 0.03 * wW;

        const turnIn = easeInOutCubic((elapsed - 2.55) / 1.2);
        mayura.root.rotation.y = -1.25 + turnIn * 0.95;
        const headNod = elapsed > 3.0 ? Math.sin(Math.min(Math.PI, (elapsed - 3.0) * 2.5)) * 0.14 : 0;
        mayura.neckLower.rotation.x = Math.sin(stride * 2) * 0.05 * wW + headNod * 0.5;
        mayura.headGroup.rotation.x = -0.32 - Math.sin(stride * 2) * 0.05 * wW + headNod;
        mayura.headGroup.rotation.y = Math.sin(elapsed * 1.1) * 0.08 * turnIn;

        const wingGreet = elapsed > 2.75 && elapsed < 4.4 ? Math.sin(((elapsed - 2.75) / 1.65) * Math.PI) * 0.25 : 0;
        mayura.wingL.rotation.z = 0.05 + wingGreet;
        mayura.wingR.rotation.z = -0.05 - wingGreet;

        mayura.feathers.forEach(({ pivot, targetSpread, rowTilt, idx }) => {
          const fanP = easeOutCubic((elapsed - (2.4 + idx * 0.035)) / 1.45);
          const breathe = Math.sin(elapsed * 2.1 + idx * 0.4) * 0.025 * fanP;
          pivot.rotation.z = -targetSpread * (0.12 + 0.88 * fanP) + breathe;
          pivot.rotation.x = -0.78 + fanP * (0.78 + rowTilt);
        });
      }

      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    const onResize = () => {
      if (!containerRef.current) return;
      const w = containerRef.current.clientWidth || window.innerWidth;
      const h = containerRef.current.clientHeight || window.innerHeight;
      viewportState.width = w;
      viewportState.height = h;
      viewportState.aspect = w / Math.max(1, h);
      viewportState.mode = getCinematicViewportMode(w, h);
      applyStageForViewport();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const onContextLost = (event: Event) => {
      event.preventDefault();
      setWebglFailed(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      envTex.dispose();
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.geometry?.dispose();
        const material = mesh.material;
        if (Array.isArray(material)) material.forEach((m) => m.dispose());
        else material?.dispose();
      });
      renderer.dispose();
      if (typeof renderer.forceContextLoss === 'function') renderer.forceContextLoss();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [use2DFallback, sequence.id]);

  return (
    <div
      role="dialog"
      aria-label={sequence.mode === 'opening' ? "Gamer's Coding 3D Opening" : "Gamer's Coding 3D Exit"}
      className={`fixed inset-0 z-50 flex flex-col justify-between bg-[#0B1220] text-[#F8FAFC] transition-opacity duration-600 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {!use2DFallback ? (
        <div ref={containerRef} className="absolute inset-0 h-full w-full" />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0B1220] px-6 pb-48 sm:pb-36 lg:pb-0">
          <div className="flex flex-col items-center gap-5 sm:flex-row sm:gap-8">
            <GCLogo size={84} inverted className="sm:h-[92px] sm:w-[92px]" />
            <MayuraMascot
              state={sequence.fullFeatherGala || sequence.mode === 'opening' ? 'welcome' : 'lesson_complete'}
              size="lg"
              reducedMotion={reducedMotion}
              interactive={false}
            />
          </div>
        </div>
      )}

      {/* Subtle Discreet Skip Option (Opening Only) */}
      <div className="relative z-10 flex items-center justify-between px-4 pb-0 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6 sm:pt-[max(1.25rem,env(safe-area-inset-top))]">
        {sequence.isRare ? (
          <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#FBBF24]">
            Special Mayura Gala Entrance
          </span>
        ) : isFirstVisit && sequence.mode === 'opening' ? (
          <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#5EEAD4]">
            Welcome to Gamer&rsquo;s Coding
          </span>
        ) : (
          <span />
        )}

        {sequence.mode === 'opening' && (
          <button
            type="button"
            data-skip-intro="true"
            onClick={() => triggerSmoothExit(true)}
            className="text-xs font-medium tracking-wide text-white/60 transition-colors hover:text-white"
          >
            Skip Intro &rarr;
          </button>
        )}
      </div>

      {/* Unified Wordmark + Motivational Message + Optional Daily Challenge */}
      <div
        className={`relative z-10 mx-auto mb-5 w-full max-w-2xl bg-gradient-to-t from-[#0B1220]/90 via-[#0B1220]/55 to-transparent px-4 pt-6 text-center transition-all duration-700 sm:mb-9 sm:w-auto sm:bg-none sm:px-6 sm:pt-0 [@media(max-height:500px)]:mb-3 [@media(max-height:500px)]:pt-2 ${
          quoteVisible ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'
        }`}
      >
        <div className="mb-2 flex justify-center sm:mb-3">
          <GCWordmark subtitle={sequence.subtitle} compact inverted />
        </div>
        <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#5EEAD4] sm:text-[11px]">
          {quote.label}
        </div>
        <p className="mt-1.5 font-display text-base font-medium leading-snug text-[#F8FAFC] sm:mt-2 sm:text-xl sm:leading-relaxed [@media(max-height:500px)]:text-sm">
          &ldquo;{quote.text}&rdquo;
        </p>

        {sequence.mode === 'opening' && dailyChallenge && (
          <p className="mt-2 text-[11px] text-white/65 sm:mt-2.5 sm:text-xs [@media(max-height:500px)]:hidden">
            <span className="font-semibold uppercase tracking-wider text-[#FBBF24]">Optional Daily Challenge: </span>
            {dailyChallenge.text}
          </p>
        )}

        {/* Concise Animated Feature Micro-Preview */}
        {sequence.mode === 'opening' && previewStep >= 0 && (
          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5 transition-opacity duration-500 sm:mt-4 sm:gap-2 [@media(max-height:460px)]:hidden">
            {ANIMATED_FEATURE_PREVIEWS.map((item, idx) => {
              const active = idx === previewStep;
              return (
                <div
                  key={item.label}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[9.5px] font-semibold transition-all duration-300 sm:px-2.5 sm:py-1 sm:text-[10px] ${
                    active
                      ? 'scale-105 border-[#2DD4BF] bg-[#0F766E]/45 text-white'
                      : idx < previewStep
                      ? 'border-white/15 bg-white/5 text-white/75'
                      : 'border-white/10 bg-transparent text-white/40'
                  }`}
                >
                  {item.section === 'chat' ? (
                    <MayuraEmblem size={14} />
                  ) : (
                    <SectionLogo section={item.section} variant="glyph" size={12} />
                  )}
                  <span>{item.label}</span>
                  {active && (
                    <span className="ml-0.5 rounded bg-white/15 px-1.5 py-0.5 font-mono text-[9px] text-[#5EEAD4]">
                      {item.demo}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
