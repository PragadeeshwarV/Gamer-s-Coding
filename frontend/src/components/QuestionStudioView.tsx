import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Code2,
  FileText,
  HelpCircle,
  Image as ImageIcon,
  Lightbulb,
  MessageSquare,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sparkles,
  Upload,
} from 'lucide-react';
import type {
  ExecutionTraceResponse,
  LearningLevel,
  ProgrammingLanguage,
  QuestionAnalysisResponse,
} from '@shared/types';
import { CURATED_QUESTIONS } from '@shared/samples';
import { SPRING_SNAPPY } from '@engine/themeTokens';
import { apiClient, type QuestionUploadResponse } from '../services/api';
import { SectionLogo } from './BrandSystem';
import { MayuraMascot, type MayuraState } from './MayuraMascot';
import { CodeEditorPane } from './CodeEditorPane';
import { ExecutionStageOrchestrator } from './visualizers/ExecutionStageOrchestrator';
import { MiniStudioHeader3D } from './scene3d/AnimeStudioScenes';
import { FeatureOpeningScene } from './scene3d/FeatureOpeningScene';

interface Props {
  level: LearningLevel;
  reducedMotion: boolean;
  themeMode?: 'light' | 'dark';
  onOpenTutor: (prompt?: string) => void;
  onStepContextChange?: (
    code: string,
    lang: ProgrammingLanguage,
    trace: ExecutionTraceResponse | null,
    step: number,
    title?: string
  ) => void;
}

const TEACHING_STEPS = [
  { id: 1, shortLabel: 'Question', title: 'Step 1 — Understand the Question', prompt: "First, let's understand what this question is asking in plain English." },
  { id: 2, shortLabel: 'Input', title: 'Step 2 — Identify the Input', prompt: "Let's look at the exact information and inputs given to us." },
  { id: 3, shortLabel: 'Output', title: 'Step 3 — Expected Output', prompt: 'What should our program produce, and what limits apply?' },
  { id: 4, shortLabel: 'Concepts', title: 'Step 4 — Important Concepts', prompt: "Let's clear up every key term before planning any logic." },
  { id: 5, shortLabel: 'Logic', title: 'Step 5 — Think Through the Logic', prompt: 'Think through the puzzle step by step using small hints first.' },
  { id: 6, shortLabel: 'Example', title: 'Step 6 — Walk Through an Example', prompt: 'Watch how a tiny concrete example changes step by step.' },
  { id: 7, shortLabel: 'Code', title: 'Step 7 — Write the Solution', prompt: 'Turn our step-by-step plan into code gradually and animate it.' },
  { id: 8, shortLabel: 'Check', title: 'Step 8 — Check Understanding', prompt: 'Quick check to make sure everything feels solid!' },
] as const;

export const QuestionStudioView: React.FC<Props> = ({
  level,
  reducedMotion,
  themeMode = 'light',
  onOpenTutor,
  onStepContextChange,
}) => {
  const [prompt, setPrompt] = useState(CURATED_QUESTIONS[0].prompt);
  const [analysis, setAnalysis] = useState<QuestionAnalysisResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [openingDone, setOpeningDone] = useState<boolean>(() => Boolean(reducedMotion));

  // Strict 8-step progressive teaching state (shows only one teaching step at a time)
  const [teachingStep, setTeachingStep] = useState<number>(1);
  const [selectedSentenceIdx, setSelectedSentenceIdx] = useState(0);
  const [activeTermIdx, setActiveTermIdx] = useState(0);
  const [revealedHints, setRevealedHints] = useState(1);
  const [codeStage, setCodeStage] = useState<'pseudocode' | 'editor'>('pseudocode');

  // Walkthrough playback controls (Step 6)
  const [exampleStepIdx, setExampleStepIdx] = useState(0);
  const [examplePlaying, setExamplePlaying] = useState(false);
  const [exampleSpeed, setExampleSpeed] = useState(1);

  // Solution editor & check (Step 7 & 8)
  const [quizSelection, setQuizSelection] = useState<number | null>(null);
  const [language, setLanguage] = useState<ProgrammingLanguage>('python');
  const [code, setCode] = useState('');
  const [trace, setTrace] = useState<ExecutionTraceResponse | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [runningCode, setRunningCode] = useState(false);
  const [testResult, setTestResult] = useState<{
    passed: boolean;
    harnessAvailable: boolean;
    message?: string | null;
    stdout: string[];
    errorMsg?: string;
  } | null>(null);
  const [interviewMode, setInterviewMode] = useState(false);

  // Upload state (images, PDF, DOCX, TXT)
  const [dragActive, setDragActive] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadPreviewUrl, setUploadPreviewUrl] = useState<string | null>(null);
  const [uploadInfo, setUploadInfo] = useState<QuestionUploadResponse | null>(null);

  const activeExample = analysis?.examples[0];
  const exampleTotalSteps = activeExample?.steps.length || 0;

  useEffect(() => {
    if (!examplePlaying || exampleTotalSteps === 0) return;
    if (exampleStepIdx >= exampleTotalSteps - 1) {
      setExamplePlaying(false);
      return;
    }
    const delay = Math.round(1600 / exampleSpeed);
    const t = window.setTimeout(() => setExampleStepIdx((i) => i + 1), delay);
    return () => window.clearTimeout(t);
  }, [examplePlaying, exampleStepIdx, exampleTotalSteps, exampleSpeed]);

  useEffect(() => {
    return () => {
      if (uploadPreviewUrl) URL.revokeObjectURL(uploadPreviewUrl);
    };
  }, [uploadPreviewUrl]);

  const applyNewAnalysis = (res: QuestionAnalysisResponse) => {
    setAnalysis(res);
    setTeachingStep(1);
    setSelectedSentenceIdx(0);
    setActiveTermIdx(0);
    setExampleStepIdx(0);
    setExamplePlaying(false);
    setRevealedHints(1);
    setCodeStage('pseudocode');
    setQuizSelection(null);
    setLanguage('python');
    setCode(res.starterCode.python);
    setTrace(null);
    setTestResult(null);
  };

  const handleAnalyze = async (textToAnalyze = prompt) => {
    if (!textToAnalyze.trim()) return;
    setLoading(true);
    setAnalyzeError(null);
    try {
      const res = await apiClient.analyzeQuestion(textToAnalyze);
      applyNewAnalysis(res);
    } catch (err) {
      setAnalyzeError(err instanceof Error ? err.message : 'Could not analyze question.');
    } finally {
      setLoading(false);
    }
  };

  const processUploadedFile = async (file: File) => {
    setUploadError(null);
    setAnalyzeError(null);
    setUploadInfo(null);
    setUploadProgress(5);
    if (uploadPreviewUrl) {
      URL.revokeObjectURL(uploadPreviewUrl);
      setUploadPreviewUrl(null);
    }
    if (file.type.startsWith('image/')) {
      setUploadPreviewUrl(URL.createObjectURL(file));
    }

    try {
      const res = await apiClient.uploadQuestionFile(file, (pct) => setUploadProgress(pct));
      setUploadInfo(res);

      // Guard: if the screenshot is blurry or empty, do NOT invent question details
      if (res.isUnclear) {
        setAnalysis(null);
        if (res.extractedText) setPrompt(res.extractedText);
        setUploadError(
          res.warning ||
            'This screenshot is unclear or missing readable text. Please upload a clearer cropped image or type the question below.'
        );
        return;
      }

      if (res.extractedText) {
        setPrompt(res.extractedText);
        if (res.analysis) {
          applyNewAnalysis(res.analysis);
        } else {
          await handleAnalyze(res.extractedText);
        }
      } else if (res.warning) {
        setAnalysis(null);
        setUploadError(res.warning);
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : String(err));
    } finally {
      window.setTimeout(() => setUploadProgress(null), 600);
    }
  };

  const handleRunSolution = async () => {
    if (!code.trim()) return;
    setRunningCode(true);
    setAnalyzeError(null);
    setTestResult(null);
    try {
      const res = await apiClient.executeTrace(code, language);
      setTrace(res);
      setStepIdx(0);
      onStepContextChange?.(code, language, res, 0, analysis?.title);
    } catch (err) {
      setTrace(null);
      setAnalyzeError(err instanceof Error ? err.message : 'Execution failed.');
    } finally {
      setRunningCode(false);
    }
  };

  const handleTestSolution = async () => {
    if (!code.trim()) return;
    setRunningCode(true);
    setAnalyzeError(null);
    setTestResult(null);
    try {
      const harness = language === 'python' ? analysis?.testHarnessCode?.python || '' : '';
      const res = await apiClient.testQuestionSolution(code, language, harness);
      setTrace(res.trace);
      setStepIdx(0);
      const harnessAvailable = res.harnessAvailable ?? Boolean(harness.trim());
      const errorMsg = res.error?.friendlyExplanation || res.error?.message;
      setTestResult({
        passed: Boolean(res.passed) && harnessAvailable,
        harnessAvailable,
        message: res.message || null,
        stdout: res.stdout,
        errorMsg,
      });
      onStepContextChange?.(code, language, res.trace, 0, analysis?.title);
    } catch (err) {
      setTrace(null);
      setTestResult(null);
      setAnalyzeError(err instanceof Error ? err.message : 'Test check failed.');
    } finally {
      setRunningCode(false);
    }
  };

  const handleStepChange = (idx: number) => {
    setStepIdx(idx);
    onStepContextChange?.(code, language, trace, idx, analysis?.title);
  };

  const activeSentence = analysis?.sentences[selectedSentenceIdx];
  const quizCorrect =
    quizSelection !== null &&
    analysis?.guidedQuestions[0] &&
    quizSelection === analysis.guidedQuestions[0].correctIndex;

  const currentStepMeta = TEACHING_STEPS[teachingStep - 1] || TEACHING_STEPS[0];

  // Keep the idle/error mascot static: an infinite animation on the landing
  // form consumes a main-thread frame budget that starves OCR uploads on
  // software rendered/low-power devices. The inline error banner still gives
  // the confused-upload guidance.
  const mayuraState: MayuraState = !analysis
    ? 'teaching'
    : teachingStep === 8 && quizSelection !== null
    ? quizCorrect
      ? 'correct_celebration'
      : 'incorrect_encouragement'
    : teachingStep === 5
    ? 'thinking'
    : 'teaching';

  return (
    <div className="space-y-5">
      {/* Header & Screenshot / Question Input */}
      <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-2 min-w-0 flex-1">
            <MayuraMascot
              state={mayuraState}
              message={uploadError ? 'Could you upload a sharper screenshot or type the text?' : analysis ? currentStepMeta.prompt : "Upload a screenshot or paste a question, and we'll go 1 step at a time."}
              size="xs"
              reducedMotion={reducedMotion}
            />
            <div className="flex items-center gap-2.5">
              <SectionLogo section="challenges" size={28} />
              <h2 className="text-lg sm:text-2xl font-extrabold text-[var(--ink-primary)]">
                Understand Any Coding Question Step by Step
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-[var(--ink-secondary)]">
              Upload a screenshot, PDF, DOCX, or paste a problem statement. Work sequentially through extraction, I/O specification, logic hints, and code verification.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setInterviewMode((m) => !m)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
              interviewMode
                ? 'border-[#D97706] bg-[#FFFBEB] text-[#92400E]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-muted)] text-[var(--ink-primary)]'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            {interviewMode ? 'Interview Timer: ON' : 'Interview Practice'}
          </button>
        </div>

        {/* Curated presets */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-[var(--ink-secondary)]">Try a sample:</span>
          {CURATED_QUESTIONS.map((q) => (
            <button
              key={q.id}
              type="button"
              onClick={() => {
                setUploadError(null);
                setPrompt(q.prompt);
                void handleAnalyze(q.prompt);
              }}
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:border-[#DC415F] transition-colors"
            >
              {q.title} <span className="ml-1 opacity-60">· {q.topic}</span>
            </button>
          ))}
        </div>

        {!openingDone ? (
          <FeatureOpeningScene
            scope="question_studio"
            reducedMotion={reducedMotion}
            onComplete={() => setOpeningDone(true)}
          />
        ) : (
          <MiniStudioHeader3D
            kind="question"
            kicker="UNDERSTAND A QUESTION · PROBLEM BOARD"
            title="Screenshot OCR & Guided Problem Breakdown"
            subtitle="Upload screenshots, PDFs, or problem text, verify extracted constraints, and trace solutions line by line."
            reducedMotion={reducedMotion}
          />
        )}

        {/* Real Drag-and-Drop Image / PDF / Text Upload */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            const file = e.dataTransfer.files?.[0];
            if (file) void processUploadedFile(file);
          }}
          className={`rounded-2xl border-2 border-dashed p-4 transition-colors ${
            dragActive
              ? 'border-[#DC415F] bg-[#DC415F]/8'
              : 'border-[var(--border-hairline)] bg-[var(--bg-muted)]'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#DC415F]/10 text-[#DC415F]">
                <ImageIcon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-[var(--ink-primary)]">
                  Upload a Question Screenshot, PDF, Word Doc, or Text File
                </div>
                <div className="text-[11px] text-[var(--ink-secondary)]">
                  Drag &amp; drop here, or browse (.png, .jpg, .webp, .pdf, .docx, .txt, .md)
                </div>
              </div>
            </div>

            <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#DC415F] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#B82E49]">
              <Upload className="h-3.5 w-3.5" />
              Choose File / Screenshot
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.webp,.bmp,.gif,.pdf,.docx,.txt,.md"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void processUploadedFile(file);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>
          </div>

          {uploadProgress !== null && (
            <div className="mt-3 space-y-1">
              <div className="flex justify-between text-[11px] font-semibold text-[#DC415F]">
                <span>Reading image/document text...</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-black/10">
                <div className="h-full bg-[#DC415F] transition-all duration-200" style={{ width: `${uploadProgress}%` }} />
              </div>
            </div>
          )}

          {uploadError && (
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-3 text-xs text-[#7F1D1D]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
              <span>{uploadError}</span>
            </div>
          )}

          {(uploadPreviewUrl || uploadInfo) && (
            <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5">
              {uploadPreviewUrl && (
                <img
                  src={uploadPreviewUrl}
                  alt="Uploaded question preview"
                  className="h-20 w-auto max-w-[160px] rounded-lg border border-[var(--border-hairline)] object-contain bg-black/5"
                />
              )}
              {uploadInfo && (
                <div className="text-xs space-y-0.5 min-w-0">
                  <div className="flex items-center gap-1.5 font-bold text-[var(--ink-primary)] truncate">
                    <FileText className="h-3.5 w-3.5 text-[#DC415F] shrink-0" />
                    <span className="truncate">{uploadInfo.filename}</span>
                  </div>
                  <div className="text-[11px] text-[var(--ink-secondary)]">
                    Engine: {uploadInfo.engine}
                    {uploadInfo.pageCount ? ` · ${uploadInfo.pageCount} page(s)` : ''}
                    {uploadInfo.width ? ` · ${uploadInfo.width}x${uploadInfo.height}px` : ''}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Editable Question Text */}
        <div className="space-y-2.5">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={4}
            placeholder="Paste any coding question here, or upload a screenshot above..."
            className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] p-3 text-base sm:text-sm leading-relaxed text-[var(--ink-primary)] focus:border-[#DC415F] focus:bg-[var(--bg-surface)] focus:outline-none"
          />
          {analyzeError && (
            <div className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-2.5 text-xs text-[#7F1D1D]">
              {analyzeError}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-[var(--ink-secondary)]">
              Original question text is preserved carefully across all 8 learning steps.
            </span>
            <button
              type="button"
              onClick={() => void handleAnalyze(prompt)}
              disabled={loading || !prompt.trim()}
              className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#DC415F] px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#B82E49] disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              {loading ? 'Preparing Step-by-Step Guide...' : 'Start Step-by-Step Lesson'}
            </button>
          </div>
        </div>
      </div>

      {/* Progressive 8-Step Interactive Teaching Workspace */}
      {analysis && (
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={SPRING_SNAPPY}
          className="space-y-4"
        >
          {/* Compact Problem Title + 8-Step Progress Bar */}
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[#DC415F] px-2.5 py-0.5 text-xs font-bold text-white">
                  {analysis.difficulty}
                </span>
                <h3 className="text-base sm:text-lg font-bold text-[var(--ink-primary)]">{analysis.title}</h3>
              </div>
              <button
                type="button"
                onClick={() =>
                  onOpenTutor(
                    `Help me understand "${analysis.title}" specifically on ${currentStepMeta.title}. Give me one short hint without giving away the whole solution.`
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DC415F]/35 bg-[#FDF2F4] dark:bg-[#2A151B]/50 px-3 py-1.5 text-xs font-semibold text-[#DC415F] dark:text-[#F5B0BE]"
              >
                <MessageSquare className="h-3.5 w-3.5" /> Ask AI Mentor About Step {teachingStep}
              </button>
            </div>

            {/* Clickable 8-Step Strip (Revisit any previous step) */}
            <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
              {TEACHING_STEPS.map((st) => {
                const isActive = st.id === teachingStep;
                const isPast = st.id < teachingStep;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setTeachingStep(st.id)}
                    className={`flex flex-col items-center justify-center rounded-xl border px-1.5 py-2 text-[11px] font-semibold transition-colors ${
                      isActive
                        ? 'border-[#DC415F] bg-[#DC415F] text-white'
                        : isPast
                        ? 'border-[#6EE7B7] bg-[#ECFDF5] text-[#065F46] dark:bg-[#064E3B]/40 dark:text-[#6EE7B7]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-muted)] text-[var(--ink-secondary)] hover:border-[#DC415F]'
                    }`}
                  >
                    <span className="font-bold">{st.id}</span>
                    <span className="truncate max-w-full text-[10px]">{st.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ONLY ONE TEACHING STEP SHOWN AT A TIME */}
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-6 space-y-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#DC415F]">
                  Teaching Step {teachingStep} of 8
                </div>
                <h4 className="text-base sm:text-lg font-extrabold text-[var(--ink-primary)]">
                  {currentStepMeta.title}
                </h4>
              </div>
              <span className="text-xs text-[var(--ink-secondary)]">{currentStepMeta.prompt}</span>
            </div>

            {/* STEP 1 — Understand the Question */}
            {teachingStep === 1 && (
              <div className="space-y-4">
                <div className="rounded-xl border border-[#93C5FD] bg-[#EFF6FF] dark:bg-[#1E3A8A]/30 p-4 space-y-1.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#1E3A8A] dark:text-[#93C5FD]">
                    What the Question Is Asking (Plain English)
                  </div>
                  <p className="text-sm font-semibold text-[#1E3A8A] dark:text-[#DBEAFE]">{analysis.coreGoal}</p>
                  <p className="text-xs sm:text-sm text-[#1E40AF] dark:text-[#BFDBFE]">{analysis.plainEnglishSummary}</p>
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  <div className="space-y-2 lg:col-span-7">
                    <div className="text-xs font-bold text-[var(--ink-secondary)] flex items-center gap-1.5">
                      <BookOpen className="h-3.5 w-3.5 text-[#DC415F]" />
                      Click any sentence from the original question to inspect it:
                    </div>
                    {analysis.sentences.map((s, idx) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSelectedSentenceIdx(idx)}
                        className={`w-full rounded-xl border p-3 text-left transition-colors ${
                          selectedSentenceIdx === idx
                            ? 'border-[#DC415F] bg-[#FDF2F4] dark:bg-[#2A151B]/40'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-muted)]'
                        }`}
                      >
                        <div className="mb-1 flex items-center justify-between">
                          <span className="rounded bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-bold uppercase text-[#DC415F] border border-[#DC415F]/30">
                            {s.role}
                          </span>
                          <ChevronRight className="h-3.5 w-3.5 text-[var(--ink-secondary)]" />
                        </div>
                        <p className="text-xs sm:text-sm text-[var(--ink-primary)]">{s.sentence}</p>
                      </button>
                    ))}
                  </div>

                  <div className="lg:col-span-5">
                    {activeSentence && (
                      <div className="rounded-xl border border-[#FCD34D] bg-[#FFFBEB] dark:bg-[#78350F]/30 p-4 space-y-2">
                        <div className="text-xs font-bold uppercase text-[#B45309] dark:text-[#FCD34D]">
                          Simple Translation
                        </div>
                        <p className="text-xs sm:text-sm leading-relaxed text-[#1C1917] dark:text-[#FEF3C7]">
                          {activeSentence.beginnerTranslation}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2 — Identify the Input */}
            {teachingStep === 2 && (
              <div className="space-y-4">
                <p className="text-sm text-[var(--ink-secondary)]">
                  Before thinking about code, look at the raw data entering our program from your question:
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {analysis.inputs.map((inp, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-[#93C5FD] bg-[#EFF6FF] dark:bg-[#1E3A8A]/30 p-4 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-sm font-bold text-[#1E3A8A] dark:text-[#DBEAFE]">
                          {inp.name}
                        </span>
                        <span className="rounded bg-white/80 dark:bg-black/30 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#1E40AF] dark:text-[#93C5FD]">
                          {inp.type}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-[#1E40AF] dark:text-[#BFDBFE]">{inp.description}</p>
                    </div>
                  ))}
                </div>
                {activeExample && (
                  <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] p-4 text-xs sm:text-sm">
                    <strong>Actual Input Sample:</strong>{' '}
                    <code className="font-mono font-bold text-[#DC415F]">{activeExample.inputDisplay}</code>
                  </div>
                )}
              </div>
            )}

            {/* STEP 3 — Understand the Expected Output */}
            {teachingStep === 3 && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {analysis.outputs.map((out, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-[#6EE7B7] bg-[#ECFDF5] dark:bg-[#064E3B]/30 p-4 space-y-1.5"
                    >
                      <div className="text-xs font-bold uppercase text-[#065F46] dark:text-[#6EE7B7]">
                        Expected Output ({out.type})
                      </div>
                      <p className="text-sm text-[#065F46] dark:text-[#D1FAE5]">{out.description}</p>
                    </div>
                  ))}
                  {activeExample && (
                    <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] p-4 space-y-1">
                      <div className="text-xs font-bold uppercase text-[var(--ink-secondary)]">
                        Input -&gt; Output Connection
                      </div>
                      <div className="font-mono text-xs sm:text-sm font-bold text-[var(--ink-primary)]">
                        {activeExample.inputDisplay} =&gt; {activeExample.outputDisplay}
                      </div>
                      <p className="text-xs text-[var(--ink-secondary)]">{activeExample.explanation}</p>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-bold text-[var(--ink-secondary)]">Rules &amp; Constraints to Respect:</div>
                  {analysis.constraints.map((c, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] p-3 text-xs"
                    >
                      <strong className="text-[var(--ink-primary)]">{c.rule}</strong>
                      <div className="mt-0.5 text-[var(--ink-secondary)]">{c.whyItMatters}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* STEP 4 — Introduce Important Concepts (One Concept Card at a Time) */}
            {teachingStep === 4 && (
              <div className="space-y-4">
                {analysis.terminology.length > 0 ? (
                  <>
                    <div className="flex flex-wrap gap-2">
                      {analysis.terminology.map((term, i) => (
                        <button
                          key={term.term}
                          type="button"
                          onClick={() => setActiveTermIdx(i)}
                          className={`rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
                            activeTermIdx === i
                              ? 'bg-[#6B21A8] text-white'
                              : 'border border-[#D8B4FE] bg-[#FAF5FF] text-[#6B21A8]'
                          }`}
                        >
                          {term.term}
                        </button>
                      ))}
                    </div>

                    {analysis.terminology[activeTermIdx] && (
                      <div className="rounded-2xl border border-[#D8B4FE] bg-[#FAF5FF] dark:bg-[#3B0764]/30 p-5 space-y-3">
                        <div className="text-base font-extrabold text-[#581C87] dark:text-[#E9D5FF]">
                          {analysis.terminology[activeTermIdx].term}
                        </div>
                        <p className="text-sm leading-relaxed text-[#1C1917] dark:text-[#F3E8FF]">
                          {analysis.terminology[activeTermIdx].beginnerDefinition}
                        </p>
                        <div className="rounded-xl bg-white dark:bg-[#1E1B4B]/50 border border-[#E9D5FF] p-3 text-xs text-[#6B21A8] dark:text-[#E9D5FF]">
                          <strong>Everyday Analogy:</strong> {analysis.terminology[activeTermIdx].visualAnalogy}
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-sm text-[var(--ink-secondary)]">
                    This problem uses only standard variables, loops, and conditions — no tricky special terms needed!
                  </p>
                )}
              </div>
            )}

            {/* STEP 5 — Think Through the Logic (Hints Only, Solution Still Hidden!) */}
            {teachingStep === 5 && (
              <div className="space-y-4">
                <div className="rounded-xl border border-[#FCD34D] bg-[#FFFBEB] dark:bg-[#78350F]/30 p-4 space-y-2">
                  <div className="text-xs font-bold uppercase text-[#92400E] dark:text-[#FCD34D]">
                    Guided Intuition (Try Solving in Your Head First)
                  </div>
                  <p className="text-sm text-[#78350F] dark:text-[#FEF3C7]">
                    {analysis.approaches[0]?.intuition || 'Notice what changes at each step as you examine one item at a time.'}
                  </p>
                </div>

                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-[#B45309] dark:text-[#FCD34D]">
                      <Lightbulb className="h-4 w-4" />
                      Small Hints Unlocked ({Math.min(revealedHints, analysis.hints.length)}/{analysis.hints.length})
                    </span>
                    {revealedHints < analysis.hints.length && (
                      <button
                        type="button"
                        onClick={() => setRevealedHints((h) => h + 1)}
                        className="rounded-xl border border-[#FCD34D] bg-[#FFFBEB] px-3 py-1.5 text-xs font-bold text-[#92400E]"
                      >
                        Show Next Hint
                      </button>
                    )}
                  </div>
                  {analysis.hints.slice(0, revealedHints).map((h, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs sm:text-sm text-[#78350F]"
                    >
                      <strong>Hint {i + 1}:</strong> {h}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* STEP 6 — Walk Through an Example */}
            {teachingStep === 6 && activeExample && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-semibold text-[var(--ink-secondary)]">
                    {activeExample.explanation}
                  </span>
                  <span className="rounded-lg bg-[var(--bg-muted)] px-2.5 py-1 font-mono text-xs font-bold text-[var(--ink-primary)]">
                    {activeExample.inputDisplay} -&gt; {activeExample.outputDisplay}
                  </span>
                </div>

                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#DC415F] dark:text-[#F5B0BE]">
                    <span>
                      Stage {exampleStepIdx + 1}/{exampleTotalSteps}: {activeExample.steps[exampleStepIdx]?.label}
                    </span>
                    <span className="font-mono text-[11px] opacity-75">
                      {((exampleTotalSteps * 1.6) / exampleSpeed).toFixed(1)}s
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {Array.isArray(activeExample.steps[exampleStepIdx]?.state?.nodes) &&
                      (activeExample.steps[exampleStepIdx].state.nodes as unknown[]).map((val, i) => (
                        <React.Fragment key={i}>
                          <motion.div
                            layout={!reducedMotion}
                            className={`flex items-center rounded-xl border-2 px-3.5 py-2 font-mono text-sm font-bold ${
                              activeExample.steps[exampleStepIdx].state.curr === i
                                ? 'border-[#9333EA] bg-[#FAF5FF] text-[#581C87]'
                                : 'border-[#E5DFD5] bg-white text-[#1C1917]'
                            }`}
                          >
                            {val === null ? 'null' : String(val)}
                          </motion.div>
                          {activeExample.visualType === 'linked_list' &&
                            i < (activeExample.steps[exampleStepIdx].state.nodes as unknown[]).length - 1 && (
                              <span className="text-sm font-bold text-[#9333EA]">-&gt;</span>
                            )}
                        </React.Fragment>
                      ))}
                    {Array.isArray(activeExample.steps[exampleStepIdx]?.state?.dp) &&
                      (activeExample.steps[exampleStepIdx].state.dp as number[]).map((val, i) => (
                        <div key={i} className="flex flex-col items-center rounded-lg border border-[#A5B4FC] bg-white px-3 py-1.5 text-[#1C1917]">
                          <span className="text-[10px] text-[#4F46E5]">step {i}</span>
                          <span className="font-mono text-sm font-bold">{val}</span>
                        </div>
                      ))}
                    {Array.isArray(activeExample.steps[exampleStepIdx]?.state?.nums) &&
                      (activeExample.steps[exampleStepIdx].state.nums as number[]).map((val, i) => (
                        <div
                          key={i}
                          className={`flex flex-col items-center rounded-lg border px-3 py-1.5 text-[#1C1917] ${
                            activeExample.steps[exampleStepIdx].state.index === i
                              ? 'border-[#DC415F] bg-[#FCE7EB]'
                              : 'border-[#93C5FD] bg-white'
                          }`}
                        >
                          <span className="text-[10px] text-[#2563EB]">idx {i}</span>
                          <span className="font-mono text-sm font-bold">{val}</span>
                        </div>
                      ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setExamplePlaying(false);
                        setExampleStepIdx(0);
                      }}
                      title="Replay"
                      className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-muted)] p-2"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={exampleStepIdx === 0}
                      onClick={() => {
                        setExamplePlaying(false);
                        setExampleStepIdx((i) => Math.max(0, i - 1));
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
                    >
                      <SkipBack className="h-3.5 w-3.5" /> Prev
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (exampleStepIdx >= exampleTotalSteps - 1) setExampleStepIdx(0);
                        setExamplePlaying((p) => !p);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#DC415F] px-3.5 py-1.5 text-xs font-semibold text-white"
                    >
                      {examplePlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      {examplePlaying ? 'Pause' : 'Play'}
                    </button>
                    <button
                      type="button"
                      disabled={exampleStepIdx >= exampleTotalSteps - 1}
                      onClick={() => {
                        setExamplePlaying(false);
                        setExampleStepIdx((i) => Math.min(exampleTotalSteps - 1, i + 1));
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#1C1917] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
                    >
                      Next <SkipForward className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1 text-[11px]">
                    {[0.5, 1, 1.5, 2].map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => setExampleSpeed(spd)}
                        className={`rounded px-2 py-1 font-bold ${
                          exampleSpeed === spd ? 'bg-[#DC415F] text-white' : 'bg-[var(--bg-muted)] text-[var(--ink-secondary)]'
                        }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 7 — Write the Solution (Pseudocode First -> Reveal Interactive Editor Gradually) */}
            {teachingStep === 7 && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setCodeStage('pseudocode')}
                    className={`rounded-xl px-3.5 py-2 text-xs font-bold ${
                      codeStage === 'pseudocode'
                        ? 'bg-[#DC415F] text-white'
                        : 'border border-[var(--border-hairline)] bg-[var(--bg-muted)] text-[var(--ink-primary)]'
                    }`}
                  >
                    1. Step-by-Step Pseudocode Plan
                  </button>
                  <button
                    type="button"
                    onClick={() => setCodeStage('editor')}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ${
                      codeStage === 'editor'
                        ? 'bg-[#DC415F] text-white'
                        : 'border border-[var(--border-hairline)] bg-[var(--bg-muted)] text-[var(--ink-primary)]'
                    }`}
                  >
                    <Code2 className="h-3.5 w-3.5" />
                    2. Open Solution Editor &amp; Live Animator
                  </button>
                </div>

                {codeStage === 'pseudocode' && (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {analysis.approaches.map((ap, i) => (
                      <div key={i} className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] p-4 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[var(--ink-primary)]">{ap.name}</span>
                          <span className="rounded bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px] text-[#DC415F] border border-[var(--border-hairline)]">
                            {ap.timeComplexity} · {ap.spaceComplexity}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--ink-secondary)]">{ap.intuition}</p>
                        <ol className="list-decimal pl-4 space-y-1 font-mono text-[11px] text-[var(--ink-primary)]">
                          {ap.pseudocodeSteps.map((ps, idx) => (
                            <li key={idx}>{ps}</li>
                          ))}
                        </ol>
                      </div>
                    ))}
                  </div>
                )}

                {codeStage === 'editor' && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[var(--ink-primary)]">Language:</span>
                        {(['python', 'javascript'] as const).map((lang) => (
                          <button
                            key={lang}
                            type="button"
                            onClick={() => {
                              setLanguage(lang);
                              setCode(analysis.starterCode[lang] || '');
                              setTrace(null);
                              setStepIdx(0);
                              setTestResult(null);
                              setAnalyzeError(null);
                            }}
                            className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize ${
                              language === lang
                                ? 'bg-[#DC415F] text-white'
                                : 'bg-[var(--bg-muted)] text-[var(--ink-secondary)]'
                            }`}
                          >
                            {lang}
                          </button>
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleRunSolution()}
                          disabled={runningCode}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
                        >
                          <Play className="h-3.5 w-3.5" />
                          {runningCode ? 'Tracing...' : 'Run & Animate'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleTestSolution()}
                          disabled={runningCode}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#059669] px-4 py-2 text-xs font-semibold text-white hover:bg-[#047857]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Run Tests
                        </button>
                      </div>
                    </div>

                    {testResult && (
                      <div
                        role={testResult.harnessAvailable && !testResult.passed ? 'alert' : 'status'}
                        className={`rounded-xl border p-3 text-xs font-semibold ${
                          !testResult.harnessAvailable
                            ? 'border-[#FCD34D] bg-[#FFFBEB] text-[#92400E]'
                            : testResult.passed
                            ? 'border-[#6EE7B7] bg-[#ECFDF5] text-[#065F46]'
                            : 'border-[#FCA5A5] bg-[#FEF2F2] text-[#7F1D1D]'
                        }`}
                      >
                        {!testResult.harnessAvailable
                          ? testResult.message ||
                            'Automated tests are not available for this solution yet. Use Run & Animate to inspect the trace below.'
                          : testResult.passed
                          ? 'All test cases passed! Watch the step-by-step execution trace below.'
                          : `Test check failed: ${testResult.errorMsg || 'Output did not match expected assertion.'}`}
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
                      <div className="xl:col-span-5 min-w-0">
                        <CodeEditorPane
                          code={code}
                          language={language}
                          activeLine={trace?.events[stepIdx]?.line}
                          errorLine={trace?.error?.line}
                          onChange={(next) => {
                            setCode(next);
                            setTrace(null);
                            setStepIdx(0);
                            setTestResult(null);
                          }}
                          themeMode={themeMode}
                        />
                      </div>
                      <div className="xl:col-span-7 min-w-0">
                        <ExecutionStageOrchestrator
                          trace={trace}
                          level={level}
                          currentStepIndex={stepIdx}
                          onStepChange={handleStepChange}
                          reducedMotion={reducedMotion}
                          onOpenTutor={(q) => onOpenTutor(q)}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* STEP 8 — Check Understanding */}
            {teachingStep === 8 && (
              <div className="space-y-4">
                {analysis.guidedQuestions[0] && (
                  <div className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] p-4">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase text-[#059669]">
                      <HelpCircle className="h-4 w-4" />
                      Confirm Your Understanding
                    </div>
                    <p className="text-sm font-semibold text-[var(--ink-primary)]">
                      {analysis.guidedQuestions[0].question}
                    </p>
                    <div className="space-y-2">
                      {analysis.guidedQuestions[0].options.map((opt, i) => {
                        const picked = quizSelection === i;
                        const isCorrect = i === analysis.guidedQuestions[0].correctIndex;
                        return (
                          <button
                            key={i}
                            type="button"
                            onClick={() => {
                              setQuizSelection(i);
                            }}
                            className={`w-full rounded-xl border px-3.5 py-2.5 text-left text-xs sm:text-sm transition-colors ${
                              picked
                                ? isCorrect
                                  ? 'border-[#059669] bg-[#ECFDF5] text-[#065F46] font-semibold'
                                  : 'border-[#DC2626] bg-[#FEF2F2] text-[#7F1D1D]'
                                : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:border-[#DC415F]'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    {quizSelection !== null && (
                      <div
                        className={`rounded-xl border p-3 text-xs sm:text-sm ${
                          quizCorrect
                            ? 'border-[#6EE7B7] bg-[#ECFDF5] text-[#065F46]'
                            : 'border-[#FCD34D] bg-[#FFFBEB] text-[#92400E]'
                        }`}
                      >
                        <strong>{quizCorrect ? 'Nice work! ' : "Almost! Let's review: "}</strong>
                        {analysis.guidedQuestions[0].explanation}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Step Navigation Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-4">
              <button
                type="button"
                disabled={teachingStep <= 1}
                onClick={() => setTeachingStep((s) => Math.max(1, s - 1))}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] px-4 py-2.5 text-xs font-bold text-[var(--ink-primary)] disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" /> Previous Step
              </button>

              {teachingStep < 8 ? (
                <button
                  type="button"
                  onClick={() => setTeachingStep((s) => Math.min(8, s + 1))}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC415F] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#B82E49]"
                >
                  Next Step: {TEACHING_STEPS[teachingStep]?.shortLabel} <ChevronRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setTeachingStep(1)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#DC415F] bg-[#FDF2F4] px-4 py-2.5 text-xs font-bold text-[#DC415F]"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Review from Step 1
                </button>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </div>
  );
};
