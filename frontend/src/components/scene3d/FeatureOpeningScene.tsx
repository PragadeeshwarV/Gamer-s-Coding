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
}

const SCOPE_META: Record<FeatureOpeningScope, ScopeMeta> = {
  interview_studio: {
    code: 'SUITE 01 · INTERVIEW ROOM',
    title: 'Calibrating Interview Environment',
    subtitle: 'Acoustic room and closed privacy shutter staged — camera and microphone stay OFF until you consent.',
  },
  coding_battles: {
    code: 'BAY 02 · DUAL WORKSTATION',
    title: 'Aligning Battle Workstations',
    subtitle: 'Synchronizing problem specification, sandbox harness, and deterministic judge.',
  },
  offline_packs: {
    code: 'VAULT 03 · OFFLINE ARCHIVE',
    title: 'Mounting IndexedDB Study Archive',
    subtitle: 'Verifying local archive cartridges and SHA-256 manifests for offline use.',
  },
  question_studio: {
    code: 'DESK 04 · QUESTION ANALYSIS',
    title: 'Positioning Flatbed Problem Scanner',
    subtitle: 'Aligning paper sheet extraction across statement, examples, and constraints.',
  },
  code_tracer: {
    code: 'BENCH 05 · EXECUTION TRACER',
    title: 'Synchronizing Execution Trace Rail',
    subtitle: 'Stepping instruction cursor and register bindings across code lines.',
  },
  roadmaps: {
    code: 'GALLERY 06 · CURRICULUM PATHS',
    title: 'Aligning Milestone Conduits',
    subtitle: 'Illuminating sequential checkpoints and language track transitions.',
  },
  playground: {
    code: 'WORKBENCH 07 · COMPILER BAY',
    title: 'Waking Multi-Language Coding Workstation',
    subtitle: 'Staging editor buffer, stdin harness, and saved program revisions cleanly.',
  },
  ai_chat: {
    code: 'STUDY 08 · MENTOR DIALOGUE',
    title: 'Opening Quiet Study Console',
    subtitle: 'Attaching persistent thread history and workspace code context.',
  },
  notes_glossary: {
    code: 'FOLIO 09 · NOTES & GLOSSARY',
    title: 'Opening Indexed Study Notebook',
    subtitle: 'Restoring tabbed glossaries, concept definitions, and personal annotations.',
  },
  installers: {
    code: 'DOCK 10 · PLATFORM BUILDS',
    title: 'Inspecting Windows Desktop & Android APK',
    subtitle: 'Presenting verified cross-platform installation packages synced to your account.',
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

function makeScreenTexture(
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 300;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    draw(ctx, canvas.width, canvas.height);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawDarkDisplayBase(ctx: CanvasRenderingContext2D, w: number, h: number, header: string, accent = '#DC415F') {
  ctx.fillStyle = '#17171B';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#202127';
  ctx.fillRect(0, 0, w, 42);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 42, w, 2);
  ctx.fillStyle = '#F3F2EE';
  ctx.font = 'bold 15px monospace';
  ctx.fillText(header, 20, 27);
}

function drawPaperSheet(ctx: CanvasRenderingContext2D, w: number, h: number, title: string, sections: string[]) {
  ctx.fillStyle = '#FBF9F4';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#E4E0D6';
  ctx.lineWidth = 2;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.fillStyle = '#DC415F';
  ctx.font = 'bold 14px monospace';
  ctx.fillText(title, 24, 38);
  ctx.fillStyle = '#E4E0D6';
  ctx.fillRect(24, 52, w - 48, 2);
  ctx.font = '15px sans-serif';
  sections.forEach((line, idx) => {
    ctx.fillStyle = idx % 2 === 0 ? '#1C1D22' : '#555863';
    ctx.fillText(line, 24, 86 + idx * 34);
  });
}

function cameraForVariation(
  variation: SceneVariationId,
  t: number
): { pos: [number, number, number]; look: [number, number, number] } {
  const ease = 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
  if (variation === 'overhead_arc') {
    return {
      pos: [
        THREE.MathUtils.lerp(-1.45, 0.14, ease),
        THREE.MathUtils.lerp(2.4, 0.88, ease),
        THREE.MathUtils.lerp(3.85, 2.75, ease),
      ],
      look: [0, THREE.MathUtils.lerp(0.24, 0.08, ease), -0.32],
    };
  }
  if (variation === 'lateral_inspect') {
    return {
      pos: [
        THREE.MathUtils.lerp(2.15, 0.3, ease),
        THREE.MathUtils.lerp(0.95, 0.72, ease),
        THREE.MathUtils.lerp(3.05, 2.7, ease),
      ],
      look: [THREE.MathUtils.lerp(-0.18, 0, ease), 0.1, -0.3],
    };
  }
  return {
    pos: [
      THREE.MathUtils.lerp(0.25, -0.08, ease),
      THREE.MathUtils.lerp(0.45, 0.78, ease),
      THREE.MathUtils.lerp(4.35, 2.68, ease),
    ],
    look: [0, 0.12, -0.36],
  };
}

interface Props {
  scope: FeatureOpeningScope;
  reducedMotion: boolean;
  onComplete: () => void;
}

/**
 * Distinct, grounded, replayable 3D feature opening scenes across all 10 workspaces.
 * Each scene depicts realistic physical tools relevant to its feature, varies camera
 * choreography on deliberate re-entry, never starts devices automatically, and disposes
 * WebGL/timers cleanly on exit or skip.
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
      if (e.key === 'Escape') triggerDone();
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
    const isDarkStudio = scope === 'interview_studio' || scope === 'coding_battles' || scope === 'offline_packs' || scope === 'code_tracer';
    scene.background = new THREE.Color(isDarkStudio ? 0x18181d : 0xedeae2);
    scene.fog = new THREE.FogExp2(isDarkStudio ? 0x18181d : 0xedeae2, 0.042);

    const w = host.clientWidth || 960;
    const h = host.clientHeight || 250;
    const camera = new THREE.PerspectiveCamera(36, w / h, 0.1, 45);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xfcfbf7, isDarkStudio ? 0x26262e : 0xbdb9b0, 1.25));
    const keyLight = new THREE.DirectionalLight(0xfffcf7, 1.85);
    keyLight.position.set(2.4, 5.4, 3.6);
    keyLight.castShadow = true;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xd9dde6, 0.7);
    rimLight.position.set(-3.2, 2.8, -2.2);
    scene.add(rimLight);

    const floorMat = new THREE.MeshStandardMaterial({
      color: isDarkStudio ? 0x202127 : 0xe2dfd7,
      roughness: 0.82,
      metalness: 0.06,
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x202127, roughness: 0.42, metalness: 0.65 });
    const aluMat = new THREE.MeshStandardMaterial({ color: 0xd0cfd7, roughness: 0.28, metalness: 0.84 });
    const cedarMat = new THREE.MeshStandardMaterial({ color: 0x9b744f, roughness: 0.68, metalness: 0.04 });
    const ceramicMat = new THREE.MeshStandardMaterial({ color: 0xf6f3ec, roughness: 0.68, metalness: 0.04 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc415f, roughness: 0.4, metalness: 0.16 });
    const paperMat = new THREE.MeshStandardMaterial({ color: 0xfcfbf6, roughness: 0.88, metalness: 0.01 });
    const feltMat = new THREE.MeshStandardMaterial({ color: 0xc5c1b8, roughness: 0.94, metalness: 0.02 });

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 12), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.62;
    floor.receiveShadow = true;
    scene.add(floor);

    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    const textures: THREE.CanvasTexture[] = [];
    const anim: {
      bridge?: THREE.Mesh;
      cartridge?: THREE.Group;
      scanBar?: THREE.Mesh;
      paperGroup?: THREE.Group;
      traceCarriage?: THREE.Mesh;
      traceCursor?: THREE.Mesh;
      traceTex?: THREE.CanvasTexture;
      conduit?: THREE.Mesh;
      pgCursor?: THREE.Mesh;
      pageLeaf?: THREE.Group;
      installFocus?: THREE.PointLight;
      lastTraceStep?: number;
    } = {};

    const addDesk = (width = 3.2, depth = 1.4, mat: THREE.Material = darkMat, y = -0.14) => {
      const top = new THREE.Mesh(new THREE.BoxGeometry(width, 0.08, depth), mat);
      top.position.set(0, y, -0.25);
      top.castShadow = true;
      top.receiveShadow = true;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(width + 0.02, 0.025, depth + 0.02), aluMat);
      trim.position.set(0, y - 0.04, -0.25);
      stageGroup.add(top, trim);
      return y + 0.04;
    };

    if (scope === 'interview_studio') {
      for (let i = -9; i <= 9; i++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.5, 0.05), cedarMat);
        slat.position.set(i * 0.28, 0.55, -1.65);
        stageGroup.add(slat);
      }
      const deskSurfaceY = addDesk(3.3, 1.4, darkMat, -0.1);
      const tex = makeScreenTexture((ctx, cw, ch) => {
        drawDarkDisplayBase(ctx, cw, ch, 'AI INTERVIEW SUITE · AGENDA PREVIEW');
        ctx.font = '15px monospace';
        ['1. Role Intro & Background', '2. Technical MCQ / Discussion', '3. Sandboxed Code Problem', 'Cam & Mic: OFF until Consent'].forEach(
          (line, idx) => {
            ctx.fillStyle = idx === 3 ? '#F5B0BE' : '#E4E2DC';
            ctx.fillText(line, 24, 88 + idx * 42);
          }
        );
      });
      textures.push(tex);
      const monFrame = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.9, 0.065), darkMat);
      monFrame.position.set(0, deskSurfaceY + 0.62, -0.68);
      const monScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.46, 0.8), new THREE.MeshBasicMaterial({ map: tex }));
      monScreen.position.set(0, deskSurfaceY + 0.62, -0.644);
      const monNeck = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.26, 0.1), aluMat);
      monNeck.position.set(0, deskSurfaceY + 0.12, -0.69);
      const monBase = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.025, 0.34), aluMat);
      monBase.position.set(0, deskSurfaceY + 0.012, -0.66);

      // Closed frosted lens shutter & neutral mic pod (visual props only)
      const camHousing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.09), aluMat);
      camHousing.position.set(0, deskSurfaceY + 1.12, -0.67);
      const shutterCover = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.03, 20), darkMat);
      shutterCover.rotation.x = Math.PI / 2;
      shutterCover.position.set(0, deskSurfaceY + 1.12, -0.62);

      const micBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, 0.03, 20), aluMat);
      micBase.position.set(-0.66, deskSurfaceY + 0.015, 0.05);
      const micPod = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 0.16, 20), darkMat);
      micPod.position.set(-0.66, deskSurfaceY + 0.11, 0.05);
      const micGrill = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.075, 20), aluMat);
      micGrill.position.set(-0.66, deskSurfaceY + 0.22, 0.05);

      // Subtle architectural chair silhouette behind candidate camera POV
      const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.42, 0.06), feltMat);
      chairBack.position.set(0.85, deskSurfaceY + 0.02, 0.48);
      stageGroup.add(monFrame, monScreen, monNeck, monBase, camHousing, shutterCover, micBase, micPod, micGrill, chairBack);
    } else if (scope === 'coding_battles') {
      const deskY = addDesk(3.85, 1.48, darkMat, -0.18);
      const divider = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 1.12), aluMat);
      divider.position.set(0, deskY + 0.21, -0.25);
      stageGroup.add(divider);

      const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.028, 0.14), redMat);
      bridge.position.set(0, deskY + 0.014, 0.26);
      bridge.scale.x = 0.08;
      anim.bridge = bridge;
      stageGroup.add(bridge);

      const texL = makeScreenTexture((ctx, cw, ch) => {
        drawDarkDisplayBase(ctx, cw, ch, 'STATION A · CHALLENGER WORKSPACE');
        ctx.font = '15px monospace';
        ctx.fillStyle = '#E4E2DC';
        ['Problem Spec : Selected', 'Language     : Verified Sandbox', 'Run Mode     : Sample / Timed'].forEach((l, i) =>
          ctx.fillText(l, 22, 92 + i * 42)
        );
      });
      const texR = makeScreenTexture((ctx, cw, ch) => {
        drawDarkDisplayBase(ctx, cw, ch, 'STATION B · EVALUATION HARNESS', '#94A3B8');
        ctx.font = '15px monospace';
        ctx.fillStyle = '#CBD5E1';
        ['Test Suite   : Isolated Runner', 'Code Privacy : Private Drafts', 'Readiness    : Waiting Start'].forEach((l, i) =>
          ctx.fillText(l, 22, 92 + i * 42)
        );
      });
      textures.push(texL, texR);

      [-0.98, 0.98].forEach((x, idx) => {
        const rig = new THREE.Group();
        rig.position.set(x, deskY, -0.3);
        rig.rotation.y = idx === 0 ? 0.22 : -0.22;
        const standFoot = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.022, 0.28), aluMat);
        standFoot.position.set(0, 0.011, -0.18);
        const neck = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.28, 0.07), darkMat);
        neck.position.set(0, 0.16, -0.22);
        const bezel = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.72, 0.055), darkMat);
        bezel.position.set(0, 0.56, -0.18);
        const face = new THREE.Mesh(
          new THREE.PlaneGeometry(1.1, 0.6),
          new THREE.MeshBasicMaterial({ map: idx === 0 ? texL : texR })
        );
        face.position.set(0, 0.56, -0.15);
        const kbd = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.03, 0.26), aluMat);
        kbd.position.set(-0.08, 0.015, 0.26);
        const mouse = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.03, 0.18), darkMat);
        mouse.position.set(0.42, 0.015, 0.26);
        rig.add(standFoot, neck, bezel, face, kbd, mouse);
        stageGroup.add(rig);
      });
    } else if (scope === 'question_studio') {
      // Flatbed Optical Document Scanner + thick paper sheet settling + focus scan beam
      const deskY = addDesk(3.3, 1.5, cedarMat, -0.2);
      const scannerBase = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.14, 1.24), darkMat);
      scannerBase.position.set(0, deskY + 0.07, -0.24);
      const scannerPlaten = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.02, 1.06), ceramicMat);
      scannerPlaten.position.set(0, deskY + 0.145, -0.24);
      const hingeRail = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.08, 0.12), aluMat);
      hingeRail.position.set(0, deskY + 0.18, -0.82);
      stageGroup.add(scannerBase, scannerPlaten, hingeRail);

      const paperTex = makeScreenTexture((ctx, cw, ch) =>
        drawPaperSheet(ctx, cw, ch, 'SAMPLE PREVIEW · PROBLEM EXTRACTOR', [
          'Statement  : Two indices summing to target',
          'Examples   : nums=[2,7,11], target=9 -> [0,1]',
          'Constraints: 2 <= n <= 10^4 · O(n) target',
          'Controls   : Text, PDF & Image OCR preserved',
        ])
      );
      textures.push(paperTex);
      const paperGroup = new THREE.Group();
      const sheetBody = new THREE.Mesh(
        new THREE.BoxGeometry(1.72, 0.018, 0.94),
        new THREE.MeshStandardMaterial({ map: paperTex, roughness: 0.85 })
      );
      paperGroup.add(sheetBody);
      paperGroup.position.set(0, deskY + 0.42, -0.24);
      anim.paperGroup = paperGroup;

      const scanBar = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.04, 1.08), redMat);
      scanBar.position.set(-0.88, deskY + 0.18, -0.24);
      anim.scanBar = scanBar;
      stageGroup.add(paperGroup, scanBar);
    } else if (scope === 'code_tracer') {
      // Recessed display + machined trace rail + synchronized variable registers (read-only preview)
      const deskY = addDesk(3.4, 1.45, darkMat, -0.2);
      const traceTex = makeScreenTexture((ctx, cw, ch) => {
        drawDarkDisplayBase(ctx, cw, ch, 'SAMPLE EXECUTION PREVIEW · NO AUTO-RUN');
        ctx.font = '16px monospace';
        const lines = ['1: nums = [4, 7, 4]', '2: total = 0', '3: for n in nums: total += n', '4: return total   # total = 15'];
        lines.forEach((l, i) => {
          ctx.fillStyle = i === 1 ? '#F5B0BE' : '#E4E2DC';
          ctx.fillText(l, 26, 94 + i * 44);
        });
      });
      textures.push(traceTex);
      anim.traceTex = traceTex;

      const monStand = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.025, 0.28), aluMat);
      monStand.position.set(0, deskY + 0.012, -0.52);
      const monNeck = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.24, 0.08), aluMat);
      monNeck.position.set(0, deskY + 0.14, -0.56);
      const bezel = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.94, 0.06), darkMat);
      bezel.position.set(0, deskY + 0.62, -0.55);
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.64, 0.82), new THREE.MeshBasicMaterial({ map: traceTex }));
      screen.position.set(0, deskY + 0.62, -0.517);

      const rail = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.045, 0.16), aluMat);
      rail.position.set(0, deskY + 0.022, 0.12);
      const traceCarriage = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 0.2), redMat);
      traceCarriage.position.set(-0.85, deskY + 0.065, 0.12);
      anim.traceCarriage = traceCarriage;

      [-0.85, -0.28, 0.28, 0.85].forEach((x) => {
        const reg = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.26), ceramicMat);
        reg.position.set(x, deskY + 0.04, -0.14);
        stageGroup.add(reg);
      });
      stageGroup.add(monStand, monNeck, bezel, screen, rail, traceCarriage);
    } else if (scope === 'roadmaps') {
      const deskY = addDesk(3.5, 1.45, ceramicMat, -0.2);
      const conduit = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.04, 0.11), redMat);
      conduit.position.set(0, deskY + 0.02, -0.2);
      conduit.scale.x = 0.08;
      anim.conduit = conduit;
      stageGroup.add(conduit);

      [-1.15, -0.38, 0.38, 1.15].forEach((x, idx) => {
        const plinth = new THREE.Mesh(
          new THREE.BoxGeometry(0.46, 0.2 + idx * 0.14, 0.5),
          idx === 3 ? redMat : aluMat
        );
        plinth.position.set(x, deskY + (0.2 + idx * 0.14) / 2, -0.2);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.03, 0.42), ceramicMat);
        cap.position.set(x, deskY + 0.2 + idx * 0.14 + 0.015, -0.2);
        stageGroup.add(plinth, cap);
      });
    } else if (scope === 'playground') {
      // Coding workstation: monitor waking editor buffer, keyboard with keycaps, mouse & dock bar
      const deskY = addDesk(3.45, 1.48, cedarMat, -0.2);
      const edTex = makeScreenTexture((ctx, cw, ch) => {
        drawDarkDisplayBase(ctx, cw, ch, 'CODE PLAYGROUND · EDITOR BUFFER');
        ctx.font = '15px monospace';
        ctx.fillStyle = '#E4E2DC';
        ['def solve(items):', '    total = sum(items)', '    return total', '', '# Draft preserved · Ready to edit'].forEach(
          (l, i) => {
            ctx.fillStyle = i === 4 ? '#94A3B8' : '#E4E2DC';
            ctx.fillText(l, 24, 88 + i * 36);
          }
        );
      });
      textures.push(edTex);
      const standBase = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.025, 0.32), aluMat);
      standBase.position.set(0, deskY + 0.012, -0.5);
      const standNeck = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.26, 0.08), aluMat);
      standNeck.position.set(0, deskY + 0.15, -0.54);
      const monFrame = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.96, 0.06), darkMat);
      monFrame.position.set(0, deskY + 0.65, -0.52);
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.63, 0.84), new THREE.MeshBasicMaterial({ map: edTex }));
      screen.position.set(0, deskY + 0.65, -0.487);

      const pgCursor = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.06, 0.01), redMat);
      pgCursor.position.set(-0.22, deskY + 0.62, -0.48);
      anim.pgCursor = pgCursor;

      const kbdTray = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.035, 0.34), aluMat);
      kbdTray.position.set(-0.15, deskY + 0.018, 0.08);
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 10; c++) {
          const kc = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.018, 0.07), ceramicMat);
          kc.position.set(-0.56 + c * 0.09, deskY + 0.04, -0.01 + r * 0.09);
          stageGroup.add(kc);
        }
      }
      const mouseShell = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.036, 0.21), darkMat);
      mouseShell.position.set(0.62, deskY + 0.018, 0.08);
      const wheel = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.04), redMat);
      wheel.position.set(0.62, deskY + 0.036, 0.03);
      stageGroup.add(standBase, standNeck, monFrame, screen, pgCursor, kbdTray, mouseShell, wheel);
    } else if (scope === 'ai_chat') {
      // Quiet study desk: acoustic felt rear baffle, angled display with thread context, closed reference book
      const deskY = addDesk(3.35, 1.45, ceramicMat, -0.2);
      const feltWall = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.45, 0.08), feltMat);
      feltWall.position.set(0, deskY + 0.72, -0.92);
      stageGroup.add(feltWall);

      const chatTex = makeScreenTexture((ctx, cw, ch) => {
        drawDarkDisplayBase(ctx, cw, ch, 'AI MENTOR THREAD · CONTEXT ATTACHED');
        ctx.font = '15px sans-serif';
        ctx.fillStyle = '#E4E2DC';
        ['Thread   : Active conversation retained', 'Context  : Current code & lesson metadata', 'Draft    : Unsent message preserved'].forEach(
          (l, i) => ctx.fillText(l, 24, 92 + i * 44)
        );
      });
      textures.push(chatTex);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.025, 0.3), aluMat);
      foot.position.set(0, deskY + 0.012, -0.45);
      const neck = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, 0.08), darkMat);
      neck.position.set(0, deskY + 0.14, -0.48);
      const mon = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.9, 0.055), darkMat);
      mon.position.set(0, deskY + 0.6, -0.46);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.78), new THREE.MeshBasicMaterial({ map: chatTex }));
      scr.position.set(0, deskY + 0.6, -0.43);

      const bookCover = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.075, 0.72), darkMat);
      bookCover.position.set(-1.05, deskY + 0.038, 0.02);
      bookCover.rotation.y = 0.12;
      const bookPages = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.055, 0.68), paperMat);
      bookPages.position.set(-1.04, deskY + 0.038, 0.02);
      bookPages.rotation.y = 0.12;
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.075, 0.18, 20), aluMat);
      cup.position.set(1.05, deskY + 0.09, 0.02);
      stageGroup.add(foot, neck, mon, scr, bookCover, bookPages, cup);
    } else if (scope === 'notes_glossary') {
      // Physical open stitched notebook with layered page blocks, index tabs, and gentle page turn
      const deskY = addDesk(3.35, 1.48, cedarMat, -0.2);
      const coverBase = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.04, 1.15), darkMat);
      coverBase.position.set(0, deskY + 0.02, -0.18);
      const spine = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 1.14), redMat);
      spine.position.set(0, deskY + 0.04, -0.18);

      const leftTex = makeScreenTexture((ctx, cw, ch) =>
        drawPaperSheet(ctx, cw, ch, 'STUDY GLOSSARY INDEX', [
          'Hash Map  : Key-value O(1) lookup table',
          'Recursion : Function calling itself',
          'Stack     : Last-In First-Out buffer',
        ])
      );
      const rightTex = makeScreenTexture((ctx, cw, ch) =>
        drawPaperSheet(ctx, cw, ch, 'PERSONAL NOTES', [
          'Binary Search loop invariant',
          'Keep lo <= hi and shrink mid bounds',
          'Drafts & tags remain untouched',
        ])
      );
      textures.push(leftTex, rightTex);

      const leftStack = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.075, 1.04),
        new THREE.MeshStandardMaterial({ map: leftTex, roughness: 0.85 })
      );
      leftStack.position.set(-0.52, deskY + 0.068, -0.18);
      leftStack.rotation.z = -0.02;

      const rightStack = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.075, 1.04),
        new THREE.MeshStandardMaterial({ map: rightTex, roughness: 0.85 })
      );
      rightStack.position.set(0.52, deskY + 0.068, -0.18);
      rightStack.rotation.z = 0.02;

      // Index tabs protruding from right folio edge
      [-0.45, -0.2, 0.05].forEach((zOff, idx) => {
        const tab = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.015, 0.16), idx === 0 ? redMat : aluMat);
        tab.position.set(1.03, deskY + 0.08, zOff);
        stageGroup.add(tab);
      });

      const pageLeaf = new THREE.Group();
      pageLeaf.position.set(0, deskY + 0.11, -0.18);
      const leafMesh = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.008, 1.0), paperMat);
      leafMesh.position.set(0.45, 0, 0);
      pageLeaf.add(leafMesh);
      anim.pageLeaf = pageLeaf;
      stageGroup.add(coverBase, spine, leftStack, rightStack, pageLeaf);
    } else if (scope === 'offline_packs') {
      const dockY = addDesk(3.3, 1.45, darkMat, -0.2);
      const dock = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.48, 1.04), darkMat);
      dock.position.set(0, dockY + 0.24, -0.26);
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.04, 0.94), aluMat);
      topRail.position.set(0, dockY + 0.49, -0.26);
      stageGroup.add(dock, topRail);

      [-0.84, -0.28, 0.28].forEach((x) => {
        const slot = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.62, 0.5), aluMat);
        slot.position.set(x, dockY + 0.64, -0.26);
        const tab = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.52), darkMat);
        tab.position.set(x, dockY + 0.95, -0.26);
        stageGroup.add(slot, tab);
      });

      const cartridge = new THREE.Group();
      const cBody = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.66, 0.52), ceramicMat);
      const cBand = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.09, 0.54), redMat);
      cBand.position.y = 0.22;
      cartridge.add(cBody, cBand);
      cartridge.position.set(0.84, dockY + 1.25, -0.26);
      anim.cartridge = cartridge;
      stageGroup.add(cartridge);
    } else {
      // installers: Windows Desktop Workstation + Android APK Smartphone presentation dock
      const deskY = addDesk(3.5, 1.5, ceramicMat, -0.2);

      const winTex = makeScreenTexture((ctx, cw, ch) => {
        drawDarkDisplayBase(ctx, cw, ch, 'WINDOWS DESKTOP (.EXE INSTALLER)');
        ctx.font = '15px monospace';
        ctx.fillStyle = '#E4E2DC';
        ['Package : NSIS Standalone Installer', 'Backend : Local FastAPI + Persistence', 'Sync    : Shared User Account'].forEach(
          (l, i) => ctx.fillText(l, 22, 92 + i * 44)
        );
      });
      const apkTex = makeScreenTexture((ctx, cw, ch) => {
        drawDarkDisplayBase(ctx, cw, ch, 'ANDROID (com.gamerscoding.app)');
        ctx.font = '16px monospace';
        ctx.fillStyle = '#E4E2DC';
        ['Format : Signed APK', 'Config : Server URL', 'Sync   : Shared Auth'].forEach((l, i) =>
          ctx.fillText(l, 22, 98 + i * 48)
        );
      });
      textures.push(winTex, apkTex);

      // Left: Desktop Monitor + SFF Chassis
      const wFoot = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.025, 0.28), aluMat);
      wFoot.position.set(-0.62, deskY + 0.012, -0.34);
      const wNeck = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.08), darkMat);
      wNeck.position.set(-0.62, deskY + 0.13, -0.38);
      const wBezel = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.78, 0.055), darkMat);
      wBezel.position.set(-0.62, deskY + 0.54, -0.36);
      const wScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 0.68), new THREE.MeshBasicMaterial({ map: winTex }));
      wScreen.position.set(-0.62, deskY + 0.54, -0.33);
      const sffTower = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.62, 0.52), darkMat);
      sffTower.position.set(-1.5, deskY + 0.31, -0.25);
      const towerBand = new THREE.Mesh(new THREE.BoxGeometry(0.325, 0.04, 0.525), redMat);
      towerBand.position.set(-1.5, deskY + 0.5, -0.25);

      // Right: Angled Aluminum Dock + Android Phone Slab
      const phoneDock = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.07, 0.38), aluMat);
      phoneDock.position.set(0.75, deskY + 0.035, -0.15);
      const phoneBody = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.86, 0.042), darkMat);
      phoneBody.position.set(0.75, deskY + 0.45, -0.18);
      phoneBody.rotation.x = -0.18;
      phoneBody.rotation.y = -0.16;
      const phoneScr = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.76), new THREE.MeshBasicMaterial({ map: apkTex }));
      phoneScr.position.set(0.746, deskY + 0.452, -0.157);
      phoneScr.rotation.x = -0.18;
      phoneScr.rotation.y = -0.16;

      stageGroup.add(wFoot, wNeck, wBezel, wScreen, sffTower, towerBand, phoneDock, phoneBody, phoneScr);
    }

    const start = performance.now();
    const durationMs = entry.isRepeatVisit ? 1500 : 2100;

    const onResize = () => {
      const nw = host.clientWidth || 960;
      const nh = host.clientHeight || 250;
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

      if (anim.bridge) {
        anim.bridge.scale.x = 0.08 + ease * 0.92;
      }
      if (anim.cartridge) {
        anim.cartridge.position.y = THREE.MathUtils.lerp(1.05, 0.44, ease);
      }
      if (anim.paperGroup) {
        anim.paperGroup.position.y = THREE.MathUtils.lerp(0.26, -0.04, Math.min(1, rawT * 2.2));
      }
      if (anim.scanBar) {
        anim.scanBar.position.x = THREE.MathUtils.lerp(-0.88, 0.88, Math.max(0, (rawT - 0.15) / 0.85));
      }
      if (anim.traceCarriage) {
        anim.traceCarriage.position.x = THREE.MathUtils.lerp(-0.85, 0.85, ease);
      }
      if (anim.conduit) {
        anim.conduit.scale.x = 0.08 + ease * 0.92;
      }
      if (anim.pgCursor) {
        anim.pgCursor.visible = Math.floor(now / 360) % 2 === 0;
      }
      if (anim.pageLeaf) {
        const turnT = Math.min(1, Math.max(0, (rawT - 0.12) / 0.72));
        anim.pageLeaf.rotation.z = THREE.MathUtils.lerp(0.05, Math.PI - 0.05, turnT);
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
