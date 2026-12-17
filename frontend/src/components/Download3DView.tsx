import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  CheckCircle2,
  Download,
  Globe,
  Monitor,
  Settings,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import {
  apiClient,
  getApiBase,
  setCustomApiBase,
  type DownloadArtifactInfo,
} from '../services/api';
import { usePwaInstall } from '../services/usePwaInstall';
import { GCLogo } from './BrandSystem';
import { MayuraMascot } from './MayuraMascot';

interface Props {
  reducedMotion: boolean;
  onUseWeb: () => void;
}

function formatBytes(bytes: number): string {
  if (!bytes) return '';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

export const Download3DView: React.FC<Props> = ({ reducedMotion, onUseWeb }) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [downloads, setDownloads] = useState<Record<string, DownloadArtifactInfo>>({});
  const [loadingBuilds, setLoadingBuilds] = useState(true);
  const [activeDownload, setActiveDownload] = useState<{ label: string; percent: number } | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const { canInstall, isInstalled, triggerInstall } = usePwaInstall();

  // Server URL config for Android APK / standalone users
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [serverUrlInput, setServerUrlInput] = useState(() => getApiBase());

  useEffect(() => {
    setLoadingBuilds(true);
    void apiClient
      .getDownloads()
      .then((res) => setDownloads(res.downloads || {}))
      .catch(() => {
        // Offline or backend unavailable
        setDownloads({});
      })
      .finally(() => setLoadingBuilds(false));
  }, []);

  // Three.js 3D architectural GC + subtle rotating Mayura plumage crest
  useEffect(() => {
    if (reducedMotion || !stageRef.current) return;
    const container = stageRef.current;
    let canvasTest: HTMLCanvasElement | null = document.createElement('canvas');
    if (!(canvasTest.getContext('webgl2') || canvasTest.getContext('webgl'))) {
      canvasTest = null;
      return;
    }

    const width = container.clientWidth || 420;
    const height = container.clientHeight || 240;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 40);
    camera.position.set(0, 0.85, 5.2);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const ambient = new THREE.AmbientLight(0xffffff, 0.9);
    const keyLight = new THREE.DirectionalLight(0xfef3c7, 2.1);
    keyLight.position.set(4, 5, 5);
    const rimLight = new THREE.DirectionalLight(0x2dd4bf, 1.8);
    rimLight.position.set(-4, 2, -2);
    scene.add(ambient, keyLight, rimLight);

    const heroGroup = new THREE.Group();
    scene.add(heroGroup);

    // Sculpted metallic emerald ring & outer obsidian frame representing Gamer's Coding emblem
    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.05, 0.14, 24, 64),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.82, roughness: 0.24 })
    );
    const innerArc = new THREE.Mesh(
      new THREE.TorusGeometry(0.7, 0.11, 20, 48, Math.PI * 1.45),
      new THREE.MeshStandardMaterial({ color: 0x0f766e, metalness: 0.72, roughness: 0.22 })
    );
    innerArc.rotation.z = 0.45;
    const goldNode = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24, 1),
      new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.85, roughness: 0.18 })
    );
    goldNode.position.set(0.32, 0, 0.08);
    heroGroup.add(outerRing, innerArc, goldNode);

    // Subtle peacock feather fan blades behind emblem
    const fanGroup = new THREE.Group();
    fanGroup.position.set(0, -0.35, -0.55);
    for (let i = -3; i <= 3; i++) {
      const feather = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.08, 0.95, 6, 12),
        new THREE.MeshStandardMaterial({
          color: i % 2 === 0 ? 0x0d9488 : 0x1d4ed8,
          metalness: 0.45,
          roughness: 0.32,
        })
      );
      const angle = i * 0.28;
      feather.position.set(Math.sin(angle) * 0.85, Math.cos(angle) * 0.85, -Math.abs(i) * 0.04);
      feather.rotation.z = -angle;
      fanGroup.add(feather);
    }
    heroGroup.add(fanGroup);

    let rafId = 0;
    const clock = new THREE.Clock();
    const animate = () => {
      const t = clock.getElapsedTime();
      heroGroup.rotation.y = Math.sin(t * 0.65) * 0.32;
      heroGroup.rotation.x = Math.cos(t * 0.45) * 0.08;
      fanGroup.rotation.z = Math.sin(t * 0.9) * 0.06;
      goldNode.rotation.y = t * 1.1;
      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(animate);
    };
    animate();

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 420;
      const h = container.clientHeight || 240;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
    };
  }, [reducedMotion]);

  const downloadVerifiedArtifact = async (artifact: DownloadArtifactInfo) => {
    if (!artifact.downloadUrl) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setActiveDownload({ label: artifact.filename, percent: 0 });
    try {
      const res = await fetch(`${getApiBase()}${artifact.downloadUrl}`);
      if (!res.ok) throw new Error(`Download failed (HTTP ${res.status})`);
      const total = Number(res.headers.get('content-length') || artifact.sizeBytes || 0);
      const reader = res.body?.getReader();
      if (!reader) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = artifact.filename;
        a.click();
        URL.revokeObjectURL(url);
        setStatusMessage(`Downloaded ${artifact.filename}.`);
        return;
      }

      const chunks: Uint8Array[] = [];
      let received = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          received += value.byteLength;
          if (total > 0) {
            setActiveDownload({
              label: artifact.filename,
              percent: Math.min(99, Math.round((received / total) * 100)),
            });
          }
        }
      }
      setActiveDownload({ label: artifact.filename, percent: 100 });
      const blob = new Blob(chunks);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = artifact.filename;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMessage(`Downloaded ${artifact.filename} (${formatBytes(received || artifact.sizeBytes)}).`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      window.setTimeout(() => setActiveDownload(null), 900);
    }
  };

  const windowsBuild = downloads.windows?.available ? downloads.windows : null;
  const androidBuild = downloads.android?.available ? downloads.android : null;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-7 shadow-xs space-y-6">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-12 items-center">
          {/* 3D Interactive Showcase */}
          <div className="md:col-span-5 flex flex-col items-center justify-center rounded-2xl border border-[#0F766E]/20 bg-gradient-to-b from-[#0F172A] to-[#132238] p-4 min-h-[220px] relative overflow-hidden">
            {reducedMotion ? (
              <div className="flex flex-col items-center gap-3 py-6">
                <GCLogo size={72} />
                <span className="text-xs font-semibold text-[#5EEAD4]">Gamer&apos;s Coding Studio</span>
              </div>
            ) : (
              <div ref={stageRef} className="h-[210px] w-full" aria-label="Gamer's Coding 3D emblem showcase" />
            )}
          </div>

          {/* Info + Mayura + Verified Platform Buttons */}
          <div className="md:col-span-7 space-y-4 min-w-0">
            <MayuraMascot
              state="welcome"
              message="Learn on Web, Windows Desktop, or Android APK — your notes and lessons work seamlessly!"
              size="xs"
              reducedMotion={reducedMotion}
            />
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[var(--ink-primary)]">
                Get Gamer&apos;s Coding Everywhere
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-[var(--ink-secondary)]">
                Choose how you want to learn today. Only verified, ready-to-install builds appear below.
              </p>
            </div>

            {/* Clean Balanced Platform Action Grid */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={onUseWeb}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#115E59] transition-colors"
              >
                <Globe className="h-4 w-4 shrink-0" />
                Use on Web
              </button>

              {canInstall && (
                <button
                  type="button"
                  onClick={async () => {
                    const outcome = await triggerInstall();
                    if (outcome === 'accepted') setStatusMessage("Gamer's Coding installed as an App!");
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#0F766E] bg-[#F0FDFA] dark:bg-[#042F2E]/50 px-4 py-2.5 text-xs font-bold text-[#0F766E] dark:text-[#5EEAD4]"
                >
                  <Sparkles className="h-4 w-4 shrink-0" />
                  Install App (PWA)
                </button>
              )}

              {isInstalled && (
                <div className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#6EE7B7] bg-[#ECFDF5] px-4 py-2.5 text-xs font-bold text-[#065F46]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  Running Installed App
                </div>
              )}

              {windowsBuild && (
                <button
                  type="button"
                  onClick={() => void downloadVerifiedArtifact(windowsBuild)}
                  disabled={activeDownload !== null}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-4 py-2.5 text-xs font-bold text-[var(--ink-primary)] hover:border-[#0F766E] disabled:opacity-50"
                >
                  <Monitor className="h-4 w-4 shrink-0 text-[#2563EB]" />
                  <span>
                    Download for Windows{' '}
                    <span className="opacity-70 font-normal">({formatBytes(windowsBuild.sizeBytes)})</span>
                  </span>
                </button>
              )}

              {androidBuild && (
                <button
                  type="button"
                  onClick={() => void downloadVerifiedArtifact(androidBuild)}
                  disabled={activeDownload !== null}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-4 py-2.5 text-xs font-bold text-[var(--ink-primary)] hover:border-[#059669] disabled:opacity-50"
                >
                  <Smartphone className="h-4 w-4 shrink-0 text-[#059669]" />
                  <span>
                    Download for Android{' '}
                    <span className="opacity-70 font-normal">({formatBytes(androidBuild.sizeBytes)})</span>
                  </span>
                </button>
              )}
            </div>

            {!loadingBuilds && !windowsBuild && !androidBuild && (
              <p className="text-[11px] text-[var(--ink-secondary)]">
                Native installers will appear automatically once built and verified in the release directory.
              </p>
            )}

            {activeDownload && (
              <div className="space-y-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] p-3">
                <div className="flex justify-between text-xs font-semibold text-[#0F766E]">
                  <span className="inline-flex items-center gap-1.5">
                    <Download className="h-3.5 w-3.5 animate-bounce" />
                    Downloading {activeDownload.label}...
                  </span>
                  <span>{activeDownload.percent}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-black/10">
                  <div
                    className="h-full bg-[#0F766E] transition-all duration-200"
                    style={{ width: `${activeDownload.percent}%` }}
                  />
                </div>
              </div>
            )}

            {statusMessage && (
              <div className="rounded-xl border border-[#6EE7B7] bg-[#ECFDF5] p-3 text-xs font-semibold text-[#065F46]">
                {statusMessage}
              </div>
            )}

            {errorMessage && (
              <div className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-3 text-xs text-[#7F1D1D]">
                {errorMessage}
              </div>
            )}

            {/* Collapsible Server URL Setting (essential for Android APK / custom deployments) */}
            <div className="border-t border-[var(--border-hairline)] pt-3">
              <button
                type="button"
                onClick={() => setShowServerConfig((s) => !s)}
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--ink-secondary)] hover:text-[#0F766E]"
              >
                <Settings className="h-3.5 w-3.5" />
                {showServerConfig ? 'Hide Backend Server Settings' : 'Configure Backend Server URL (for Mobile APK)'}
              </button>

              {showServerConfig && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setCustomApiBase(serverUrlInput);
                    setStatusMessage(
                      serverUrlInput.trim()
                        ? `Backend URL saved: ${serverUrlInput.trim()}`
                        : 'Cleared custom URL (using default server).'
                    );
                  }}
                  className="mt-2.5 flex flex-col sm:flex-row gap-2"
                >
                  <input
                    value={serverUrlInput}
                    onChange={(e) => setServerUrlInput(e.target.value)}
                    placeholder="e.g. https://api.yourdomain.com or http://192.168.1.50:8000"
                    className="flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-3 py-2 text-base sm:text-xs text-[var(--ink-primary)]"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-bold text-white"
                  >
                    Save URL
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
