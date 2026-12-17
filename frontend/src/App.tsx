import React, { useState } from 'react';
import {
  BookOpen,
  Bot,
  Code2,
  Compass,
  Eye,
  Home,
  Layers,
  Menu,
  X,
} from 'lucide-react';
import type { ExecutionTraceResponse, LearningLevel, ProgrammingLanguage } from '@shared/types';
import { prefersReducedMotion } from '@engine/themeTokens';
import { HomeView } from './components/HomeView';
import { QuestionStudioView } from './components/QuestionStudioView';
import { CodeExplorerView } from './components/CodeExplorerView';
import { PlaygroundsView } from './components/PlaygroundsView';
import { LearningToolsView } from './components/LearningToolsView';
import { TutorDrawer } from './components/TutorDrawer';

type NavView = 'home' | 'question' | 'code' | 'playgrounds' | 'tools';

export function App() {
  const [view, setView] = useState<NavView>('home');
  const [level, setLevel] = useState<LearningLevel>('beginner');
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => prefersReducedMotion());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Shared context for the AI Tutor
  const [tutorOpen, setTutorOpen] = useState(false);
  const [tutorInitialPrompt, setTutorInitialPrompt] = useState<string | undefined>(undefined);
  const [ctxCode, setCtxCode] = useState('');
  const [ctxLang, setCtxLang] = useState<ProgrammingLanguage>('python');
  const [ctxTrace, setCtxTrace] = useState<ExecutionTraceResponse | null>(null);
  const [ctxStepIdx, setCtxStepIdx] = useState(0);
  const [ctxProblemTitle, setCtxProblemTitle] = useState<string | undefined>(undefined);

  const openTutor = (prompt?: string) => {
    setTutorInitialPrompt(prompt);
    setTutorOpen(true);
  };

  const navItems: Array<{ id: NavView; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: 'Home', icon: <Home className="h-4 w-4" /> },
    { id: 'question', label: 'Understand a Question', icon: <Compass className="h-4 w-4" /> },
    { id: 'code', label: 'Understand My Code', icon: <Code2 className="h-4 w-4" /> },
    { id: 'playgrounds', label: 'Playgrounds', icon: <Layers className="h-4 w-4" /> },
    { id: 'tools', label: 'Practice & Glossary', icon: <BookOpen className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1C1917]">
      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-[#E5DFD5] bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => setView('home')}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1C1917] text-white font-display text-sm font-extrabold">
              CS
            </div>
            <div>
              <span className="font-display text-base font-extrabold tracking-tight text-[#1C1917]">
                CodeSight
              </span>
              <span className="hidden sm:block text-[11px] text-[#78716C]">
                Visual Programming Studio
              </span>
            </div>
          </button>

          {/* Desktop Navigation */}
          <nav className="hidden items-center gap-1 lg:flex">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                  view === item.id
                    ? 'bg-[#1C1917] text-white'
                    : 'text-[#57534E] hover:bg-[#F3EFE9] hover:text-[#1C1917]'
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </nav>

          {/* Right Controls: Level Switcher, Reduced Motion, Tutor */}
          <div className="flex items-center gap-2">
            <select
              value={level}
              onChange={(e) => setLevel(e.target.value as LearningLevel)}
              aria-label="Explanation depth level"
              className="hidden sm:block rounded-xl border border-[#E5DFD5] bg-[#FAF8F5] px-2.5 py-1.5 text-xs font-semibold text-[#1C1917]"
            >
              <option value="beginner">Beginner (Zero Jargon)</option>
              <option value="intermediate">Student / Intermediate</option>
              <option value="advanced">Developer / Advanced</option>
            </select>

            <button
              type="button"
              onClick={() => setReducedMotion((r) => !r)}
              title="Toggle reduced motion"
              className={`hidden md:inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold ${
                reducedMotion
                  ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1E3A8A]'
                  : 'border-[#E5DFD5] bg-[#FAF8F5] text-[#57534E]'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              {reducedMotion ? 'Reduced Motion' : 'Full Motion'}
            </button>

            <button
              type="button"
              onClick={() => openTutor()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-[#1D4ED8]"
            >
              <Bot className="h-4 w-4" />
              <span className="hidden sm:inline">AI Tutor</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              aria-label="Toggle navigation menu"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#E5DFD5] lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer Nav */}
        {mobileMenuOpen && (
          <div className="border-t border-[#E5DFD5] bg-white px-4 py-3 space-y-2 lg:hidden">
            <div className="flex flex-col gap-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setView(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold ${
                    view === item.id ? 'bg-[#1C1917] text-white' : 'text-[#44403C] hover:bg-[#FAF8F5]'
                  }`}
                >
                  {item.icon}
                  {item.label}
                </button>
              ))}
            </div>
            <div className="pt-2 border-t border-[#E5DFD5] flex items-center justify-between gap-2">
              <select
                value={level}
                onChange={(e) => setLevel(e.target.value as LearningLevel)}
                className="flex-1 rounded-xl border border-[#E5DFD5] bg-[#FAF8F5] px-2.5 py-2 text-xs font-semibold"
              >
                <option value="beginner">Beginner (Zero Jargon)</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {view === 'home' && (
          <HomeView
            reducedMotion={reducedMotion}
            onNavigate={setView}
            onLoadCodeSample={(c) => {
              setCtxCode(c);
              setCtxLang('python');
            }}
          />
        )}

        {view === 'question' && (
          <QuestionStudioView
            level={level}
            reducedMotion={reducedMotion}
            onOpenTutor={openTutor}
            onStepContextChange={(c, lang, tr, idx, title) => {
              setCtxCode(c);
              setCtxLang(lang);
              setCtxTrace(tr);
              setCtxStepIdx(idx);
              setCtxProblemTitle(title);
            }}
          />
        )}

        {view === 'code' && (
          <CodeExplorerView
            level={level}
            reducedMotion={reducedMotion}
            initialCode={ctxCode || undefined}
            initialLanguage={ctxLang}
            onOpenTutor={openTutor}
            onStepContextChange={(c, lang, tr, idx) => {
              setCtxCode(c);
              setCtxLang(lang);
              setCtxTrace(tr);
              setCtxStepIdx(idx);
            }}
          />
        )}

        {view === 'playgrounds' && <PlaygroundsView reducedMotion={reducedMotion} />}

        {view === 'tools' && <LearningToolsView reducedMotion={reducedMotion} />}
      </main>

      {/* Contextual AI Tutor Drawer */}
      <TutorDrawer
        isOpen={tutorOpen}
        onClose={() => setTutorOpen(false)}
        level={level}
        code={ctxCode}
        language={ctxLang}
        currentStep={ctxTrace?.events[ctxStepIdx] || null}
        problemTitle={ctxProblemTitle}
        initialPrompt={tutorInitialPrompt}
      />
    </div>
  );
}

export default App;
