import React, { useEffect, useState } from 'react';
import { BookOpen, CheckCircle2, Download, HardDrive, RefreshCw, Trash2, Wifi, WifiOff } from 'lucide-react';
import { apiClient, type OfflinePackItem, type RoadmapItem } from '../services/api';
import { MiniStudioHeader3D } from './scene3d/AnimeStudioScenes';

const OFFLINE_PACKS_KEY = 'gamers_coding_offline_packs_v1';
const OFFLINE_QUEUE_KEY = 'gamers_coding_offline_queue_v1';

interface QueuedSyncEvent {
  packId: string;
  action: string;
  payload: Record<string, unknown>;
  clientUpdatedAt: string;
}

export const OfflineManagerView: React.FC = () => {
  const [serverPacks, setServerPacks] = useState<OfflinePackItem[]>([]);
  const [capabilities, setCapabilities] = useState<{ supportedOffline: string[]; requiresBackend: string[] } | null>(null);
  const [downloadedPacks, setDownloadedPacks] = useState<Record<string, OfflinePackItem>>(() => {
    if (typeof window === 'undefined') return {};
    try {
      return JSON.parse(window.localStorage.getItem(OFFLINE_PACKS_KEY) || '{}');
    } catch {
      return {};
    }
  });
  const [queue, setQueue] = useState<QueuedSyncEvent[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      return JSON.parse(window.localStorage.getItem(OFFLINE_QUEUE_KEY) || '[]');
    } catch {
      return [];
    }
  });
  const [readingPack, setReadingPack] = useState<OfflinePackItem | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [storageUsageText, setStorageUsageText] = useState('Calculating...');

  const refreshStorageEstimate = async (packsMap: Record<string, OfflinePackItem>) => {
    const localBytes = new Blob([JSON.stringify(packsMap)]).size;
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      try {
        const est = await navigator.storage.estimate();
        const usedKb = Math.round((est.usage || localBytes) / 1024);
        setStorageUsageText(`${Math.round(localBytes / 1024)} KB offline packs (${usedKb} KB origin storage)`);
        return;
      } catch {
        // fallback below
      }
    }
    setStorageUsageText(`${Math.round(localBytes / 1024)} KB stored locally`);
  };

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    void refreshStorageEstimate(downloadedPacks);
    void apiClient
      .getOfflinePacks()
      .then((res) => {
        setServerPacks(res.packs);
        setCapabilities(res.offlineCapabilities);
      })
      .catch(() => {});
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [downloadedPacks]);

  const persistPacks = (next: Record<string, OfflinePackItem>) => {
    setDownloadedPacks(next);
    window.localStorage.setItem(OFFLINE_PACKS_KEY, JSON.stringify(next));
    void refreshStorageEstimate(next);
  };

  const handleDownloadPack = (pack: OfflinePackItem) => {
    const next = { ...downloadedPacks, [pack.id]: pack };
    persistPacks(next);
    setStatusMsg(`Downloaded "${pack.title}" (${Math.round(pack.sizeBytes / 1024)} KB) for offline reading.`);
  };

  const handleRemovePack = (packId: string) => {
    const next = { ...downloadedPacks };
    delete next[packId];
    persistPacks(next);
    if (readingPack?.id === packId) setReadingPack(null);
  };

  const queueOfflineLessonCompletion = (roadmapId: string, lessonId: string) => {
    const ev: QueuedSyncEvent = {
      packId: `pack-roadmap-${roadmapId}`,
      action: 'roadmap_lesson_completed',
      payload: { roadmapId, lessonId },
      clientUpdatedAt: new Date().toISOString(),
    };
    const next = [...queue, ev];
    setQueue(next);
    window.localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(next));
    setStatusMsg('Saved progress locally! Click "Sync Offline Progress" when online.');
  };

  const handleSyncNow = async () => {
    if (queue.length === 0) {
      setStatusMsg('No queued offline progress to synchronize.');
      return;
    }
    try {
      const res = await apiClient.syncOfflineEvents(queue);
      setQueue([]);
      window.localStorage.setItem(OFFLINE_QUEUE_KEY, '[]');
      setStatusMsg(`Synced ${res.syncedCount} offline progress items (${res.deduplicatedCount} deduplicated).`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Sync failed — check backend connection.');
    }
  };

  const packList = serverPacks.length ? serverPacks : Object.values(downloadedPacks);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <MiniStudioHeader3D
        kind="archive"
        kicker="OFFLINE STORAGE · SYNC VAULT"
        title="Offline Learning & Sync Manager"
        subtitle="Download lessons and glossary packs for offline study, track local progress, and sync safely when reconnected."
        reducedMotion={false}
      />
      <section className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-extrabold text-[var(--ink-primary)]">
              Local Offline Cache &amp; Sync Queue
            </h2>
            <p className="text-xs text-[var(--ink-secondary)]">
              Monitor cached lesson packs and push queued study events when online.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                isOnline ? 'bg-[#ECFDF5] text-[#065F46]' : 'bg-[#FFFBEB] text-[#92400E]'
              }`}
            >
              {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              {isOnline ? 'Online' : 'Offline Mode'}
            </span>
            <button
              type="button"
              onClick={() => void handleSyncNow()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC415F] px-3.5 py-2 text-xs font-bold text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Sync Offline Progress ({queue.length})
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-3 text-xs">
          <span className="inline-flex items-center gap-2 font-semibold text-[var(--ink-primary)]">
            <HardDrive className="h-4 w-4 text-[#DC415F]" />
            {storageUsageText}
          </span>
          <span className="text-[var(--ink-secondary)]">
            {Object.keys(downloadedPacks).length} pack(s) stored locally
          </span>
        </div>

        {capabilities && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
            <div className="rounded-2xl border border-[#6EE7B7] bg-[#ECFDF5]/60 p-3 space-y-1 text-[#065F46]">
              <div className="font-bold">Works Offline</div>
              {capabilities.supportedOffline.map((s) => (
                <div key={s}>• {s}</div>
              ))}
            </div>
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 space-y-1 text-[var(--ink-secondary)]">
              <div className="font-bold text-[var(--ink-primary)]">Requires Backend Connection</div>
              {capabilities.requiresBackend.map((s) => (
                <div key={s}>• {s}</div>
              ))}
            </div>
          </div>
        )}

        {statusMsg && (
          <div className="rounded-xl border border-[#6EE7B7] bg-[#ECFDF5] px-3 py-2 text-xs font-semibold text-[#065F46]">
            {statusMsg}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="lg:col-span-6 grid grid-cols-1 gap-3 sm:grid-cols-2 content-start">
          {packList.map((pack) => {
            const saved = Boolean(downloadedPacks[pack.id]);
            return (
              <div
                key={pack.id}
                className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-2.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-display text-sm font-bold text-[var(--ink-primary)]">{pack.title}</div>
                    <div className="text-[11px] text-[var(--ink-secondary)]">
                      {pack.lessonCount} items · {Math.max(1, Math.round(pack.sizeBytes / 1024))} KB
                    </div>
                  </div>
                  {saved && <CheckCircle2 className="h-4 w-4 shrink-0 text-[#059669]" />}
                </div>
                <p className="text-[11px] text-[var(--ink-secondary)] line-clamp-2">{pack.description}</p>
                <div className="flex items-center gap-2 pt-1">
                  {saved ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setReadingPack(downloadedPacks[pack.id])}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-[#DC415F] px-3 py-1.5 font-bold text-white"
                      >
                        <BookOpen className="h-3.5 w-3.5" /> Open Offline
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemovePack(pack.id)}
                        className="rounded-xl border border-[var(--border-hairline)] p-1.5 text-red-500"
                        aria-label="Remove offline pack"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleDownloadPack(pack)}
                      className="inline-flex w-full items-center justify-center gap-1 rounded-xl border border-[#DC415F] px-3 py-1.5 font-bold text-[#DC415F]"
                    >
                      <Download className="h-3.5 w-3.5" /> Save Offline
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </section>

        {/* Offline Reader */}
        <section className="lg:col-span-6 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-3">
          <h2 className="font-display text-base font-bold text-[var(--ink-primary)]">
            {readingPack ? `Offline Reader: ${readingPack.title}` : 'Select a Downloaded Pack to Read Offline'}
          </h2>
          {readingPack && readingPack.kind === 'roadmap' && (
            <div className="max-h-[500px] overflow-y-auto space-y-3">
              {((readingPack.data as RoadmapItem).lessons || []).map((l) => (
                <div
                  key={l.id}
                  className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 space-y-2 text-xs"
                >
                  <div className="font-bold text-[var(--ink-primary)]">{l.title}</div>
                  <p className="text-[var(--ink-secondary)]">{l.explanation}</p>
                  <pre className="overflow-x-auto rounded-xl bg-[#0F172A] p-3 font-mono text-[11px] text-[#F8FAFC]">
                    {l.code}
                  </pre>
                  <button
                    type="button"
                    onClick={() => queueOfflineLessonCompletion((readingPack.data as RoadmapItem).id, l.id)}
                    className="rounded-lg bg-[#DC415F] px-3 py-1 text-[11px] font-bold text-white"
                  >
                    Mark Completed Offline
                  </button>
                </div>
              ))}
            </div>
          )}
          {readingPack && readingPack.kind === 'glossary' && (
            <div className="max-h-[500px] overflow-y-auto space-y-2 text-xs">
              {(((readingPack.data as { terms?: Array<{ id: string; term: string; shortMeaning: string }> }).terms) || []).map((t) => (
                <div
                  key={t.id}
                  className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3"
                >
                  <div className="font-bold text-[var(--ink-primary)]">{t.term}</div>
                  <div className="text-[var(--ink-secondary)]">{t.shortMeaning}</div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
