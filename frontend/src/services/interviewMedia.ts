import { apiClient, type InterviewRecordingItem, type RecordingTimelineMarker } from './api';

export type MediaDeviceStatus = 'idle' | 'requesting' | 'granted' | 'denied' | 'unavailable' | 'muted' | 'error';

export function formatDurationClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const rem = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function formatCountdownRemaining(expiresAtIso: string | null, fallbackRemainingSec = 0): {
  remainingSec: number;
  label: string;
  expired: boolean;
} {
  let remainingSec = fallbackRemainingSec;
  if (expiresAtIso) {
    const ms = new Date(expiresAtIso).getTime() - Date.now();
    remainingSec = Math.max(0, Math.floor(ms / 1000));
  }
  return {
    remainingSec,
    label: remainingSec <= 0 ? 'Expired (00:00)' : formatDurationClock(remainingSec),
    expired: remainingSec <= 0,
  };
}

export function classifyMediaError(err: unknown): { status: MediaDeviceStatus; message: string } {
  if (err && typeof err === 'object') {
    const e = err as { name?: string; message?: string };
    if (e.name === 'NotAllowedError' || e.name === 'PermissionDeniedError') {
      return {
        status: 'denied',
        message: 'Permission denied by browser or OS settings. Text responses remain available.',
      };
    }
    if (e.name === 'NotFoundError' || e.name === 'DevicesNotFoundError') {
      return {
        status: 'unavailable',
        message: 'No compatible camera or microphone hardware was detected.',
      };
    }
    if (e.name === 'NotReadableError' || e.name === 'TrackStartError') {
      return {
        status: 'error',
        message: 'Device is currently in use by another application.',
      };
    }
    if (e.message) {
      return { status: 'error', message: e.message };
    }
  }
  return { status: 'error', message: 'Unable to access media device.' };
}

export async function requestCameraStream(facingMode: 'user' | 'environment' = 'user'): Promise<{
  stream: MediaStream | null;
  status: MediaDeviceStatus;
  error?: string;
}> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return {
      stream: null,
      status: 'unavailable',
      error: 'Camera capture API (getUserMedia) is unavailable in this environment.',
    };
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode,
        width: { ideal: 960, max: 1280 },
        height: { ideal: 540, max: 720 },
        frameRate: { ideal: 24, max: 30 },
      },
      audio: false,
    });
    return { stream, status: 'granted' };
  } catch (err) {
    const classified = classifyMediaError(err);
    return { stream: null, status: classified.status, error: classified.message };
  }
}

export async function requestMicrophoneStream(): Promise<{
  stream: MediaStream | null;
  status: MediaDeviceStatus;
  error?: string;
}> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return {
      stream: null,
      status: 'unavailable',
      error: 'Microphone capture API (getUserMedia) is unavailable in this environment.',
    };
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });
    return { stream, status: 'granted' };
  } catch (err) {
    const classified = classifyMediaError(err);
    return { stream: null, status: classified.status, error: classified.message };
  }
}

export function stopStreamTracks(stream: MediaStream | null | undefined): void {
  if (!stream) return;
  stream.getTracks().forEach((track) => {
    try {
      track.stop();
    } catch {
      // ignore already stopped track
    }
  });
}

export function pickSupportedRecordingMime(hasVideo: boolean): string {
  if (typeof MediaRecorder === 'undefined') return 'video/webm';
  const candidates = hasVideo
    ? [
        'video/webm;codecs=vp8,opus',
        'video/webm;codecs=vp9,opus',
        'video/webm',
        'video/mp4',
      ]
    : ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg', 'audio/mp4'];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // ignore unsupported check
    }
  }
  return hasVideo ? 'video/webm' : 'audio/webm';
}

export interface VadCallbacks {
  onLevel: (level0to100: number, speaking: boolean) => void;
  onSpeechEnd?: () => void;
  silenceThresholdMs?: number;
}

export function startVadMonitor(micStream: MediaStream, callbacks: VadCallbacks): () => void {
  if (typeof window === 'undefined' || !micStream.getAudioTracks().length) {
    return () => undefined;
  }
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return () => undefined;

  const ctx = new AudioCtx();
  const source = ctx.createMediaStreamSource(micStream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 512;
  source.connect(analyser);

  const data = new Uint8Array(analyser.frequencyBinCount);
  let wasSpeaking = false;
  let lastVoiceTs = 0;
  let notifiedSilence = true;
  const silenceThresholdMs = callbacks.silenceThresholdMs ?? 1700;

  const timer = window.setInterval(() => {
    analyser.getByteTimeDomainData(data);
    let sumSq = 0;
    for (let i = 0; i < data.length; i++) {
      const norm = (data[i] - 128) / 128;
      sumSq += norm * norm;
    }
    const rms = Math.sqrt(sumSq / data.length);
    const level = Math.min(100, Math.round(rms * 380));
    const isSpeakingNow = level >= 9;
    const now = Date.now();

    if (isSpeakingNow) {
      wasSpeaking = true;
      lastVoiceTs = now;
      notifiedSilence = false;
    } else if (wasSpeaking && !notifiedSilence && now - lastVoiceTs >= silenceThresholdMs) {
      notifiedSilence = true;
      wasSpeaking = false;
      callbacks.onSpeechEnd?.();
    }

    callbacks.onLevel(level, isSpeakingNow);
  }, 85);

  return () => {
    window.clearInterval(timer);
    try {
      source.disconnect();
      analyser.disconnect();
      void ctx.close();
    } catch {
      // ignore close error
    }
  };
}

export interface RecorderStatusSnapshot {
  state: 'idle' | 'recording' | 'paused' | 'uploading' | 'finalized' | 'failed' | 'withdrawn';
  recordingId: string | null;
  elapsedSec: number;
  uploadedChunks: number;
  pendingChunks: number;
  bytesUploaded: number;
  error: string | null;
}

export class InterviewMediaRecorderController {
  private recorder: MediaRecorder | null = null;
  private combinedStream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private recordingId: string | null = null;
  private mimeType = 'video/webm';
  private chunkIndex = 0;
  private uploadedChunks = 0;
  private bytesUploaded = 0;
  private pendingQueue: Array<{ index: number; blob: Blob }> = [];
  private uploading = false;
  private markers: RecordingTimelineMarker[] = [];
  private startEpoch = 0;
  private pausedAccumMs = 0;
  private pauseStartEpoch = 0;
  private state: RecorderStatusSnapshot['state'] = 'idle';
  private lastError: string | null = null;
  private onUpdate: (snap: RecorderStatusSnapshot) => void;

  constructor(onUpdate: (snap: RecorderStatusSnapshot) => void) {
    this.onUpdate = onUpdate;
  }

  private emit() {
    this.onUpdate({
      state: this.state,
      recordingId: this.recordingId,
      elapsedSec: this.getElapsedSec(),
      uploadedChunks: this.uploadedChunks,
      pendingChunks: this.pendingQueue.length,
      bytesUploaded: this.bytesUploaded,
      error: this.lastError,
    });
  }

  public getElapsedSec(): number {
    if (!this.startEpoch) return 0;
    const now = this.pauseStartEpoch || Date.now();
    return Math.max(0, Number(((now - this.startEpoch - this.pausedAccumMs) / 1000).toFixed(1)));
  }

  public addMarker(marker: Omit<RecordingTimelineMarker, 'offsetSec'> & { offsetSec?: number }): void {
    const entry: RecordingTimelineMarker = {
      ...marker,
      offsetSec: marker.offsetSec ?? this.getElapsedSec(),
    };
    this.markers.push(entry);
    if (this.recordingId && this.state === 'recording') {
      void apiClient.updateRecordingMarkers(this.recordingId, this.getElapsedSec(), this.markers).catch(() => undefined);
    }
  }

  public getMarkers(): RecordingTimelineMarker[] {
    return [...this.markers];
  }

  public async start(options: {
    recordingId: string;
    cameraStream: MediaStream | null;
    micStream: MediaStream | null;
  }): Promise<void> {
    if (typeof MediaRecorder === 'undefined') {
      this.state = 'failed';
      this.lastError = 'MediaRecorder API is not supported in this browser/WebView.';
      this.emit();
      throw new Error(this.lastError);
    }

    const tracks: MediaStreamTrack[] = [];
    if (options.cameraStream) {
      options.cameraStream.getVideoTracks().forEach((t) => tracks.push(t));
    }
    if (options.micStream) {
      options.micStream.getAudioTracks().forEach((t) => tracks.push(t));
    }
    if (tracks.length === 0) {
      this.state = 'failed';
      this.lastError = 'Cannot start recording without an active camera or microphone track.';
      this.emit();
      throw new Error(this.lastError);
    }

    this.combinedStream = new MediaStream(tracks);
    const hasVideo = this.combinedStream.getVideoTracks().length > 0;
    this.mimeType = pickSupportedRecordingMime(hasVideo);
    this.recordingId = options.recordingId;
    this.chunkIndex = 0;
    this.uploadedChunks = 0;
    this.bytesUploaded = 0;
    this.pendingQueue = [];
    this.markers = [];
    this.pausedAccumMs = 0;
    this.pauseStartEpoch = 0;
    this.startEpoch = Date.now();
    this.lastError = null;

    const recorder = new MediaRecorder(this.combinedStream, { mimeType: this.mimeType });
    this.recorder = recorder;

    recorder.ondataavailable = (ev: BlobEvent) => {
      if (ev.data && ev.data.size > 0 && this.recordingId) {
        const idx = this.chunkIndex++;
        this.pendingQueue.push({ index: idx, blob: ev.data });
        void this.flushQueue();
      }
    };

    recorder.onerror = () => {
      this.state = 'failed';
      this.lastError = 'Media recorder encountered a stream error.';
      this.emit();
    };

    this.state = 'recording';
    recorder.start(4000);
    this.emit();
  }

  private async flushQueue(): Promise<void> {
    if (this.uploading || !this.recordingId) return;
    this.uploading = true;
    try {
      while (this.pendingQueue.length > 0 && this.recordingId) {
        const next = this.pendingQueue[0];
        let uploaded = false;
        let lastErr = '';
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            const res = await apiClient.uploadRecordingChunk(
              this.recordingId,
              next.index,
              next.blob,
              this.getElapsedSec(),
              this.markers
            );
            this.uploadedChunks = Math.max(this.uploadedChunks, res.chunkCount);
            this.bytesUploaded = res.totalBytes;
            this.lastError = null;
            uploaded = true;
            break;
          } catch (err) {
            lastErr = err instanceof Error ? err.message : 'Network error during recording upload';
            await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
          }
        }
        if (!uploaded) {
          this.lastError = `Temporary upload issue (${lastErr}). Retrying on next chunk or reconnect.`;
          this.emit();
          break;
        }
        this.pendingQueue.shift();
        this.emit();
      }
    } finally {
      this.uploading = false;
    }
  }

  public pause(): void {
    if (this.recorder && this.recorder.state === 'recording') {
      this.recorder.pause();
      this.pauseStartEpoch = Date.now();
      this.state = 'paused';
      this.emit();
    }
  }

  public resume(): void {
    if (this.recorder && this.recorder.state === 'paused') {
      if (this.pauseStartEpoch) {
        this.pausedAccumMs += Date.now() - this.pauseStartEpoch;
        this.pauseStartEpoch = 0;
      }
      this.recorder.resume();
      this.state = 'recording';
      this.emit();
    }
  }

  public async stopAndFinalize(): Promise<InterviewRecordingItem | null> {
    if (!this.recordingId) return null;
    const recId = this.recordingId;

    if (this.recorder && this.recorder.state !== 'inactive') {
      await new Promise<void>((resolve) => {
        if (!this.recorder) return resolve();
        const prevStop = this.recorder.onstop;
        this.recorder.onstop = (ev) => {
          prevStop?.call(this.recorder!, ev);
          resolve();
        };
        try {
          this.recorder.stop();
        } catch {
          resolve();
        }
      });
    }

    this.state = 'uploading';
    this.emit();

    // Drain remaining chunks
    for (let i = 0; i < 6 && this.pendingQueue.length > 0; i++) {
      await this.flushQueue();
      if (this.pendingQueue.length > 0) {
        await new Promise((r) => setTimeout(r, 500));
      }
    }

    if (this.pendingQueue.length > 0) {
      this.state = 'failed';
      this.lastError = 'Some recording chunks failed to upload before finalization.';
      this.emit();
      throw new Error(this.lastError);
    }

    try {
      const res = await apiClient.finalizeRecording(recId, {
        durationSec: this.getElapsedSec(),
        timelineMarkers: this.markers,
        mimeType: this.mimeType,
      });
      this.state = 'finalized';
      this.lastError = null;
      this.emit();
      return res.recording;
    } catch (err) {
      this.state = 'failed';
      this.lastError = err instanceof Error ? err.message : 'Recording finalization failed.';
      this.emit();
      throw err;
    } finally {
      this.cleanupHardwareRefs();
    }
  }

  public async withdrawAndAbort(reason = 'Candidate withdrew recording consent'): Promise<InterviewRecordingItem | null> {
    const recId = this.recordingId;
    if (this.recorder && this.recorder.state !== 'inactive') {
      try {
        this.recorder.stop();
      } catch {
        // ignore stop error
      }
    }
    this.pendingQueue = [];
    this.state = 'withdrawn';
    this.recordingId = null;
    this.cleanupHardwareRefs();
    this.emit();
    if (!recId) return null;
    try {
      const res = await apiClient.withdrawRecordingConsent(recId, reason);
      return res.recording;
    } catch {
      return null;
    }
  }

  private cleanupHardwareRefs(): void {
    this.recorder = null;
    if (this.audioCtx) {
      try {
        void this.audioCtx.close();
      } catch {
        // ignore
      }
      this.audioCtx = null;
    }
    this.combinedStream = null;
  }
}
