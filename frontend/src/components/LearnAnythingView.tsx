import React, { useState } from 'react';
import confetti from 'canvas-confetti';
import { AlertCircle, ArrowRight, BookOpen, CheckCircle2, Compass, GraduationCap, Play, Search, Sparkles } from 'lucide-react';
import { DSA_CURRICULUM } from '@shared/dsaCurriculum';
import type { ExecutionTraceResponse, LearningLevel, ProgrammingLanguage } from '@shared/types';
import { apiClient, type TopicGuideResponse } from '../services/api';
import { SectionLogo } from './BrandSystem';
import { MayuraMascot, type MayuraState } from './MayuraMascot';
import { DsaAcademyView } from './DsaAcademyView';
import { TopicConceptStage } from './visualizers/TopicConceptStage';
import { CodeEditorPane } from './CodeEditorPane';
import { ExecutionStageOrchestrator } from './visualizers/ExecutionStageOrchestrator';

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

const FEATURED_TOPICS = [
  { label: 'Binary Trees', kind: 'dsa' as const, id: 'binary-trees' },
  { label: 'Linked Lists', kind: 'dsa' as const, id: 'linked-lists' },
  { label: 'Sorting', kind: 'dsa' as const, id: 'bubble-sort' },
  { label: 'Recursion', kind: 'dsa' as const, id: 'recursion' },
  { label: 'Python Variables', kind: 'dsa' as const, id: 'variables' },
  { label: 'Artificial Intelligence', kind: 'guide' as const, id: 'Artificial Intelligence' },
  { label: 'Networking', kind: 'guide' as const, id: 'Networking' },
  { label: 'Databases', kind: 'guide' as const, id: 'Databases' },
  { label: 'Operating Systems', kind: 'guide' as const, id: 'Operating Systems' },
  { label: 'Web Development', kind: 'guide' as const, id: 'Web Development' },
];

export const LearnAnythingView: React.FC<Props> = ({
  level,
  reducedMotion,
  themeMode = 'light',
  initialTopicId,
  onOpenTutor,
  onStepContextChange,
}) => {
  const [mode, setMode] = useState<'explore' | 'dsa_lesson' | 'dsa_catalog'>(
    initialTopicId ? 'dsa_lesson' : 'explore'
  );
  const [dsaTopicId, setDsaTopicId] = useState<string>(initialTopicId || 'binary-trees');
  const [topicInput, setTopicInput] = useState('');
  const [guide, setGuide] = useState<TopicGuideResponse | null>(null);
  const [loadingGuide, setLoadingGuide] = useState(false);
  const [guideError, setGuideError] = useState<string | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [checkChoice, setCheckChoice] = useState<number | null>(null);

  // Live Python example inside custom topic guide
  const [code, setCode] = useState('');
  const [trace, setTrace] = useState<ExecutionTraceResponse | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [runningCode, setRunningCode] = useState(false);

  const openTopic = async (rawQuery: string) => {
    const q = rawQuery.trim();
    if (!q) return;
    const low = q.toLowerCase();

    // Check if the query clearly matches one of the 33 DSA Academy topics
    const matchedDsa = DSA_CURRICULUM.find(
      (t) => t.id === low || t.title.toLowerCase() === low || (low.length >= 4 && t.title.toLowerCase().includes(low))
    );
    if (matchedDsa && !['python', 'databases', 'web development', 'artificial intelligence', 'networking', 'operating systems'].includes(low)) {
      setGuideError(null);
      setRunError(null);
      setDsaTopicId(matchedDsa.id);
      setMode('dsa_lesson');
      return;
    }

    if (low === 'python') {
      setGuideError(null);
      setRunError(null);
      setDsaTopicId('variables');
      setMode('dsa_lesson');
      return;
    }

    setLoadingGuide(true);
    setGuideError(null);
    setRunError(null);
    setCheckChoice(null);
    setTrace(null);
    try {
      const res = await apiClient.learnTopic(q, level);
      setGuide(res);
      setCode(res.miniCode);
      setMode('explore');
    } catch (err) {
      setGuideError(err instanceof Error ? err.message : `Could not prepare a lesson for "${q}". Please try again.`);
    } finally {
      setLoadingGuide(false);
    }
  };

  const handleRunMiniCode = async () => {
    if (!code.trim()) return;
    setRunningCode(true);
    setRunError(null);
    try {
      const res = await apiClient.executeTrace(code, 'python');
      setTrace(res);
      setStepIdx(0);
      onStepContextChange?.(code, 'python', res, 0, guide?.title);
    } catch (err) {
      setTrace(null);
      setRunError(err instanceof Error ? err.message : 'Could not run that example. Please try again.');
    } finally {
      setRunningCode(false);
    }
  };

  const checkCorrect =
    checkChoice !== null && guide?.checkQuestion && checkChoice === guide.checkQuestion.correctIndex;

  const mayuraState: MayuraState = loadingGuide
    ? 'thinking'
    : checkChoice === null
    ? 'teaching'
    : checkCorrect
    ? 'correct_celebration'
    : 'incorrect_encouragement';

  return (
    <div className="space-y-6">
      {/* Exploratory Topic Input Bar (Always Accessible) */}
      <div className="rounded-3xl border border-[#0D9488]/30 bg-[var(--bg-surface)] p-5 shadow-xs sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <MayuraMascot
            state={mayuraState}
            message={
              guide
                ? `Exploring ${guide.title}! Watch the animation, then try the quick check.`
                : 'Tell me what you want to learn.'
            }
            size="md"
            reducedMotion={reducedMotion}
          />

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setMode(mode === 'dsa_catalog' || mode === 'dsa_lesson' ? 'explore' : 'dsa_catalog')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#0D9488]/40 bg-[#F0FDFA] px-3.5 py-2 text-xs font-bold text-[#0F766E] hover:bg-[#CCFBF1]"
            >
              <SectionLogo section="tutorials" variant="glyph" size={16} />
              {mode === 'dsa_catalog' || mode === 'dsa_lesson'
                ? 'Back to Topic Explorer'
                : 'Browse All 33 DSA Lessons'}
            </button>
          </div>
        </div>

        {/* Focused Topic Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void openTopic(topicInput);
          }}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <div className="flex flex-1 items-center gap-2.5 rounded-2xl border-2 border-[#0D9488]/35 bg-[var(--bg-muted)] px-4 py-2.5 focus-within:border-[#0D9488] focus-within:bg-[var(--bg-surface)]">
            <Search className="h-4 w-4 text-[#0D9488]" />
            <input
              value={topicInput}
              onChange={(e) => setTopicInput(e.target.value)}
              placeholder="Type any topic (e.g., Binary Trees, Artificial Intelligence, Networking, Databases, Python)..."
              className="w-full bg-transparent text-sm text-[var(--ink-primary)] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loadingGuide || !topicInput.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#0D9488] px-5 py-3 text-sm font-bold text-white hover:bg-[#0F766E] disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            {loadingGuide ? 'Preparing Lesson...' : 'Teach Me This'}
          </button>
        </form>

        {/* Quick Topic Chips */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-[var(--ink-secondary)]">Popular topics:</span>
          {FEATURED_TOPICS.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                if (item.kind === 'dsa') {
                  setDsaTopicId(item.id);
                  setMode('dsa_lesson');
                } else {
                  setTopicInput(item.label);
                  void openTopic(item.id);
                }
              }}
              className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-3 py-1 text-xs font-semibold text-[var(--ink-primary)] hover:border-[#0D9488] hover:bg-[#F0FDFA] dark:hover:bg-[#042F2E]/40 transition-colors"
            >
              {item.label}
            </button>
          ))}
        </div>

        {guideError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-3 text-xs text-[#7F1D1D]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
            <span>{guideError}</span>
          </div>
        )}
      </div>

      {/* Mode A: DSA Academy Lesson / Catalog */}
      {(mode === 'dsa_lesson' || mode === 'dsa_catalog') && (
        <DsaAcademyView
          level={level}
          reducedMotion={reducedMotion}
          themeMode={themeMode}
          initialTopicId={dsaTopicId}
          onOpenTutor={onOpenTutor}
          onStepContextChange={onStepContextChange}
        />
      )}

      {/* Mode B: Guided Domain / Custom Topic Lesson */}
      {mode === 'explore' && guide && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-2">
              <h3 className="flex items-center gap-2 text-base font-extrabold text-[var(--ink-primary)]">
                <BookOpen className="h-4 w-4 text-[#0D9488]" />
                {guide.title}
              </h3>
              <p className="text-sm leading-relaxed text-[var(--ink-primary)]">{guide.simpleExplanation}</p>
            </div>

            <div className="rounded-2xl border border-[#FCD34D]/60 bg-[#FFFBEB] p-5 space-y-2 dark:bg-[#78350F]/25">
              <h3 className="flex items-center gap-2 text-sm font-bold text-[#92400E] dark:text-[#FCD34D]">
                <Compass className="h-4 w-4" />
                Real-World Idea
              </h3>
              <p className="text-sm leading-relaxed text-[#78350F] dark:text-[#FEF3C7]">
                {guide.realWorldAnalogy}
              </p>
              <ul className="pt-1 space-y-1 text-xs text-[#92400E] dark:text-[#FDE68A]">
                {guide.keySteps.map((st, idx) => (
                  <li key={idx}>{st}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Domain-Specific Concept Animation */}
          <TopicConceptStage theme={guide.visualTheme} title={guide.title} reducedMotion={reducedMotion} />

          {/* Live Python Example & Interactive Check */}
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3 xl:col-span-7 min-w-0">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-[var(--ink-primary)]">Try It Live</h4>
                <button
                  type="button"
                  onClick={() => void handleRunMiniCode()}
                  disabled={runningCode || !code.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D9488] px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5" />
                  {runningCode ? 'Running...' : 'Run & Animate'}
                </button>
              </div>
              <CodeEditorPane
                code={code}
                language="python"
                activeLine={trace?.events[stepIdx]?.line}
                onChange={(next) => {
                  setCode(next);
                  setTrace(null);
                }}
                height="200px"
                themeMode={themeMode}
              />
              {runError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-2.5 text-xs text-[#7F1D1D]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
                  <span>{runError}</span>
                </div>
              )}
              {trace && (
                <ExecutionStageOrchestrator
                  trace={trace}
                  level={level}
                  currentStepIndex={stepIdx}
                  onStepChange={setStepIdx}
                  reducedMotion={reducedMotion}
                  onOpenTutor={(q) => onOpenTutor(q, guide.title)}
                />
              )}
            </div>

            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4 xl:col-span-5 min-w-0">
              <h4 className="text-sm font-bold text-[var(--ink-primary)]">Check Your Understanding</h4>
              <p className="text-sm font-semibold text-[var(--ink-primary)]">{guide.checkQuestion.question}</p>
              <div className="space-y-2">
                {guide.checkQuestion.options.map((opt, idx) => {
                  const picked = checkChoice === idx;
                  const isRight = idx === guide.checkQuestion.correctIndex;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setCheckChoice(idx);
                        if (isRight && !reducedMotion) {
                          confetti({ particleCount: 30, spread: 50, origin: { y: 0.7 } });
                        }
                      }}
                      className={`w-full rounded-xl border p-3 text-left text-xs font-medium ${
                        picked
                          ? isRight
                            ? 'border-[#059669] bg-[#ECFDF5] font-bold text-[#065F46]'
                            : 'border-[#DC2626] bg-[#FEF2F2] text-[#7F1D1D]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-muted)] text-[var(--ink-primary)]'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
              {checkChoice !== null && (
                <div className="flex items-start gap-2 rounded-xl border border-[#6EE7B7] bg-[#ECFDF5] p-3 text-xs text-[#065F46]">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{guide.checkQuestion.explanation}</span>
                </div>
              )}

              <div className="border-t border-[var(--border-hairline)] pt-3 space-y-2">
                <div className="text-xs font-bold text-[var(--ink-secondary)]">Suggested Next Topics:</div>
                <div className="flex flex-wrap gap-2">
                  {guide.nextTopics.map((nt) => (
                    <button
                      key={nt}
                      type="button"
                      onClick={() => {
                        setTopicInput(nt);
                        void openTopic(nt);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:border-[#0D9488]"
                    >
                      {nt} <ArrowRight className="h-3 w-3" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
