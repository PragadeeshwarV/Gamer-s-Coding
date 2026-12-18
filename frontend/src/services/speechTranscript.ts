export interface SpeechAlternativeLike {
  transcript?: string;
}

export interface SpeechResultLike {
  isFinal?: boolean;
  length?: number;
  0?: SpeechAlternativeLike;
}

function normalizeWord(w: string): string {
  return w.toLowerCase().replace(/^[^\w']+|[^\w']+$/g, '');
}

/**
 * Append a finalized spoken segment onto an already-committed transcript while
 * eliminating duplicate re-emissions or suffix/prefix overlaps common in
 * Chrome / Android WebView continuous SpeechRecognition implementations.
 */
export function mergeFinalSegmentWithoutOverlap(committed: string, rawSegment: string): string {
  const cleanIncoming = rawSegment.replace(/\s+/g, ' ').trim();
  const cleanCommitted = committed.replace(/\s+/g, ' ').trim();
  if (!cleanIncoming) return cleanCommitted;
  if (!cleanCommitted) return cleanIncoming;

  const commWords = cleanCommitted.split(' ');
  const incWords = cleanIncoming.split(' ');
  const commNorm = commWords.map(normalizeWord);
  const incNorm = incWords.map(normalizeWord);

  // Guard 1: Ignore exact repeat of the tail of committed text (e.g. Android WebView duplicate final event)
  if (commNorm.length >= incNorm.length) {
    const tail = commNorm.slice(commNorm.length - incNorm.length).join(' ');
    if (tail && tail === incNorm.join(' ')) {
      return cleanCommitted;
    }
  }

  // Guard 2: Find longest overlap where last k words of committed match first k words of incoming
  const maxOverlap = Math.min(commNorm.length, incNorm.length);
  let overlapLen = 0;
  for (let k = maxOverlap; k >= 1; k--) {
    const left = commNorm.slice(commNorm.length - k).join(' ');
    const right = incNorm.slice(0, k).join(' ');
    if (left && left === right) {
      // For single-word boundary repeats (k === 1), only strip when it's a substantial or duplicate restart
      if (k === 1 && incWords.length === 1) {
        overlapLen = 1;
        break;
      }
      if (k >= 2 || incNorm[0].length >= 4) {
        overlapLen = k;
        break;
      }
    }
  }

  const remaining = incWords.slice(overlapLen).join(' ').trim();
  if (!remaining) return cleanCommitted;

  // Insert natural spacing without gluing punctuation awkwardly
  if (/^[.,!?;:]/.test(remaining)) {
    return `${cleanCommitted}${remaining}`;
  }
  return `${cleanCommitted} ${remaining}`;
}

export interface TranscriptSnapshot {
  committed: string;
  interim: string;
  preview: string;
}

export class SpeechTranscriptAccumulator {
  private committed = '';
  private interim = '';
  private processedFinalEndIndex = 0;

  public getSnapshot(): TranscriptSnapshot {
    const interimClean = this.interim.trim();
    const committedClean = this.committed.trim();
    const preview = interimClean
      ? committedClean
        ? `${committedClean} ${interimClean}`
        : interimClean
      : committedClean;
    return {
      committed: committedClean,
      interim: interimClean,
      preview,
    };
  }

  public setCommittedFromTyping(text: string): void {
    this.committed = text;
  }

  public onNewRecognitionSessionStarted(): void {
    this.processedFinalEndIndex = 0;
    this.interim = '';
  }

  public processResultList(results: ArrayLike<SpeechResultLike>, resultIndex = 0): TranscriptSnapshot {
    const interimParts: string[] = [];
    const startIdx = Math.max(0, Math.min(resultIndex, this.processedFinalEndIndex));

    for (let i = startIdx; i < results.length; i++) {
      const item = results[i];
      if (!item) continue;
      const text = (item[0]?.transcript || '').replace(/\s+/g, ' ').trim();
      if (!text) continue;

      if (item.isFinal) {
        if (i >= this.processedFinalEndIndex) {
          this.committed = mergeFinalSegmentWithoutOverlap(this.committed, text);
          this.processedFinalEndIndex = i + 1;
        }
      } else {
        interimParts.push(text);
      }
    }

    // Replace temporary interim buffer completely on every event — NEVER append partial strings repeatedly
    this.interim = interimParts.join(' ').trim();
    return this.getSnapshot();
  }

  public commitAnyRemainingInterim(): TranscriptSnapshot {
    if (this.interim.trim()) {
      this.committed = mergeFinalSegmentWithoutOverlap(this.committed, this.interim);
      this.interim = '';
    }
    return this.getSnapshot();
  }

  public reset(): void {
    this.committed = '';
    this.interim = '';
    this.processedFinalEndIndex = 0;
  }
}

interface NativeSpeechRec {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: { results: ArrayLike<SpeechResultLike>; resultIndex?: number }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export interface SpeechControllerCallbacks {
  onTranscript: (snap: TranscriptSnapshot) => void;
  onListeningChange: (listening: boolean) => void;
  onError: (message: string) => void;
}

export class SpeechRecognitionController {
  private rec: NativeSpeechRec | null = null;
  private accumulator = new SpeechTranscriptAccumulator();
  private wantActive = false;
  private aiSpeaking = false;
  private aiGuardUntil = 0;
  private callbacks: SpeechControllerCallbacks;

  constructor(callbacks: SpeechControllerCallbacks) {
    this.callbacks = callbacks;
  }

  public isSupported(): boolean {
    if (typeof window === 'undefined') return false;
    const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
    return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
  }

  public syncTypedText(text: string): void {
    this.accumulator.setCommittedFromTyping(text);
  }

  public reset(): void {
    this.accumulator.reset();
    this.callbacks.onTranscript(this.accumulator.getSnapshot());
  }

  public setAiSpeaking(speaking: boolean): void {
    this.aiSpeaking = speaking;
    if (speaking) {
      this.aiGuardUntil = Date.now() + 60000;
      if (this.rec && this.wantActive) {
        try {
          this.rec.stop();
        } catch {
          // ignore stop race
        }
      }
    } else {
      this.aiGuardUntil = Date.now() + 500;
      if (this.wantActive && !this.rec) {
        window.setTimeout(() => {
          if (this.wantActive && !this.aiSpeaking) {
            this.startInternal();
          }
        }, 520);
      }
    }
  }

  public start(): boolean {
    if (!this.isSupported()) {
      this.callbacks.onError('Speech-to-text is not supported on this browser; type your response below.');
      return false;
    }
    this.wantActive = true;
    return this.startInternal();
  }

  private startInternal(): boolean {
    if (this.aiSpeaking) return false;
    const w = window as unknown as {
      SpeechRecognition?: new () => NativeSpeechRec;
      webkitSpeechRecognition?: new () => NativeSpeechRec;
    };
    const RecCtor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!RecCtor) return false;

    if (this.rec) {
      try {
        this.rec.stop();
      } catch {
        // ignore
      }
      this.rec = null;
    }

    const rec = new RecCtor();
    rec.lang = 'en-US';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    this.accumulator.onNewRecognitionSessionStarted();

    rec.onresult = (ev) => {
      // Strictly exclude AI interviewer audio playback & brief room echo from leaking into transcript
      if (this.aiSpeaking || Date.now() < this.aiGuardUntil) {
        return;
      }
      const snap = this.accumulator.processResultList(ev.results, ev.resultIndex ?? 0);
      this.callbacks.onTranscript(snap);
    };

    rec.onerror = (ev) => {
      const code = ev?.error || '';
      if (code === 'no-speech' || code === 'aborted') {
        return;
      }
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        this.wantActive = false;
        this.callbacks.onListeningChange(false);
        this.callbacks.onError('Microphone speech permission was denied. You can continue typing your answer.');
        return;
      }
      if (code === 'audio-capture') {
        this.wantActive = false;
        this.callbacks.onListeningChange(false);
        this.callbacks.onError('Microphone was disconnected or busy. Text input remains active.');
        return;
      }
      this.callbacks.onError(`Speech recognition interrupted (${code || 'network'}). Switch to typing if needed.`);
    };

    rec.onend = () => {
      this.rec = null;
      const snap = this.accumulator.commitAnyRemainingInterim();
      this.callbacks.onTranscript(snap);
      if (this.wantActive && !this.aiSpeaking) {
        window.setTimeout(() => {
          if (this.wantActive && !this.aiSpeaking) {
            this.startInternal();
          }
        }, 180);
      } else {
        this.callbacks.onListeningChange(false);
      }
    };

    try {
      this.rec = rec;
      rec.start();
      this.callbacks.onListeningChange(true);
      return true;
    } catch {
      this.rec = null;
      this.callbacks.onListeningChange(false);
      return false;
    }
  }

  public stop(): TranscriptSnapshot {
    this.wantActive = false;
    if (this.rec) {
      try {
        this.rec.stop();
      } catch {
        // ignore
      }
      this.rec = null;
    }
    const snap = this.accumulator.commitAnyRemainingInterim();
    this.callbacks.onListeningChange(false);
    this.callbacks.onTranscript(snap);
    return snap;
  }
}
