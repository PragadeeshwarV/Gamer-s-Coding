/**
 * Natural Voice Narration Engine built on Web Speech API.
 * - Selects natural-sounding English voices when available.
 * - Normalizes code symbols into clear spoken English.
 * - Supports Pause, Resume, Stop, Repeat, Speed control, and step-sync callbacks.
 */

export type VoicePlaybackState = 'idle' | 'speaking' | 'paused';

export interface SpeakOptions {
  rate?: number;
  voiceURI?: string;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}

const PREFERRED_VOICE_PATTERNS = [
  /microsoft.*natural/i,
  /aria/i,
  /jenny/i,
  /guy/i,
  /sonia/i,
  /google us english/i,
  /google uk english/i,
  /samantha/i,
  /daniel/i,
  /serena/i,
];

export function prepareSpeechText(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/```[\s\S]*?```/g, ' code snippet ')
    .replace(/`([^`]+)`/g, (_, inner: string) =>
      inner
        .replace(/!==/g, ' is strictly not equal to ')
        .replace(/===/g, ' is strictly equal to ')
        .replace(/!=/g, ' is not equal to ')
        .replace(/==/g, ' equals ')
        .replace(/<=/g, ' is less than or equal to ')
        .replace(/>=/g, ' is greater than or equal to ')
        .replace(/\+\+/g, ' plus 1 ')
        .replace(/--/g, ' minus 1 ')
        .replace(/\+=/g, ' increases by ')
        .replace(/-=/g, ' decreases by ')
        .replace(/->/g, ' points to ')
        .replace(/=>/g, ' maps to ')
        .replace(/(\w+)\.(\w+)/g, '$1 dot $2')
        .replace(/(\w+)\[([^\]]+)\]/g, '$1 at index $2')
        .replace(/=/g, ' equals ')
    )
    .replace(/[*_#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

class VoiceEngine {
  private state: VoicePlaybackState = 'idle';
  private lastText = '';
  private lastOptions: SpeakOptions = {};
  private listeners = new Set<(state: VoicePlaybackState) => void>();
  private currentUtteranceId = 0;

  public isSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  public getState(): VoicePlaybackState {
    return this.state;
  }

  public subscribe(cb: (state: VoicePlaybackState) => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  private setState(next: VoicePlaybackState) {
    this.state = next;
    this.listeners.forEach((cb) => cb(next));
  }

  public getEnglishVoices(): SpeechSynthesisVoice[] {
    if (!this.isSupported()) return [];
    const all = window.speechSynthesis.getVoices();
    const eng = all.filter((v) => v.lang.toLowerCase().startsWith('en'));
    return (eng.length > 0 ? eng : all).sort((a, b) => {
      const aScore = PREFERRED_VOICE_PATTERNS.findIndex((p) => p.test(a.name));
      const bScore = PREFERRED_VOICE_PATTERNS.findIndex((p) => p.test(b.name));
      const aRank = aScore === -1 ? 99 : aScore;
      const bRank = bScore === -1 ? 99 : bScore;
      return aRank - bRank;
    });
  }

  public pickBestVoice(preferredURI?: string): SpeechSynthesisVoice | null {
    const voices = this.getEnglishVoices();
    if (voices.length === 0) return null;
    if (preferredURI) {
      const match = voices.find((v) => v.voiceURI === preferredURI);
      if (match) return match;
    }
    return voices[0];
  }

  public speak(rawText: string, options: SpeakOptions = {}): void {
    const clean = prepareSpeechText(rawText);
    if (!clean || !this.isSupported()) {
      options.onEnd?.();
      return;
    }

    this.lastText = rawText;
    this.lastOptions = options;
    this.currentUtteranceId += 1;
    const myId = this.currentUtteranceId;

    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(clean);
      const voice = this.pickBestVoice(options.voiceURI);
      if (voice) utter.voice = voice;
      utter.lang = voice?.lang || 'en-US';
      utter.rate = Math.max(0.65, Math.min(1.8, options.rate ?? 1.0));
      utter.pitch = 1.02;

      utter.onstart = () => {
        if (this.currentUtteranceId !== myId) return;
        this.setState('speaking');
        options.onStart?.();
      };
      utter.onend = () => {
        if (this.currentUtteranceId !== myId) return;
        this.setState('idle');
        options.onEnd?.();
      };
      utter.onerror = () => {
        if (this.currentUtteranceId !== myId) return;
        this.setState('idle');
        options.onError?.();
      };

      this.setState('speaking');
      window.speechSynthesis.speak(utter);
    } catch {
      this.setState('idle');
      options.onEnd?.();
    }
  }

  public pause(): void {
    if (!this.isSupported()) return;
    if (this.state === 'speaking') {
      window.speechSynthesis.pause();
      this.setState('paused');
    }
  }

  public resume(): void {
    if (!this.isSupported()) return;
    if (this.state === 'paused') {
      window.speechSynthesis.resume();
      this.setState('speaking');
    }
  }

  public stop(): void {
    this.currentUtteranceId += 1;
    if (this.isSupported()) {
      window.speechSynthesis.cancel();
    }
    this.setState('idle');
  }

  public repeat(): void {
    if (this.lastText) {
      this.speak(this.lastText, this.lastOptions);
    }
  }
}

export const voiceEngine = new VoiceEngine();
