import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Terminal,
  Volume2,
  VolumeX,
  Gauge,
} from 'lucide-react';
import type { ExecutionTraceResponse, LearningLevel } from '@shared/types';
import { CONCEPT_COLORS, soundEngine, getStepDelayMs, clampStepIndex } from '@engine/index';
import { getExplanationForLevel } from '../../services/api';
import { VariableStage } from './VariableStage';
import { MathOperationStage } from './MathOperationStage';
import { ConditionBranchStage } from './ConditionBranchStage';
import { LoopTrackStage } from './LoopTrackStage';
import { LinkedListStage } from './LinkedListStage';
import { ArraySortingStage } from './ArraySortingStage';
import { FunctionStackStage } from './FunctionStackStage';
import { MemoryMapStage } from './MemoryMapStage';
import { ErrorStage } from './ErrorStage';

interface Props {
  trace: ExecutionTraceResponse | null;
  level: LearningLevel;
  currentStepIndex: number;
  onStepChange: (index: number) => void;
  reducedMotion?: boolean;
  onOpenTutor?: (question: string) => void;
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
  const [activeTab, setActiveTab] = useState<'visual' | 'memory' | 'callgraph'>('visual');

  const events = trace?.events || [];
  const total = events.length;
  const safeIdx = clampStepIndex(currentStepIndex, total);
  const currentEvent = events[safeIdx];
  const prevEvent = safeIdx > 0 ? events[safeIdx - 1] : undefined;

  // Play sound cue when step changes
  useEffect(() => {
    if (!currentEvent) return;
    soundEngine.play(currentEvent.animationMetadata?.soundCue);
  }, [safeIdx, currentEvent]);

  // Auto-playback timer
  useEffect(() => {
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
  }, [isPlaying, safeIdx, total, speed, currentEvent, onStepChange]);

  // Keyboard shortcuts: Left/Right arrows & Space
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || (e.target as HTMLElement)?.closest?.('.monaco-editor')) {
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

  if (!trace || events.length === 0) {
    return (
      <div className="flex min-h-[340px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#D6D3D1] bg-white p-8 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#2563EB]">
          <Play className="h-6 w-6" />
        </div>
        <h3 className="text-base font-bold text-[#1C1917]">Ready to Visualize Execution</h3>
        <p className="mt-1 max-w-md text-sm text-[#57534E]">
          Click <strong>Run &amp; Animate</strong> to watch every variable, loop, branch, function call, and pointer move in real time.
        </p>
      </div>
    );
  }

  const conceptStyle = CONCEPT_COLORS[currentEvent.conceptTag] || CONCEPT_COLORS.variable;

  return (
    <div className="space-y-4">
      {/* Playback & Timeline Controls Bar */}
      <div className="rounded-2xl border border-[#E5DFD5] bg-white p-3.5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                onStepChange(0);
              }}
              title="Replay from beginning"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E5DFD5] bg-[#FAF8F5] text-[#44403C] hover:bg-[#F3EFE9]"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                onStepChange(clampStepIndex(safeIdx - 1, total));
              }}
              disabled={safeIdx === 0}
              title="Step Backward (Left Arrow)"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E5DFD5] bg-[#FAF8F5] text-[#44403C] hover:bg-[#F3EFE9] disabled:opacity-40"
            >
              <SkipBack className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (safeIdx >= total - 1) onStepChange(0);
                setIsPlaying((p) => !p);
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1C1917] px-4 text-xs font-semibold text-white hover:bg-[#292524]"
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
              title="Step Forward (Right Arrow)"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E5DFD5] bg-[#FAF8F5] text-[#44403C] hover:bg-[#F3EFE9] disabled:opacity-40"
            >
              <SkipForward className="h-4 w-4" />
            </button>
          </div>

          {/* Speed & Sound */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-lg border border-[#E5DFD5] bg-[#FAF8F5] px-2.5 py-1">
              <Gauge className="h-3.5 w-3.5 text-[#57534E]" />
              <span className="text-xs font-medium text-[#57534E]">Speed</span>
              {[0.25, 0.5, 1, 2, 3].map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setSpeed(spd)}
                  className={`rounded px-1.5 py-0.5 text-[11px] font-semibold transition-colors ${
                    speed === spd ? 'bg-[#1C1917] text-white' : 'text-[#57534E] hover:bg-[#E7E5E4]'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={toggleSound}
              title={soundMuted ? 'Enable subtle sound cues' : 'Mute sound cues'}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E5DFD5] bg-[#FAF8F5] px-2.5 text-xs font-medium text-[#44403C] hover:bg-[#F3EFE9]"
            >
              {soundMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5 text-[#2563EB]" />}
              {soundMuted ? 'Muted' : 'Sound On'}
            </button>
          </div>
        </div>

        {/* Interactive Scrubber */}
        <div className="mt-3 flex items-center gap-3">
          <span className="font-mono text-xs font-semibold text-[#57534E]">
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
          <span className="rounded bg-[#F3EFE9] px-2 py-0.5 font-mono text-xs text-[#44403C]">
            Line {currentEvent.line}
          </span>
        </div>
      </div>

      {/* Active Step Narrative Banner */}
      <motion.div
        key={currentEvent.stepIndex}
        initial={reducedMotion ? false : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-2xl border p-4 shadow-xs"
        style={{
          backgroundColor: conceptStyle.bg,
          borderColor: conceptStyle.border,
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white"
              style={{ backgroundColor: conceptStyle.accent }}
            >
              {conceptStyle.label}
            </span>
            {currentEvent.codeLine && (
              <code className="rounded bg-white/80 px-2 py-0.5 font-mono text-xs font-semibold text-[#1C1917] border border-black/5">
                {currentEvent.codeLine}
              </code>
            )}
          </div>
          {onOpenTutor && (
            <button
              type="button"
              onClick={() => onOpenTutor(`Explain line ${currentEvent.line}: "${currentEvent.codeLine}"`)}
              className="rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-[#1C1917] shadow-2xs border border-[#E5DFD5] hover:bg-[#FAF8F5]"
            >
              Ask Tutor About This Step →
            </button>
          )}
        </div>
        <p className="mt-2 text-sm font-medium leading-relaxed text-[#1C1917]">
          {getExplanationForLevel(currentEvent.explanation, level)}
        </p>
      </motion.div>

      {/* View Switcher Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-[#E5DFD5] bg-white p-1">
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
                activeTab === id ? 'bg-[#1C1917] text-white' : 'text-[#57534E] hover:bg-[#FAF8F5]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs text-[#57534E]">
          <span>Est. Time: <strong className="text-[#1C1917]">{trace.complexityEstimate.time}</strong></span>
          <span>•</span>
          <span>Space: <strong className="text-[#1C1917]">{trace.complexityEstimate.space}</strong></span>
        </div>
      </div>

      {/* Main Visual Stage Body */}
      {activeTab === 'visual' && (
        <div className="space-y-4">
          {currentEvent.errorDetail && (
            <ErrorStage error={currentEvent.errorDetail} reducedMotion={reducedMotion} />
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
        <div className="space-y-3 rounded-2xl border border-[#E5DFD5] bg-white p-4">
          <h4 className="text-sm font-bold text-[#1C1917]">Function Call Flow &amp; Complexity</h4>
          <p className="text-xs text-[#57534E]">{trace.complexityEstimate.rationale}</p>
          <div className="flex flex-wrap gap-2">
            {trace.callGraph.nodes.map((n) => (
              <div key={n.id} className="rounded-xl border border-[#FDBA74] bg-[#FFF7ED] px-3 py-2 text-xs">
                <span className="font-mono font-bold text-[#9A3412]">{n.label}()</span>
                <span className="ml-2 text-[#78716C]">calls: {n.calls}, max depth: {n.maxDepth}</span>
              </div>
            ))}
          </div>
          {trace.callGraph.edges.length > 0 && (
            <div className="space-y-1">
              <div className="text-xs font-semibold text-[#57534E]">Call Edges:</div>
              {trace.callGraph.edges.map((e, i) => (
                <div key={i} className="font-mono text-xs text-[#1C1917]">
                  {e.from}() → {e.to}() ({e.count}x)
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Program Console Output */}
      <div className="rounded-xl border border-[#E5DFD5] bg-[#1C1917] p-3 text-[#FAF8F5]">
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
