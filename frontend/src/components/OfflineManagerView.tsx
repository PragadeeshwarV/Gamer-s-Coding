import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  Database,
  Download,
  Eye,
  HardDrive,
  RefreshCw,
  Search,
  Trash2,
  Wifi,
  WifiOff,
  X,
  XCircle,
} from 'lucide-react';
import { apiClient, type OfflinePackItem, type RoadmapItem } from '../services/api';
import {
  clearQueuedSyncEvents,
  enqueueSyncEvent,
  getStorageUsageEstimate,
  listAllPackProgress,
  listQueuedSyncEvents,
  listStoredPacks,
  removePackFromVault,
  savePackProgress,
  savePackToVault,
  type OfflinePackProgress,
  type QueuedSyncEvent,
  type StoredOfflinePack,
} from '../services/offlineVault';
import { MiniStudioHeader3D } from './scene3d/AnimeStudioScenes';
import { FeatureOpeningScene } from './scene3d/FeatureOpeningScene';

type DownloadState = 'idle' | 'queued' | 'downloading' | 'completed' | 'failed' | 'update-available';

interface ChallengeEntry {
  id: string;
  type: string;
  topic: string;
  difficulty: string;
  language: string;
  title: string;
  code: string;
  question: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
}

interface Props {
  reducedMotion?: boolean;
}

const DEFAULT_OFFLINE_CAPABILITIES = {
  supportedOffline: [
    'Downloaded Roadmaps, Code Snippets & Explanations (IndexedDB)',
    'Downloaded Programming Glossary & Concept Examples',
    'Offline Practice Quizzes & Instant Local Verification',
    'Offline Completion Queue (auto-synced on reconnect)',
  ],
  requiresBackend: [
    'Live Cloud Gemini AI Tutor & Question Extraction',
    '17-Language Isolated Code Execution Sandbox',
    'Open Invite Coding Battles & Live Human Interview Rooms',
  ],
};

function formatSize(bytes: number): string {
  if (!bytes) return '0 KB';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export const OfflineManagerView: React.FC<Props> = ({ reducedMotion = false }) => {
  const [openingDone, setOpeningDone] = useState<boolean>(() => Boolean(reducedMotion));

  const [serverPacks, setServerPacks] = useState<OfflinePackItem[]>([]);
  const [capabilities, setCapabilities] = useState(DEFAULT_OFFLINE_CAPABILITIES);
  const [storedPacks, setStoredPacks] = useState<Record<string, StoredOfflinePack>>({});
  const [progressMap, setProgressMap] = useState<Record<string, OfflinePackProgress>>({});
  const [queue, setQueue] = useState<QueuedSyncEvent[]>([]);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Filters & sorting
  const [searchQuery, setSearchQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | 'downloaded' | 'roadmap' | 'glossary' | 'challenges'>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'title' | 'size' | 'lessons'>('title');

  // Batch selection + active downloads
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [downloadStates, setDownloadStates] = useState<Record<string, { state: DownloadState; error?: string }>>({});
  const abortControllersRef = useRef<Record<string, AbortController>>({});

  // Detail inspector modal, delete confirmation & reader
  const [inspectPack, setInspectPack] = useState<OfflinePackItem | StoredOfflinePack | null>(null);
  const [confirmRemovePackId, setConfirmRemovePackId] = useState<string | null>(null);
  const [readingPack, setReadingPack] = useState<StoredOfflinePack | null>(null);
  const [readerQuizAnswers, setReaderQuizAnswers] = useState<Record<string, string>>({});
  const [storageStats, setStorageStats] = useState<{
    usageBytes: number;
    quotaBytes: number;
    backendKind: 'IndexedDB' | 'localStorage';
  }>({ usageBytes: 0, quotaBytes: 0, backendKind: 'IndexedDB' });

  const refreshLocalState = useCallback(async () => {
    const [packsList, prog, q, est] = await Promise.all([
      listStoredPacks(),
      listAllPackProgress(),
      listQueuedSyncEvents(),
      getStorageUsageEstimate(),
    ]);
    const map: Record<string, StoredOfflinePack> = {};
    packsList.forEach((p) => {
      map[p.id] = p;
    });
    setStoredPacks(map);
    setProgressMap(prog);
    setQueue(q);
    setStorageStats(est);
  }, []);

  const fetchCatalog = useCallback(async () => {
    setCatalogError(null);
    try {
      const res = await apiClient.getOfflinePacks();
      setServerPacks(res.packs);
      if (res.offlineCapabilities) setCapabilities(res.offlineCapabilities);
    } catch {
      const onlineNow = typeof navigator !== 'undefined' ? navigator.onLine : true;
      setCatalogError(
        onlineNow
          ? 'Could not refresh catalog from server. Downloaded packs remain available below.'
          : 'You are currently offline. Only packs stored in IndexedDB are available.'
      );
    }
  }, []);

  useEffect(() => {
    void refreshLocalState();
    void fetchCatalog();
  }, [refreshLocalState, fetchCatalog]);

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      void fetchCatalog();
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      Object.values(abortControllersRef.current).forEach((ctrl) => ctrl.abort());
    };
  }, [fetchCatalog]);

  const combinedCatalog = useMemo(() => {
    const byId = new Map<string, OfflinePackItem>();
    serverPacks.forEach((p) => byId.set(p.id, p));
    Object.values(storedPacks).forEach((sp) => {
      if (!byId.has(sp.id)) {
        byId.set(sp.id, sp as OfflinePackItem);
      }
    });
    return Array.from(byId.values());
  }, [serverPacks, storedPacks]);

  const categories = useMemo(() => {
    const set = new Set(combinedCatalog.map((p) => p.category || 'General'));
    return ['all', ...Array.from(set)];
  }, [combinedCatalog]);

  const getPackStatus = useCallback(
    (pack: OfflinePackItem): DownloadState => {
      const live = downloadStates[pack.id]?.state;
      if (live === 'queued' || live === 'downloading' || live === 'failed') return live;
      const stored = storedPacks[pack.id];
      if (!stored) return 'idle';
      if (pack.sha256 && stored.sha256 && pack.sha256 !== stored.sha256) {
        return 'update-available';
      }
      return 'completed';
    },
    [downloadStates, storedPacks]
  );

  const filteredPacks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return combinedCatalog
      .filter((p) => {
        if (kindFilter === 'downloaded' && !storedPacks[p.id]) return false;
        if (kindFilter !== 'all' && kindFilter !== 'downloaded' && p.kind !== kindFilter) return false;
        if (categoryFilter !== 'all' && (p.category || 'General') !== categoryFilter) return false;
        if (q) {
          const hay = `${p.title} ${p.description} ${p.language || ''} ${(p.itemTitles || []).join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'size') return b.sizeBytes - a.sizeBytes;
        if (sortBy === 'lessons') return b.lessonCount - a.lessonCount;
        return a.title.localeCompare(b.title);
      });
  }, [combinedCatalog, kindFilter, categoryFilter, searchQuery, sortBy, storedPacks]);

  const selectedDownloadTargets = useMemo(() => {
    return combinedCatalog.filter((p) => selectedIds[p.id] && (!storedPacks[p.id] || getPackStatus(p) === 'update-available'));
  }, [combinedCatalog, selectedIds, storedPacks, getPackStatus]);

  const selectedBatchBytes = useMemo(
    () => selectedDownloadTargets.reduce((sum, p) => sum + (p.sizeBytes || 0), 0),
    [selectedDownloadTargets]
  );

  const localPacksBytes = useMemo(
    () => Object.values(storedPacks).reduce((sum, p) => sum + (p.sizeBytes || 0), 0),
    [storedPacks]
  );

  const downloadSinglePack = async (pack: OfflinePackItem) => {
    const controller = new AbortController();
    abortControllersRef.current[pack.id] = controller;
    setDownloadStates((prev) => ({ ...prev, [pack.id]: { state: 'downloading' } }));
    try {
      const freshPack = await apiClient.downloadOfflinePack(pack.id, controller.signal);
      await savePackToVault(freshPack);
      setDownloadStates((prev) => ({ ...prev, [pack.id]: { state: 'completed' } }));
      setStatusMsg(`Verified SHA-256 & stored "${freshPack.title}" (${formatSize(freshPack.sizeBytes)}) in IndexedDB.`);
      await refreshLocalState();
    } catch (err) {
      if (controller.signal.aborted) {
        setDownloadStates((prev) => ({ ...prev, [pack.id]: { state: 'idle' } }));
        setStatusMsg(`Cancelled download of "${pack.title}".`);
      } else {
        const msg = err instanceof Error ? err.message : 'Network error during pack download.';
        setDownloadStates((prev) => ({ ...prev, [pack.id]: { state: 'failed', error: msg } }));
      }
    } finally {
      delete abortControllersRef.current[pack.id];
    }
  };

  const handleCancelDownload = (packId: string) => {
    const ctrl = abortControllersRef.current[packId];
    if (ctrl) ctrl.abort();
  };

  const handleBatchDownload = async () => {
    if (selectedDownloadTargets.length === 0) return;
    setDownloadStates((prev) => {
      const copy = { ...prev };
      selectedDownloadTargets.forEach((p) => {
        copy[p.id] = { state: 'queued' };
      });
      return copy;
    });
    for (const pack of selectedDownloadTargets) {
      await downloadSinglePack(pack);
    }
    setSelectedIds({});
  };

  const requestRemovePack = (packId: string) => {
    const prog = progressMap[packId];
    const hasProgress = Boolean(
      prog && (prog.completedIds.length > 0 || Object.keys(prog.quizScores || {}).length > 0)
    );
    if (hasProgress) {
      setConfirmRemovePackId(packId);
    } else {
      void confirmRemovePack(packId);
    }
  };

  const confirmRemovePack = async (packId: string) => {
    await removePackFromVault(packId);
    if (readingPack?.id === packId) setReadingPack(null);
    setConfirmRemovePackId(null);
    setDownloadStates((prev) => {
      const copy = { ...prev };
      delete copy[packId];
      return copy;
    });
    setStatusMsg('Removed pack from local IndexedDB library.');
    await refreshLocalState();
  };

  const recordOfflineItemCompletion = async (packId: string, itemId: string, detail: Record<string, unknown> = {}) => {
    const existing = progressMap[packId] || { packId, completedIds: [], quizScores: {}, updatedAt: new Date().toISOString() };
    const completedSet = new Set(existing.completedIds);
    completedSet.add(itemId);
    const updated: OfflinePackProgress = {
      ...existing,
      completedIds: Array.from(completedSet),
      updatedAt: new Date().toISOString(),
    };
    await savePackProgress(updated);
    await enqueueSyncEvent({
      packId,
      action: 'lesson_completed_offline',
      payload: { itemId, ...detail },
      clientUpdatedAt: new Date().toISOString(),
    });
    setStatusMsg(`Saved offline completion for "${itemId}" and queued for reconnect sync.`);
    await refreshLocalState();
  };

  const recordOfflineQuizCheck = async (packId: string, itemId: string, selected: string, correct: boolean) => {
    const existing = progressMap[packId] || { packId, completedIds: [], quizScores: {}, updatedAt: new Date().toISOString() };
    const completedSet = new Set(existing.completedIds);
    if (correct) completedSet.add(itemId);
    const updated: OfflinePackProgress = {
      ...existing,
      completedIds: Array.from(completedSet),
      quizScores: { ...existing.quizScores, [itemId]: { selected, correct } },
      updatedAt: new Date().toISOString(),
    };
    await savePackProgress(updated);
    await enqueueSyncEvent({
      packId,
      action: 'offline_quiz_evaluated',
      payload: { itemId, selected, correct },
      clientUpdatedAt: new Date().toISOString(),
    });
    await refreshLocalState();
  };

  const handleSyncNow = async () => {
    if (queue.length === 0) return;
    try {
      const res = await apiClient.syncOfflineEvents(
        queue.map(({ packId, action, payload, clientUpdatedAt }) => ({
          packId,
          action,
          payload,
          clientUpdatedAt,
        }))
      );
      await clearQueuedSyncEvents();
      setStatusMsg(`Synced ${res.syncedCount} offline events (${res.deduplicatedCount} deduplicated).`);
      await refreshLocalState();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Sync paused while offline. Events stay safely queued.');
    }
  };

  const downloadedCount = Object.keys(storedPacks).length;
  const quotaPct =
    storageStats.quotaBytes > 0
      ? Math.min(100, Math.max(2, Math.round((localPacksBytes / Math.min(storageStats.quotaBytes, 50 * 1024 * 1024)) * 100)))
      : Math.min(100, Math.round((localPacksBytes / (10 * 1024 * 1024)) * 100));

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {!openingDone ? (
        <FeatureOpeningScene
          scope="offline_packs"
          reducedMotion={reducedMotion}
          onComplete={() => setOpeningDone(true)}
        />
      ) : (
        <MiniStudioHeader3D
          kind="archive"
          kicker="LOCAL INDEXEDDB ARCHIVE"
          title="Offline Learning Packs & Local Sync"
          subtitle="Download verified roadmaps, coding glossaries, and self-check quizzes into IndexedDB so study continues seamlessly without network access."
          reducedMotion={reducedMotion}
        />
      )}

      {/* STORAGE BAR + CONNECTION STATUS + SYNC CONTROL */}
      <section className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 text-xs font-bold">
            <span
              data-testid="offline-network-badge"
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 ${
                isOnline ? 'bg-[#ECFDF5] text-[#065F46]' : 'bg-amber-100 text-amber-900'
              }`}
            >
              {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              {isOnline ? 'Online · Sync Ready' : 'Offline Mode · Serving IndexedDB Library'}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 text-[var(--ink-primary)]">
              <Database className="h-3.5 w-3.5 text-[#DC415F]" />
              {storageStats.backendKind}: <strong>{formatSize(localPacksBytes)}</strong> ({downloadedCount} packs installed)
            </span>
          </div>

          <button
            type="button"
            onClick={() => void handleSyncNow()}
            disabled={!isOnline || queue.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC415F] px-4 py-2 text-xs font-bold text-white hover:bg-[#B82E49] disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Sync Queued Progress ({queue.length})
          </button>
        </div>

        {/* Storage Quota Visualization */}
        <div className="space-y-1">
          <div className="flex items-center justify-between font-mono text-[10px] text-[var(--ink-secondary)]">
            <span>LOCAL VAULT ALLOCATION ({storageStats.backendKind})</span>
            <span>
              {formatSize(localPacksBytes)} used
              {storageStats.quotaBytes > 0 ? ` · Origin quota ${formatSize(storageStats.quotaBytes)}` : ''}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
            <div
              className="h-full rounded-full bg-[#DC415F] transition-all"
              style={{ width: `${downloadedCount > 0 ? quotaPct : 0}%` }}
            />
          </div>
        </div>

        {catalogError && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-950">
            {catalogError}
          </div>
        )}

        {statusMsg && (
          <div className="rounded-xl border border-[#DC415F]/30 bg-[#DC415F]/8 px-3.5 py-2 text-xs font-semibold text-[#B82E49] dark:text-[#F5B0BE]">
            {statusMsg}
          </div>
        )}
      </section>

      {/* EXPLICIT CAPABILITY BOUNDARY */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-emerald-200 bg-[var(--bg-surface)] p-4 text-xs space-y-1.5">
          <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-emerald-700">
            WORKS 100% OFFLINE (LOCAL VAULT)
          </div>
          {capabilities.supportedOffline.map((c) => (
            <div key={c} className="flex items-start gap-1.5 text-[var(--ink-primary)]">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <span>{c}</span>
            </div>
          ))}
        </div>
        <div className="rounded-2xl border border-amber-200 bg-[var(--bg-surface)] p-4 text-xs space-y-1.5">
          <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-amber-800">
            REQUIRES ACTIVE BACKEND CONNECTION
          </div>
          {capabilities.requiresBackend.map((c) => (
            <div key={c} className="flex items-start gap-1.5 text-[var(--ink-secondary)]">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
              <span>{c}</span>
            </div>
          ))}
        </div>
      </div>

      {/* FILTER BAR & BATCH DOWNLOAD CONTROLS */}
      <section className="space-y-4 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', `All (${combinedCatalog.length})`],
                ['downloaded', `Downloaded (${downloadedCount})`],
                ['roadmap', 'Roadmaps'],
                ['glossary', 'Glossary'],
                ['challenges', 'Practice Quizzes'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                data-testid={`offline-filter-${id}`}
                onClick={() => setKindFilter(id)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
                  kindFilter === id
                    ? 'bg-[#DC415F] text-white'
                    : 'border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--ink-secondary)]" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search packs or topics..."
                aria-label="Search offline packs"
                className="w-48 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] py-1.5 pl-8 pr-3 text-xs text-[var(--ink-primary)] sm:w-56"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--ink-primary)]"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'all' ? 'All Categories' : cat}
                </option>
              ))}
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              aria-label="Sort packs"
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--ink-primary)]"
            >
              <option value="title">Sort: A-Z</option>
              <option value="size">Sort: Size</option>
              <option value="lessons">Sort: Items</option>
            </select>
          </div>
        </div>

        {/* Multi-select batch bar */}
        {selectedDownloadTargets.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DC415F]/40 bg-[#DC415F]/[0.06] px-4 py-2.5 text-xs">
            <span className="font-bold text-[var(--ink-primary)]">
              {selectedDownloadTargets.length} packs selected · Est. {formatSize(selectedBatchBytes)}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void handleBatchDownload()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC415F] px-3.5 py-1.5 font-bold text-white"
              >
                <Download className="h-3.5 w-3.5" /> Download Selected ({formatSize(selectedBatchBytes)})
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds({})}
                className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 font-semibold text-[var(--ink-secondary)]"
              >
                Clear Selection
              </button>
            </div>
          </div>
        )}

        {/* Delete confirmation warning when pack has offline progress */}
        {confirmRemovePackId && storedPacks[confirmRemovePackId] && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-950">
            <span>
              <strong>Warning:</strong> "{storedPacks[confirmRemovePackId].title}" has{' '}
              {(progressMap[confirmRemovePackId]?.completedIds.length || 0)} locally recorded completions. Removing deletes the pack archive from IndexedDB (unsynced events remain queued).
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void confirmRemovePack(confirmRemovePackId)}
                className="rounded-xl bg-red-600 px-3 py-1.5 font-bold text-white hover:bg-red-700"
              >
                Confirm Remove Pack
              </button>
              <button
                type="button"
                onClick={() => setConfirmRemovePackId(null)}
                className="rounded-xl border border-red-300 bg-white px-3 py-1.5 font-semibold"
              >
                Keep Pack
              </button>
            </div>
          </div>
        )}

        {/* PACK GRID */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredPacks.map((pack) => {
            const st = getPackStatus(pack);
            const saved = storedPacks[pack.id];
            const prog = progressMap[pack.id];
            const completedCount = prog?.completedIds.length || 0;
            const dlError = downloadStates[pack.id]?.error;

            return (
              <div
                key={pack.id}
                data-testid={`offline-pack-${pack.id}`}
                className="flex flex-col justify-between rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 space-y-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 font-mono text-[10px] font-bold uppercase text-[#DC415F]">
                      {(!saved || st === 'update-available') && (
                        <input
                          type="checkbox"
                          checked={Boolean(selectedIds[pack.id])}
                          onChange={(e) =>
                            setSelectedIds((prev) => ({ ...prev, [pack.id]: e.target.checked }))
                          }
                        />
                      )}
                      {pack.kind} · {pack.category || 'General'}
                    </label>
                    <span className="font-mono text-[10px] text-[var(--ink-secondary)]">
                      {formatSize(pack.sizeBytes)}
                    </span>
                  </div>

                  <h3 className="text-sm font-extrabold text-[var(--ink-primary)]">{pack.title}</h3>
                  <p className="text-xs text-[var(--ink-secondary)]">{pack.description}</p>
                  <div className="font-mono text-[10px] text-[var(--ink-secondary)]">
                    {pack.lessonCount} items · {pack.difficulty || 'Core'} · v{pack.version || '1.0.0'}
                  </div>
                  {completedCount > 0 && (
                    <div className="text-[11px] font-bold text-emerald-700">
                      Offline progress: {completedCount}/{Math.max(1, pack.lessonCount)} completed
                    </div>
                  )}
                  {st === 'failed' && dlError && (
                    <div className="rounded-lg bg-red-50 px-2 py-1 text-[11px] text-red-700">
                      Failed: {dlError}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setInspectPack(pack)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--ink-primary)] hover:border-[#DC415F]"
                  >
                    <Eye className="h-3.5 w-3.5" /> Inspect
                  </button>

                  {st === 'downloading' || st === 'queued' ? (
                    <button
                      type="button"
                      onClick={() => handleCancelDownload(pack.id)}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-amber-400 bg-amber-50 px-3 py-1.5 text-[11px] font-bold text-amber-900"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      {st === 'queued' ? 'Queued (Cancel)' : 'Downloading... Cancel'}
                    </button>
                  ) : saved ? (
                    <>
                      <button
                        type="button"
                        data-testid={`open-offline-pack-${pack.id}`}
                        onClick={() => setReadingPack(saved)}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-[#059669] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#047857]"
                      >
                        <BookOpen className="h-3.5 w-3.5" /> Open Offline
                      </button>
                      {st === 'update-available' && (
                        <button
                          type="button"
                          onClick={() => void downloadSinglePack(pack)}
                          className="rounded-xl border border-[#DC415F] px-2.5 py-1.5 text-[11px] font-bold text-[#DC415F]"
                        >
                          Update
                        </button>
                      )}
                      <button
                        type="button"
                        data-testid={`remove-offline-pack-${pack.id}`}
                        onClick={() => requestRemovePack(pack.id)}
                        className="rounded-xl border border-red-200 px-2.5 py-1.5 text-[11px] text-red-700 hover:bg-red-50"
                        title="Remove from IndexedDB"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      data-testid={`download-offline-pack-${pack.id}`}
                      onClick={() => void downloadSinglePack(pack)}
                      disabled={!isOnline}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-[#DC415F] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#B82E49] disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {st === 'failed' ? 'Retry Download' : 'Download'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {filteredPacks.length === 0 && (
            <div className="col-span-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-6 text-center text-xs text-[var(--ink-secondary)]">
              No packs match the current filter. {kindFilter === 'downloaded' ? 'Download packs while online to populate your offline vault.' : ''}
            </div>
          )}
        </div>
      </section>

      {/* PACK DETAIL INSPECTOR DRAWER / MODAL */}
      {inspectPack && (
        <div
          role="dialog"
          aria-label="Inspect Offline Pack"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-lg rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#DC415F]">
                  PACK MANIFEST · {inspectPack.kind.toUpperCase()}
                </div>
                <h3 className="mt-1 text-lg font-extrabold text-[var(--ink-primary)]">{inspectPack.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectPack(null)}
                className="rounded-lg border border-[var(--border-hairline)] p-1.5 text-[var(--ink-secondary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">{inspectPack.description}</p>

            <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-center font-mono text-[10px]">
              <div>
                <div className="text-[var(--ink-secondary)]">SIZE</div>
                <div className="font-bold text-[var(--ink-primary)]">{formatSize(inspectPack.sizeBytes)}</div>
              </div>
              <div>
                <div className="text-[var(--ink-secondary)]">ITEMS</div>
                <div className="font-bold text-[var(--ink-primary)]">{inspectPack.lessonCount}</div>
              </div>
              <div>
                <div className="text-[var(--ink-secondary)]">EST. STUDY</div>
                <div className="font-bold text-[var(--ink-primary)]">{inspectPack.estimatedMinutes || 20} min</div>
              </div>
            </div>

            {inspectPack.itemTitles && inspectPack.itemTitles.length > 0 && (
              <div className="space-y-1.5">
                <div className="font-mono text-[10px] font-bold uppercase text-[var(--ink-secondary)]">
                  Included Lessons / Topics
                </div>
                <ul className="max-h-40 space-y-1 overflow-y-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs text-[var(--ink-primary)]">
                  {inspectPack.itemTitles.map((title, idx) => (
                    <li key={idx}>• {title}</li>
                  ))}
                </ul>
              </div>
            )}

            {inspectPack.sha256 && (
              <div className="break-all rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-[10px] text-[var(--ink-secondary)]">
                SHA-256: {inspectPack.sha256}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setInspectPack(null)}
                className="rounded-xl border border-[var(--border-hairline)] px-4 py-2 text-xs font-bold text-[var(--ink-primary)]"
              >
                Close
              </button>
              {storedPacks[inspectPack.id] ? (
                <button
                  type="button"
                  onClick={() => {
                    const target = storedPacks[inspectPack.id];
                    setInspectPack(null);
                    setReadingPack(target);
                  }}
                  className="rounded-xl bg-[#059669] px-4 py-2 text-xs font-bold text-white"
                >
                  Open Offline Reader
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    const target = inspectPack as OfflinePackItem;
                    setInspectPack(null);
                    void downloadSinglePack(target);
                  }}
                  disabled={!isOnline}
                  className="rounded-xl bg-[#DC415F] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                >
                  Download Pack
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* FULL OFFLINE READER (WORKS WITH NETWORK DISABLED) */}
      {readingPack && (
        <section
          data-testid="offline-pack-reader"
          className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-xs space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
            <div>
              <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-emerald-700">
                LOCAL READER · SERVED FROM INDEXEDDB
              </div>
              <h3 className="text-lg font-extrabold text-[var(--ink-primary)]">
                {readingPack.title}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setReadingPack(null)}
              className="rounded-xl border border-[var(--border-hairline)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-secondary)]"
            >
              Close Reader
            </button>
          </div>

          {readingPack.kind === 'roadmap' ? (
            <div className="space-y-4">
              {((readingPack.data as RoadmapItem).lessons || []).map((ls) => {
                const done = progressMap[readingPack.id]?.completedIds.includes(ls.id);
                const selectedOpt = readerQuizAnswers[ls.id];
                const quizRecord = progressMap[readingPack.id]?.quizScores?.[ls.id];
                return (
                  <div
                    key={ls.id}
                    className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 space-y-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-extrabold text-[var(--ink-primary)]">{ls.title}</span>
                      <button
                        type="button"
                        onClick={() => void recordOfflineItemCompletion(readingPack.id, ls.id, { lessonTitle: ls.title })}
                        className={`inline-flex items-center gap-1 rounded-xl px-3 py-1 font-bold ${
                          done
                            ? 'bg-emerald-100 text-emerald-900'
                            : 'bg-[#DC415F] text-white'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" />
                        {done ? 'Completed Offline' : 'Mark Completed Offline'}
                      </button>
                    </div>
                    <p className="leading-relaxed text-[var(--ink-secondary)]">{ls.explanation}</p>
                    <pre className="overflow-x-auto rounded-xl bg-[#18181D] p-3 font-mono text-[11px] text-zinc-100">
                      {ls.code}
                    </pre>

                    {ls.exercise && (
                      <div className="space-y-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
                        <div className="font-bold text-[var(--ink-primary)]">
                          Offline Self-Check: {ls.exercise.question}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {ls.exercise.options.map((opt, idx) => {
                            const isSelected = selectedOpt === String(idx) || quizRecord?.selected === String(idx);
                            return (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => {
                                  setReaderQuizAnswers((prev) => ({ ...prev, [ls.id]: String(idx) }));
                                  void recordOfflineQuizCheck(
                                    readingPack.id,
                                    ls.id,
                                    String(idx),
                                    idx === ls.exercise.correctIndex
                                  );
                                }}
                                className={`rounded-xl border px-3 py-1.5 font-semibold ${
                                  isSelected
                                    ? 'border-[#DC415F] bg-[#DC415F]/10 text-[#DC415F]'
                                    : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-primary)]'
                                }`}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                        {quizRecord && (
                          <div
                            className={`rounded-lg px-2.5 py-1.5 font-semibold ${
                              quizRecord.correct
                                ? 'bg-emerald-50 text-emerald-900'
                                : 'bg-amber-50 text-amber-900'
                            }`}
                          >
                            {quizRecord.correct ? 'Correct! ' : 'Not quite — '}
                            {ls.exercise.explanation}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : readingPack.kind === 'challenges' ? (
            <div className="space-y-4">
              {(((readingPack.data as { challenges?: ChallengeEntry[] }).challenges) || []).map((ch) => {
                const quizRecord = progressMap[readingPack.id]?.quizScores?.[ch.id];
                return (
                  <div
                    key={ch.id}
                    className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 space-y-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span className="text-sm text-[var(--ink-primary)]">{ch.title}</span>
                      <span className="font-mono text-[10px] uppercase text-[#DC415F]">
                        {ch.topic} · {ch.difficulty}
                      </span>
                    </div>
                    <pre className="overflow-x-auto rounded-xl bg-[#18181D] p-3 font-mono text-[11px] text-zinc-100">
                      {ch.code}
                    </pre>
                    <div className="font-semibold text-[var(--ink-primary)]">{ch.question}</div>
                    <div className="flex flex-wrap gap-2">
                      {ch.options.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          data-testid={`offline-quiz-${ch.id}-${opt}`}
                          onClick={() =>
                            void recordOfflineQuizCheck(
                              readingPack.id,
                              ch.id,
                              opt,
                              opt === ch.correctAnswer
                            )
                          }
                          className={`rounded-xl border px-3 py-1.5 font-mono font-bold ${
                            quizRecord?.selected === opt
                              ? 'border-[#DC415F] bg-[#DC415F] text-white'
                              : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)]'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                    {quizRecord && (
                      <div
                        className={`rounded-xl px-3 py-2 font-semibold ${
                          quizRecord.correct
                            ? 'bg-emerald-50 text-emerald-900'
                            : 'bg-red-50 text-red-900'
                        }`}
                      >
                        {quizRecord.correct ? 'Correct! ' : `Expected ${ch.correctAnswer}. `}
                        {ch.explanation}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {((readingPack.data as { terms?: Array<{ id: string; term: string; category: string; plainDefinition: string; tinyExample: string }> }).terms || []).map((t) => (
                <div
                  key={t.id}
                  className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5 text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-[#DC415F]">{t.term}</span>
                    <span className="font-mono text-[10px] uppercase text-[var(--ink-secondary)]">{t.category}</span>
                  </div>
                  <p className="text-[var(--ink-primary)]">{t.plainDefinition}</p>
                  <pre className="overflow-x-auto rounded-lg bg-[#18181D] p-2 font-mono text-[11px] text-zinc-100">
                    {t.tinyExample}
                  </pre>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
