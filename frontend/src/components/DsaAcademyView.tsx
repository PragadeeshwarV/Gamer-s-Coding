import React, { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  AlertTriangle,
  Bookmark,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Code2,
  Compass,
  Gauge,
  GraduationCap,
  Layers,
  NotebookPen,
  Play,
  Search,
  Sparkles,
} from 'lucide-react';
import { DSA_CURRICULUM, type DsaCategory, type DsaTopicLesson } from '@shared/dsaCurriculum';
import type { ExecutionTraceResponse, LearningLevel, ProgrammingLanguage } from '@shared/types';
import { apiClient } from '../services/api';
import { SectionLogo } from './BrandSystem';
import { MayuraMascot, type MayuraState } from './MayuraMascot';
import { CodeEditorPane } from './CodeEditorPane';
import { ExecutionStageOrchestrator } from './visualizers/ExecutionStageOrchestrator';
import { TreeGraphStage } from './visualizers/TreeGraphStage';
import { DpBacktrackStage } from './visualizers/DpBacktrackStage';

interface Props {
  level: LearningLevel;
  reducedMotion: boolean;
  themeMode?: 'light' | 'dark';
  initialTopicId?: string;
  onOpenTutor: (prompt?: string, lessonTitle?: string) => void;
  onStepContextChange?: (
    code: string,
    lang: ProgrammingLanguage,
    trace: ExecutionTraceResponse | null,
    step: number,
    lessonTitle?: string
  ) => void;
}

const TREE_GRAPH_KINDS = new Set([
  'binary_tree',
  'bst',
  'avl',
  'heap',
  'graph',
  'trie',
  'tree_traversal',
  'graph_traversal',
]);

const DP_BACKTRACK_KINDS = new Set(['dp', 'backtracking', 'hash_table', 'greedy', 'string']);

export const DsaAcademyView: React.FC<Props> = ({
  level,
  reducedMotion,
  themeMode = 'light',
  initialTopicId,
  onOpenTutor,
  onStepContextChange,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<'all' | DsaCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(initialTopicId || 'binary-trees');
  const [completedLessons, setCompletedLessons] = useState<string[]>([]);
  const [quizChoice, setQuizChoice] = useState<number | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(level === 'advanced');

  // Lesson live code execution
  const [code, setCode] = useState('');
  const [trace, setTrace] = useState<ExecutionTraceResponse | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [running, setRunning] = useState(false);
  const runLessonReqRef = useRef(0);

  // Quick note inside lesson
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteBody, setNoteBody] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const activeLesson: DsaTopicLesson = useMemo(
    () => DSA_CURRICULUM.find((t) => t.id === selectedId) || DSA_CURRICULUM[0],
    [selectedId]
  );

  useEffect(() => {
    if (initialTopicId) setSelectedId(initialTopicId);
  }, [initialTopicId]);

  useEffect(() => {
    void apiClient
      .getProgress()
      .then((p) => setCompletedLessons(p.completedLessons || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    runLessonReqRef.current += 1;
    setCode(activeLesson.code);
    setTrace(null);
    setStepIdx(0);
    setQuizChoice(null);
    setNotice(null);
    void apiClient.recordProgress('topic_visited', { topic: activeLesson.id }).catch(() => {});
    void apiClient
      .recordProgress('last_position', {
        position: { view: 'academy', topicId: activeLesson.id, title: activeLesson.title },
      })
      .catch(() => {});
  }, [activeLesson]);

  useEffect(() => {
    setShowAdvanced(level === 'advanced');
  }, [level]);

  const filteredTopics = useMemo(() => {
    return DSA_CURRICULUM.filter((t) => {
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (searchQuery.trim() && !t.title.toLowerCase().includes(searchQuery.toLowerCase())) return false;
      return true;
    });
  }, [categoryFilter, searchQuery]);

  const handleRunLessonCode = async () => {
    const reqId = ++runLessonReqRef.current;
    const lessonId = activeLesson.id;
    setRunning(true);
    setNotice(null);
    setTrace(null);
    setStepIdx(0);
    try {
      const res = await apiClient.executeTrace(code, 'python');
      if (reqId !== runLessonReqRef.current) return;
      setTrace(res);
      setStepIdx(0);
      onStepContextChange?.(code, 'python', res, 0, activeLesson.title);
    } catch (err) {
      if (reqId !== runLessonReqRef.current) return;
      setTrace(null);
      onStepContextChange?.(code, 'python', null, 0, activeLesson.title);
      setNotice(err instanceof Error ? `Could not run "${lessonId}": ${err.message}` : `Could not run "${lessonId}".`);
    } finally {
      if (reqId === runLessonReqRef.current) setRunning(false);
    }
  };

  const handleAnswerExercise = async (idx: number) => {
    setQuizChoice(idx);
    const correct = idx === activeLesson.exercise.correctIndex;
    if (correct) {
      if (!reducedMotion) confetti({ particleCount: 35, spread: 50, origin: { y: 0.72 } });
      await apiClient.recordProgress('quiz_passed', { lessonId: activeLesson.id }).catch(() => {});
    } else {
      await apiClient
        .recordProgress('quiz_mistake', {
          lessonId: activeLesson.id,
          detail: `${activeLesson.title}: ${activeLesson.exercise.explanation}`,
        })
        .catch(() => {});
    }
  };

  const handleCompleteLesson = async () => {
    const res = await apiClient
      .recordProgress('lesson_completed', { lessonId: activeLesson.id })
      .catch(() => null);
    if (res?.completedLessons) {
      setCompletedLessons(res.completedLessons);
    } else if (!completedLessons.includes(activeLesson.id)) {
      setCompletedLessons((prev) => [...prev, activeLesson.id]);
    }
    if (!reducedMotion) confetti({ particleCount: 45, spread: 60, origin: { y: 0.7 } });
    setNotice(`Marked "${activeLesson.title}" complete!`);

    // Move smoothly to the next topic if available
    const curIdx = DSA_CURRICULUM.findIndex((t) => t.id === activeLesson.id);
    if (curIdx >= 0 && curIdx + 1 < DSA_CURRICULUM.length) {
      setNotice(`Completed "${activeLesson.title}"! Click Next Topic (${DSA_CURRICULUM[curIdx + 1].title}) whenever you're ready.`);
    }
  };

  const handleSaveLessonNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteBody.trim()) return;
    try {
      await apiClient.addNote({
        title: `${activeLesson.title} Note`,
        body: noteBody,
        conceptTag: activeLesson.category,
        lessonId: activeLesson.id,
        codeLine: trace?.events[stepIdx]?.line,
      });
      setNoteBody('');
      setNoteOpen(false);
      setNotice(`Saved note for "${activeLesson.title}"!`);
    } catch (err) {
      setNotice(err instanceof Error ? `Could not save note: ${err.message}` : 'Could not save note.');
    }
  };

  const handleBookmarkLesson = async () => {
    try {
      await apiClient.addBookmark({
        title: activeLesson.title,
        category: activeLesson.category,
        targetId: activeLesson.id,
        snippet: activeLesson.beginnerExplanation,
      });
      setNotice(`Bookmarked "${activeLesson.title}"!`);
    } catch (err) {
      setNotice(err instanceof Error ? `Could not bookmark: ${err.message}` : 'Could not bookmark lesson.');
    }
  };

  const isCompleted = completedLessons.includes(activeLesson.id);
  const quizCorrect = quizChoice !== null && quizChoice === activeLesson.exercise.correctIndex;
  const mayuraState: MayuraState = isCompleted
    ? 'lesson_complete'
    : quizChoice === null
    ? 'teaching'
    : quizCorrect
    ? 'correct_celebration'
    : 'incorrect_encouragement';

  const curIdx = DSA_CURRICULUM.findIndex((t) => t.id === activeLesson.id);
  const nextTopic = curIdx >= 0 && curIdx + 1 < DSA_CURRICULUM.length ? DSA_CURRICULUM[curIdx + 1] : null;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left Curriculum Sidebar */}
      <aside className="space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-xs lg:col-span-4 xl:col-span-3 max-h-[260px] overflow-y-auto lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] min-w-0">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-extrabold text-[var(--ink-primary)]">
            <SectionLogo section="tutorials" size={24} />
            DSA Academy
          </h2>
          <span className="rounded-full bg-[#F0FDFA] px-2.5 py-0.5 text-[11px] font-bold text-[#0F766E]">
            {completedLessons.length}/{DSA_CURRICULUM.length} Done
          </span>
        </div>

        {/* Search */}
        <div className="flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-3 py-2">
          <Search className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Binary Tree, BFS, Stack..."
            className="w-full bg-transparent text-xs text-[var(--ink-primary)] focus:outline-none"
          />
        </div>

        {/* Category Filter */}
        <div className="grid grid-cols-2 gap-1.5 text-[11px] font-semibold">
          {(
            [
              ['all', `All (${DSA_CURRICULUM.length})`],
              ['fundamentals', 'Fundamentals (7)'],
              ['data-structures', 'Data Structures (12)'],
              ['algorithms', 'Algorithms (14)'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setCategoryFilter(id)}
              className={`rounded-lg px-2 py-1.5 text-left transition-colors ${
                categoryFilter === id
                  ? 'bg-[#0D9488] text-white'
                  : 'bg-[var(--bg-muted)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Topic List */}
        <div className="space-y-1">
          {filteredTopics.map((topic) => {
            const done = completedLessons.includes(topic.id);
            const active = topic.id === activeLesson.id;
            return (
              <button
                key={topic.id}
                type="button"
                onClick={() => setSelectedId(topic.id)}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition-colors ${
                  active
                    ? 'bg-[#2563EB] font-bold text-white shadow-2xs'
                    : 'text-[var(--ink-primary)] hover:bg-[var(--bg-muted)]'
                }`}
              >
                <span className="truncate">{topic.title}</span>
                <span className="ml-2 flex items-center gap-1 shrink-0">
                  {done && <CheckCircle2 className={`h-3.5 w-3.5 ${active ? 'text-white' : 'text-[#059669]'}`} />}
                  <ChevronRight className="h-3.5 w-3.5 opacity-60" />
                </span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right Lesson Studio */}
      <div className="space-y-5 lg:col-span-8 xl:col-span-9">
        {/* Lesson Hero + Mayura */}
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-bold uppercase text-[#1E3A8A]">
                  {activeLesson.category.replace('-', ' ')}
                </span>
                <span className="rounded-full bg-[var(--bg-muted)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink-secondary)]">
                  {activeLesson.difficulty}
                </span>
              </div>
              <h1 className="text-2xl font-extrabold text-[var(--ink-primary)]">{activeLesson.title}</h1>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleBookmarkLesson()}
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)]"
              >
                <Bookmark className="h-3.5 w-3.5" /> Bookmark
              </button>
              <button
                type="button"
                onClick={() => setNoteOpen((o) => !o)}
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)]"
              >
                <NotebookPen className="h-3.5 w-3.5 text-[#2563EB]" /> Quick Note
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenTutor(`Teach me ${activeLesson.title} simply with an example.`, activeLesson.title)
                }
                className="inline-flex items-center gap-1 rounded-xl bg-[#0D9488] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0F766E]"
              >
                <Sparkles className="h-3.5 w-3.5" /> Ask Mayura
              </button>
            </div>
          </div>

          <MayuraMascot
            state={mayuraState}
            message={
              quizChoice === null
                ? `Let’s explore ${activeLesson.title} together! Read the simple idea first, then play the animation.`
                : quizCorrect
                ? `Wonderful job! ${activeLesson.exercise.explanation}`
                : `Good try! ${activeLesson.exercise.explanation}`
            }
            size="md"
            reducedMotion={reducedMotion}
          />

          {notice && (
            <div className="rounded-xl border border-[#6EE7B7] bg-[#ECFDF5] px-4 py-2 text-xs font-semibold text-[#065F46]">
              {notice}
            </div>
          )}

          {noteOpen && (
            <form onSubmit={handleSaveLessonNote} className="space-y-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] p-3">
              <div className="text-xs font-bold text-[var(--ink-primary)]">
                Attach a personal note to {activeLesson.title}
              </div>
              <textarea
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                rows={2}
                placeholder="Write what clicked for you or what to review later..."
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5 text-xs text-[var(--ink-primary)]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNoteOpen(false)}
                  className="rounded-lg px-3 py-1 text-xs text-[var(--ink-secondary)]"
                >
                  Cancel
                </button>
                <button type="submit" className="rounded-lg bg-[#2563EB] px-3 py-1 text-xs font-semibold text-white">
                  Save Note
                </button>
              </div>
            </form>
          )}
        </div>

        {/* 1 & 2: Beginner Explanation & Real-World Analogy */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--ink-primary)]">
              <BookOpen className="h-4 w-4 text-[#2563EB]" />
              1. Plain-English Explanation
            </h3>
            <p className="text-sm leading-relaxed text-[var(--ink-primary)]">{activeLesson.beginnerExplanation}</p>
          </div>

          <div className="rounded-2xl border border-[#FCD34D]/60 bg-[#FFFBEB] p-5 space-y-2 dark:bg-[#78350F]/25">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#92400E] dark:text-[#FCD34D]">
              <Compass className="h-4 w-4" />
              2. Real-World Example
            </h3>
            <p className="text-sm leading-relaxed text-[#78350F] dark:text-[#FEF3C7]">
              {activeLesson.realWorldExample}
            </p>
          </div>
        </div>

        {/* 3. Dedicated Concept Visualization */}
        {TREE_GRAPH_KINDS.has(activeLesson.visualKind) && (
          <TreeGraphStage kind={activeLesson.visualKind} topicId={activeLesson.id} reducedMotion={reducedMotion} />
        )}
        {DP_BACKTRACK_KINDS.has(activeLesson.visualKind) && (
          <DpBacktrackStage kind={activeLesson.visualKind} reducedMotion={reducedMotion} />
        )}

        {/* 4 & 5. Code Implementation & Live Step-by-Step Execution */}
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--ink-primary)]">
              <Code2 className="h-4 w-4 text-[#2563EB]" />
              3. Interactive Code &amp; Step-by-Step Animation
            </h3>
            <button
              type="button"
              onClick={() => void handleRunLessonCode()}
              disabled={running}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-bold text-white hover:bg-[#1D4ED8] disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              {running ? 'Tracing...' : 'Run & Animate Lesson Code'}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <div className="xl:col-span-5 min-w-0">
              <CodeEditorPane
                code={code}
                language="python"
                activeLine={trace?.events[stepIdx]?.line}
                errorLine={trace?.error?.line}
                onChange={(next) => {
                  setCode(next);
                  runLessonReqRef.current += 1;
                  setTrace(null);
                  setStepIdx(0);
                  onStepContextChange?.(next, 'python', null, 0, activeLesson.title);
                }}
                themeMode={themeMode}
              />
            </div>
            <div className="xl:col-span-7 min-w-0">
              <ExecutionStageOrchestrator
                trace={trace}
                level={level}
                currentStepIndex={stepIdx}
                onStepChange={(idx) => {
                  setStepIdx(idx);
                  onStepContextChange?.(code, 'python', trace, idx, activeLesson.title);
                }}
                reducedMotion={reducedMotion}
                onOpenTutor={(q) => onOpenTutor(q, activeLesson.title)}
              />
            </div>
          </div>
        </div>

        {/* 6, 7, 8, 9: Common Mistakes, Interactive Exercise, Complexity & Advanced */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-[#FCA5A5]/60 bg-[#FEF2F2] p-5 space-y-2.5 dark:bg-[#7F1D1D]/25">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#991B1B] dark:text-[#FCA5A5]">
              <AlertTriangle className="h-4 w-4" />
              4. Common Mistakes to Avoid
            </h3>
            <ul className="list-disc pl-5 space-y-1.5 text-xs leading-relaxed text-[#7F1D1D] dark:text-[#FECACA]">
              {activeLesson.commonMistakes.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-2.5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--ink-primary)]">
              <Gauge className="h-4 w-4 text-[#0D9488]" />
              5. Time &amp; Space Complexity
            </h3>
            <div className="flex flex-wrap gap-2 font-mono text-xs">
              <span className="rounded-lg bg-[#EFF6FF] px-2.5 py-1 font-bold text-[#1E3A8A]">
                Time: {activeLesson.complexity.time}
              </span>
              <span className="rounded-lg bg-[#F0FDFA] px-2.5 py-1 font-bold text-[#0F766E]">
                Space: {activeLesson.complexity.space}
              </span>
            </div>
            <p className="text-xs text-[var(--ink-secondary)]">{activeLesson.complexity.rationale}</p>

            <button
              type="button"
              onClick={() => setShowAdvanced((s) => !s)}
              className="mt-1 text-xs font-bold text-[#2563EB] hover:underline"
            >
              {showAdvanced ? 'Hide Advanced CS Deep Dive' : 'Show Advanced Explanation →'}
            </button>
            {showAdvanced && (
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] p-3 text-xs leading-relaxed text-[var(--ink-primary)]">
                {activeLesson.advancedExplanation}
              </div>
            )}
          </div>
        </div>

        {/* Interactive Exercise & Lesson Completion */}
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-4">
          <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--ink-primary)]">
            <Layers className="h-4 w-4 text-[#059669]" />
            6. Quick Check Exercise
          </h3>
          <p className="text-sm font-semibold text-[var(--ink-primary)]">{activeLesson.exercise.question}</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {activeLesson.exercise.options.map((opt, idx) => {
              const picked = quizChoice === idx;
              const isRight = idx === activeLesson.exercise.correctIndex;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => void handleAnswerExercise(idx)}
                  className={`rounded-xl border p-3 text-left text-xs font-medium transition-colors ${
                    picked
                      ? isRight
                        ? 'border-[#059669] bg-[#ECFDF5] font-bold text-[#065F46]'
                        : 'border-[#DC2626] bg-[#FEF2F2] text-[#7F1D1D]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-muted)] text-[var(--ink-primary)] hover:border-[#2563EB]'
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
          {quizChoice !== null && (
            <div
              className={`rounded-xl border p-3 text-xs ${
                quizCorrect
                  ? 'border-[#6EE7B7] bg-[#ECFDF5] text-[#065F46]'
                  : 'border-[#FCD34D] bg-[#FFFBEB] text-[#92400E]'
              }`}
            >
              <strong>{quizCorrect ? 'Correct! ' : 'Almost! '}</strong>
              {activeLesson.exercise.explanation}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-3">
            <button
              type="button"
              onClick={() => void handleCompleteLesson()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#059669] px-4 py-2 text-xs font-bold text-white hover:bg-[#047857]"
            >
              <CheckCircle2 className="h-4 w-4" />
              {isCompleted ? 'Lesson Completed' : 'Mark Lesson Complete'}
            </button>

            {nextTopic && (
              <button
                type="button"
                onClick={() => setSelectedId(nextTopic.id)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-4 py-2 text-xs font-bold text-[var(--ink-primary)] hover:border-[#2563EB]"
              >
                Next Topic: {nextTopic.title} →
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
