import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Circle,
  Code2,
  Play,
} from 'lucide-react';
import { CodingLaunchDock } from './scene3d/CodingLaunchDock';
import { FeatureOpeningScene } from './scene3d/FeatureOpeningScene';
import { RoadmapToStudioSequence } from './scene3d/RoadmapToStudioSequence';
import { apiClient, type RoadmapItem } from '../services/api';

interface Props {
  reducedMotion: boolean;
  onOpenInPlayground: (code: string, language: string) => void;
  onRefreshNotifications?: () => void;
}

const ROADMAP_CURSOR_KEY = 'gc_roadmap_cursor_v1';

interface SavedCursor {
  roadmapId: string;
  stageId: string;
  topicIdx?: number;
}

function readSavedCursor(): SavedCursor | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(ROADMAP_CURSOR_KEY);
    return raw ? (JSON.parse(raw) as SavedCursor) : null;
  } catch {
    return null;
  }
}

function writeSavedCursor(cursor: SavedCursor): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(ROADMAP_CURSOR_KEY, JSON.stringify(cursor));
  } catch {
    // ignore storage limits
  }
}

export const RoadmapsView: React.FC<Props> = ({
  reducedMotion,
  onOpenInPlayground,
  onRefreshNotifications,
}) => {
  const initialCursor = useMemo(() => readSavedCursor(), []);
  const [roadmaps, setRoadmaps] = useState<RoadmapItem[]>([]);
  const [selectedId, setSelectedId] = useState<string>(initialCursor?.roadmapId || 'python');
  const [activeLessonId, setActiveLessonId] = useState<string | null>(initialCursor?.stageId || null);
  const [selectedTopicIdx, setSelectedTopicIdx] = useState<number>(initialCursor?.topicIdx ?? 0);
  const [surfaceMode, setSurfaceMode] = useState<'path' | 'lesson'>('path');
  const [choice, setChoice] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ correct: boolean; text: string } | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [showAllTracks, setShowAllTracks] = useState<boolean>(false);
  const [openingDone, setOpeningDone] = useState<boolean>(() => Boolean(reducedMotion));
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [studioLaunchPayload, setStudioLaunchPayload] = useState<{
    roadmapTitle: string;
    stageNumber: number;
    stageTitle: string;
    code: string;
    language: string;
  } | null>(null);

  // Preserve path scroll offset when entering a topic lesson and returning
  const savedScrollYRef = useRef<number>(0);

  const loadRoadmaps = async (preferredId?: string) => {
    try {
      const res = await apiClient.getRoadmaps();
      setRoadmaps(res.roadmaps);
      const targetId = preferredId || selectedId;
      const active = res.roadmaps.find((r) => r.id === targetId) || res.roadmaps[0];
      if (active) {
        setSelectedId(active.id);
        setActiveLessonId((prev) => {
          if (prev && active.lessons.some((l) => l.id === prev)) return prev;
          if (active.lastLessonId && active.lessons.some((l) => l.id === active.lastLessonId)) {
            return active.lastLessonId;
          }
          return active.lessons[0]?.id || null;
        });
      }
    } catch {
      // ignore offline
    }
  };

  useEffect(() => {
    void loadRoadmaps(initialCursor?.roadmapId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentRoadmap = roadmaps.find((r) => r.id === selectedId) || roadmaps[0] || null;
  const currentLesson =
    currentRoadmap?.lessons.find((l) => l.id === activeLessonId) ||
    currentRoadmap?.lessons[0] ||
    null;

  useEffect(() => {
    if (currentRoadmap && currentLesson) {
      writeSavedCursor({
        roadmapId: currentRoadmap.id,
        stageId: currentLesson.id,
        topicIdx: selectedTopicIdx,
      });
    }
  }, [currentRoadmap, currentLesson, selectedTopicIdx]);

  const categories = ['All', ...Array.from(new Set(roadmaps.map((r) => r.category)))];
  const visibleRoadmaps =
    categoryFilter === 'All' ? roadmaps : roadmaps.filter((r) => r.category === categoryFilter);

  const selectRoadmap = (rm: RoadmapItem) => {
    setSelectedId(rm.id);
    const nextStageId = rm.lastLessonId || rm.lessons[0]?.id || null;
    setActiveLessonId(nextStageId);
    setSelectedTopicIdx(0);
    setSurfaceMode('path');
    setChoice(null);
    setFeedback(null);
    setStatusNote(null);
  };

  const selectStage = (lessonId: string) => {
    setActiveLessonId(lessonId);
    setSelectedTopicIdx(0);
    setChoice(null);
    setFeedback(null);
    setStatusNote(null);
  };

  const openStageLesson = (topicIndex = 0) => {
    if (typeof window !== 'undefined') {
      savedScrollYRef.current = window.scrollY;
    }
    setSelectedTopicIdx(topicIndex);
    setSurfaceMode('lesson');
    setChoice(null);
    setFeedback(null);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
    }
  };

  const returnToPathStage = () => {
    setSurfaceMode('path');
    if (typeof window !== 'undefined') {
      const y = savedScrollYRef.current;
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: y, behavior: 'auto' });
      });
    }
  };

  const handleCompleteAndGrade = async (withExerciseChoice?: number) => {
    if (!currentRoadmap || !currentLesson) return;
    try {
      const res = await apiClient.updateRoadmapProgress(currentRoadmap.id, {
        lessonId: currentLesson.id,
        completed: true,
        exerciseChoice: withExerciseChoice,
      });
      if (withExerciseChoice !== undefined && res.explanation) {
        setFeedback({ correct: Boolean(res.exerciseCorrect), text: res.explanation });
      }
      if (res.newlyUnlocked.length > 0) {
        setStatusNote(`Unlocked achievement: ${res.newlyUnlocked.join(', ')}.`);
      } else {
        setStatusNote(`Progress saved (${res.progressPercent}% of ${currentRoadmap.title}).`);
      }
      onRefreshNotifications?.();
      await loadRoadmaps(currentRoadmap.id);
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : 'Could not save progress.');
    }
  };

  const currentIdx =
    currentRoadmap && currentLesson
      ? Math.max(
          0,
          currentRoadmap.lessons.findIndex((l) => l.id === currentLesson.id)
        )
      : 0;
  const totalStages = currentRoadmap?.lessons.length || 0;
  const nextLesson =
    currentRoadmap && currentIdx + 1 < currentRoadmap.lessons.length
      ? currentRoadmap.lessons[currentIdx + 1]
      : null;

  // Stage progress percentage across connecting line based on selected stage
  const markerRatio = totalStages > 1 ? currentIdx / (totalStages - 1) : 0;

  // Real progress index from completedLessonIds (first uncompleted stage = real current frontier)
  const completedCount = currentRoadmap?.completedLessonIds.length ?? 0;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {!openingDone && (
        <FeatureOpeningScene
          scope="roadmaps"
          reducedMotion={reducedMotion}
          onComplete={() => setOpeningDone(true)}
        />
      )}
      {/* 1. COMPACT TRACK SWITCHER BAR (Keeps interactive path immediately above the fold) */}
      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 shadow-2xs space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#DC415F]">
              TRACKS ({roadmaps.length || 13})
            </span>
            <div className="flex flex-wrap gap-1">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setCategoryFilter(cat);
                    setShowAllTracks(true);
                  }}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    categoryFilter === cat
                      ? 'bg-[#1D1D20] text-white dark:bg-[#DC415F]'
                      : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3">
            {currentRoadmap && (
              <span className="font-mono text-[11px] font-semibold text-[var(--ink-secondary)]">
                Recorded: <strong className="text-[var(--ink-primary)]">{completedCount}/{totalStages}</strong> ({currentRoadmap.progressPercent}%) · {currentRoadmap.estimatedHours}h
              </span>
            )}
            <button
              type="button"
              onClick={() => setShowAllTracks((v) => !v)}
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-primary)] hover:border-[#DC415F]"
            >
              {showAllTracks ? 'Collapse Track Grid' : 'All 13 Tracks'}
            </button>
          </div>
        </div>

        {/* Compact wrapped track pill strip (zero edge clipping) */}
        <div
          className={
            showAllTracks
              ? 'grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2 lg:grid-cols-4'
              : 'flex flex-wrap items-center gap-1.5 pt-0.5'
          }
        >
          {visibleRoadmaps.map((rm) => {
            const active = rm.id === currentRoadmap?.id;
            return (
              <button
                key={rm.id}
                type="button"
                data-testid={`roadmap-card-${rm.id}`}
                onClick={() => {
                  selectRoadmap(rm);
                  setShowAllTracks(false);
                }}
                className={`${
                  showAllTracks ? 'rounded-2xl p-3 text-left' : 'shrink-0 rounded-xl px-3 py-1.5 text-left'
                } border ${
                  active
                    ? 'border-[#DC415F] bg-[#DC415F]/[0.08] text-[#B82E49] dark:text-[#F5B0BE]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-primary)] hover:border-[#DC415F]/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-xs font-bold whitespace-nowrap">
                    {rm.title}
                  </span>
                  <span className={`font-mono text-[10px] font-bold ${active ? 'text-[#DC415F]' : 'text-[var(--ink-secondary)]'}`}>
                    {rm.progressPercent}%
                  </span>
                </div>
                {showAllTracks && (
                  <div className="mt-1 font-mono text-[10px] text-[var(--ink-secondary)]">
                    {rm.lessonCount} stages · {rm.estimatedHours}h
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. INTERACTIVE PATH OPENING OR CARRIED STAGE LESSON */}
      {currentRoadmap && currentLesson && surfaceMode === 'path' && (
        <section
          key={currentRoadmap.id}
          data-testid="roadmap-path-surface"
          className="overflow-hidden rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xs"
        >
          {/* Roadmap Title & Beginning Revealed Immediately */}
          <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/70 px-5 py-5 sm:px-7">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-2xl space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                  <span className="font-bold uppercase tracking-wider text-[#DC415F]">
                    {currentRoadmap.category}
                  </span>
                  <span className="text-[var(--ink-secondary)]">·</span>
                  <span className="text-[var(--ink-secondary)]">
                    Level: {currentRoadmap.level}
                  </span>
                  <span className="text-[var(--ink-secondary)]">·</span>
                  <span className="text-[var(--ink-secondary)]">
                    Stage {String(currentIdx + 1).padStart(2, '0')} of {String(totalStages).padStart(2, '0')} selected
                  </span>
                </div>
                <h2 className="font-display text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
                  {currentRoadmap.title} Path
                </h2>
                <p className="text-xs leading-relaxed text-[var(--ink-secondary)] sm:text-sm">
                  {currentRoadmap.description}
                </p>
              </div>

              {currentRoadmap.lastLessonId && currentRoadmap.lastLessonId !== currentLesson.id && (
                <button
                  type="button"
                  onClick={() => selectStage(currentRoadmap.lastLessonId!)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#DC415F]/35 bg-[#DC415F]/8 px-3.5 py-2 text-xs font-semibold text-[#B82E49] hover:bg-[#DC415F] hover:text-white transition-colors"
                >
                  Jump to Last Active Stage
                </button>
              )}
            </div>
          </div>

          {/* DESKTOP HORIZONTAL CONNECTED PATH (md and above) */}
          <div className="hidden md:block px-7 pt-8 pb-6 border-b border-[var(--border-hairline)]">
            <div className="relative">
              {/* Architectural Path Line anchored from center of Stage 01 to center of Final Stage */}
              {totalStages > 1 && (
                <div
                  className="pointer-events-none absolute top-[21px] h-[3px]"
                  style={{
                    left: `${50 / totalStages}%`,
                    right: `${50 / totalStages}%`,
                  }}
                  aria-hidden="true"
                >
                  {/* Neutral calm track drawn in reading order */}
                  <motion.div
                    style={{ transformOrigin: 'left center' }}
                    initial={reducedMotion ? false : { scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                    className="h-[2.5px] w-full rounded-full bg-[#D8D5CE]"
                  />
                  {/* Raspberry progress / active cursor reach line */}
                  <motion.div
                    style={{ transformOrigin: 'left center' }}
                    initial={false}
                    animate={{ scaleX: markerRatio }}
                    transition={{ duration: reducedMotion ? 0 : 0.32, ease: [0.22, 1, 0.36, 1] }}
                    className="-mt-[2.5px] h-[2.75px] w-full rounded-full bg-[#DC415F]"
                  />
                </div>
              )}

              <div
                className="relative grid gap-4"
                style={{ gridTemplateColumns: `repeat(${Math.max(1, totalStages)}, minmax(0, 1fr))` }}
              >
                {currentRoadmap.lessons.map((stage, idx) => {
                  const isCompleted = currentRoadmap.completedLessonIds.includes(stage.id);
                  const isSelected = stage.id === currentLesson.id;
                  const stageState = isCompleted ? 'completed' : isSelected ? 'current' : 'upcoming';

                  return (
                    <motion.button
                      key={stage.id}
                      type="button"
                      data-testid={`roadmap-stage-node-${idx}`}
                      onClick={() => selectStage(stage.id)}
                      initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.28, delay: idx === 0 ? 0 : 0.14 + idx * 0.08 }}
                      className="group relative flex flex-col items-center text-center focus:outline-none"
                    >
                      {/* Node circle */}
                      <div className="relative flex h-11 w-11 items-center justify-center">
                        {isSelected && (
                          <motion.span
                            layoutId="roadmap-active-marker-desktop"
                            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                            className="absolute -inset-1.5 rounded-full border-2 border-[#DC415F]/35 bg-[#DC415F]/10"
                          />
                        )}
                        <span
                          className={`relative z-10 flex h-9 w-9 items-center justify-center rounded-full border-2 font-mono text-xs font-bold transition-colors ${
                            isSelected
                              ? 'border-[#DC415F] bg-[#DC415F] text-white shadow-xs'
                              : isCompleted
                              ? 'border-[#15803D] bg-[#F0FDF4] text-[#15803D]'
                              : 'border-[#D5D1C8] bg-[var(--bg-surface)] text-[var(--ink-secondary)] group-hover:border-[#DC415F]/60'
                          }`}
                        >
                          {isCompleted && !isSelected ? (
                            <Check className="h-4 w-4" />
                          ) : (
                            String(idx + 1).padStart(2, '0')
                          )}
                        </span>
                      </div>

                      <div className="mt-3 max-w-[230px] space-y-1 px-1">
                        <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
                          {stageState === 'completed'
                            ? 'Completed'
                            : stageState === 'current'
                            ? 'Selected Stage'
                            : 'Upcoming'}
                        </div>
                        <div
                          className={`font-display text-sm font-bold leading-snug ${
                            isSelected ? 'text-[#B82E49] dark:text-[#F5B0BE]' : 'text-[var(--ink-primary)]'
                          }`}
                        >
                          {stage.title}
                        </div>
                        <p className="line-clamp-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
                          {stage.summary}
                        </p>
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* MOBILE VERTICAL CONNECTED PATH (below md) — dedicated left gutter for clean separation */}
          <div className="md:hidden px-4 py-5 border-b border-[var(--border-hairline)]">
            <div className="relative space-y-3">
              {/* Vertical rail in its own 28px gutter */}
              <motion.div
                aria-hidden="true"
                initial={reducedMotion ? false : { scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                style={{ transformOrigin: 'top center' }}
                className="absolute bottom-6 left-[13px] top-6 w-[2px] bg-[#D8D5CE]"
              />
              {currentRoadmap.lessons.map((stage, idx) => {
                const isCompleted = currentRoadmap.completedLessonIds.includes(stage.id);
                const isSelected = stage.id === currentLesson.id;

                return (
                  <div key={stage.id} className="relative grid grid-cols-[28px_1fr] items-start gap-3">
                    <div className="flex justify-center pt-3.5">
                      <span
                        className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 font-mono text-[11px] font-bold ${
                          isSelected
                            ? 'border-[#DC415F] bg-[#DC415F] text-white'
                            : isCompleted
                            ? 'border-[#15803D] bg-[#F0FDF4] text-[#15803D]'
                            : 'border-[#D5D1C8] bg-[var(--bg-surface)] text-[var(--ink-secondary)]'
                        }`}
                      >
                        {isCompleted && !isSelected ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                      </span>
                    </div>

                    <button
                      type="button"
                      data-testid={`roadmap-stage-mobile-node-${idx}`}
                      onClick={() => selectStage(stage.id)}
                      className={`w-full rounded-2xl border p-3.5 text-left transition-colors ${
                        isSelected
                          ? 'border-[#DC415F] bg-[#DC415F]/[0.06]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#DC415F]">
                          Stage {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="font-mono text-[10px] text-[var(--ink-secondary)]">
                          {isCompleted ? 'Completed' : isSelected ? 'Active' : 'Upcoming'}
                        </span>
                      </div>
                      <div className="mt-0.5 font-display text-sm font-bold text-[var(--ink-primary)]">
                        {stage.title}
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">{stage.summary}</p>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. CONNECTED DETAIL PANEL FOR SELECTED STAGE */}
          <motion.div
            key={currentLesson.id}
            initial={reducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            data-testid="roadmap-stage-detail-panel"
            className="grid grid-cols-1 gap-6 p-5 sm:p-7 lg:grid-cols-12"
          >
            <div className="space-y-4 lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DC415F]/30 bg-[#DC415F]/8 px-3 py-1 font-mono text-[11px] font-bold text-[#B82E49] dark:text-[#F5B0BE]">
                  STAGE {String(currentIdx + 1).padStart(2, '0')} · {currentRoadmap.title.toUpperCase()}
                </span>
                {currentRoadmap.completedLessonIds.includes(currentLesson.id) && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#F0FDF4] px-2.5 py-0.5 text-[11px] font-semibold text-[#15803D]">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Completed
                  </span>
                )}
              </div>

              <div>
                <h3 className="font-display text-xl font-bold text-[var(--ink-primary)] sm:text-2xl">
                  {currentLesson.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
                  {currentLesson.explanation}
                </p>
              </div>

              {/* Stage Topics (Selectable topic items leading directly into Lesson View) */}
              <div className="space-y-2 pt-1">
                <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--ink-secondary)]">
                  Topics in Stage {String(currentIdx + 1).padStart(2, '0')}
                </div>
                <div className="space-y-1.5">
                  {currentLesson.keyTakeaways.map((topic, tIdx) => {
                    const topicSelected = selectedTopicIdx === tIdx;
                    return (
                      <button
                        key={tIdx}
                        type="button"
                        data-testid={`roadmap-topic-item-${tIdx}`}
                        onClick={() => openStageLesson(tIdx)}
                        className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left text-xs transition-colors ${
                          topicSelected
                            ? 'border-[#DC415F]/60 bg-[#DC415F]/[0.05] text-[var(--ink-primary)]'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-primary)] hover:border-[#DC415F]/40'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <span className="mt-0.5 font-mono text-[10px] font-bold text-[#DC415F]">
                            {String(currentIdx + 1)}.{tIdx + 1}
                          </span>
                          <span className="font-medium leading-snug">{topic}</span>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[10px] font-bold text-[#DC415F]">
                          Open <ArrowRight className="h-3 w-3" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Preview & Next Action Card */}
            <div className="flex flex-col justify-between space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-5 lg:col-span-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between font-mono text-[11px] text-[var(--ink-secondary)]">
                  <span>SYNTAX &amp; PRACTICE PREVIEW</span>
                  <span className="uppercase font-bold text-[#1D1D20] dark:text-[#F5F3F0]">
                    {currentLesson.language}
                  </span>
                </div>

                <pre className="max-h-44 overflow-auto rounded-xl border border-[#27272A] bg-[#18181B] p-3.5 font-mono text-xs leading-relaxed text-[#F4F4F5]">
                  {currentLesson.code}
                </pre>

                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 text-xs">
                  <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
                    Practice Task
                  </div>
                  <p className="mt-1 text-[var(--ink-primary)]">{currentLesson.codingTask}</p>
                </div>
              </div>

              <div className="pt-1 space-y-2">
                <button
                  type="button"
                  data-testid="open-stage-lesson-btn"
                  onClick={() => openStageLesson(selectedTopicIdx)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#DC415F]/40 bg-[#DC415F]/10 px-4 py-2 text-xs font-bold text-[#B82E49] hover:bg-[#DC415F] hover:text-white transition-colors"
                >
                  <BookOpen className="h-4 w-4" />
                  Open Full Stage Lesson &amp; Checkpoint
                </button>
                <CodingLaunchDock
                  badgeText={`STAGE ${String(currentIdx + 1).padStart(2, '0')} · ${currentLesson.language.toUpperCase()}`}
                  label="Enter Studio & Start Coding"
                  sublabel={`Carry "${currentLesson.title}" into the Studio workspace`}
                  testId="roadmap-enter-studio-btn"
                  onLaunch={() => {
                    if (reducedMotion) {
                      onOpenInPlayground(currentLesson.code, currentLesson.language);
                      return;
                    }
                    setStudioLaunchPayload({
                      roadmapTitle: currentRoadmap.title,
                      stageNumber: currentIdx + 1,
                      stageTitle: currentLesson.title,
                      code: currentLesson.code,
                      language: currentLesson.language,
                    });
                  }}
                />
              </div>
            </div>
          </motion.div>
        </section>
      )}

      {/* 3. CARRIED TOPIC & STAGE LESSON VIEW (Return preserves exact roadmap + stage) */}
      {currentRoadmap && currentLesson && surfaceMode === 'lesson' && (
        <motion.article
          key={`lesson-${currentLesson.id}`}
          initial={reducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          data-testid="roadmap-lesson-surface"
          className="overflow-hidden rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xs"
        >
          {/* Carried Path Context Header with Stage-Preserving Back Return */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-5 py-3.5 sm:px-7">
            <button
              type="button"
              data-testid="back-to-roadmap-stage-btn"
              onClick={returnToPathStage}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DC415F]/35 bg-[#DC415F]/10 px-3.5 py-1.5 text-xs font-bold text-[#B82E49] hover:bg-[#DC415F] hover:text-white transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to {currentRoadmap.title} · Stage {String(currentIdx + 1).padStart(2, '0')}
            </button>

            <div className="flex items-center gap-2 font-mono text-[11px] text-[var(--ink-secondary)]">
              <span className="h-2 w-2 rounded-full bg-[#DC415F]" />
              <span>
                {currentRoadmap.title.toUpperCase()} / STAGE {String(currentIdx + 1).padStart(2, '0')} OF{' '}
                {String(totalStages).padStart(2, '0')}
              </span>
            </div>
          </div>

          <div className="space-y-6 p-5 sm:p-7">
            {/* Shared Title & Active Focus Topic Marker */}
            <div className="space-y-2 border-b border-[var(--border-hairline)] pb-5">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#DC415F]/25 bg-[#DC415F]/8 px-3 py-1 font-mono text-[10px] font-bold text-[#B82E49] dark:text-[#F5B0BE]">
                TOPIC {currentIdx + 1}.{selectedTopicIdx + 1} · {currentLesson.keyTakeaways[selectedTopicIdx] || currentLesson.title}
              </div>
              <h2 className="font-display text-2xl font-bold text-[var(--ink-primary)] sm:text-3xl">
                {currentLesson.title}
              </h2>
              <p className="max-w-3xl text-sm leading-relaxed text-[var(--ink-secondary)]">
                {currentLesson.explanation}
              </p>
            </div>

            {/* Takeaways checklist */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {currentLesson.keyTakeaways.map((kt, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedTopicIdx(idx)}
                  className={`flex items-start gap-2.5 rounded-2xl border p-3.5 text-left text-xs transition-colors ${
                    selectedTopicIdx === idx
                      ? 'border-[#DC415F] bg-[#DC415F]/[0.05]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)]'
                  }`}
                >
                  <Circle
                    className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                      selectedTopicIdx === idx ? 'fill-[#DC415F] text-[#DC415F]' : 'text-[var(--ink-secondary)]'
                    }`}
                  />
                  <span className="text-[var(--ink-primary)] leading-relaxed">{kt}</span>
                </button>
              ))}
            </div>

            {/* Code Example + Open in Playground */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ink-primary)]">
                  <Code2 className="h-3.5 w-3.5 text-[#DC415F]" /> Stage Example ({currentLesson.language})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (reducedMotion) {
                      onOpenInPlayground(currentLesson.code, currentLesson.language);
                      return;
                    }
                    setStudioLaunchPayload({
                      roadmapTitle: currentRoadmap.title,
                      stageNumber: currentIdx + 1,
                      stageTitle: currentLesson.title,
                      code: currentLesson.code,
                      language: currentLesson.language,
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D1D20] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#DC415F] transition-colors"
                >
                  <Play className="h-3 w-3" /> Enter Studio &amp; Run Code
                </button>
              </div>
              <pre className="overflow-x-auto rounded-2xl border border-[#27272A] bg-[#18181B] p-4 font-mono text-xs leading-relaxed text-[#F4F4F5]">
                {currentLesson.code}
              </pre>
            </div>

            {/* Practice Prompt */}
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 text-xs">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#DC415F]">
                Hands-On Practice Task
              </span>
              <p className="mt-1 text-sm font-medium text-[var(--ink-primary)]">
                {currentLesson.codingTask}
              </p>
            </div>

            {/* Checkpoint Exercise */}
            <div className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 sm:p-5">
              <div className="text-xs font-bold text-[var(--ink-primary)]">
                Checkpoint Question: {currentLesson.exercise.question}
              </div>
              <div className="space-y-2">
                {currentLesson.exercise.options.map((opt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setChoice(idx);
                      void handleCompleteAndGrade(idx);
                    }}
                    className={`w-full rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition-colors ${
                      choice === idx
                        ? 'border-[#DC415F] bg-[#DC415F]/10 text-[var(--ink-primary)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:border-[#DC415F]'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>

              {feedback && (
                <div
                  className={`rounded-xl p-3 text-xs font-medium ${
                    feedback.correct
                      ? 'border border-[#86EFAC] bg-[#F0FDF4] text-[#14532D]'
                      : 'border border-[#FCA5A5] bg-[#FEF2F2] text-[#7F1D1D]'
                  }`}
                >
                  {feedback.correct ? 'Correct: ' : 'Review: '}
                  {feedback.text}
                </div>
              )}
            </div>

            {statusNote && (
              <div className="rounded-xl border border-[#DC415F]/25 bg-[#DC415F]/8 px-4 py-2.5 text-xs font-semibold text-[#B82E49] dark:text-[#F5B0BE]">
                {statusNote}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-4">
              <button
                type="button"
                onClick={() => void handleCompleteAndGrade()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC415F] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#B82E49]"
              >
                <CheckCircle2 className="h-4 w-4" />
                Mark Stage Completed
              </button>

              {nextLesson && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveLessonId(nextLesson.id);
                    setSelectedTopicIdx(0);
                    setChoice(null);
                    setFeedback(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-4 py-2.5 text-xs font-bold text-[var(--ink-primary)] hover:border-[#DC415F]"
                >
                  Next Stage: {nextLesson.title} <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </motion.article>
      )}

      {studioLaunchPayload && (
        <RoadmapToStudioSequence
          roadmapTitle={studioLaunchPayload.roadmapTitle}
          stageNumber={studioLaunchPayload.stageNumber}
          stageTitle={studioLaunchPayload.stageTitle}
          lessonCode={studioLaunchPayload.code}
          destinationLabel="Coding Studio Workbench"
          reducedMotion={reducedMotion}
          onComplete={() => {
            const payload = studioLaunchPayload;
            setStudioLaunchPayload(null);
            onOpenInPlayground(payload.code, payload.language);
          }}
        />
      )}
    </div>
  );
};
