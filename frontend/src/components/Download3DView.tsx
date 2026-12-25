import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Globe,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  apiClient,
  getApiBase,
  isNativeCapacitorApp,
  setCustomApiBase,
  type DownloadArtifactInfo,
} from '../services/api';
import { usePwaInstall } from '../services/usePwaInstall';
import { MayuraMascot } from './MayuraMascot';
import { MiniStudioHeader3D } from './scene3d/AnimeStudioScenes';
import { FeatureOpeningScene } from './scene3d/FeatureOpeningScene';

interface Props {
  reducedMotion: boolean;
  onUseWeb: () => void;
}

const APP_VERSION = '1.0.0';

function formatBytes(bytes: number): string {
  if (!bytes) return '';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

function getConfiguredWebApiBase(): string {
  const envUrl = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
  return envUrl ? envUrl.replace(/\/+$/, '') : '';
}

function resolveWebDownloadUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  if (
    typeof window !== 'undefined' &&
    /^https?:$/i.test(window.location.protocol) &&
    !isNativeCapacitorApp()
  ) {
    const envBase = getConfiguredWebApiBase();
    return envBase ? `${envBase}${path}` : path;
  }
  return `${getApiBase()}${path}`;
}

function isArtifactDownloadable(artifact?: DownloadArtifactInfo | null): artifact is DownloadArtifactInfo {
  return Boolean(artifact && artifact.available && artifact.downloadUrl && artifact.sizeBytes > 1024);
}

const WindowsIcon: React.FC<{ className?: string }> = ({ className = 'h-6 w-6' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M2 3.7 10.9 2.5v8.8H2V3.7Zm9.9-1.3L22 1v10.3h-10.1V2.4ZM2 12.6h8.9v8.8L2 20.1v-7.5Zm9.9 0H22V23l-10.1-1.4v-9Z" />
  </svg>
);

const AndroidIcon: React.FC<{ className?: string }> = ({ className = 'h-6 w-6' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M17.6 9.48 19.44 6.3a.63.63 0 0 0-.22-.86.64.64 0 0 0-.87.22l-1.88 3.24a11.46 11.46 0 0 0-8.94 0L5.65 5.66a.64.64 0 0 0-.87-.22.63.63 0 0 0-.22.86L6.4 9.48A10.78 10.78 0 0 0 1 18h22a10.78 10.78 0 0 0-5.4-8.52ZM7.5 14.5a1.1 1.1 0 1 1 0-2.2 1.1 1.1 0 0 1 0 2.2Zm9 0a1.1 1.1 0 1 1 0-2.2 1.1 1.1 0 0 1 0 2.2Z" />
  </svg>
);

export const Download3DView: React.FC<Props> = ({ reducedMotion, onUseWeb }) => {
  const [downloads, setDownloads] = useState<Record<string, DownloadArtifactInfo>>({});
  const [openingDone, setOpeningDone] = useState<boolean>(() => Boolean(reducedMotion));
  const [loadingBuilds, setLoadingBuilds] = useState(true);
  const [activeDownload, setActiveDownload] = useState<{ label: string; percent: number } | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const { canInstall, isInstalled, triggerInstall } = usePwaInstall();

  // Backend URL settings inside the Android APK card
  const [serverUrlInput, setServerUrlInput] = useState(() => getApiBase());
  const [testingConnection, setTestingConnection] = useState(false);
  const [connectionResult, setConnectionResult] = useState<{ ok: boolean; text: string } | null>(null);

  const loadVerifiedDownloads = () => {
    setLoadingBuilds(true);
    const nativeCap = isNativeCapacitorApp();
    const isWebHttpOrigin =
      typeof window !== 'undefined' &&
      /^https?:$/i.test(window.location.protocol) &&
      !nativeCap;

    if (nativeCap && !getApiBase()) {
      setDownloads({});
      setLoadingBuilds(false);
      return;
    }

    const downloadsEndpoint = isWebHttpOrigin
      ? `${getConfiguredWebApiBase()}/api/downloads`
      : `${getApiBase()}/api/downloads`;

    const fetchDownloads = isWebHttpOrigin || nativeCap
      ? fetch(downloadsEndpoint).then(async (res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const ct = res.headers.get('content-type') || '';
          if (!ct.toLowerCase().includes('application/json')) {
            throw new Error('Unexpected non-JSON downloads response');
          }
          return (await res.json()) as { downloads?: Record<string, DownloadArtifactInfo> };
        })
      : apiClient.getDownloads();

    void fetchDownloads
      .then((res) => setDownloads(res.downloads || {}))
      .catch(() => {
        setDownloads({});
      })
      .finally(() => setLoadingBuilds(false));
  };

  useEffect(() => {
    loadVerifiedDownloads();
  }, []);

  const downloadVerifiedArtifact = async (artifact: DownloadArtifactInfo) => {
    if (!artifact.downloadUrl) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setActiveDownload({ label: artifact.filename, percent: 0 });
    try {
      const res = await fetch(resolveWebDownloadUrl(artifact.downloadUrl));
      if (!res.ok) throw new Error(`Download failed (HTTP ${res.status})`);
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html')) {
        throw new Error('Download endpoint returned HTML instead of installer binary.');
      }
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

  const handleSaveServerUrl = (e: React.FormEvent) => {
    e.preventDefault();
    setCustomApiBase(serverUrlInput);
    const cleaned = serverUrlInput.trim().replace(/\/+$/, '');
    setConnectionResult({
      ok: true,
      text: cleaned ? `Saved backend URL: ${cleaned}` : 'Reset to default same-origin backend.',
    });
    loadVerifiedDownloads();
  };

  const handleTestConnection = async () => {
    setTestingConnection(true);
    setConnectionResult(null);
    const targetBase = serverUrlInput.trim().replace(/\/+$/, '');
    const healthUrl = targetBase ? `${targetBase}/api/health` : '/api/health';
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 7000);
      const res = await fetch(healthUrl, { signal: controller.signal });
      window.clearTimeout(timer);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as { status?: string };
      setConnectionResult({
        ok: data?.status === 'ok',
        text:
          data?.status === 'ok'
            ? `Connected (${targetBase || window.location.origin})`
            : 'Reached server, unexpected response.',
      });
    } catch (err) {
      setConnectionResult({
        ok: false,
        text: err instanceof Error ? `Failed: ${err.message}` : 'Connection failed.',
      });
    } finally {
      setTestingConnection(false);
    }
  };

  const windowsBuild = isArtifactDownloadable(downloads.windows) ? downloads.windows : null;
  const androidBuild = isArtifactDownloadable(downloads.android) ? downloads.android : null;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {!openingDone ? (
        <FeatureOpeningScene
          scope="installers"
          reducedMotion={reducedMotion}
          onComplete={() => setOpeningDone(true)}
        />
      ) : (
        <MiniStudioHeader3D
          kind="vault"
          kicker="CROSS-PLATFORM RELEASES"
          title="Download Applications & Sync Across Platforms"
          subtitle="Run Gamer's Coding on Web, install the Windows Desktop software, or install the Android APK (com.gamerscoding.app)."
          reducedMotion={reducedMotion}
        />
      )}

      <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-7 shadow-xs space-y-6">
        {/* Editorial Release Manifest Header */}
        <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-hairline)] pb-5 sm:flex-row sm:items-center">
          <div className="space-y-1.5 min-w-0">
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[var(--ink-primary)]">
              Verified Native Builds &amp; Integrity Checksums
            </h2>
            <p className="text-xs sm:text-sm text-[var(--ink-secondary)]">
              Your account, chats, code, and interview history synchronize automatically across Web, Windows (.exe), and Android (<code className="font-mono">com.gamerscoding.app</code>).
            </p>
            <button
              type="button"
              onClick={loadVerifiedDownloads}
              disabled={loadingBuilds}
              className="mt-1 inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 text-[11px] font-bold text-[var(--ink-primary)] hover:border-[#DC415F] disabled:opacity-60"
            >
              <RefreshCw className={`h-3 w-3 text-[#DC415F] ${loadingBuilds ? 'animate-spin' : ''}`} />
              {loadingBuilds ? 'Verifying Builds...' : 'Verify Latest Release Builds'}
            </button>
          </div>
          <div className="shrink-0">
            <MayuraMascot
              state="welcome"
              message="Same account on Web, Desktop & Android!"
              size="xs"
              reducedMotion={reducedMotion}
            />
          </div>
        </div>

        {/* Download Progress & Global Feedback Banners */}
        {activeDownload && (
          <div className="space-y-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] p-3.5">
            <div className="flex justify-between text-xs font-semibold text-[#DC415F]">
              <span className="inline-flex items-center gap-1.5">
                <Download className="h-3.5 w-3.5 animate-bounce" />
                Downloading {activeDownload.label}...
              </span>
              <span>{activeDownload.percent}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-black/10">
              <div
                className="h-full bg-[#DC415F] transition-all duration-200"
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

        {/* THREE PLATFORM CARDS — One Horizontal Row on Desktop, Stacked on Mobile */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* 1. WEB CARD */}
          <article className="flex flex-col justify-between rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-5 shadow-2xs min-w-0 space-y-5">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FDF2F4] text-[#DC415F] border border-[#DC415F]/20 dark:bg-[#2A151B]/60 dark:text-[#F5B0BE]">
                  <Globe className="h-6 w-6" />
                </div>
                <span className="rounded-full bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-bold text-[#065F46] dark:bg-[#064E3B]/50 dark:text-[#6EE7B7]">
                  {isInstalled ? 'Installed App' : 'Live on Web'}
                </span>
              </div>

              <div>
                <h3 className="font-display text-lg font-bold text-[var(--ink-primary)]">Web</h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                  Launch the full visual coding studio, AI Mentor, code tracer, roadmaps, and adaptive interviews straight in your browser.
                </p>
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-[var(--border-hairline)]">
              <button
                type="button"
                onClick={onUseWeb}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#DC415F] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#B82E49] transition-colors"
              >
                <Globe className="h-4 w-4 shrink-0" />
                Use on Web
              </button>

              {canInstall && (
                <button
                  type="button"
                  onClick={async () => {
                    const outcome = await triggerInstall();
                    if (outcome === 'accepted') setStatusMessage("Gamer's Coding installed as a Web App!");
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#DC415F] bg-[#FDF2F4] dark:bg-[#2A151B]/40 px-4 py-2 text-xs font-bold text-[#DC415F] dark:text-[#F5B0BE]"
                >
                  <Sparkles className="h-4 w-4 shrink-0" />
                  Install App (PWA)
                </button>
              )}

              {isInstalled && (
                <div className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#6EE7B7] bg-[#ECFDF5] px-3 py-2 text-[11px] font-bold text-[#065F46]">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  Running Installed PWA
                </div>
              )}
            </div>
          </article>

          {/* 2. WINDOWS DESKTOP CARD */}
          <article className="flex flex-col justify-between rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-5 shadow-2xs min-w-0 space-y-5">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB] border border-[#2563EB]/20 dark:bg-[#1E3A8A]/40 dark:text-[#93C5FD]">
                  <WindowsIcon className="h-6 w-6" />
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                    loadingBuilds
                      ? 'bg-[var(--bg-muted)] text-[var(--ink-secondary)]'
                      : windowsBuild
                      ? 'bg-[#EFF6FF] text-[#1E3A8A] dark:bg-[#1E3A8A]/50 dark:text-[#BFDBFE]'
                      : 'bg-[#FFFBEB] text-[#92400E] dark:bg-[#78350F]/40 dark:text-[#FDE68A]'
                  }`}
                >
                  {loadingBuilds
                    ? 'Checking...'
                    : windowsBuild
                    ? `Verified · v${windowsBuild.version || APP_VERSION}`
                    : 'Not Hosted Here'}
                </span>
              </div>

              <div>
                <h3 className="font-display text-lg font-bold text-[var(--ink-primary)]">Windows Desktop</h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                  Standalone Windows 10 / 11 (64-bit x64) desktop software with bundled Python backend, local SQLite persistence, camera/microphone interview support, and standard uninstaller.
                </p>
              </div>

              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2.5 text-[11px] text-[var(--ink-secondary)] space-y-1">
                {windowsBuild ? (
                  <>
                    <div className="font-semibold text-[var(--ink-primary)]">
                      <code className="font-mono">{windowsBuild.filename}</code> · {formatBytes(windowsBuild.sizeBytes)} · v{windowsBuild.version || APP_VERSION}
                    </div>
                    <div>OS: {windowsBuild.osRequirement || 'Windows 10 / 11 (64-bit x64)'}</div>
                    {windowsBuild.sha256 && (
                      <div className="font-mono text-[10px] truncate" title={windowsBuild.sha256}>
                        SHA-256: {windowsBuild.sha256.slice(0, 20)}...
                      </div>
                    )}
                    <div className="text-[10px] text-[#DC415F] font-semibold">
                      Install: Run the .exe installer, choose install folder, then launch Gamer&apos;s Coding from Desktop/Start Menu.
                    </div>
                  </>
                ) : (
                  <span>No verified Windows installer binary is mounted on this host yet (`Gamers-Coding-Setup.exe` must be hosted or configured via `WINDOWS_INSTALLER_URL`).</span>
                )}
              </div>
            </div>

            <div className="pt-2 border-t border-[var(--border-hairline)]">
              {windowsBuild ? (
                /^https?:\/\//i.test(windowsBuild.downloadUrl || '') ? (
                  <a
                    href={windowsBuild.downloadUrl || '#'}
                    download={windowsBuild.filename}
                    rel="noopener noreferrer"
                    onClick={() => {
                      setErrorMessage(null);
                      setStatusMessage(
                        `Downloading ${windowsBuild.filename} (${formatBytes(windowsBuild.sizeBytes)})... Run the installer after download completes.`
                      );
                    }}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#1D4ED8] transition-colors no-underline"
                  >
                    <Download className="h-4 w-4 shrink-0" />
                    Download for Windows ({formatBytes(windowsBuild.sizeBytes)})
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => void downloadVerifiedArtifact(windowsBuild)}
                    disabled={activeDownload !== null}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#1D4ED8] transition-colors disabled:opacity-50"
                  >
                    <Download className="h-4 w-4 shrink-0" />
                    Download for Windows ({formatBytes(windowsBuild.sizeBytes)})
                  </button>
                )
              ) : (
                <div className="flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-4 py-2.5 text-xs font-semibold text-[var(--ink-secondary)]">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  Installer Artifact Not Attached on Server
                </div>
              )}
            </div>
          </article>

          {/* 3. ANDROID APK CARD */}
          <article className="flex flex-col justify-between rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-5 shadow-2xs min-w-0 space-y-5">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#ECFDF5] text-[#059669] border border-[#059669]/20 dark:bg-[#064E3B]/50 dark:text-[#6EE7B7]">
                  <AndroidIcon className="h-6 w-6" />
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                    loadingBuilds
                      ? 'bg-[var(--bg-muted)] text-[var(--ink-secondary)]'
                      : androidBuild
                      ? 'bg-[#ECFDF5] text-[#065F46] dark:bg-[#064E3B]/50 dark:text-[#6EE7B7]'
                      : 'bg-[#FFFBEB] text-[#92400E] dark:bg-[#78350F]/40 dark:text-[#FDE68A]'
                  }`}
                >
                  {loadingBuilds
                    ? 'Checking...'
                    : androidBuild
                    ? `APK v${androidBuild.version || APP_VERSION} · ${formatBytes(androidBuild.sizeBytes)}`
                    : 'Not Hosted Here'}
                </span>
              </div>

              <div>
                <h3 className="font-display text-lg font-bold text-[var(--ink-primary)]">Android APK</h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                  Install <code className="font-mono">com.gamerscoding.app</code> (Android 8.0+ / API 26+) for portrait &amp; landscape coding, voice/video interviews, and synced offline lessons.
                </p>
              </div>

              {androidBuild && (
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-[11px] text-[var(--ink-secondary)] space-y-1">
                  <div className="font-semibold text-[var(--ink-primary)]">
                    <code className="font-mono">{androidBuild.filename}</code> · {formatBytes(androidBuild.sizeBytes)}
                  </div>
                  {androidBuild.sha256 && (
                    <div className="font-mono text-[10px] truncate" title={androidBuild.sha256}>
                      SHA-256: {androidBuild.sha256.slice(0, 20)}...
                    </div>
                  )}
                  <div className="text-[10px] text-[#059669] font-semibold">
                    Install: Open the APK on Android, allow package install if prompted, then sign in or set Backend Server URL below.
                  </div>
                </div>
              )}

              <div>
                {androidBuild && androidBuild.downloadUrl ? (
                  <a
                    href={resolveWebDownloadUrl(androidBuild.downloadUrl)}
                    download={androidBuild.filename}
                    onClick={() => {
                      setErrorMessage(null);
                      setStatusMessage(
                        `Downloading ${androidBuild.filename} (${formatBytes(androidBuild.sizeBytes)})... Open it after download to install.`
                      );
                    }}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#059669] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#047857] transition-colors no-underline"
                  >
                    <Download className="h-4 w-4 shrink-0" />
                    Download APK ({formatBytes(androidBuild.sizeBytes)})
                  </a>
                ) : (
                  <div className="flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-4 py-2.5 text-xs font-semibold text-[var(--ink-secondary)]">
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    APK Artifact Not Attached on Server
                  </div>
                )}
              </div>
            </div>

            {/* Optional Backend Server URL Configuration Inside Android Card */}
            <form
              onSubmit={handleSaveServerUrl}
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 space-y-2 border-t"
            >
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="android-backend-url"
                  className="block text-[11px] font-bold text-[var(--ink-primary)]"
                >
                  Backend Server URL
                </label>
                <span className="text-[10px] font-medium text-[var(--ink-secondary)]">
                  Optional · After Install
                </span>
              </div>
              <input
                id="android-backend-url"
                value={serverUrlInput}
                onChange={(e) => setServerUrlInput(e.target.value)}
                placeholder="https://api.yourdomain.com or http://192.168.1.50:8000"
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-2.5 py-1.5 text-base sm:text-xs text-[var(--ink-primary)] focus:border-[#DC415F] focus:outline-none"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  className="flex-1 rounded-lg bg-[#DC415F] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#B82E49]"
                >
                  Save URL
                </button>
                <button
                  type="button"
                  onClick={() => void handleTestConnection()}
                  disabled={testingConnection}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-3 py-1.5 text-[11px] font-bold text-[var(--ink-primary)] hover:border-[#DC415F] disabled:opacity-50"
                >
                  {testingConnection ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Wifi className="h-3 w-3 text-[#059669]" />
                  )}
                  {testingConnection ? 'Testing...' : 'Test Connection'}
                </button>
              </div>

              {connectionResult && (
                <div
                  className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold ${
                    connectionResult.ok
                      ? 'bg-[#ECFDF5] text-[#065F46]'
                      : 'bg-[#FEF2F2] text-[#7F1D1D]'
                  }`}
                >
                  {connectionResult.ok ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <WifiOff className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span className="truncate">{connectionResult.text}</span>
                </div>
              )}
            </form>
          </article>
        </div>
      </div>
    </div>
  );
};
