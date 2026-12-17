import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import confetti from 'canvas-confetti';
import {
  Clock,
  Gauge,
  Info,
  Mic,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  SkipBack,
  SkipForward,
  Terminal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ExecutionEvent, ExecutionTraceResponse, LearningLevel } from '@shared/types';
import {
  CONCEPT_COLORS,
  soundEngine,
  voiceEngine,
  getStepDelayMs,
  getTotalDurationMs,
  getElapsedDurationMs,
  formatDurationSeconds,
  clampStepIndex,
  type VoicePlaybackState,
} from '@engine/index';
import { getExplanationForLevel } from '../../services/api';
import { MayuraMascot, type MayuraState } from '../MayuraMascot';
import { VariableStage } from './VariableStage';
import { MathOperationStage } from './MathOperationStage';
import { ConditionBranchStage } from './ConditionBranchStage';
import { LoopTrackStage } from './LoopTrackStage';
import { LinkedListStage } from './LinkedListStage';
import { ArraySortingStage } from './ArraySortingStage';
import { FunctionStackStage } from './FunctionStackStage';
import { MemoryMapStage } from './MemoryMapStage';
import { ErrorStage } from './ErrorStage';
import { SqlTableStage } from './SqlTableStage';
import { WebPreviewStage } from './WebPreviewStage';

interface Props {
  trace: ExecutionTraceResponse | null;
  level: LearningLevel;
  currentStepIndex: number;
  onStepChange: (index: number) => void;
  reducedMotion?: boolean;
  onOpenTutor?: (question: string) => void;
}

function getMayuraStateForEvent(ev: ExecutionEvent | undefined, voiceState: VoicePlaybackState): MayuraState {
  if (!ev) return 'welcome';
  if (voiceState === 'speaking') return 'speaking';
  if (ev.eventType === 'error' || ev.errorDetail) return 'incorrect_encouragement';
  if (ev.eventType === 'program_end') return 'lesson_complete';
  if (ev.conceptTag === 'loop' || ev.conceptTag === 'condition') return 'thinking';
  if (ev.conceptTag === 'math' || ev.conceptTag === 'linked_list' || ev.eventType === 'variable_create') {
    return 'explaining';
  }
  return 'teaching';
}

export const ExecutionStageOrchestrator: React.FC<Props> = ({
  trace,
  level,
  currentStepIndex,
  onStepChange,
  reducedMotion = false,
  onOpenTutor,
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [soundMuted, setSoundMuted] = useState(soundEngine.isMuted());
  const [narrateSteps, setNarrateSteps] = useState(false);
  const [voiceRate, setVoiceRate] = useState(1.0);
  const [voiceState, setVoiceState] = useState<VoicePlaybackState>(() => voiceEngine.getState());
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'visual' | 'memory' | 'callgraph'>('visual');
  const [showAdvancedControls, setShowAdvancedControls] = useState<boolean>(level !== 'beginner');
  const lastCelebratedTraceRef = useRef<ExecutionTraceResponse | null>(null);

  useEffect(() => {
    setShowAdvancedControls(level !== 'beginner');
  }, [level]);

  const events = trace?.events || [];
  const total = events.length;
  const safeIdx = clampStepIndex(currentStepIndex, total);
  const currentEvent = events[safeIdx];
  const prevEvent = safeIdx > 0 ? events[safeIdx - 1] : undefined;

  // Reset playing state cleanly when a new trace arrives
  useEffect(() => {
    setIsPlaying(false);
    voiceEngine.stop();
  }, [trace]);

  // Subscribe to voice state & available voices
  useEffect(() => {
    const unsub = voiceEngine.subscribe(setVoiceState);
    const loadVoices = () => setVoices(voiceEngine.getEnglishVoices());
    loadVoices();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    }
    return () => {
      unsub();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
      }
      voiceEngine.stop();
    };
  }, []);

  // Celebrate with confetti when reaching program_end cleanly
  useEffect(() => {
    if (
      trace?.success &&
      currentEvent?.eventType === 'program_end' &&
      !reducedMotion &&
      lastCelebratedTraceRef.current !== trace
    ) {
      lastCelebratedTraceRef.current = trace;
      confetti({ particleCount: 45, spread: 60, origin: { y: 0.72 } });
    }
  }, [trace, currentEvent, reducedMotion]);

  // Play sound cue when step changes
  useEffect(() => {
    if (!currentEvent) return;
    soundEngine.play(currentEvent.animationMetadata?.soundCue);
  }, [safeIdx, currentEvent]);

  // Synchronized narration + auto-playback loop (never rushes past spoken explanation)
  useEffect(() => {
    if (!currentEvent) return;
    const textToSpeak = getExplanationForLevel(currentEvent.explanation, level);

    if (narrateSteps) {
      let cancelled = false;
      let nextTimer: number | null = null;
      voiceEngine.speak(textToSpeak, {
        rate: voiceRate,
        voiceURI: selectedVoiceURI || undefined,
        onEnd: () => {
          if (cancelled) return;
          if (isPlaying && safeIdx < total - 1) {
            nextTimer = window.setTimeout(() => {
              if (!cancelled) onStepChange(safeIdx + 1);
            }, 450);
          } else if (isPlaying && safeIdx >= total - 1) {
            setIsPlaying(false);
          }
        },
      });
      return () => {
        cancelled = true;
        if (nextTimer !== null) window.clearTimeout(nextTimer);
      };
    }

    if (!isPlaying || total === 0) return;
    if (safeIdx >= total - 1) {
      setIsPlaying(false);
      return;
    }
    const delay = getStepDelayMs(currentEvent, speed);
    const timer = window.setTimeout(() => {
      onStepChange(safeIdx + 1);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [isPlaying, safeIdx, total, speed, currentEvent, narrateSteps, voiceRate, selectedVoiceURI, level, onStepChange]);

  // Keyboard shortcuts: Left/Right arrows & Space
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target as HTMLElement)?.closest?.('.monaco-editor')) {
        return;
      }
      if (e.code === 'ArrowRight') {
        e.preventDefault();
        setIsPlaying(false);
        onStepChange(clampStepIndex(safeIdx + 1, total));
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        setIsPlaying(false);
        onStepChange(clampStepIndex(safeIdx - 1, total));
      } else if (e.code === 'Space' && total > 0) {
        e.preventDefault();
        if (safeIdx >= total - 1) onStepChange(0);
        setIsPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [safeIdx, total, onStepChange]);

  const toggleSound = () => {
    const next = !soundMuted;
    setSoundMuted(next);
    soundEngine.setMuted(next);
  };

  const toggleNarrate = () => {
    const next = !narrateSteps;
    setNarrateSteps(next);
    if (!next) {
      voiceEngine.stop();
    }
  };

  const handlePlayPause = () => {
    if (isPlaying) {
      setIsPlaying(false);
      if (voiceState === 'speaking') voiceEngine.pause();
    } else {
      if (safeIdx >= total - 1) onStepChange(0);
      if (voiceState === 'paused') voiceEngine.resume();
      setIsPlaying(true);
    }
  };

  if (!trace || events.length === 0) {
    return (
      <div className="flex min-h-[360px] flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center">
        <MayuraMascot
          state="welcome"
          message="Click Run & Animate and I’ll walk through every line with you step by step!"
          size="lg"
          reducedMotion={reducedMotion}
        />
        <h3 className="mt-4 text-base font-bold text-[var(--ink-primary)]">Ready to Animate Your Code</h3>
        <p className="mt-1 max-w-md text-sm text-[var(--ink-secondary)]">
          You control Play, Pause, Next, Previous, Replay, slow motion, playback speed, and Mayura's voice narration at any time.
        </p>
      </div>
    );
  }

  const conceptStyle = CONCEPT_COLORS[currentEvent.conceptTag] || CONCEPT_COLORS.variable;
  const totalDurationMs = getTotalDurationMs(events, speed);
  const elapsedDurationMs = getElapsedDurationMs(events, safeIdx + 1, speed);
  const currentStepSec = (getStepDelayMs(currentEvent, speed) / 1000).toFixed(1);
  const mayuraState = getMayuraStateForEvent(currentEvent, voiceState);
  const currentNarrative = getExplanationForLevel(currentEvent.explanation, level);

  return (
    <div className="space-y-4">
      {/* Honest Language Capability & Limitation Banner */}
      {trace.capabilityNote && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-[#2563EB]/10 px-2.5 py-0.5 font-semibold text-[#2563EB] dark:text-[#93C5FD]">
              {trace.capabilityNote}
            </span>
            {trace.limitations && (
              <span className="inline-flex items-center gap-1 text-[11px] text-[var(--ink-secondary)]">
                <Info className="h-3.5 w-3.5 shrink-0" />
                {trace.limitations}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Playback, Duration & Voice Controls Bar */}
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Primary Playback Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                voiceEngine.stop();
                onStepChange(0);
              }}
              title="Replay from beginning"
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:opacity-85"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Replay</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                onStepChange(clampStepIndex(safeIdx - 1, total));
              }}
              disabled={safeIdx === 0}
              title="Previous Step (Left Arrow)"
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:opacity-85 disabled:opacity-40"
            >
              <SkipBack className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Prev</span>
            </button>
            <button
              type="button"
              onClick={handlePlayPause}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 text-xs font-bold text-white shadow-xs hover:bg-[#1D4ED8]"
            >
              {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {isPlaying ? 'Pause' : safeIdx >= total - 1 ? 'Replay' : 'Play'}
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                onStepChange(clampStepIndex(safeIdx + 1, total));
              }}
              disabled={safeIdx >= total - 1}
              title="Next Step (Right Arrow)"
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:opacity-85 disabled:opacity-40"
            >
              <span className="hidden sm:inline">Next</span>
              <SkipForward className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Speed, Duration & Progressive Toggle */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-2.5 py-1 text-xs font-mono font-semibold text-[var(--ink-primary)]">
              <Clock className="h-3.5 w-3.5 text-[#2563EB]" />
              <span>
                {formatDurationSeconds(elapsedDurationMs)} / {formatDurationSeconds(totalDurationMs)}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setShowAdvancedControls((s) => !s)}
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-primary)] hover:border-[#2563EB]"
            >
              {showAdvancedControls ? 'Simple Controls' : 'Speed, Voice & Memory ▾'}
            </button>
          </div>
        </div>

        {showAdvancedControls && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2.5">
            <div className="flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-2 py-1">
              <Gauge className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
              {[0.15, 0.25, 0.5, 1, 1.5, 2, 3].map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setSpeed(spd)}
                  title={spd === 0.15 ? 'Slow motion' : `${spd}x speed`}
                  className={`rounded-lg px-1.5 py-0.5 text-[11px] font-bold transition-colors ${
                    speed === spd
                      ? 'bg-[#2563EB] text-white'
                      : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)]'
                  }`}
                >
                  {spd === 0.15 ? 'Slow' : `${spd}x`}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] text-[var(--ink-secondary)]">
                ({currentStepSec}s/step)
              </span>
              <button
                type="button"
                onClick={toggleSound}
                title={soundMuted ? 'Enable sound effects' : 'Mute sound effects'}
                className="inline-flex h-8 items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-2.5 text-xs font-medium text-[var(--ink-primary)]"
              >
                {soundMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5 text-[#2563EB]" />}
                <span>{soundMuted ? 'SFX Off' : 'SFX On'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Interactive Scrubber */}
        <div className="flex items-center gap-3">
          <span className="shrink-0 font-mono text-xs font-bold text-[var(--ink-primary)]">
            Step {safeIdx + 1} / {total}
          </span>
          <input
            type="range"
            min={0}
            max={Math.max(0, total - 1)}
            value={safeIdx}
            onChange={(e) => {
              setIsPlaying(false);
              onStepChange(Number(e.target.value));
            }}
            aria-label="Execution step timeline"
            className="h-2 flex-1 cursor-pointer accent-[#2563EB]"
          />
          <span className="shrink-0 rounded-lg bg-[#2563EB]/10 px-2.5 py-0.5 font-mono text-xs font-bold text-[#2563EB] dark:text-[#93C5FD]">
            Line {currentEvent.line}
          </span>
        </div>

        {/* Synchronized Voice Narrator Controls (shown when Advanced/Voice controls expanded) */}
        {showAdvancedControls && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleNarrate}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-semibold transition-colors ${
                narrateSteps
                  ? 'border-[#2563EB] bg-[#2563EB] text-white'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-muted)] text-[var(--ink-primary)]'
              }`}
            >
              <Mic className="h-3.5 w-3.5" />
              {narrateSteps ? 'Auto-Narrate: ON' : 'Auto-Narrate Steps'}
            </button>

            <button
              type="button"
              onClick={() =>
                voiceEngine.speak(currentNarrative, {
                  rate: voiceRate,
                  voiceURI: selectedVoiceURI || undefined,
                })
              }
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-muted)]"
            >
              <RefreshCw className="h-3 w-3" />
              Speak / Repeat Step
            </button>

            {voiceState !== 'idle' && (
              <button
                type="button"
                onClick={() => (voiceState === 'speaking' ? voiceEngine.pause() : voiceEngine.resume())}
                className="inline-flex items-center gap-1 rounded-xl border border-[#F59E0B] bg-[#FFFBEB] px-2.5 py-1.5 font-semibold text-[#92400E]"
              >
                {voiceState === 'speaking' ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                {voiceState === 'speaking' ? 'Pause Voice' : 'Resume Voice'}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1 text-[11px] text-[var(--ink-secondary)]">
              Voice Speed:
              <select
                value={voiceRate}
                onChange={(e) => setVoiceRate(Number(e.target.value))}
                className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-1.5 py-1 font-mono text-[11px] text-[var(--ink-primary)]"
              >
                <option value={0.8}>0.8x (Slow)</option>
                <option value={0.95}>0.95x (Clear)</option>
                <option value={1.0}>1.0x (Normal)</option>
                <option value={1.2}>1.2x (Brisk)</option>
                <option value={1.4}>1.4x (Fast)</option>
              </select>
            </label>

            {voices.length > 0 && (
              <select
                value={selectedVoiceURI}
                onChange={(e) => setSelectedVoiceURI(e.target.value)}
                aria-label="Narrator voice"
                className="max-w-[165px] truncate rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-2 py-1 text-[11px] text-[var(--ink-primary)]"
              >
                <option value="">Best Natural Voice</option>
                {voices.slice(0, 12).map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
        )}
      </div>

      {/* Active Step Narrative Banner + Expressive Cat Companion */}
      <motion.div
        key={currentEvent.stepIndex}
        initial={reducedMotion ? false : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col gap-3 rounded-2xl border p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between"
        style={{
          backgroundColor: conceptStyle.bg,
          borderColor: conceptStyle.border,
        }}
      >
        <div className="flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white"
              style={{ backgroundColor: conceptStyle.accent }}
            >
              {conceptStyle.label}
            </span>
            {currentEvent.codeLine && (
              <code className="rounded bg-white/90 px-2 py-0.5 font-mono text-xs font-semibold text-[#1C1917] border border-black/10">
                {currentEvent.codeLine}
              </code>
            )}
            {onOpenTutor && (
              <button
                type="button"
                onClick={() => onOpenTutor(`Explain line ${currentEvent.line}: "${currentEvent.codeLine}"`)}
                className="ml-auto rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-[#1C1917] shadow-2xs border border-[#E5DFD5] hover:bg-[#FAF8F5]"
              >
                Ask Tutor About Step →
              </button>
            )}
          </div>
          <p className="text-sm font-medium leading-relaxed text-[#1C1917]">{currentNarrative}</p>
        </div>

        <div className="shrink-0 self-end sm:self-center">
          <MayuraMascot state={mayuraState} size="sm" reducedMotion={reducedMotion} />
        </div>
      </motion.div>

      {/* View Switcher Tabs (Memory & Call Graph revealed progressively) */}
      {showAdvancedControls && (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1">
          {(
            [
              ['visual', 'Animated Stage'],
              ['memory', 'Stack & Heap Memory'],
              ['callgraph', 'Call Graph & Complexity'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === id
                  ? 'bg-[#2563EB] text-white'
                  : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-muted)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
          <span>
            Est. Time: <strong className="text-[var(--ink-primary)]">{trace.complexityEstimate.time}</strong>
          </span>
          <span>•</span>
          <span>
            Space: <strong className="text-[var(--ink-primary)]">{trace.complexityEstimate.space}</strong>
          </span>
        </div>
      </div>
      )}

      {/* Main Visual Stage Body */}
      {activeTab === 'visual' && (
        <div className="space-y-4">
          {currentEvent.errorDetail && (
            <ErrorStage error={currentEvent.errorDetail} reducedMotion={reducedMotion} />
          )}

          {currentEvent.sqlDetail && (
            <SqlTableStage detail={currentEvent.sqlDetail} reducedMotion={reducedMotion} />
          )}

          {currentEvent.webDetail && (
            <WebPreviewStage detail={currentEvent.webDetail} reducedMotion={reducedMotion} />
          )}

          {currentEvent.mathDetail && (
            <MathOperationStage detail={currentEvent.mathDetail} reducedMotion={reducedMotion} />
          )}

          {currentEvent.conditionDetail && (
            <ConditionBranchStage detail={currentEvent.conditionDetail} reducedMotion={reducedMotion} />
          )}

          {currentEvent.loopDetail && (
            <LoopTrackStage
              detail={currentEvent.loopDetail}
              isExit={currentEvent.eventType === 'loop_exit'}
              reducedMotion={reducedMotion}
            />
          )}

          {currentEvent.linkedLists && currentEvent.linkedLists.length > 0 && (
            <LinkedListStage linkedLists={currentEvent.linkedLists} reducedMotion={reducedMotion} />
          )}

          <ArraySortingStage event={currentEvent} reducedMotion={reducedMotion} />

          <VariableStage event={currentEvent} prevEvent={prevEvent} reducedMotion={reducedMotion} />

          {currentEvent.stack.length > 1 && (
            <FunctionStackStage stack={currentEvent.stack} reducedMotion={reducedMotion} />
          )}
        </div>
      )}

      {activeTab === 'memory' && (
        <div className="space-y-4">
          <MemoryMapStage stack={currentEvent.stack} heap={currentEvent.heap} reducedMotion={reducedMotion} />
          <FunctionStackStage stack={currentEvent.stack} reducedMotion={reducedMotion} />
        </div>
      )}

      {activeTab === 'callgraph' && (
        <div className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <h4 className="text-sm font-bold text-[var(--ink-primary)]">Function Call Flow &amp; Complexity</h4>
          <p className="text-xs text-[var(--ink-secondary)]">{trace.complexityEstimate.rationale}</p>
          <div className="flex flex-wrap gap-2">
            {trace.callGraph.nodes.map((n) => (
              <div
                key={n.id}
                className="rounded-xl border border-[#FDBA74] bg-[#FFF7ED] px-3 py-2 text-xs text-[#9A3412]"
              >
                <span className="font-mono font-bold">{n.label}()</span>
                <span className="ml-2 text-[#78716C]">
                  calls: {n.calls}, max depth: {n.maxDepth}
                </span>
              </div>
            ))}
          </div>
          {trace.callGraph.edges.length > 0 && (
            <div className="space-y-1">
              <div className="text-xs font-semibold text-[var(--ink-secondary)]">Call Edges:</div>
              {trace.callGraph.edges.map((e, i) => (
                <div key={i} className="font-mono text-xs text-[var(--ink-primary)]">
                  {e.from}() → {e.to}() ({e.count}x)
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Program Console Output */}
      <div className="rounded-xl border border-[var(--border-hairline)] bg-[#141418] p-3.5 text-[#FAF8F5]">
        <div className="mb-1.5 flex items-center gap-2 text-xs font-semibold text-[#A8A29E]">
          <Terminal className="h-3.5 w-3.5" />
          Program Output (stdout)
        </div>
        {currentEvent.stdout.length > 0 ? (
          <pre className="font-mono text-xs leading-relaxed text-[#E7E5E4]">
            {currentEvent.stdout.join('\n')}
          </pre>
        ) : (
          <p className="font-mono text-xs italic text-[#78716C]">(no output printed up to this step)</p>
        )}
      </div>
    </div>
  );
};
