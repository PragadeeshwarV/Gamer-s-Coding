import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Code2,
  Download,
  FileText,
  Play,
  ShieldCheck,
  Trash2,
  VideoOff,
  XCircle,
} from 'lucide-react';
import {
  apiClient,
  type InterviewRecordingItem,
  type InterviewSessionDetail,
} from '../services/api';
import { formatCountdownRemaining, formatDurationClock } from '../services/interviewMedia';

interface Props {
  interview?: InterviewSessionDetail | null;
  recording: InterviewRecordingItem;
  onRecordingUpdated?: (rec: InterviewRecordingItem) => void;
  onClose: () => void;
}

export const InterviewReplayView: React.FC<Props> = ({
  interview,
  recording: initialRecording,
  onRecordingUpdated,
  onClose,
}) => {
  const [recording, setRecording] = useState<InterviewRecordingItem>(initialRecording);
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [tokenRefreshTick, setTokenRefreshTick] = useState(0);
  const [countdown, setCountdown] = useState(() =>
    formatCountdownRemaining(initialRecording.expiresAt, initialRecording.remainingSeconds)
  );
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const tokenExpiryRef = useRef<number | null>(null);
  const videoErrorRetriesRef = useRef(0);

  useEffect(() => {
    setRecording(initialRecording);
  }, [initialRecording]);

  // Countdown tick + auto-sync with server when 30-minute window crosses 0
  useEffect(() => {
    const update = () => {
      const next = formatCountdownRemaining(recording.expiresAt, recording.remainingSeconds);
      setCountdown(next);
      if (next.expired && recording.status === 'finalized') {
        void apiClient
          .getRecordingDetail(recording.id)
          .then((res) => {
            setRecording(res.recording);
            setStreamUrl(null);
            onRecordingUpdated?.(res.recording);
          })
          .catch(() => undefined);
      }
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [recording.id, recording.expiresAt, recording.status, recording.remainingSeconds, onRecordingUpdated]);

  // Request short-lived authenticated playback URL while window is active
  useEffect(() => {
    if (!recording.availableForReplay || countdown.expired) {
      setStreamUrl(null);
      return;
    }
    let cancelled = false;
    void apiClient
      .issueRecordingAccessToken(recording.id, 'stream')
      .then((res) => {
        if (!cancelled) {
          tokenExpiryRef.current = Date.parse(res.tokenExpiresAt) || null;
          videoErrorRetriesRef.current = 0;
          setStreamUrl(res.fullMediaUrl);
          setMediaError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setStreamUrl(null);
          setMediaError(err instanceof Error ? err.message : 'Unable to load temporary recording playback.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [recording.id, recording.availableForReplay, countdown.expired, tokenRefreshTick]);

  // Signed stream links are intentionally short-lived (3 minutes by default).
  // Refresh before expiry so the 30-minute replay window remains usable.
  useEffect(() => {
    if (!streamUrl || countdown.expired || !tokenExpiryRef.current) return;
    const refreshAtMs = Math.max(Date.now() + 10_000, tokenExpiryRef.current - Date.now() - 30_000);
    const id = window.setTimeout(() => setTokenRefreshTick((t) => t + 1), refreshAtMs);
    return () => window.clearTimeout(id);
  }, [streamUrl, countdown.expired, tokenRefreshTick]);

  const handleVideoError = () => {
    if (countdown.expired || !streamUrl) return;
    if (videoErrorRetriesRef.current >= 2) {
      setMediaError('Playback link could not be refreshed. Close and reopen the replay to try again.');
      return;
    }
    videoErrorRetriesRef.current += 1;
    setTokenRefreshTick((t) => t + 1);
  };

  const seekToOffset = (sec: number) => {
    if (videoRef.current && streamUrl) {
      videoRef.current.currentTime = Math.max(0, sec);
      void videoRef.current.play().catch(() => undefined);
    }
  };

  const handleDownload = async () => {
    setDownloading(true);
    setMediaError(null);
    try {
      const res = await apiClient.issueRecordingAccessToken(recording.id, 'download');
      const a = document.createElement('a');
      a.href = res.fullMediaUrl;
      a.download = `gamers-coding-interview-${recording.id}.webm`;
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setRecording(res.recording);
      onRecordingUpdated?.(res.recording);
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : 'Download link could not be generated.');
    } finally {
      setDownloading(false);
    }
  };

  const handleDeleteNow = async () => {
    setDeleting(true);
    setMediaError(null);
    try {
      const res = await apiClient.deleteRecording(recording.id);
      setRecording(res.recording);
      setStreamUrl(null);
      onRecordingUpdated?.(res.recording);
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : 'Failed deleting recording.');
    } finally {
      setDeleting(false);
    }
  };

  const turns = interview?.turns || [];
  const rounds = interview?.rounds || [];

  return (
    <div className="space-y-5">
      {/* Top Status & Countdown Header */}
      <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FDF2F4] dark:bg-[#2A151B] px-2.5 py-0.5 text-[11px] font-bold text-[#DC415F] dark:text-[#F5B0BE]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Private Replay &amp; Performance Review ({recording.mode.replace('_', ' ')})
            </div>
            <h2 className="mt-1 font-display text-xl font-extrabold text-[var(--ink-primary)]">
              {recording.title} — {recording.role}
            </h2>
            <p className="text-[11px] text-[var(--ink-secondary)]">
              Performance feedback evaluates technical accuracy, reasoning, clarity, and problem-solving only — never appearance, emotion, disability, or accent.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span
              className={`inline-flex items-center gap-1.5 rounded-2xl px-3.5 py-2 font-mono text-xs font-bold ${
                recording.status === 'deleted' || countdown.expired
                  ? 'bg-[#FEF2F2] text-[#991B1B]'
                  : countdown.remainingSec < 300
                  ? 'bg-[#FFFBEB] text-[#B45309]'
                  : 'bg-[#ECFDF5] text-[#065F46]'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              {recording.status === 'deleted'
                ? 'Media Deleted'
                : countdown.expired
                ? 'Window Expired'
                : `Deletes in ${countdown.label}`}
            </span>

            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[var(--border-hairline)] px-3.5 py-2 text-xs font-bold text-[var(--ink-primary)]"
            >
              Back to Studio
            </button>
          </div>
        </div>

        {mediaError && (
          <div className="flex items-start gap-2 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-3 text-xs text-[#7F1D1D]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{mediaError}</span>
          </div>
        )}
      </div>

      {/* Player + Actions + Timeline */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-4">
          <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3">
            {streamUrl && recording.availableForReplay && !countdown.expired ? (
              <video
                ref={videoRef}
                src={streamUrl}
                controls
                playsInline
                onLoadedMetadata={() => {
                  videoErrorRetriesRef.current = 0;
                }}
                onError={handleVideoError}
                className="w-full max-h-[420px] rounded-2xl bg-black object-contain"
              />
            ) : (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-8 text-center space-y-2">
                <VideoOff className="h-9 w-9 text-[var(--ink-secondary)]" />
                <div className="text-sm font-bold text-[var(--ink-primary)]">
                  {recording.status === 'deleted' || countdown.expired
                    ? 'Temporary Audio/Video Recording Permanently Deleted'
                    : recording.status === 'failed'
                    ? 'Recording Failed Before Finalisation'
                    : 'Temporary Recording Unavailable'}
                </div>
                <p className="max-w-md text-xs text-[var(--ink-secondary)]">
                  {recording.status === 'deletion_failed'
                    ? `Server deletion encountered an error and will retry: ${recording.deletionError}`
                    : 'As promised by the 30-minute privacy policy, temporary media files are automatically removed from server storage. Your interview transcripts, MCQs, code submissions, and performance report remain intact below.'}
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="text-[var(--ink-secondary)]">
                Duration: <strong>{formatDurationClock(recording.durationSec)}</strong> ·{' '}
                Size: <strong>{(recording.totalBytes / (1024 * 1024)).toFixed(2)} MB</strong> ·{' '}
                Downloads: <strong>{recording.downloadCount}</strong>
              </div>

              {recording.availableForReplay && !countdown.expired && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={downloading}
                    onClick={() => void handleDownload()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC415F] px-3.5 py-2 font-bold text-white hover:bg-[#B82E49] disabled:opacity-60"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {downloading ? 'Preparing Link...' : 'Download Personal Copy'}
                  </button>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => void handleDeleteNow()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2 font-bold text-[#991B1B] disabled:opacity-60"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {deleting ? 'Deleting...' : 'Delete Media Now'}
                  </button>
                </div>
              )}
            </div>

            {recording.availableForReplay && !countdown.expired && (
              <p className="text-[11px] text-[var(--ink-secondary)]">
                Once downloaded, your local personal copy stays under your control. The server-hosted temporary copy is permanently deleted after 30 minutes.
              </p>
            )}
          </div>

          {/* Recorded Timeline Markers */}
          {recording.timelineMarkers.length > 0 && (
            <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-2.5">
              <div className="text-xs font-bold text-[var(--ink-primary)]">
                Jump to Interview Moments (Click a timestamp)
              </div>
              <div className="flex flex-wrap gap-2">
                {recording.timelineMarkers.map((m, idx) => (
                  <button
                    key={`${m.kind}-${idx}`}
                    type="button"
                    onClick={() => seekToOffset(m.offsetSec)}
                    disabled={!streamUrl}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--ink-primary)] hover:border-[#DC415F] disabled:opacity-50"
                  >
                    <Play className="h-3 w-3 text-[#DC415F]" />
                    <span className="font-mono text-[#DC415F]">{formatDurationClock(m.offsetSec)}</span>
                    <span className="truncate max-w-[180px]">{m.roundTitle || m.category || m.kind}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Complete Permanent Interview History, MCQs, Code & Evaluation */}
        <div className="lg:col-span-5 space-y-4">
          {rounds.length > 0 && (
            <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-2">
              <div className="text-xs font-bold text-[var(--ink-primary)] flex items-center gap-1.5">
                <FileText className="h-4 w-4 text-[#DC415F]" /> Round-by-Round Timeline &amp; Scores
              </div>
              <div className="space-y-1.5">
                {rounds.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-1.5">
                      {r.status === 'passed' ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#059669]" />
                      ) : r.status === 'failed' ? (
                        <XCircle className="h-3.5 w-3.5 text-[#DC2626]" />
                      ) : (
                        <Clock className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
                      )}
                      <span className="font-semibold text-[var(--ink-primary)]">{r.title}</span>
                    </div>
                    <span className="font-mono font-bold text-[#DC415F]">{r.score}/100</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-2.5">
            <div className="text-xs font-bold text-[var(--ink-primary)]">
              Saved Q&amp;A, MCQ &amp; Code History ({turns.length} turns)
            </div>
            <div className="max-h-[420px] overflow-y-auto space-y-2.5 pr-1">
              {turns.length === 0 ? (
                <p className="text-xs text-[var(--ink-secondary)]">
                  Real-world / external session notes and consent audit trail are preserved below.
                </p>
              ) : (
                turns.map((t) => (
                  <div
                    key={t.id}
                    className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#DC415F]">
                        #{t.turnIndex + 1} · {t.speakerName}
                      </span>
                      <div className="flex items-center gap-2">
                        {t.timestampOffsetSec > 0 && streamUrl && (
                          <button
                            type="button"
                            onClick={() => seekToOffset(t.timestampOffsetSec)}
                            className="rounded-lg bg-[#DC415F]/10 px-2 py-0.5 font-mono text-[10px] font-bold text-[#DC415F]"
                          >
                            @ {formatDurationClock(t.timestampOffsetSec)}
                          </button>
                        )}
                        {t.score > 0 && <span className="font-mono font-bold">{t.score}/100</span>}
                      </div>
                    </div>

                    <p className="font-semibold text-[var(--ink-primary)]">{t.questionText}</p>

                    {t.questionKind === 'mcq' && t.mcqOptions.length > 0 && (
                      <div className="space-y-1 pt-1">
                        {t.mcqOptions.map((opt, oi) => (
                          <div
                            key={oi}
                            className={`rounded-lg px-2 py-1 text-[11px] ${
                              oi === t.mcqCorrectIndex
                                ? 'bg-[#ECFDF5] text-[#065F46] font-semibold'
                                : oi === t.mcqSelectedIndex
                                ? 'bg-[#FEF2F2] text-[#991B1B]'
                                : 'bg-[var(--bg-surface)] text-[var(--ink-secondary)]'
                            }`}
                          >
                            {oi === t.mcqSelectedIndex ? '✓ Selected: ' : oi === t.mcqCorrectIndex ? '★ Correct: ' : '• '}
                            {opt}
                          </div>
                        ))}
                      </div>
                    )}

                    {t.candidateAnswer && (
                      <div className="rounded-xl bg-[var(--bg-muted)] p-2 text-[11px] text-[var(--ink-primary)]">
                        <strong>Candidate:</strong> {t.candidateAnswer}
                      </div>
                    )}

                    {t.codeSubmission && (
                      <div className="rounded-xl bg-[#0F172A] p-2 text-[11px] font-mono text-[#E2E8F0] overflow-x-auto">
                        <div className="mb-1 flex items-center gap-1 text-[10px] text-[#F5B0BE]">
                          <Code2 className="h-3 w-3" /> {t.codeLanguage}
                          {typeof t.executionResult?.passedCount === 'number' &&
                            ` · Passed ${t.executionResult.passedCount}/${t.executionResult.totalCount}`}
                        </div>
                        <pre className="whitespace-pre-wrap">{t.codeSubmission}</pre>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          {recording.audits.length > 0 && (
            <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-1.5 text-[11px]">
              <div className="font-bold text-[var(--ink-primary)]">Privacy &amp; Retention Audit Log</div>
              {recording.audits.slice(0, 6).map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-2 text-[var(--ink-secondary)]">
                  <span className="font-semibold text-[var(--ink-primary)]">{a.eventType}</span>
                  <span className="truncate">{a.detail}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
