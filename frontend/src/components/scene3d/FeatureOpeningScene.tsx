import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  BookOpen,
  Code2,
  Cpu,
  Download,
  FileSearch,
  HardDrive,
  MessageSquare,
  MicOff,
  Route,
  SkipForward,
  Swords,
} from 'lucide-react';
import { selectEntryVariation, type SceneVariationId } from '../../services/sceneVariations';

export type FeatureOpeningScope =
  | 'interview_studio'
  | 'coding_battles'
  | 'offline_packs'
  | 'question_studio'
  | 'code_tracer'
  | 'roadmaps'
  | 'playground'
  | 'ai_chat'
  | 'notes_glossary'
  | 'installers';

interface ScopeMeta {
  code: string;
  title: string;
  subtitle: string;
  hint: string;
}

const SCOPE_META: Record<FeatureOpeningScope, ScopeMeta> = {
  interview_studio: {
    code: 'SUITE 01 · INTERVIEW ROOM',
    title: 'Calibrating Interview Environment',
    subtitle: 'Acoustic room and privacy shutter staged — camera and microphone stay OFF until you start.',
    hint: 'Choose AI Practice or Live Human Room below',
  },
  coding_battles: {
    code: 'BAY 02 · DUAL WORKSTATION',
    title: 'Aligning Battle Workstations',
    subtitle: 'Synchronizing problem specification, sandbox harness, and evaluation judge.',
    hint: 'Configure Practice or Open Invite room',
  },
  offline_packs: {
    code: 'VAULT 03 · OFFLINE ARCHIVE',
    title: 'Mounting Local Study Archive',
    subtitle: 'Verifying IndexedDB storage bay and cartridge manifests for offline access.',
    hint: 'Download packs and quiz offline anytime',
  },
  question_studio: {
    code: 'DESK 04 · QUESTION ANALYSIS',
    title: 'Positioning Optical Drafting Plate',
    subtitle: 'Preparing statement parser, screenshot OCR scanner, and approach breakdown.',
    hint: 'Paste text or upload an image problem',
  },
  code_tracer: {
    code: 'BENCH 05 · EXECUTION TRACER',
    title: 'Staging Stack Frame Rails',
    subtitle: 'Indexing heap pointers, lexical frames, and step-by-step line synchronization.',
    hint: 'Step forward or inspect variable states',
  },
  roadmaps: {
    code: 'GALLERY 06 · CURRICULUM PATHS',
    title: 'Aligning Milestone Conduits',
    subtitle: 'Mapping prerequisite topics and tracked checkpoints across languages.',
    hint: 'Select any track to enter its workspace',
  },
  playground: {
    code: 'WORKBENCH 07 · COMPILER BAY',
    title: 'Initializing Multi-Language Sandbox',
    subtitle: 'Connecting isolated execution runners, stdin stream, and saved code revisions.',
    hint: 'Write, test, and version programs safely',
  },
  ai_chat: {
    code: 'STUDY 08 · MENTOR DIALOGUE',
    title: 'Opening Persistent Mentor Thread',
    subtitle: 'Attaching current code context, syllabus history, and searchable transcripts.',
    hint: 'Ask technical questions with workspace context',
  },
  notes_glossary: {
    code: 'FOLIO 09 · NOTES & GLOSSARY',
    title: 'Unfolding Indexed Drafting Folios',
    subtitle: 'Loading bookmarked concepts, syntax references, and personal annotations.',
    hint: 'Search terms or review saved study notes',
  },
  installers: {
    code: 'DOCK 10 · PLATFORM BUILDS',
    title: 'Inspecting Platform Distribution Dock',
    subtitle: 'Verifying Web, Windows Desktop installer, and Android APK artifacts.',
    hint: 'Select a verified distribution package',
  },
};

function renderScopeIcon(scope: FeatureOpeningScope) {
  switch (scope) {
    case 'interview_studio':
      return <MicOff className="h-4 w-4 text-[#DC415F]" />;
    case 'coding_battles':
      return <Swords className="h-4 w-4 text-[#DC415F]" />;
    case 'offline_packs':
      return <HardDrive className="h-4 w-4 text-[#DC415F]" />;
    case 'question_studio':
      return <FileSearch className="h-4 w-4 text-[#DC415F]" />;
    case 'code_tracer':
      return <Cpu className="h-4 w-4 text-[#DC415F]" />;
    case 'roadmaps':
      return <Route className="h-4 w-4 text-[#DC415F]" />;
    case 'playground':
      return <Code2 className="h-4 w-4 text-[#DC415F]" />;
    case 'ai_chat':
      return <MessageSquare className="h-4 w-4 text-[#DC415F]" />;
    case 'notes_glossary':
      return <BookOpen className="h-4 w-4 text-[#DC415F]" />;
    case 'installers':
      return <Download className="h-4 w-4 text-[#DC415F]" />;
  }
}

function makeSubtleDisplayTexture(accent: string, header: string, lines: string[]): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 288;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#17171B';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (let y = 32; y < canvas.height; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    ctx.fillStyle = '#202127';
    ctx.fillRect(0, 0, canvas.width, 44);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 44, canvas.width, 2);

    ctx.fillStyle = '#F3F2EE';
    ctx.font = 'bold 16px monospace';
    ctx.fillText(header, 22, 28);

    ctx.font = '15px monospace';
    lines.forEach((line, idx) => {
      ctx.fillStyle = idx === 0 ? '#E4E2DC' : '#A1A1AA';
      ctx.fillText(line, 24, 92 + idx * 36);
    });
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function cameraForVariation(
  variation: SceneVariationId,
  t: number
): { pos: [number, number, number]; look: [number, number, number] } {
  const ease = 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
  if (variation === 'overhead_arc') {
    return {
      pos: [
        THREE.MathUtils.lerp(-1.45, 0.15, ease),
        THREE.MathUtils.lerp(2.45, 0.85, ease),
        THREE.MathUtils.lerp(3.9, 2.75, ease),
      ],
      look: [0, THREE.MathUtils.lerp(0.28, 0.1, ease), -0.35],
    };
  }
  if (variation === 'lateral_inspect') {
    return {
      pos: [
        THREE.MathUtils.lerp(2.2, 0.35, ease),
        THREE.MathUtils.lerp(0.95, 0.72, ease),
        THREE.MathUtils.lerp(3.1, 2.7, ease),
      ],
      look: [THREE.MathUtils.lerp(-0.2, 0, ease), 0.12, -0.3],
    };
  }
  // horizon_glide
  return {
    pos: [
      THREE.MathUtils.lerp(0.25, -0.1, ease),
      THREE.MathUtils.lerp(0.45, 0.78, ease),
      THREE.MathUtils.lerp(4.4, 2.65, ease),
    ],
    look: [0, 0.14, -0.4],
  };
}

interface Props {
  scope: FeatureOpeningScope;
  reducedMotion: boolean;
  onComplete: () => void;
}

/**
 * Unified, replayable, skippable feature opening stage.
 * Replays cleanly on deliberate entry/re-entry without activating camera/mic devices,
 * varies camera choreography across entries, never locks out controls, and cleanly disposes
 * WebGL + timers on unmount or skip.
 */
export const FeatureOpeningScene: React.FC<Props> = ({ scope, reducedMotion, onComplete }) => {
  const entry = useMemo(() => selectEntryVariation(scope), [scope]);
  const meta = SCOPE_META[scope];
  const hostRef = useRef<HTMLDivElement | null>(null);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const [webglReady, setWebglReady] = useState(true);

  const triggerDone = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onCompleteRef.current();
  };

  useEffect(() => {
    if (reducedMotion) {
      triggerDone();
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        triggerDone();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    const host = hostRef.current;
    if (!host) {
      const t = window.setTimeout(triggerDone, 220);
      return () => {
        window.removeEventListener('keydown', onKeyDown);
        window.clearTimeout(t);
      };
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
      const t = window.setTimeout(triggerDone, 950);
      return () => {
        window.removeEventListener('keydown', onKeyDown);
        window.clearTimeout(t);
      };
    }

    const scene = new THREE.Scene();
    const isDarkStudio = scope === 'interview_studio' || scope === 'coding_battles' || scope === 'offline_packs';
    scene.background = new THREE.Color(isDarkStudio ? 0x18181d : 0xebe8e0);
    scene.fog = new THREE.FogExp2(isDarkStudio ? 0x18181d : 0xebe8e0, 0.045);

    const w = host.clientWidth || 960;
    const h = host.clientHeight || 280;
    const camera = new THREE.PerspectiveCamera(36, w / h, 0.1, 45);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xfcfbf7, isDarkStudio ? 0x26262e : 0xbdb9b0, 1.2));
    const keyLight = new THREE.DirectionalLight(0xfffcf7, 1.75);
    keyLight.position.set(2.4, 5.4, 3.6);
    keyLight.castShadow = true;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xd9dde6, 0.65);
    rimLight.position.set(-3.2, 2.8, -2.2);
    scene.add(rimLight);

    const surfaceMat = new THREE.MeshStandardMaterial({
      color: isDarkStudio ? 0x22232a : 0xdfdCD3,
      roughness: 0.78,
      metalness: 0.08,
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x202127, roughness: 0.42, metalness: 0.65 });
    const aluMat = new THREE.MeshStandardMaterial({ color: 0xd0cfd7, roughness: 0.28, metalness: 0.84 });
    const cedarMat = new THREE.MeshStandardMaterial({ color: 0x9b744f, roughness: 0.68, metalness: 0.04 });
    const ceramicMat = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.65, metalness: 0.05 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc415f, roughness: 0.4, metalness: 0.16 });

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 12), surfaceMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.62;
    floor.receiveShadow = true;
    scene.add(floor);

    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    const textures: THREE.CanvasTexture[] = [];
    const animatedRefs: {
      bridge?: THREE.Mesh;
      cartridge?: THREE.Group;
      scanBar?: THREE.Mesh;
      needle?: THREE.Mesh;
      conduit?: THREE.Mesh;
      tiles?: THREE.Mesh[];
    } = {};

    if (scope === 'interview_studio') {
      // Acoustic cedar slatted rear wall + table + conference display + CLOSED privacy optic lens cover
      for (let i = -9; i <= 9; i++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.5, 0.05), cedarMat);
        slat.position.set(i * 0.28, 0.55, -1.65);
        stageGroup.add(slat);
      }
      const desk = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.09, 1.35), darkMat);
      desk.position.set(0, -0.08, -0.3);
      desk.castShadow = true;
      stageGroup.add(desk);

      const tex = makeSubtleDisplayTexture('#DC415F', 'AI INTERVIEW SUITE · PRIVACY READY', [
        'camera_shutter : CLOSED (no stream)',
        'mic_capsule    : STANDBY (muted)',
        'consent_gate   : ACTIVE',
      ]);
      textures.push(tex);
      const monFrame = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.88, 0.06), darkMat);
      monFrame.position.set(0, 0.56, -0.78);
      const monScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 0.78), new THREE.MeshBasicMaterial({ map: tex }));
      monScreen.position.set(0, 0.56, -0.745);
      const monNeck = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.1), aluMat);
      monNeck.position.set(0, 0.05, -0.78);
      // Physical optic housing with CLOSED matte iris shutter
      const camHousing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.1), aluMat);
      camHousing.position.set(0, 1.05, -0.76);
      const shutterCover = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.03, 20), darkMat);
      shutterCover.rotation.x = Math.PI / 2;
      shutterCover.position.set(0, 1.05, -0.705);
      // Condenser acoustic mic pod (neutral dark collar until candidate starts)
      const micPod = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.085, 0.18, 20), darkMat);
      micPod.position.set(-0.62, 0.05, 0.02);
      const micGrill = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.08, 20), aluMat);
      micGrill.position.set(-0.62, 0.16, 0.02);
      stageGroup.add(monFrame, monScreen, monNeck, camHousing, shutterCover, micPod, micGrill);
    } else if (scope === 'coding_battles') {
      // Two-workstation competitive bench + central sync bridge
      const desk = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.1, 1.45), darkMat);
      desk.position.set(0, -0.16, -0.2);
      desk.castShadow = true;
      const divider = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.38, 1.1), aluMat);
      divider.position.set(0, 0.08, -0.2);
      stageGroup.add(desk, divider);

      const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.03, 0.14), redMat);
      bridge.position.set(0, -0.1, 0.25);
      bridge.scale.x = 0.08;
      animatedRefs.bridge = bridge;
      stageGroup.add(bridge);

      const texL = makeSubtleDisplayTexture('#DC415F', 'STATION A · CANDIDATE WORKSPACE', [
        'problem_spec : loaded',
        'sample_suite : ready',
        'judge_status : isolated',
      ]);
      const texR = makeSubtleDisplayTexture('#94A3B8', 'STATION B · BENCHMARK HARNESS', [
        'mode         : timed / untimed',
        'test_cases   : verified',
        'score_audit  : deterministic',
      ]);
      textures.push(texL, texR);

      [-0.95, 0.95].forEach((x, idx) => {
        const rig = new THREE.Group();
        rig.position.set(x, 0.36, -0.45);
        rig.rotation.y = idx === 0 ? 0.22 : -0.22;
        const housing = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.72, 0.055), aluMat);
        const bezel = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.68, 0.06), darkMat);
        const face = new THREE.Mesh(
          new THREE.PlaneGeometry(1.08, 0.58),
          new THREE.MeshBasicMaterial({ map: idx === 0 ? texL : texR })
        );
        face.position.z = 0.033;
        const neck = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.28, 0.08), darkMat);
        neck.position.set(0, -0.46, -0.02);
        const kbd = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.03, 0.26), aluMat);
        kbd.position.set(0, -0.49, 0.44);
        rig.add(housing, bezel, face, neck, kbd);
        stageGroup.add(rig);
      });
    } else if (scope === 'offline_packs') {
      // Anodized archive bay + 4 indexed cartridges with sliding active module
      const dock = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.56, 1.08), darkMat);
      dock.position.set(0, -0.18, -0.25);
      dock.castShadow = true;
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.04, 0.96), aluMat);
      topRail.position.set(0, 0.12, -0.25);
      stageGroup.add(dock, topRail);

      [-0.85, -0.28, 0.28].forEach((x) => {
        const slot = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.68, 0.52), aluMat);
        slot.position.set(x, 0.28, -0.26);
        const tab = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.54), darkMat);
        tab.position.set(x, 0.56, -0.26);
        stageGroup.add(slot, tab);
      });

      const cartridge = new THREE.Group();
      const cBody = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.72, 0.54), ceramicMat);
      const cBand = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.09, 0.56), redMat);
      cBand.position.y = 0.24;
      cartridge.add(cBody, cBand);
      cartridge.position.set(0.85, 0.95, -0.26);
      animatedRefs.cartridge = cartridge;
      stageGroup.add(cartridge);
    } else if (scope === 'question_studio') {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 1.45), ceramicMat);
      plate.position.set(0, -0.18, -0.2);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.05, 1.56), darkMat);
      frame.position.set(0, -0.23, -0.2);
      stageGroup.add(plate, frame);
      for (let i = 0; i < 3; i++) {
        const blk = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.14, 0.95), aluMat);
        blk.position.set(-0.78 + i * 0.78, -0.06, -0.2);
        stageGroup.add(blk);
      }
      const scanBar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 1.48), redMat);
      scanBar.position.set(-1.1, 0.05, -0.2);
      animatedRefs.scanBar = scanBar;
      stageGroup.add(scanBar);
    } else if (scope === 'code_tracer') {
      const base = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.08, 1.25), darkMat);
      base.position.set(0, -0.32, -0.2);
      stageGroup.add(base);
      const tiles: THREE.Mesh[] = [];
      for (let i = 0; i < 4; i++) {
        const frameSlab = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.24 + i * 0.14, 0.74), i === 3 ? redMat : aluMat);
        frameSlab.position.set(-1.05 + i * 0.7, -0.16 + i * 0.07, -0.2);
        tiles.push(frameSlab);
        stageGroup.add(frameSlab);
      }
      const needle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.72, 0.09), redMat);
      needle.position.set(-1.05, 0.42, -0.2);
      animatedRefs.needle = needle;
      animatedRefs.tiles = tiles;
      stageGroup.add(needle);
    } else if (scope === 'roadmaps') {
      const conduit = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.05, 0.12), redMat);
      conduit.position.set(0, -0.15, -0.2);
      conduit.scale.x = 0.08;
      animatedRefs.conduit = conduit;
      stageGroup.add(conduit);
      [-1.2, -0.4, 0.4, 1.2].forEach((x, idx) => {
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28 + idx * 0.14, 0.46), idx === 3 ? redMat : ceramicMat);
        plinth.position.set(x, -0.35 + idx * 0.07, -0.2);
        stageGroup.add(plinth);
      });
    } else {
      // playground, ai_chat, notes_glossary, installers — distinct architectural precision plinths
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.1, 1.28), darkMat);
      plinth.position.set(0, -0.28, -0.2);
      stageGroup.add(plinth);
      const count = scope === 'installers' ? 3 : 4;
      const tiles: THREE.Mesh[] = [];
      for (let i = 0; i < count; i++) {
        const wTile = scope === 'installers' ? 0.64 : 0.48;
        const hTile = i === count - 1 ? 0.62 : 0.42;
        const slab = new THREE.Mesh(
          new THREE.BoxGeometry(wTile, hTile, 0.56),
          i === count - 1 ? redMat : i % 2 === 0 ? ceramicMat : aluMat
        );
        slab.position.set(-0.9 + i * (1.8 / (count - 1 || 1)), -0.02, -0.2);
        slab.scale.y = 0.1;
        tiles.push(slab);
        stageGroup.add(slab);
      }
      animatedRefs.tiles = tiles;
    }

    const start = performance.now();
    const durationMs = entry.isRepeatVisit ? 1500 : 2100;

    const onResize = () => {
      const nw = host.clientWidth || 960;
      const nh = host.clientHeight || 280;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer?.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);

    let raf = 0;
    let finishTimer = 0;

    const tick = (now: number) => {
      if (!renderer) return;
      const rawT = Math.min(1, (now - start) / durationMs);
      const ease = 1 - Math.pow(1 - rawT, 3);

      const cam = cameraForVariation(entry.variation, rawT);
      camera.position.set(cam.pos[0], cam.pos[1], cam.pos[2]);
      camera.lookAt(cam.look[0], cam.look[1], cam.look[2]);

      if (animatedRefs.bridge) {
        animatedRefs.bridge.scale.x = 0.08 + ease * 0.92;
      }
      if (animatedRefs.cartridge) {
        animatedRefs.cartridge.position.y = THREE.MathUtils.lerp(0.95, 0.28, ease);
      }
      if (animatedRefs.scanBar) {
        animatedRefs.scanBar.position.x = THREE.MathUtils.lerp(-1.1, 1.1, ease);
      }
      if (animatedRefs.needle) {
        animatedRefs.needle.position.x = THREE.MathUtils.lerp(-1.05, 1.05, ease);
      }
      if (animatedRefs.conduit) {
        animatedRefs.conduit.scale.x = 0.08 + ease * 0.92;
      }
      if (animatedRefs.tiles) {
        animatedRefs.tiles.forEach((tile, idx) => {
          const local = Math.min(1, Math.max(0, (rawT - idx * 0.1) / 0.65));
          tile.scale.y = 0.15 + local * 0.85;
        });
      }

      renderer.render(scene, camera);
      if (rawT < 1) {
        raf = window.requestAnimationFrame(tick);
      } else if (!completedRef.current) {
        finishTimer = window.setTimeout(triggerDone, 140);
      }
    };

    raf = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
      window.cancelAnimationFrame(raf);
      window.clearTimeout(finishTimer);
      textures.forEach((tex) => tex.dispose());
      renderer?.dispose();
    };
  }, [scope, entry.variation, entry.isRepeatVisit, reducedMotion]);

  if (reducedMotion) return null;

  return (
    <div
      data-testid={`feature-opening-${scope}`}
      data-variation={entry.variation}
      className="relative overflow-hidden rounded-3xl border border-[var(--border-hairline)] bg-[#18181D] shadow-lg"
    >
      {webglReady ? (
        <div ref={hostRef} className="h-[195px] w-full sm:h-[250px]" />
      ) : (
        <div className="flex h-[195px] w-full items-center justify-center bg-gradient-to-br from-[#F3F1EC] to-[#E6E2D9] px-6 sm:h-[250px]">
          <div className="max-w-md text-center">
            <div className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#DC415F]">
              {meta.code} · {entry.variation.replace('_', ' ')}
            </div>
            <div className="mt-2 text-lg font-bold text-[#1C1D22]">{meta.title}</div>
            <p className="mt-1 text-xs text-[#555863]">{meta.subtitle}</p>
          </div>
        </div>
      )}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-t from-[#141418]/92 via-[#141418]/65 to-transparent px-4 py-3.5 sm:px-5">
        <div className="flex items-center gap-3 text-white">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#DC415F]/50 bg-[#DC415F]/20">
            {renderScopeIcon(scope)}
          </div>
          <div className="min-w-0">
            <div className="font-mono text-[10px] font-bold uppercase tracking-[0.15em] text-[#F5B0BE]">
              {meta.code} · {entry.variation.replace('_', ' ')}
            </div>
            <div className="truncate text-xs font-semibold text-zinc-100 sm:text-sm">{meta.title}</div>
            <div className="hidden truncate text-[11px] text-zinc-300 sm:block">{meta.subtitle}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={triggerDone}
          data-testid={`skip-opening-${scope}`}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-[#1E1F26]/90 px-3.5 py-1.5 text-xs font-bold text-white transition-colors hover:border-[#DC415F] hover:bg-[#DC415F]"
        >
          Skip Opening
          <SkipForward className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
