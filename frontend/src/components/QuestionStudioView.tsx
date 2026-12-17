import React, { useState } from 'react';
import { motion } from 'framer-motion';
import confetti from 'canvas-confetti';
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  Compass,
  HelpCircle,
  Lightbulb,
  Play,
  Sparkles,
} from 'lucide-react';
import type {
  ExecutionTraceResponse,
  LearningLevel,
  ProgrammingLanguage,
  QuestionAnalysisResponse,
} from '@shared/types';
import { CURATED_QUESTIONS } from '@shared/samples';
import { SPRING_SNAPPY } from '@engine/themeTokens';
import { apiClient } from '../services/api';
import { CodeEditorPane } from './CodeEditorPane';
import { ExecutionStageOrchestrator } from './visualizers/ExecutionStageOrchestrator';

interface Props {
  level: LearningLevel;
  reducedMotion: boolean;
  onOpenTutor: (prompt?: string) => void;
  onStepContextChange?: (code: string, lang: ProgrammingLanguage, trace: ExecutionTraceResponse | null, step: number, title?: string) => void;
}

export const QuestionStudioView: React.FC<Props> = ({
  level,
  reducedMotion,
  onOpenTutor,
  onStepContextChange,
}) => {
  const [prompt, setPrompt] = useState(CURATED_QUESTIONS[0].prompt);
  const [analysis, setAnalysis] = useState<QuestionAnalysisResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedSentenceIdx, setSelectedSentenceIdx] = useState(0);
  const [exampleStepIdx, setExampleStepIdx] = useState(0);
  const [revealedHints, setRevealedHints] = useState(0);
  const [showSolutionEditor, setShowSolutionEditor] = useState(false);
  const [quizSelection, setQuizSelection] = useState<number | null>(null);
  const [language, setLanguage] = useState<ProgrammingLanguage>('python');
  const [code, setCode] = useState('');
  const [trace, setTrace] = useState<ExecutionTraceResponse | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [runningCode, setRunningCode] = useState(false);
  const [interviewMode, setInterviewMode] = useState(false);

  const handleAnalyze = async (textToAnalyze = prompt) => {
    setLoading(true);
    try {
      const res = await apiClient.analyzeQuestion(textToAnalyze);
      setAnalysis(res);
      setSelectedSentenceIdx(0);
      setExampleStepIdx(0);
      setRevealedHints(0);
      setQuizSelection(null);
      setShowSolutionEditor(false);
      setCode(res.starterCode.python);
      setTrace(null);
    } finally {
      setLoading(false);
    }
  };

  const handleRunSolution = async () => {
    if (!code.trim()) return;
    setRunningCode(true);
    try {
      const res = await apiClient.executeTrace(code, language);
      setTrace(res);
      setStepIdx(0);
      onStepContextChange?.(code, language, res, 0, analysis?.title);
      if (res.success && !reducedMotion) {
        confetti({ particleCount: 40, spread: 55, origin: { y: 0.7 } });
      }
    } finally {
      setRunningCode(false);
    }
  };

  const handleStepChange = (idx: number) => {
    setStepIdx(idx);
    onStepContextChange?.(code, language, trace, idx, analysis?.title);
  };

  const activeSentence = analysis?.sentences[selectedSentenceIdx];
  const activeExample = analysis?.examples[0];

  return (
    <div className="space-y-6">
      {/* Header & Curated Problems Strip */}
      <div className="rounded-2xl border border-[#E5DFD5] bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#1E3A8A]">
              <Compass className="h-3.5 w-3.5" />
              Guided Problem Comprehension &amp; LeetCode Studio
            </span>
            <h2 className="mt-2 text-xl font-bold text-[#1C1917]">
              Understand the Question Before Writing Code
            </h2>
            <p className="text-sm text-[#57534E]">
              Paste any coding problem. We break down every sentence, teach unfamiliar terms visually, and guide your thinking step by step.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setInterviewMode((m) => !m)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
              interviewMode
                ? 'border-[#D97706] bg-[#FFFBEB] text-[#92400E]'
                : 'border-[#E5DFD5] bg-[#FAF8F5] text-[#44403C]'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            {interviewMode ? 'Interview Mode Active' : 'Switch to Interview Mode'}
          </button>
        </div>

        {/* Curated presets */}
        <div className="mt-4 flex flex-wrap gap-2">
          {CURATED_QUESTIONS.map((q) => (
            <button
              key={q.id}
              type="button"
              onClick={() => {
                setPrompt(q.prompt);
                void handleAnalyze(q.prompt);
              }}
              className="rounded-xl border border-[#E5DFD5] bg-[#FAF8F5] px-3 py-1.5 text-xs font-semibold text-[#1C1917] hover:border-[#2563EB] hover:bg-[#EFF6FF] transition-colors"
            >
              {q.title} <span className="ml-1 text-[#78716C]">• {q.topic}</span>
            </button>
          ))}
        </div>

        {/* Question Paste Area */}
        <div className="mt-4 space-y-3">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={5}
            placeholder="Paste any LeetCode, homework, or interview programming question here..."
            className="w-full rounded-xl border border-[#E5DFD5] bg-[#FAF8F5] p-3.5 text-sm leading-relaxed text-[#1C1917] focus:border-[#2563EB] focus:bg-white focus:outline-none"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-[#78716C]">
              Tip: We deliberately hold back the final code until you inspect the breakdown!
            </span>
            <button
              type="button"
              onClick={() => void handleAnalyze(prompt)}
              disabled={loading || !prompt.trim()}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#1D4ED8] disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              {loading ? 'Breaking Down Question...' : 'Analyze Question Visually'}
            </button>
          </div>
        </div>
      </div>

      {/* Analysis Journey */}
      {analysis && (
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={SPRING_SNAPPY}
          className="space-y-6"
        >
          {/* Core Goal Banner */}
          <div className="rounded-2xl border border-[#93C5FD] bg-[#EFF6FF] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-[#2563EB] px-2.5 py-0.5 text-xs font-bold text-white">
                  {analysis.difficulty}
                </span>
                <h3 className="text-lg font-bold text-[#1E3A8A]">{analysis.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => onOpenTutor(`Help me understand the goal of "${analysis.title}" simply.`)}
                className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#1E3A8A] border border-[#BFDBFE] hover:bg-[#DBEAFE]"
              >
                Ask Tutor About This Problem
              </button>
            </div>
            <p className="mt-2 text-sm font-medium text-[#1E3A8A]">
              <strong>Actual Requirement:</strong> {analysis.coreGoal}
            </p>
            <p className="mt-1 text-sm text-[#1E40AF]">{analysis.plainEnglishSummary}</p>
          </div>

          {/* Step 1: Sentence-by-Sentence Clickable Breakdown */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="space-y-3 rounded-2xl border border-[#E5DFD5] bg-white p-5 lg:col-span-7">
              <h4 className="flex items-center gap-2 text-sm font-bold text-[#1C1917]">
                <BookOpen className="h-4 w-4 text-[#2563EB]" />
                1. Click Any Sentence to Decode What It Means
              </h4>
              <div className="space-y-2">
                {analysis.sentences.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSelectedSentenceIdx(idx)}
                    className={`w-full rounded-xl border p-3 text-left transition-all ${
                      selectedSentenceIdx === idx
                        ? 'border-[#2563EB] bg-[#EFF6FF] ring-2 ring-[#DBEAFE]'
                        : 'border-[#E5DFD5] bg-[#FAF8F5] hover:bg-white'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between">
                      <span className="rounded bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#2563EB] border border-[#DBEAFE]">
                        {s.role}
                      </span>
                      <ChevronRight className="h-3.5 w-3.5 text-[#78716C]" />
                    </div>
                    <p className="text-sm text-[#1C1917]">{s.sentence}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Active Sentence Explanation & I/O/Constraints */}
            <div className="space-y-4 lg:col-span-5">
              {activeSentence && (
                <div className="rounded-2xl border border-[#FCD34D] bg-[#FFFBEB] p-4">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#B45309]">
                    Plain-English Translation
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#1C1917]">
                    {activeSentence.beginnerTranslation}
                  </p>
                  {activeSentence.highlightedTerms.length > 0 && (
                    <div className="mt-3 space-y-1.5">
                      <div className="text-[11px] font-bold text-[#92400E]">Key Terms Found Here:</div>
                      {activeSentence.highlightedTerms.map((t) => (
                        <div key={t.term} className="rounded-lg bg-white p-2 text-xs border border-[#FDE68A]">
                          <strong className="text-[#B45309]">{t.term}:</strong> {t.meaning}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="rounded-2xl border border-[#E5DFD5] bg-white p-4 space-y-3">
                <h4 className="text-sm font-bold text-[#1C1917]">2. Inputs, Outputs &amp; Constraints</h4>
                <div className="space-y-2 text-xs">
                  {analysis.inputs.map((inp, i) => (
                    <div key={i} className="rounded-lg bg-[#EFF6FF] p-2.5 text-[#1E3A8A]">
                      <strong>Input `{inp.name}`</strong> ({inp.type}): {inp.description}
                    </div>
                  ))}
                  {analysis.outputs.map((out, i) => (
                    <div key={i} className="rounded-lg bg-[#ECFDF5] p-2.5 text-[#065F46]">
                      <strong>Output</strong> ({out.type}): {out.description}
                    </div>
                  ))}
                  {analysis.constraints.map((c, i) => (
                    <div key={i} className="rounded-lg bg-[#FAF8F5] p-2.5 text-[#44403C] border border-[#E5DFD5]">
                      <strong>Constraint:</strong> {c.rule}
                      <div className="mt-0.5 text-[11px] text-[#78716C]">{c.whyItMatters}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Step 3: Terminology Builder (Never Assume Prior Knowledge) */}
          {analysis.terminology.length > 0 && (
            <div className="rounded-2xl border border-[#D8B4FE] bg-[#FAF5FF] p-5">
              <h4 className="text-sm font-bold text-[#581C87]">
                3. Essential Words Explained From Scratch
              </h4>
              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                {analysis.terminology.map((term) => (
                  <div key={term.term} className="rounded-xl border border-[#E9D5FF] bg-white p-3.5 shadow-2xs">
                    <div className="text-sm font-bold text-[#6B21A8]">{term.term}</div>
                    <p className="mt-1 text-xs leading-relaxed text-[#1C1917]">{term.beginnerDefinition}</p>
                    <p className="mt-2 rounded-lg bg-[#FAF5FF] p-2 text-[11px] text-[#7E22CE]">
                      <strong>Analogy:</strong> {term.visualAnalogy}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Step 4: Animated Sample Walkthrough + Guided Comprehension Check */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {activeExample && (
              <div className="rounded-2xl border border-[#E5DFD5] bg-white p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-[#1C1917]">4. Visual Example Walkthrough</h4>
                  <span className="rounded bg-[#F3EFE9] px-2 py-0.5 font-mono text-xs text-[#44403C]">
                    {activeExample.inputDisplay} → {activeExample.outputDisplay}
                  </span>
                </div>
                <p className="text-xs text-[#57534E]">{activeExample.explanation}</p>

                {/* Render live visual nodes/cells for the selected example step */}
                <div className="rounded-xl border border-[#E5DFD5] bg-[#FAF8F5] p-4">
                  <div className="mb-3 text-xs font-semibold text-[#2563EB]">
                    Step {exampleStepIdx + 1}/{activeExample.steps.length}:{' '}
                    {activeExample.steps[exampleStepIdx]?.label}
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
                              <span className="text-sm font-bold text-[#9333EA]">→</span>
                            )}
                        </React.Fragment>
                      ))}
                    {Array.isArray(activeExample.steps[exampleStepIdx]?.state?.dp) &&
                      (activeExample.steps[exampleStepIdx].state.dp as number[]).map((val, i) => (
                        <div key={i} className="flex flex-col items-center rounded-lg border border-[#A5B4FC] bg-white px-3 py-1.5">
                          <span className="text-[10px] text-[#4F46E5]">step {i}</span>
                          <span className="font-mono text-sm font-bold">{val}</span>
                        </div>
                      ))}
                    {Array.isArray(activeExample.steps[exampleStepIdx]?.state?.nums) &&
                      (activeExample.steps[exampleStepIdx].state.nums as number[]).map((val, i) => (
                        <div key={i} className="flex flex-col items-center rounded-lg border border-[#93C5FD] bg-white px-3 py-1.5">
                          <span className="text-[10px] text-[#2563EB]">idx {i}</span>
                          <span className="font-mono text-sm font-bold">{val}</span>
                        </div>
                      ))}
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={exampleStepIdx === 0}
                    onClick={() => setExampleStepIdx((i) => Math.max(0, i - 1))}
                    className="rounded-lg border border-[#E5DFD5] px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
                  >
                    Previous Step
                  </button>
                  <button
                    type="button"
                    disabled={exampleStepIdx >= activeExample.steps.length - 1}
                    onClick={() => setExampleStepIdx((i) => Math.min(activeExample.steps.length - 1, i + 1))}
                    className="rounded-lg bg-[#1C1917] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
                  >
                    Next Visual Step
                  </button>
                </div>
              </div>
            )}

            {/* Guided Question & Progressive Hints */}
            <div className="space-y-4 rounded-2xl border border-[#E5DFD5] bg-white p-5">
              <h4 className="flex items-center gap-2 text-sm font-bold text-[#1C1917]">
                <HelpCircle className="h-4 w-4 text-[#059669]" />
                5. Check Your Thinking Before Coding
              </h4>

              {analysis.guidedQuestions[0] && (
                <div className="space-y-2 rounded-xl border border-[#E5DFD5] bg-[#FAF8F5] p-3.5">
                  <p className="text-xs font-semibold text-[#1C1917]">{analysis.guidedQuestions[0].question}</p>
                  <div className="space-y-1.5">
                    {analysis.guidedQuestions[0].options.map((opt, i) => {
                      const picked = quizSelection === i;
                      const isCorrect = i === analysis.guidedQuestions[0].correctIndex;
                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setQuizSelection(i)}
                          className={`w-full rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                            picked
                              ? isCorrect
                                ? 'border-[#059669] bg-[#ECFDF5] text-[#065F46] font-semibold'
                                : 'border-[#DC2626] bg-[#FEF2F2] text-[#7F1D1D]'
                              : 'border-[#E5DFD5] bg-white hover:bg-[#F3EFE9]'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  {quizSelection !== null && (
                    <p className="pt-1 text-xs text-[#065F46]">
                      <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" />
                      {analysis.guidedQuestions[0].explanation}
                    </p>
                  )}
                </div>
              )}

              {/* Progressive Hints */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-[#B45309]">
                    <Lightbulb className="h-3.5 w-3.5" />
                    Contextual Hints ({revealedHints}/{analysis.hints.length})
                  </span>
                  {revealedHints < analysis.hints.length && (
                    <button
                      type="button"
                      onClick={() => setRevealedHints((h) => h + 1)}
                      className="rounded-lg border border-[#FCD34D] bg-[#FFFBEB] px-2.5 py-1 text-xs font-semibold text-[#92400E]"
                    >
                      Reveal Next Hint
                    </button>
                  )}
                </div>
                {analysis.hints.slice(0, revealedHints).map((h, i) => (
                  <div key={i} className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-2.5 text-xs text-[#78350F]">
                    Hint #{i + 1}: {h}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Step 6: Approaches, Pseudocode & Unlock Solution Studio */}
          <div className="rounded-2xl border border-[#E5DFD5] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-[#1C1917]">
                6. Solution Approaches &amp; Pseudocode Builder
              </h4>
              <button
                type="button"
                onClick={() => setShowSolutionEditor((s) => !s)}
                className="rounded-xl bg-[#059669] px-4 py-2 text-xs font-semibold text-white hover:bg-[#047857]"
              >
                {showSolutionEditor ? 'Hide Interactive Code Studio' : 'Build & Visualize Code Solution →'}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {analysis.approaches.map((ap, i) => (
                <div key={i} className="rounded-xl border border-[#E5DFD5] bg-[#FAF8F5] p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#1C1917]">{ap.name}</span>
                    <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] text-[#2563EB] border border-[#E5DFD5]">
                      {ap.timeComplexity} | {ap.spaceComplexity}
                    </span>
                  </div>
                  <p className="text-xs text-[#57534E]">{ap.intuition}</p>
                  <ol className="list-decimal pl-4 space-y-0.5 font-mono text-[11px] text-[#44403C]">
                    {ap.pseudocodeSteps.map((ps, idx) => (
                      <li key={idx}>{ps}</li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>

            {showSolutionEditor && (
              <div className="space-y-4 pt-2 border-t border-[#E5DFD5]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#1C1917]">Language:</span>
                    {(['python', 'javascript'] as const).map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => {
                          setLanguage(lang);
                          setCode(analysis.starterCode[lang]);
                        }}
                        className={`rounded-lg px-3 py-1 text-xs font-semibold capitalize ${
                          language === lang ? 'bg-[#1C1917] text-white' : 'bg-[#F3EFE9] text-[#57534E]'
                        }`}
                      >
                        {lang}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRunSolution()}
                    disabled={runningCode}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
                  >
                    <Play className="h-3.5 w-3.5" />
                    {runningCode ? 'Executing...' : 'Run & Animate Solution'}
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
                  <div className="xl:col-span-5">
                    <CodeEditorPane
                      code={code}
                      language={language}
                      activeLine={trace?.events[stepIdx]?.line}
                      errorLine={trace?.error?.line}
                      onChange={setCode}
                      height="360px"
                    />
                  </div>
                  <div className="xl:col-span-7">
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
        </motion.div>
      )}
    </div>
  );
};
