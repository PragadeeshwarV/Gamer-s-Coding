import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, BookOpen, CheckCircle2, Code2, Play, Sparkles } from 'lucide-react';
import { apiClient, type RoadmapItem } from '../services/api';
import { MayuraMascot } from './MayuraMascot';

interface Props {
  reducedMotion: boolean;
  onOpenInPlayground: (code: string, language: string) => void;
  onRefreshNotifications?: () => void;
}

export const RoadmapsView: React.FC<Props> = ({
  reducedMotion,
  onOpenInPlayground,
  onRefreshNotifications,
}) => {
  const [roadmaps, setRoadmaps] = useState<RoadmapItem[]>([]);
  const [selectedId, setSelectedId] = useState<string>('python');
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [choice, setChoice] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ correct: boolean; text: string } | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const loadRoadmaps = async () => {
    try {
      const res = await apiClient.getRoadmaps();
      setRoadmaps(res.roadmaps);
      const active = res.roadmaps.find((r) => r.id === selectedId) || res.roadmaps[0];
      if (active) {
        setSelectedId(active.id);
        setActiveLessonId((prev) => prev || active.lastLessonId || active.lessons[0]?.id || null);
      }
    } catch {
      // ignore offline
    }
  };

  useEffect(() => {
    void loadRoadmaps();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentRoadmap = roadmaps.find((r) => r.id === selectedId) || roadmaps[0] || null;
  const currentLesson =
    currentRoadmap?.lessons.find((l) => l.id === activeLessonId) ||
    currentRoadmap?.lessons[0] ||
    null;

  const categories = ['All', ...Array.from(new Set(roadmaps.map((r) => r.category)))];
  const visibleRoadmaps =
    categoryFilter === 'All' ? roadmaps : roadmaps.filter((r) => r.category === categoryFilter);

  const selectRoadmap = (rm: RoadmapItem) => {
    setSelectedId(rm.id);
    setActiveLessonId(rm.lastLessonId || rm.lessons[0]?.id || null);
    setChoice(null);
    setFeedback(null);
    setStatusNote(null);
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
        setStatusNote(`Unlocked achievement: ${res.newlyUnlocked.join(', ')}!`);
      } else {
        setStatusNote(`Saved progress (${res.progressPercent}% of ${currentRoadmap.title}).`);
      }
      onRefreshNotifications?.();
      await loadRoadmaps();
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : 'Could not save progress.');
    }
  };

  const currentIdx = currentRoadmap && currentLesson
    ? currentRoadmap.lessons.findIndex((l) => l.id === currentLesson.id)
    : -1;
  const nextLesson =
    currentRoadmap && currentIdx >= 0 && currentIdx + 1 < currentRoadmap.lessons.length
      ? currentRoadmap.lessons[currentIdx + 1]
      : null;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <section className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-[var(--ink-primary)]">
              Learning Roadmaps (13 Paths)
            </h1>
            <p className="text-xs text-[var(--ink-secondary)]">
              Structured step-by-step mastery across Languages, Web, DSA, Databases, AI, Machine Learning, GenAI &amp; Backend.
            </p>
          </div>
          <MayuraMascot
            state={feedback?.correct ? 'correct_celebration' : 'teaching'}
            size="xs"
            reducedMotion={reducedMotion}
            message={currentRoadmap ? `${currentRoadmap.progressPercent}% complete` : 'Pick a path!'}
          />
        </div>

        {/* Category Filter */}
        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                categoryFilter === cat
                  ? 'bg-[#0F766E] text-white'
                  : 'bg-[var(--bg-muted)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Roadmap Selector Strip */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {visibleRoadmaps.map((rm) => {
            const active = rm.id === currentRoadmap?.id;
            return (
              <motion.button
                key={rm.id}
                type="button"
                whileHover={reducedMotion ? undefined : { y: -2 }}
                onClick={() => selectRoadmap(rm)}
                className={`rounded-2xl border p-3.5 text-left transition-colors ${
                  active
                    ? 'border-[#0F766E] bg-[#0F766E]/8 ring-2 ring-[#0F766E]/20'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[#0F766E]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-bold text-[var(--ink-primary)]">{rm.title}</span>
                  <span className="text-[11px] font-bold text-[#0F766E]">{rm.progressPercent}%</span>
                </div>
                <div className="mt-1 text-[11px] text-[var(--ink-secondary)]">
                  {rm.lessonCount} lessons · {rm.estimatedHours}h
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
                  <div
                    className="h-full bg-[#0F766E] transition-all duration-300"
                    style={{ width: `${rm.progressPercent}%` }}
                  />
                </div>
              </motion.button>
            );
          })}
        </div>
      </section>

      {currentRoadmap && currentLesson && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Lesson Navigation */}
          <aside className="lg:col-span-4 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-[var(--ink-primary)]">
                {currentRoadmap.title} Modules
              </h2>
              {currentRoadmap.lastLessonId && (
                <button
                  type="button"
                  onClick={() => setActiveLessonId(currentRoadmap.lastLessonId)}
                  className="text-[11px] font-bold text-[#0F766E] hover:underline"
                >
                  Resume Last
                </button>
              )}
            </div>

            <div className="space-y-2">
              {currentRoadmap.lessons.map((l, i) => {
                const done = currentRoadmap.completedLessonIds.includes(l.id);
                const selected = l.id === currentLesson.id;
                return (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => {
                      setActiveLessonId(l.id);
                      setChoice(null);
                      setFeedback(null);
                    }}
                    className={`flex w-full items-start gap-2.5 rounded-2xl border p-3 text-left text-xs transition-colors ${
                      selected
                        ? 'border-[#0F766E] bg-[#0F766E]/10'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[#0F766E]'
                    }`}
                  >
                    {done ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]" />
                    ) : (
                      <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ink-secondary)]" />
                    )}
                    <div className="min-w-0">
                      <div className="font-bold text-[var(--ink-primary)]">
                        {i + 1}. {l.title}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--ink-secondary)] line-clamp-2">
                        {l.summary}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Active Lesson Workspace */}
          <article className="lg:col-span-8 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-5">
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#F0FDFA] dark:bg-[#042F2E] px-2.5 py-0.5 text-[11px] font-bold text-[#0F766E] dark:text-[#5EEAD4]">
                <Sparkles className="h-3 w-3" /> {currentRoadmap.title}
              </span>
              <h2 className="font-display text-xl font-extrabold text-[var(--ink-primary)]">
                {currentLesson.title}
              </h2>
              <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
                {currentLesson.explanation}
              </p>
            </div>

            {/* Key Takeaways */}
            <ul className="space-y-1.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 text-xs text-[var(--ink-primary)]">
              {currentLesson.keyTakeaways.map((kt, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0F766E]" />
                  <span>{kt}</span>
                </li>
              ))}
            </ul>

            {/* Code Example + Open in Playground */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ink-primary)]">
                  <Code2 className="h-3.5 w-3.5 text-[#0F766E]" /> Example ({currentLesson.language})
                </span>
                <button
                  type="button"
                  onClick={() => onOpenInPlayground(currentLesson.code, currentLesson.language)}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#0F766E] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#115E59]"
                >
                  <Play className="h-3 w-3" /> Try in Playground
                </button>
              </div>
              <pre className="overflow-x-auto rounded-2xl border border-[var(--border-hairline)] bg-[#0F172A] p-4 font-mono text-xs text-[#F8FAFC]">
                {currentLesson.code}
              </pre>
            </div>

            {/* Coding Practice Prompt */}
            <div className="rounded-2xl border border-[#D97706]/30 bg-[#FFFBEB]/60 dark:bg-[#78350F]/20 p-3.5 text-xs">
              <span className="font-bold text-[#B45309] dark:text-[#FBBF24]">Practice Task: </span>
              <span className="text-[var(--ink-primary)]">{currentLesson.codingTask}</span>
            </div>

            {/* Checkpoint Exercise */}
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 space-y-3">
              <div className="text-xs font-bold text-[var(--ink-primary)]">
                Checkpoint Exercise: {currentLesson.exercise.question}
              </div>
              <div className="space-y-1.5">
                {currentLesson.exercise.options.map((opt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setChoice(idx);
                      void handleCompleteAndGrade(idx);
                    }}
                    className={`w-full rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors ${
                      choice === idx
                        ? 'border-[#0F766E] bg-[#0F766E]/10 text-[var(--ink-primary)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:border-[#0F766E]'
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
                      ? 'bg-[#ECFDF5] text-[#065F46]'
                      : 'bg-[#FEF2F2] text-[#7F1D1D]'
                  }`}
                >
                  {feedback.correct ? 'Correct! ' : 'Review: '}
                  {feedback.text}
                </div>
              )}
            </div>

            {statusNote && (
              <div className="rounded-xl bg-[#F0FDFA] dark:bg-[#042F2E]/50 px-3 py-2 text-xs font-semibold text-[#0F766E] dark:text-[#5EEAD4]">
                {statusNote}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-4">
              <button
                type="button"
                onClick={() => void handleCompleteAndGrade()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-bold text-white hover:bg-[#115E59]"
              >
                <CheckCircle2 className="h-4 w-4" />
                Mark Lesson Completed
              </button>

              {nextLesson && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveLessonId(nextLesson.id);
                    setChoice(null);
                    setFeedback(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-4 py-2 text-xs font-bold text-[var(--ink-primary)] hover:border-[#0F766E]"
                >
                  Next: {nextLesson.title} <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </article>
        </div>
      )}
    </div>
  );
};
