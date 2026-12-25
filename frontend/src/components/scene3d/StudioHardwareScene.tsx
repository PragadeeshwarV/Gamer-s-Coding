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

/** Fine horizontal brushed aluminum roughness/albedo micro-grain */
function makeBrushedMetalTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#cfcfd5';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y++) {
      const shade = 190 + ((y * 41) % 38);
      ctx.fillStyle = `rgb(${shade},${shade},${shade + 3})`;
      ctx.fillRect(0, y, 256, 1);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

/** Subtle matte timber/composite micro-texture for finished architectural desk surface */
function makeCompositeDeskTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ECE8DF';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 650; i++) {
      const x = (i * 73) % 256;
      const y = (i * 137) % 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(130,124,114,0.06)' : 'rgba(255,255,255,0.12)';
      ctx.fillRect(x, y, 14, 1);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft radial ground contact ambient-occlusion shadow plane */
function makeContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 122);
    grad.addColorStop(0, 'rgba(18, 18, 22, 0.45)');
    grad.addColorStop(0.55, 'rgba(18, 18, 22, 0.16)');
    grad.addColorStop(1, 'rgba(18, 18, 22, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  return new THREE.CanvasTexture(c);
}

/**
 * Draws a crisp, genuinely readable Practice assessment IDE & live test execution result
 * onto the offscreen canvas used by the recessed monitor cavity.
 */
function paintDisplayCanvas(
  c: HTMLCanvasElement,
  mode: StudioFocusMode,
  evalPhase: number
): void {
  const ctx = c.getContext('2d');
  if (!ctx) return;
  const w = c.width;
  const h = c.height;

  ctx.fillStyle = '#17171B';
  ctx.fillRect(0, 0, w, h);

  // Top IDE Chrome Bar
  ctx.fillStyle = '#202026';
  ctx.fillRect(0, 0, w, 44);
  ctx.fillStyle = '#DC415F';
  ctx.fillRect(0, 42, w, 2);

  // Subtle status dots + header title
  ctx.fillStyle = '#DC415F';
  ctx.beginPath();
  ctx.arc(24, 22, 5, 0, Math.PI * 2);
  ctx.fill();

  const titles: Record<StudioFocusMode, string> = {
    learn: 'LEARN // ROADMAP STAGE 02 · TWO POINTERS',
    practice: 'PRACTICE ASSESSMENT // VALID PARENTHESES (PYTHON 3)',
    build: 'BUILD WORKBENCH // ISOLATED SQLITE & 192D RAG',
  };
  ctx.fillStyle = '#F4F4F5';
  ctx.font = 'bold 14px monospace';
  ctx.fillText(titles[mode], 42, 26);

  // Left Problem Prompt / Question Pane
  ctx.fillStyle = '#1D1D23';
  ctx.fillRect(16, 60, 316, h - 76);
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  ctx.strokeRect(16, 60, 316, h - 76);

  const problemSpec: Record<StudioFocusMode, { q: string; sub: string; sample: string }> = {
    learn: {
      q: 'Stage 02: Sliding Window Max',
      sub: 'Advance right pointer while maintaining window sum <= O(n).',
      sample: 'nums = [2, 1, 5, 1, 3], k = 3 -> 9',
    },
    practice: {
      q: 'Q2: Balanced Brackets Check',
      sub: 'Given s with (), [], {}, verify every closer matches the stack top.',
      sample: "Input: s = '({[]})'  ->  True",
    },
    build: {
      q: 'Build Target: Query & Cite',
      sub: 'Index repo notes into 192D cosine chunks with strict ownership.',
      sample: 'TOP_K = 4 · latency: 4.7ms',
    },
  };

  ctx.fillStyle = '#F5B0BE';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText(problemSpec[mode].q, 32, 92);

  ctx.fillStyle = '#A1A1AA';
  ctx.font = '12px sans-serif';
  const words = problemSpec[mode].sub.split(' ');
  let line = '';
  let py = 122;
  for (const wTok of words) {
    if ((line + wTok).length > 36) {
      ctx.fillText(line.trim(), 32, py);
      line = '';
      py += 20;
    }
    line += wTok + ' ';
  }
  if (line.trim()) ctx.fillText(line.trim(), 32, py);

  // Sample Box inside left question pane
  ctx.fillStyle = '#141418';
  ctx.fillRect(30, 194, 288, 66);
  ctx.strokeStyle = 'rgba(220,65,95,0.35)';
  ctx.strokeRect(30, 194, 288, 66);
  ctx.fillStyle = '#D4D4D8';
  ctx.font = '12px monospace';
  ctx.fillText(problemSpec[mode].sample, 42, 232);

  // Evaluation Summary Pill inside Left Pane (animates meaningfully!)
  const allPassed = evalPhase >= 2;
  const running = evalPhase === 1;
  ctx.fillStyle = allPassed ? 'rgba(22,163,74,0.18)' : running ? 'rgba(220,65,95,0.16)' : '#25252C';
  ctx.fillRect(30, 284, 288, 128);
  ctx.strokeStyle = allPassed ? '#22C55E' : '#DC415F';
  ctx.strokeRect(30, 284, 288, 128);

  ctx.fillStyle = allPassed ? '#4ADE80' : '#F4F4F5';
  ctx.font = 'bold 13px monospace';
  ctx.fillText(
    allPassed ? 'RESULT: 3 / 3 TESTS PASSED (100)' : running ? 'RUNNING SANDBOX HARNESS...' : 'READY TO EVALUATE',
    44,
    314
  );
  ctx.fillStyle = '#D4D4D8';
  ctx.font = '12px monospace';
  ctx.fillText(allPassed ? '[PASS] Basic nested  -> True' : '[WAIT] Basic nested', 44, 346);
  ctx.fillText(allPassed ? '[PASS] Mismatch check -> False' : running ? '[RUN ] Mismatch check...' : '[WAIT] Mismatch check', 44, 370);
  ctx.fillText(allPassed ? '[PASS] Empty string  -> True' : '[WAIT] Empty string', 44, 394);

  // Right Editor Pane (Readable Python Solution + Active Execution Line)
  ctx.fillStyle = '#141418';
  ctx.fillRect(348, 60, w - 364, h - 76);
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.strokeRect(348, 60, w - 364, h - 76);

  const codeLines: Record<StudioFocusMode, string[]> = {
    learn: [
      'def max_window_sum(nums, k):',
      '  win = sum(nums[:k])',
      '  best = win',
      '  for i in range(k, len(nums)):',
      '    win += nums[i] - nums[i - k]',
      '    best = max(best, win)',
      '  return best',
    ],
    practice: [
      'def solve(s: str) -> bool:',
      '  stack = []',
      "  pairs = {')':'(', ']':'[', '}':'{'}",
      '  for ch in s:',
      "    if ch in '([{': stack.append(ch)",
      '    elif not stack or stack.pop()!=pairs[ch]:',
      '      return False',
      '  return len(stack) == 0',
    ],
    build: [
      'SELECT u.name, s.score',
      'FROM users u',
      'JOIN submissions s ON u.id = s.user_id',
      'WHERE s.passed = 1',
      'ORDER BY s.score DESC',
      'LIMIT 10;',
    ],
  };

  const lines = codeLines[mode];
  const activeIdx = evalPhase === 1 ? 4 : allPassed ? lines.length - 1 : 1;
  lines.forEach((ln, idx) => {
    const y = 98 + idx * 40;
    if (idx === activeIdx) {
      ctx.fillStyle = 'rgba(220, 65, 95, 0.14)';
      ctx.fillRect(354, y - 20, w - 376, 30);
      ctx.fillStyle = '#DC415F';
      ctx.fillRect(354, y - 20, 3, 30);
    }
    ctx.fillStyle = '#52525B';
    ctx.font = '13px monospace';
    ctx.fillText(String(idx + 1).padStart(2, '0'), 366, y);
    ctx.fillStyle = idx === activeIdx ? '#FFFFFF' : '#D4D4D8';
    ctx.fillText(ln, 396, y);
  });
}

/**
 * StudioHardwareScene (Requirement #2):
 * Realistic, grounded 3D workstation featuring:
 * - Contoured rear monitor housing, narrow 4-rail front bezel, recessed live Practice display,
 *   machined camera aperture, articulated aluminum neck & weighted footplate
 * - Sculpted mechanical keyboard with individual keycaps & spacebar + active key press
 * - Curved ergonomic mouse with wheel & button seam + grounded contact shadows
 * - Detailed SFF workstation chassis with feet, front intake grill, fasteners & USB-C/USB-A ports
 * - Finished matte architectural desk with edge band & cable grommets under soft neutral daylight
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

  const screenCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const screenTexRef = useRef<THREE.CanvasTexture | null>(null);
  const evalPhaseRef = useRef<number>(reducedMotion ? 2 : 0);

  useEffect(() => {
    bayRef.current = activeBay;
    if (screenCanvasRef.current && screenTexRef.current) {
      paintDisplayCanvas(screenCanvasRef.current, activeBay, evalPhaseRef.current);
      screenTexRef.current.needsUpdate = true;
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
    scene.background = new THREE.Color(0xf0eee8);
    scene.fog = new THREE.Fog(0xf0eee8, 10, 24);

    const w = host.clientWidth || 720;
    const h = host.clientHeight || 380;
    const camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 45);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.85));
    renderer.setSize(w, h);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.03;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    // Consistent overhead studio softbox + neutral fill light (no neon, no warm yellow wash)
    scene.add(new THREE.HemisphereLight(0xfbfbfa, 0x45464d, 1.1));

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.72);
    keyLight.position.set(2.9, 5.4, 4.1);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 16;
    keyLight.shadow.camera.left = -3.8;
    keyLight.shadow.camera.right = 3.8;
    keyLight.shadow.camera.top = 3.4;
    keyLight.shadow.camera.bottom = -3.4;
    keyLight.shadow.bias = -0.0004;
    scene.add(keyLight);

    const rimFill = new THREE.DirectionalLight(0xeef1f6, 0.6);
    rimFill.position.set(-4.2, 2.2, -1.8);
    scene.add(rimFill);

    const brushedTex = makeBrushedMetalTexture();
    const deskTex = makeCompositeDeskTexture();
    const aoTex = makeContactShadowTexture();

    // Realistic industrial materials
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xe8e5dd, roughness: 0.92, metalness: 0.02 });
    const floorMat = new THREE.MeshStandardMaterial({ color: 0xdedad1, roughness: 0.88, metalness: 0.03 });
    const deskSurfaceMat = new THREE.MeshStandardMaterial({
      map: deskTex,
      roughness: 0.68,
      metalness: 0.04,
    });
    const deskEdgeMat = new THREE.MeshStandardMaterial({ color: 0x26272c, roughness: 0.45, metalness: 0.55 });
    const anodizedDarkMat = new THREE.MeshStandardMaterial({
      color: 0x222328,
      roughness: 0.36,
      metalness: 0.78,
      roughnessMap: brushedTex,
    });
    const chassisMetalMat = new THREE.MeshStandardMaterial({
      color: 0x2d2e35,
      roughness: 0.4,
      metalness: 0.72,
      roughnessMap: brushedTex,
    });
    const rearShellMat = new THREE.MeshStandardMaterial({ color: 0x1c1d21, roughness: 0.52, metalness: 0.42 });
    const rawAluMat = new THREE.MeshStandardMaterial({
      color: 0xd4d4da,
      roughness: 0.28,
      metalness: 0.88,
      roughnessMap: brushedTex,
    });
    const keycapMat = new THREE.MeshStandardMaterial({ color: 0x35363d, roughness: 0.58, metalness: 0.1 });
    const lightKeyMat = new THREE.MeshStandardMaterial({ color: 0xe7e5df, roughness: 0.62, metalness: 0.05 });
    const raspberryMat = new THREE.MeshStandardMaterial({ color: 0xdc415f, roughness: 0.4, metalness: 0.16 });
    const portDarkMat = new THREE.MeshStandardMaterial({ color: 0x0b0b0e, roughness: 0.8, metalness: 0.2 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.1,
      metalness: 0.04,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
      transparent: true,
      opacity: 0.09,
      depthWrite: false,
    });

    // Studio Wall + Floor
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 18), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.05;
    floor.receiveShadow = true;
    scene.add(floor);

    const wall = new THREE.Mesh(new THREE.BoxGeometry(22, 8, 0.2), wallMat);
    wall.position.set(0, 2.6, -2.25);
    wall.receiveShadow = true;
    scene.add(wall);

    const deskGroup = new THREE.Group();
    scene.add(deskGroup);

    // FINISHED ARCHITECTURAL DESK (top slab + dark chamfered edge trim + cable grommets + apron + legs)
    const deskW = 4.55;
    const deskD = 2.05;
    const deskSlab = new THREE.Mesh(new THREE.BoxGeometry(deskW, 0.095, deskD), deskSurfaceMat);
    deskSlab.position.set(0, -0.048, 0.06);
    deskSlab.castShadow = true;
    deskSlab.receiveShadow = true;
    deskGroup.add(deskSlab);

    const frontEdgeTrim = new THREE.Mesh(new THREE.BoxGeometry(deskW + 0.01, 0.097, 0.025), deskEdgeMat);
    frontEdgeTrim.position.set(0, -0.048, 0.06 + deskD / 2);
    const deskApron = new THREE.Mesh(new THREE.BoxGeometry(deskW - 0.35, 0.065, deskD - 0.35), deskEdgeMat);
    deskApron.position.set(0, -0.125, 0.06);
    deskGroup.add(frontEdgeTrim, deskApron);

    // Machined desk cable grommets at back corners
    [-1.45, 0.95].forEach((gx) => {
      const grom = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.012, 24), rawAluMat);
      grom.position.set(gx, 0.002, -0.78);
      const gromHole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.014, 24), portDarkMat);
      gromHole.position.set(gx, 0.003, -0.78);
      deskGroup.add(grom, gromHole);
    });

    [-1.95, 1.95].forEach((lx) => {
      [-0.74, 0.78].forEach((lz) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.92, 18), deskEdgeMat);
        leg.position.set(lx, -0.59, lz);
        leg.castShadow = true;
        deskGroup.add(leg);
      });
    });

    // Helper: Grounded radial contact shadow on desk top
    const addContactAO = (x: number, z: number, sx: number, sz: number) => {
      const ao = new THREE.Mesh(
        new THREE.PlaneGeometry(sx, sz),
        new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, depthWrite: false })
      );
      ao.rotation.x = -Math.PI / 2;
      ao.position.set(x, 0.003, z);
      deskGroup.add(ao);
    };

    // 1. REALISTIC MONITOR ASSEMBLY (Weighted base, tapered neck, rear shell with vents, 4-rail narrow bezel, recessed screen)
    const monitorRig = new THREE.Group();
    monitorRig.position.set(-0.34, 0, -0.36);
    deskGroup.add(monitorRig);
    addContactAO(-0.34, -0.36, 1.05, 0.62);

    // Weighted CNC aluminum footplate (stepped base + rear rubber pad)
    const footPad = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.012, 0.44), deskEdgeMat);
    footPad.position.set(0, 0.008, 0.04);
    const footPlate = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.022, 0.42), rawAluMat);
    footPlate.position.set(0, 0.024, 0.04);
    footPlate.castShadow = true;
    footPlate.receiveShadow = true;

    // Angled neck column + rear cable clip
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.82, 0.065), rawAluMat);
    neck.position.set(0, 0.42, -0.13);
    neck.rotation.x = 0.1;
    neck.castShadow = true;
    const vesaHub = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.06), anodizedDarkMat);
    vesaHub.position.set(0, 0.78, -0.14);

    // Display Chassis Group
    const head = new THREE.Group();
    head.position.set(0, 0.84, -0.02);
    head.rotation.x = -0.045;

    const dispW = 2.02;
    const dispH = 1.22;
    const bezel = 0.042; // crisp narrow modern bezel
    const outerD = 0.072;

    // Tapered rear shell + vent slots visible from side angles
    const rearCasing = new THREE.Mesh(new THREE.BoxGeometry(dispW + bezel * 2 - 0.04, dispH + bezel * 2 - 0.04, 0.045), rearShellMat);
    rearCasing.position.z = -0.055;
    rearCasing.castShadow = true;
    const rearSpineBulb = new THREE.Mesh(new THREE.BoxGeometry(dispW * 0.62, dispH * 0.56, 0.04), rearShellMat);
    rearSpineBulb.position.z = -0.082;
    for (let v = 0; v < 5; v++) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.012, 0.01), portDarkMat);
      vent.position.set(0, 0.28 + v * 0.032, -0.103);
      head.add(vent);
    }

    // Mitered 4-rail front bezel framing a genuine -0.022 recessed cavity
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(dispW + bezel * 2, bezel, outerD), anodizedDarkMat);
    topRail.position.set(0, dispH / 2 + bezel / 2, -0.008);
    const botRail = new THREE.Mesh(new THREE.BoxGeometry(dispW + bezel * 2, bezel + 0.016, outerD), anodizedDarkMat);
    botRail.position.set(0, -(dispH / 2 + bezel / 2 + 0.008), -0.008);
    const leftRail = new THREE.Mesh(new THREE.BoxGeometry(bezel, dispH, outerD), anodizedDarkMat);
    leftRail.position.set(-(dispW / 2 + bezel / 2), 0, -0.008);
    const rightRail = new THREE.Mesh(new THREE.BoxGeometry(bezel, dispH, outerD), anodizedDarkMat);
    rightRail.position.set(dispW / 2 + bezel / 2, 0, -0.008);

    // Subtle integrated top camera sensor + micro indicator
    const camBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.016, 16), portDarkMat);
    camBarrel.rotation.x = Math.PI / 2;
    camBarrel.position.set(0, dispH / 2 + bezel / 2, 0.025);
    const powerLed = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.008, 0.01), raspberryMat);
    powerLed.position.set(dispW / 2 - 0.1, -(dispH / 2 + bezel / 2 + 0.008), 0.026);

    // Readable Assessment Canvas Texture inside recessed display
    const screenCanvas = document.createElement('canvas');
    screenCanvas.width = 768;
    screenCanvas.height = 464;
    paintDisplayCanvas(screenCanvas, bayRef.current, evalPhaseRef.current);
    const screenTex = new THREE.CanvasTexture(screenCanvas);
    screenTex.colorSpace = THREE.SRGBColorSpace;
    screenCanvasRef.current = screenCanvas;
    screenTexRef.current = screenTex;

    const screenMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(dispW - 0.01, dispH - 0.01),
      new THREE.MeshBasicMaterial({ map: screenTex })
    );
    screenMesh.position.z = -0.024;

    const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(dispW, dispH), glassMat);
    glassPane.position.z = 0.016;

    head.add(
      rearCasing,
      rearSpineBulb,
      topRail,
      botRail,
      leftRail,
      rightRail,
      camBarrel,
      powerLed,
      screenMesh,
      glassPane
    );
    monitorRig.add(footPad, footPlate, neck, vesaHub, head);

    // 2. SCULPTED MECHANICAL KEYBOARD (Wedge chassis + individual keycaps + spacebar + animated keypress)
    const kbGroup = new THREE.Group();
    kbGroup.position.set(-0.48, 0.006, 0.42);
    kbGroup.rotation.x = 0.06; // ergonomic front tilt
    deskGroup.add(kbGroup);
    addContactAO(-0.48, 0.42, 1.32, 0.48);

    const kbBase = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.032, 0.39), rawAluMat);
    kbBase.position.y = 0.016;
    kbBase.castShadow = true;
    kbBase.receiveShadow = true;
    const kbPlate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.008, 0.34), anodizedDarkMat);
    kbPlate.position.y = 0.033;
    kbGroup.add(kbBase, kbPlate);

    const animatedKeys: THREE.Mesh[] = [];
    const rows = 4;
    const cols = 13;
    for (let r = 0; r < rows; r++) {
      const zOff = -0.115 + r * 0.074;
      for (let c = 0; c < cols; c++) {
        // Spacebar in bottom row center
        if (r === 3 && c >= 4 && c <= 8) {
          if (c === 6) {
            const spacebar = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.018, 0.056), keycapMat);
            spacebar.position.set(0, 0.044, zOff);
            spacebar.castShadow = true;
            kbGroup.add(spacebar);
            animatedKeys.push(spacebar);
          }
          continue;
        }
        const xOff = -0.46 + c * 0.076;
        const isEscOrEnter = (r === 0 && c === 0) || (r === 2 && c === cols - 1);
        const cap = new THREE.Mesh(
          new THREE.BoxGeometry(0.062, 0.018, 0.056),
          isEscOrEnter ? raspberryMat : c === 0 || c === cols - 1 ? lightKeyMat : keycapMat
        );
        cap.position.set(xOff, 0.044, zOff);
        cap.castShadow = true;
        kbGroup.add(cap);
        if ((r === 1 && c === 4) || (r === 2 && c === 7) || (r === 2 && c === cols - 1)) {
          animatedKeys.push(cap);
        }
      }
    }

    // 3. ERGONOMIC MOUSE WITH BUTTON SEAM & SCROLL WHEEL
    const mouseGroup = new THREE.Group();
    mouseGroup.position.set(0.36, 0.004, 0.44);
    deskGroup.add(mouseGroup);
    addContactAO(0.36, 0.44, 0.34, 0.44);

    const mouseBase = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.094, 0.018, 24), anodizedDarkMat);
    mouseBase.scale.set(0.86, 1, 1.48);
    mouseBase.position.y = 0.01;
    mouseBase.castShadow = true;

    const mouseShell = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55),
      anodizedDarkMat
    );
    mouseShell.scale.set(0.84, 0.72, 1.46);
    mouseShell.position.y = 0.012;
    mouseShell.castShadow = true;

    const buttonSeam = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.012, 0.095), portDarkMat);
    buttonSeam.position.set(0, 0.062, -0.045);

    const scrollWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.012, 18), raspberryMat);
    scrollWheel.rotation.z = Math.PI / 2;
    scrollWheel.position.set(0, 0.062, -0.048);

    mouseGroup.add(mouseBase, mouseShell, buttonSeam, scrollWheel);

    // 4. COHERENT WORKSTATION CHASSIS / MODULAR UNIT (Feet, seams, intake vents, ports & fasteners)
    const caseGroup = new THREE.Group();
    caseGroup.position.set(1.28, 0, -0.14);
    caseGroup.rotation.y = -0.16; // angled slightly so front panel + side fasteners read cleanly
    deskGroup.add(caseGroup);
    addContactAO(1.28, -0.14, 0.88, 1.15);

    const cw = 0.44;
    const ch = 0.78;
    const cd = 0.84;

    // 4 rubber/aluminum feet raising chassis off desk
    [
      [-cw * 0.36, -cd * 0.36],
      [cw * 0.36, -cd * 0.36],
      [-cw * 0.36, cd * 0.36],
      [cw * 0.36, cd * 0.36],
    ].forEach(([fx, fz]) => {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.028, 16), rawAluMat);
      foot.position.set(fx, 0.014, fz);
      caseGroup.add(foot);
    });

    const mainBody = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, cd), chassisMetalMat);
    mainBody.position.y = 0.028 + ch / 2;
    mainBody.castShadow = true;
    mainBody.receiveShadow = true;
    caseGroup.add(mainBody);

    // Side panel seam + 4 corner fasteners
    const sideSeam = new THREE.Mesh(new THREE.BoxGeometry(0.008, ch - 0.06, cd - 0.06), portDarkMat);
    sideSeam.position.set(-(cw / 2 + 0.001), 0.028 + ch / 2, 0);
    caseGroup.add(sideSeam);
    [
      [0.08, cd * 0.4],
      [0.08, -cd * 0.4],
      [ch - 0.06, cd * 0.4],
      [ch - 0.06, -cd * 0.4],
    ].forEach(([sy, sz]) => {
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.008, 12), rawAluMat);
      bolt.rotation.z = Math.PI / 2;
      bolt.position.set(-(cw / 2 + 0.003), 0.028 + sy, sz);
      caseGroup.add(bolt);
    });

    // Machined front bezel with upper intake louvre vents & lower anodized I/O port bar
    const frontBezel = new THREE.Mesh(new THREE.BoxGeometry(cw - 0.02, ch - 0.02, 0.026), rawAluMat);
    frontBezel.position.set(0, 0.028 + ch / 2, cd / 2 + 0.012);
    caseGroup.add(frontBezel);

    // 7 Horizontal front intake vents
    for (let v = 0; v < 7; v++) {
      const ventSlot = new THREE.Mesh(new THREE.BoxGeometry(cw - 0.1, 0.02, 0.016), portDarkMat);
      ventSlot.position.set(0, 0.34 + v * 0.056, cd / 2 + 0.022);
      caseGroup.add(ventSlot);
    }

    // Lower Front I/O Port Plate (2 USB-A, 1 USB-C, 3.5mm Audio Jack, and #DC415F Power Button)
    const ioPlate = new THREE.Mesh(new THREE.BoxGeometry(cw - 0.09, 0.12, 0.014), anodizedDarkMat);
    ioPlate.position.set(0, 0.16, cd / 2 + 0.022);
    const usbA1 = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.018, 0.01), portDarkMat);
    usbA1.position.set(-0.09, 0.165, cd / 2 + 0.028);
    const usbA2 = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.018, 0.01), portDarkMat);
    usbA2.position.set(-0.02, 0.165, cd / 2 + 0.028);
    const usbC = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.011, 0.01), portDarkMat);
    usbC.position.set(0.045, 0.165, cd / 2 + 0.028);
    const audioJack = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.01, 14), portDarkMat);
    audioJack.rotation.x = Math.PI / 2;
    audioJack.position.set(0.085, 0.165, cd / 2 + 0.028);
    const powerSwitch = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.028, 0.01), raspberryMat);
    powerSwitch.position.set(0.13, 0.165, cd / 2 + 0.028);
    caseGroup.add(ioPlate, usbA1, usbA2, usbC, audioJack, powerSwitch);

    // Braided desk conduit connecting chassis cleanly under monitor stand
    const dataCable = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.014, 0.024), anodizedDarkMat);
    dataCable.position.set(0.62, 0.009, -0.34);
    deskGroup.add(dataCable);

    // Angled deliberate entry reveal -> settled interactive camera
    const variationPos: Record<SceneVariationId, { startPos: THREE.Vector3; startLook: THREE.Vector3 }> = {
      overhead_arc: { startPos: new THREE.Vector3(-1.3, 1.95, 4.4), startLook: new THREE.Vector3(0.2, 0.45, -0.1) },
      horizon_glide: { startPos: new THREE.Vector3(-1.6, 0.65, 4.1), startLook: new THREE.Vector3(0.2, 0.42, -0.1) },
      lateral_inspect: { startPos: new THREE.Vector3(-2.1, 1.05, 3.85), startLook: new THREE.Vector3(0.22, 0.48, -0.1) },
    };

    const startCam = variationPos[variation].startPos;
    const startLook = variationPos[variation].startLook;
    const animStart = performance.now();
    const animMs = entry.isRepeatVisit ? 650 : 1250;
    const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

    const bayOffset: Record<StudioFocusMode, number> = {
      learn: -0.22,
      practice: 0.0,
      build: 0.28,
    };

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
    let lastPaintedPhase = evalPhaseRef.current;
    let raf = 0;

    const tick = (now: number) => {
      if (!renderer) return;
      const forceEnd = reducedMotion || skipped;
      const p = forceEnd ? 1 : Math.min(1, (now - animStart) / animMs);
      const e = easeOut(p);

      // Interactive screen test run progression (~1.6s cycle after camera settles)
      const elapsedSec = (now - animStart) / 1000;
      const nextPhase = forceEnd
        ? 2
        : elapsedSec < 1.1
        ? 0
        : elapsedSec < 2.2
        ? 1
        : Math.floor((elapsedSec - 2.2) / 3.2) % 3 === 2
        ? 1
        : 2;

      if (nextPhase !== lastPaintedPhase) {
        lastPaintedPhase = nextPhase;
        evalPhaseRef.current = nextPhase;
        paintDisplayCanvas(screenCanvas, bayRef.current, nextPhase);
        screenTex.needsUpdate = true;
      }

      // Subtle mechanical keystroke actuation matching running state
      animatedKeys.forEach((kMesh, kIdx) => {
        const activePress = !forceEnd && nextPhase === 1 && Math.floor(elapsedSec * 5) % animatedKeys.length === kIdx;
        kMesh.position.y = activePress ? 0.036 : 0.044;
      });

      curPanX = THREE.MathUtils.lerp(curPanX, bayOffset[bayRef.current], forceEnd ? 1 : 0.09);

      const targetCam = new THREE.Vector3(
        -0.52 + curPanX * 0.45 + pointerX * 0.14,
        0.98 - pointerY * 0.06,
        3.95
      );
      camera.position.lerpVectors(startCam, targetCam, e);

      const targetLook = new THREE.Vector3(0.16 + curPanX * 0.35, 0.48, -0.14);
      const lookNow = new THREE.Vector3().lerpVectors(startLook, targetLook, e);
      camera.lookAt(lookNow);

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
      screenTex.dispose();
      brushedTex.dispose();
      deskTex.dispose();
      aoTex.dispose();
      renderer?.dispose();
    };
  }, [entry.isRepeatVisit, reducedMotion, settled, skipped, variation]);

  const bayMeta: Record<StudioFocusMode, { code: string; title: string; spec: string }> = {
    learn: {
      code: '01 / LEARN',
      title: 'Roadmaps & Code Time Machine',
      spec: 'Interactive paths & live memory trace',
    },
    practice: {
      code: '02 / PRACTICE',
      title: 'Assessment Workstation & Interview Rig',
      spec: 'Coding battles & interview simulations',
    },
    build: {
      code: '03 / BUILD',
      title: 'Engineering Bench & RAG Pipeline',
      spec: '17-lang playground, SQLite & vector RAG',
    },
  };

  return (
    <div
      data-testid="studio-hardware-scene"
      data-variation={variation}
      className="relative overflow-hidden rounded-3xl border border-[#DFDDD6] bg-[#F0EEE8] shadow-[0_18px_48px_-24px_rgba(24,24,27,0.18)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DEDBD2] bg-[#FAF9F6] px-4 py-2.5 font-mono text-[11px] text-[#5E5E66]">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[#DC415F]" />
          <span className="font-bold text-[#1D1D20]">PRACTICE WORKSTATION · {bayMeta[activeBay].code}</span>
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

      {webglReady ? (
        <div ref={hostRef} className="h-[245px] w-full sm:h-[325px]" />
      ) : (
        <svg viewBox="0 0 640 310" className="h-[245px] w-full bg-[#F0EEE8] sm:h-[325px]" aria-hidden="true">
          <rect x="44" y="232" width="552" height="14" rx="2" fill="#ECE8DF" stroke="#26272C" />
          <rect x="135" y="42" width="280" height="168" rx="4" fill="#222328" />
          <rect x="145" y="52" width="260" height="148" fill="#17171B" />
          <rect x="465" y="102" width="76" height="128" rx="3" fill="#2D2E35" />
          <rect x="175" y="218" width="160" height="12" rx="2" fill="#D4D4DA" />
        </svg>
      )}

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
